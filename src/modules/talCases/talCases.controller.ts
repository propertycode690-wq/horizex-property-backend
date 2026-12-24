import { Request, Response, NextFunction } from 'express';
import { TalCasesService } from './talCases.service';
import { sendSuccess } from '../../utils/apiResponse.util';
import { prisma } from '../../config/db';

export const listCases = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const isSuperAdmin = req.user?.role === 'SUPER_ADMIN' || req.user?.role === 'ADMIN';
    const queryCompanyId = (req.query.companyId as string) || (req.headers['x-company-context'] as string);
    const companyId = queryCompanyId && queryCompanyId !== 'all' ? queryCompanyId : (isSuperAdmin ? undefined : req.user?.effectiveCompanyId);

    const cases = await TalCasesService.listCases(companyId);
    return sendSuccess(res, cases, 200);
  } catch (err) {
    return next(err);
  }
};

export const getCase = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const isSuperAdmin = req.user?.role === 'SUPER_ADMIN';
    const companyId = isSuperAdmin ? undefined : req.user?.effectiveCompanyId;

    const talCase = await TalCasesService.getCaseById(req.params.id, companyId);
    return sendSuccess(res, talCase, 200);
  } catch (err) {
    return next(err);
  }
};

export const createCase = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const isSuperAdmin = req.user?.role === 'SUPER_ADMIN';
    const companyId = isSuperAdmin ? undefined : req.user?.effectiveCompanyId;

    const talCase = await TalCasesService.createCase(req.body, companyId, req.user?.userId);
    return sendSuccess(res, talCase, 201);
  } catch (err) {
    return next(err);
  }
};

export const scheduleHearing = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const isSuperAdmin = req.user?.role === 'SUPER_ADMIN';
    const companyId = isSuperAdmin ? undefined : req.user?.effectiveCompanyId;

    const event = await TalCasesService.scheduleHearing(
      req.params.id,
      companyId,
      req.body,
      req.user?.userId
    );
    return sendSuccess(res, event, 201);
  } catch (err) {
    return next(err);
  }
};

export const completeTask = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const event = await TalCasesService.completeEvent(req.params.id);
    return sendSuccess(res, event, 200);
  } catch (err) {
    return next(err);
  }
};

export const updateCase = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const statusMap: Record<string, string> = {
      DRAFT: 'DRAFT',
      FILED: 'FILED',
      NOTICE_SENT: 'FILING',
      FILING: 'FILING',
      HEARING_SCHEDULED: 'HEARING_SCHEDULED',
      IN_PROGRESS: 'HEARING_SCHEDULED',
      AWAITING_DECISION: 'DECISION_PENDING',
      DECISION_PENDING: 'DECISION_PENDING',
      RESOLVED: 'RESOLVED',
      DISMISSED: 'DISMISSED',
      CLOSED: 'RESOLVED',
    };
    const rawStatus = String(req.body?.status || '').toUpperCase().replace(/\s+/g, '_');
    const mappedStatus = statusMap[rawStatus] || rawStatus;
    const updated = await prisma.talCase.update({
      where: { id: req.params.id },
      data: {
        ...(mappedStatus ? { status: mappedStatus as any } : {}),
        ...(req.body?.notes !== undefined ? { notes: String(req.body.notes) } : {}),
      },
    });
    return sendSuccess(res, updated, 200);
  } catch (err) {
    return next(err);
  }
};

export const addTask = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const eventDate = req.body?.dueDate ? new Date(req.body.dueDate) : new Date();
    const created = await prisma.caseEvent.create({
      data: {
        caseId: req.params.id,
        eventDate: isNaN(eventDate.getTime()) ? new Date() : eventDate,
        eventType: String(req.body?.priority || 'TASK'),
        description: String(req.body?.title || req.body?.name || 'TAL Task'),
        isCompleted: false,
      },
    });
    return sendSuccess(res, created, 201);
  } catch (err) {
    return next(err);
  }
};

export const deleteTask = async (req: Request, res: Response, next: NextFunction) => {
  try {
    await prisma.caseEvent.deleteMany({ where: { id: req.params.id } });
    return sendSuccess(res, { success: true }, 200);
  } catch (err) {
    return next(err);
  }
};

export const listLawyers = async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const lawyers = await TalCasesService.listLawyers();
    return sendSuccess(res, lawyers, 200);
  } catch (err) {
    return next(err);
  }
};

export const createLawyer = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const lawyer = await TalCasesService.createLawyer(req.body, req.user?.userId);
    return sendSuccess(res, lawyer, 201);
  } catch (err) {
    return next(err);
  }
};

export const updateLawyer = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const lawyer = await TalCasesService.updateLawyer(req.params.id, req.body, req.user?.userId);
    return sendSuccess(res, lawyer, 200);
  } catch (err) {
    return next(err);
  }
};

export const deleteLawyer = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await TalCasesService.deleteLawyer(req.params.id, req.user?.userId);
    return sendSuccess(res, result, 200);
  } catch (err) {
    return next(err);
  }
};

export const deleteCase = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const isSuperAdmin = req.user?.role === 'SUPER_ADMIN' || req.user?.role === 'ADMIN';
    const companyId = isSuperAdmin ? undefined : req.user?.effectiveCompanyId;
    const result = await TalCasesService.deleteCase(req.params.id, companyId, req.user?.userId);
    return sendSuccess(res, result, 200);
  } catch (err) {
    return next(err);
  }
};

export const uploadCaseDocument = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const isSuperAdmin = req.user?.role === 'SUPER_ADMIN' || req.user?.role === 'ADMIN';
    const companyId = isSuperAdmin ? undefined : req.user?.effectiveCompanyId;
    const result = await TalCasesService.addEvidenceDocument(req.params.id, companyId, req.body, req.user?.userId);
    return sendSuccess(res, result, 201);
  } catch (err) {
    return next(err);
  }
};

export const deleteCaseDocument = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const isSuperAdmin = req.user?.role === 'SUPER_ADMIN' || req.user?.role === 'ADMIN';
    const companyId = isSuperAdmin ? undefined : req.user?.effectiveCompanyId;
    const url = req.body?.url || (req.query?.url as string);
    const result = await TalCasesService.removeEvidenceDocument(req.params.id, companyId, url, req.user?.userId);
    return sendSuccess(res, result, 200);
  } catch (err) {
    return next(err);
  }
};

