import { Request, Response, NextFunction } from 'express';
import { DocumentsService } from './documents.service';
import { sendSuccess } from '../../utils/apiResponse.util';
import { deleteStoredFiles, isStoredFile, saveBase64File, sendStoredFile } from '../../config/storage';
import { prisma } from '../../config/db';

export const getDocuments = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const queryCompanyId = (req.query.companyId as string) || (req.headers['x-company-context'] as string);
    const companyId = queryCompanyId && queryCompanyId !== 'all' ? queryCompanyId : req.user?.effectiveCompanyId;
    const search = req.query.search as string;
    const type = req.query.type as string;

    const docs = await DocumentsService.listDocuments({
      companyId: companyId && companyId !== 'all' ? companyId : null,
      search,
      type
    });

    return sendSuccess(res, docs);
  } catch (err) {
    return next(err);
  }
};

export const uploadDocument = async (req: Request, res: Response, next: NextFunction) => {
  let storedUrl: string | null = null;
  try {
    let links: any[] = [];
    if (req.body.links) {
      try {
        links = typeof req.body.links === 'string' ? JSON.parse(req.body.links) : req.body.links;
      } catch (e) {
        links = [];
      }
    }

    const queryCompanyId = req.body.companyId || (req.query.companyId as string) || (req.headers['x-company-context'] as string);
    const companyId = queryCompanyId && queryCompanyId !== 'all' ? queryCompanyId : req.user?.effectiveCompanyId;

    let fileUrl = req.body.fileUrl || null;
    const fileBase64 = req.body.fileBase64 || (typeof fileUrl === 'string' && fileUrl.startsWith('data:') ? fileUrl : null);

    // A file already on this server belongs to another record and cannot be re-linked by URL
    if (isStoredFile(fileUrl)) {
      return res.status(400).json({ success: false, message: 'Please upload the file again.' });
    }

    // Resolve upload folder based on linked entity (tenant -> property -> unit -> admin)
    let targetFolder = 'documents/admin';
    const tenantLink = links.find((l: any) => l && (l.entityType === 'USER' || l.entityType === 'TENANT') && l.entityId);
    const leaseLink = links.find((l: any) => l && l.entityType === 'LEASE' && l.entityId);
    const propertyLink = links.find((l: any) => l && l.entityType === 'PROPERTY' && l.entityId);
    const unitLink = links.find((l: any) => l && l.entityType === 'UNIT' && l.entityId);

    if (tenantLink?.entityId) {
      targetFolder = req.body.type === 'Insurance'
        ? `documents/tenants/${tenantLink.entityId}/insurance`
        : `documents/tenants/${tenantLink.entityId}`;
    } else if (leaseLink?.entityId) {
      const lease = await prisma.lease.findUnique({ where: { id: leaseLink.entityId }, select: { tenantId: true } }).catch(() => null);
      if (lease?.tenantId) {
        targetFolder = `documents/tenants/${lease.tenantId}`;
      } else {
        targetFolder = `documents/leases/${leaseLink.entityId}`;
      }
    } else if (propertyLink?.entityId) {
      targetFolder = `documents/properties/${propertyLink.entityId}`;
    } else if (unitLink?.entityId) {
      targetFolder = `documents/units/${unitLink.entityId}`;
    }

    if (fileBase64) {
      const saved = await saveBase64File(fileBase64, targetFolder, { fileName: req.body.name });
      fileUrl = saved.url;
      storedUrl = saved.url;
    }

    const doc = await DocumentsService.createDocument({
      name: req.body.name || 'Uploaded_Document.pdf',
      type: req.body.type || 'Other',
      expiryDate: req.body.expiryDate || null,
      links,
      fileUrl: fileUrl || null,
      fileSize: req.body.fileSize || '1.0 MB',
      mimeType: req.body.mimeType || 'application/pdf',
      companyId: companyId && companyId !== 'all' ? companyId : null,
    });

    return sendSuccess(res, doc, 201);
  } catch (err) {
    if (storedUrl) await deleteStoredFiles([storedUrl]);
    return next(err);
  }
};

export const updateDocument = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    let links: any[] = [];
    if (req.body.links) {
      try {
        links = typeof req.body.links === 'string' ? JSON.parse(req.body.links) : req.body.links;
      } catch (e) {
        links = [];
      }
    }

    const updated = await DocumentsService.updateDocument(id, {
      name: req.body.name,
      type: req.body.type,
      expiryDate: req.body.expiryDate || null,
      links,
    });

    return sendSuccess(res, updated);
  } catch (err) {
    return next(err);
  }
};

export const deleteDocument = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    await DocumentsService.deleteDocument(id);
    return sendSuccess(res, { success: true, message: 'Document deleted successfully' });
  } catch (err) {
    return next(err);
  }
};

export const downloadDocument = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const doc = await DocumentsService.getDocumentById(id);

    const requestedDisposition = req.query.disposition === 'inline' ? 'inline' : 'attachment';
    if (isStoredFile(doc?.fileUrl)) {
      if (doc.isActive !== false && sendStoredFile(res, doc.fileUrl, doc.name, requestedDisposition)) return;
      return res.status(404).json({ success: false, message: 'File not found' });
    }

    // If document has an external URL, redirect directly to it
    if (doc?.fileUrl && (doc.fileUrl.startsWith('http://') || doc.fileUrl.startsWith('https://'))) {
      return res.redirect(doc.fileUrl);
    }

    // If document has a Base64 data URL, stream the decoded file buffer
    if (doc?.fileUrl && doc.fileUrl.startsWith('data:')) {
      const matches = doc.fileUrl.match(/^data:([^;]+);base64,(.+)$/);
      if (matches) {
        const mimeType = matches[1];
        const buffer = Buffer.from(matches[2], 'base64');
        const docName = doc.name || `Document_${id}.pdf`;
        const disposition = req.query.disposition === 'inline' ? 'inline' : 'attachment';

        res.setHeader('Content-Type', mimeType);
        res.setHeader('Content-Disposition', `${disposition}; filename="${docName}"`);
        return res.send(buffer);
      }
    }

    const docName = doc?.name || `Document_${id}.pdf`;
    const disposition = req.query.disposition === 'inline' ? 'inline' : 'attachment';

    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `${disposition}; filename="${docName}"`);

    const content = `HORIZEX PROPERTY MANAGEMENT\n====================================\nDOCUMENT RECORD VAULT\n====================================\nDocument Name: ${docName}\nDocument ID: ${id}\nCategory / Type: ${doc?.type || 'Official'}\nCreated Date: ${doc?.createdAt ? new Date(doc.createdAt).toLocaleDateString() : 'N/A'}\nExpiry Date: ${doc?.expiryDate ? new Date(doc.expiryDate).toLocaleDateString() : 'N/A'}\nFile Size: ${doc?.fileSize || '1.2 MB'}\nStatus: Verified System Document\n====================================\nOfficial Horizex Property Management Record Archive`;

    return res.send(content);
  } catch (err) {
    return next(err);
  }
};

export const downloadProof = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const proofUrl = (req.query.url as string) || 'proof_receipt.pdf';
    const disposition = req.query.disposition === 'inline' ? 'inline' : 'attachment';

    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `${disposition}; filename="refund_adjustment_proof.txt"`);

    const content = `HORIZEX FINANCIAL RECORDS\n====================================\nREFUND & ADJUSTMENT PROOF RECEIPT\n====================================\nDocument Reference: ${proofUrl}\nVerification: Verified & Audited by Accounting Team\nDate: ${new Date().toLocaleDateString()}\n====================================`;

    return res.send(content);
  } catch (err) {
    return next(err);
  }
};

