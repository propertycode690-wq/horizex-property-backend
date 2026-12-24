import { Request, Response, NextFunction } from 'express';
import { prisma } from '../../config/db';
import { AccountingService } from './accounting.service';
import { sendSuccess } from '../../utils/apiResponse.util';
import { AppError } from '../../middlewares/errorHandler';
import { sendMail } from '../../utils/mailer.util';

export const recordPayment = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const companyId = req.body.companyId || req.user?.effectiveCompanyId;

    const payment = await AccountingService.recordPayment(req.body, companyId, req.user?.userId);
    return sendSuccess(res, payment, 201);
  } catch (err) {
    return next(err);
  }
};

export const createInvoice = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const invoice = await AccountingService.createInvoice(req.body);
    return sendSuccess(res, invoice, 201);
  } catch (err) {
    return next(err);
  }
};

export const updateInvoice = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const updated = await AccountingService.updateInvoice(req.params.id, req.body);
    return sendSuccess(res, updated, 200);
  } catch (err) {
    return next(err);
  }
};

export const deleteInvoice = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const deleted = await AccountingService.deleteInvoice(req.params.id);
    return sendSuccess(res, deleted, 200);
  } catch (err) {
    return next(err);
  }
};

export const duplicateInvoice = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const duplicated = await AccountingService.duplicateInvoice(req.params.id);
    return sendSuccess(res, duplicated, 201);
  } catch (err) {
    return next(err);
  }
};

export const listInvoices = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const isSuperAdmin = req.user?.role === 'SUPER_ADMIN' || req.user?.role === 'ADMIN';
    const queryCompanyId = (req.query.companyId as string) || (req.headers['x-company-context'] as string);
    const companyId = isSuperAdmin
      ? (queryCompanyId && queryCompanyId !== 'all' ? queryCompanyId : undefined)
      : (req.user?.effectiveCompanyId || req.user?.companyId || undefined);
    if (!isSuperAdmin && !companyId) {
      return sendSuccess(res, [], 200);
    }

    let tenantIdFilter = req.query.tenantId as string | undefined;
    if (req.user?.role === 'TENANT') {
      const tenantRecord = await prisma.tenant.findFirst({
        where: {
          isActive: true,
          OR: [
            { id: req.user.userId },
            ...(req.user.email ? [{ email: req.user.email }] : []),
          ],
        },
        select: { id: true },
      });
      if (!tenantRecord) {
        return sendSuccess(res, [], 200);
      }
      tenantIdFilter = tenantRecord.id;
    }

    const invoices = await AccountingService.listInvoices({
      companyId,
      status: req.query.status,
      tenantId: tenantIdFilter,
    });
    return sendSuccess(res, invoices, 200);
  } catch (err) {
    return next(err);
  }
};

export const listPaymentsReceived = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const isSuperAdmin = req.user?.role === 'SUPER_ADMIN' || req.user?.role === 'ADMIN';
    const queryCompanyId = (req.query.companyId as string) || (req.headers['x-company-context'] as string);
    const companyId = queryCompanyId && queryCompanyId !== 'all' ? queryCompanyId : (isSuperAdmin ? undefined : req.user?.effectiveCompanyId);

    const payments = await AccountingService.listPaymentsReceived(companyId);
    return sendSuccess(res, payments, 200);
  } catch (err) {
    return next(err);
  }
};

export const getOutstandingDues = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const isSuperAdmin = req.user?.role === 'SUPER_ADMIN' || req.user?.role === 'ADMIN';
    const queryCompanyId = (req.query.companyId as string) || (req.headers['x-company-context'] as string);
    const companyId = queryCompanyId && queryCompanyId !== 'all' ? queryCompanyId : (isSuperAdmin ? undefined : req.user?.effectiveCompanyId);

    const dues = await AccountingService.getOutstandingDues(companyId);
    return sendSuccess(res, dues, 200);
  } catch (err) {
    return next(err);
  }
};

export const emailInvoice = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const invoice = await prisma.invoice.findUnique({
      where: { id: req.params.id },
      include: { tenant: true, lease: { include: { unit: { include: { property: true } } } } },
    });
    if (!invoice) {
      throw new AppError('Invoice not found', 404, 'INVOICE_NOT_FOUND');
    }
    const to = invoice.tenant?.email;
    if (!to || to.includes('@occupant.internal')) {
      throw new AppError('Tenant does not have a valid email address', 400, 'EMAIL_MISSING');
    }
    const amountDue = Number(invoice.amountDue || 0).toFixed(2);
    const amountPaid = Number(invoice.amountPaid || 0).toFixed(2);
    const balance = Math.max(0, Number(invoice.amountDue || 0) - Number(invoice.amountPaid || 0)).toFixed(2);
    const dueStr = invoice.dueDate ? new Date(invoice.dueDate).toISOString().split('T')[0] : '-';
    const subject = `Invoice ${invoice.invoiceNumber || invoice.id} - Horizex Property Management`;
    const html = `
      <p>Dear ${invoice.tenant?.firstName || 'Resident'},</p>
      <p>Please find your invoice summary below:</p>
      <ul>
        <li><strong>Invoice #:</strong> ${invoice.invoiceNumber || invoice.id}</li>
        <li><strong>Property / Unit:</strong> ${invoice.lease?.unit?.property?.name || '-'} - ${invoice.lease?.unit?.unitNumber || '-'}</li>
        <li><strong>Due Date:</strong> ${dueStr}</li>
        <li><strong>Amount Due:</strong> $${amountDue}</li>
        <li><strong>Amount Paid:</strong> $${amountPaid}</li>
        <li><strong>Remaining Balance:</strong> $${balance}</li>
        <li><strong>Status:</strong> ${invoice.status}</li>
      </ul>
      <p>Thank you,<br/>Horizex Real Estate</p>
    `;
    await sendMail({ to, subject, html });
    return sendSuccess(res, { message: `Invoice emailed to ${to}` }, 200);
  } catch (err) {
    return next(err);
  }
};

export const regenerateInvoice = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const invoice = await prisma.invoice.findUnique({
      where: { id: req.params.id },
      include: { payments: true },
    });
    if (!invoice) {
      throw new AppError('Invoice not found', 404, 'INVOICE_NOT_FOUND');
    }
    const validPaid = (invoice.payments || [])
      .filter((p: any) => !['FAILED', 'REFUNDED', 'CANCELLED'].includes(String(p.status || '').toUpperCase()))
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const due = Number(invoice.amountDue || 0);
    const nextStatus =
      validPaid >= due && due > 0
        ? 'PAID'
        : validPaid > 0
        ? 'PARTIALLY_PAID'
        : invoice.dueDate && new Date(invoice.dueDate) < new Date()
        ? 'OVERDUE'
        : 'UNPAID';

    const updated = await prisma.invoice.update({
      where: { id: invoice.id },
      data: { amountPaid: validPaid, status: nextStatus as any },
    });
    return sendSuccess(res, updated, 200);
  } catch (err) {
    return next(err);
  }
};

export const recordRefund = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const amount = Number(req.body?.amount || 0);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new AppError('Refund amount must be greater than zero', 400, 'INVALID_AMOUNT');
    }
    const reason = String(req.body?.reason || 'Refund issued').trim();
    const tenantId = req.body?.tenantId || null;

    let companyId = req.body?.companyId || req.user?.effectiveCompanyId || req.user?.companyId;
    if (!companyId && tenantId) {
      const t = await prisma.tenant.findUnique({ where: { id: tenantId }, select: { companyId: true } });
      companyId = t?.companyId;
    }

    const bankAccount = await prisma.bankAccount.findFirst({
      where: { isActive: true, ...(companyId ? { companyId } : {}) },
    });

    if (bankAccount && Number(bankAccount.balance) >= amount) {
      await AccountingService.createBankTransaction(
        {
          bankAccountId: bankAccount.id,
          type: 'EXPENSE',
          amount,
          category: 'Refund',
          description: `Refund: ${reason}`,
        },
        req.user?.userId
      );
    }

    const refundLog = await prisma.auditLog.create({
      data: {
        userId: req.user?.userId || null,
        action: 'REFUND_RECORDED',
        entityType: 'Refund',
        entityId: tenantId || `ref-${Date.now()}`,
        newData: {
          amount,
          reason,
          tenantId,
          unitId: req.body?.unitId || null,
          status: 'Completed',
          date: new Date().toISOString(),
        },
      },
    });

    return sendSuccess(res, refundLog, 201);
  } catch (err) {
    return next(err);
  }
};

export const listBankAccounts = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const isSuperAdmin = req.user?.role === 'SUPER_ADMIN' || req.user?.role === 'ADMIN';
    const companyId = (req.query.companyId as string) || (isSuperAdmin ? undefined : req.user?.effectiveCompanyId);

    const accounts = await AccountingService.listBankAccounts(companyId);
    return sendSuccess(res, accounts, 200);
  } catch (err) {
    return next(err);
  }
};

export const createBankAccount = async (req: Request, res: Response, next: NextFunction) => {
  try {
    let companyId = req.body.companyId || req.user?.effectiveCompanyId;
    if (!companyId) {
      const firstComp = await prisma.company.findFirst({ select: { id: true } });
      companyId = firstComp?.id;
    }
    if (!companyId) {
      throw new AppError('companyId is required', 400, 'COMPANY_ID_REQUIRED');
    }

    const account = await AccountingService.createBankAccount(
      { ...req.body, companyId },
      req.user?.userId
    );
    return sendSuccess(res, account, 201);
  } catch (err) {
    return next(err);
  }
};

export const updateBankAccount = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const updated = await AccountingService.updateBankAccount(
      req.params.id,
      req.body,
      req.user?.userId
    );
    return sendSuccess(res, updated, 200);
  } catch (err) {
    return next(err);
  }
};

export const deleteBankAccount = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const deleted = await AccountingService.deleteBankAccount(
      req.params.id,
      req.user?.userId
    );
    return sendSuccess(res, deleted, 200);
  } catch (err) {
    return next(err);
  }
};

export const getAccountTransactions = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const isSuperAdmin = req.user?.role === 'SUPER_ADMIN' || req.user?.role === 'ADMIN';
    const companyId = (req.query.companyId as string) || (isSuperAdmin ? undefined : req.user?.effectiveCompanyId);
    const buildingId = (req.query.buildingId as string) || undefined;
    const startDate = (req.query.startDate as string) || undefined;
    const endDate = (req.query.endDate as string) || undefined;
    const type = (req.query.type as string) || undefined;
    const search = (req.query.search as string) || undefined;

    const data = await AccountingService.getAccountTransactions(req.params.id, {
      companyId,
      buildingId,
      startDate,
      endDate,
      type,
      search,
    });

    return sendSuccess(res, data, 200);
  } catch (err) {
    return next(err);
  }
};

export const createBankTransaction = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await AccountingService.createBankTransaction(req.body, req.user?.userId);
    return sendSuccess(res, result, 201);
  } catch (err) {
    return next(err);
  }
};

export const transferBetweenAccounts = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await AccountingService.transferBetweenAccounts(req.body, req.user?.userId);
    return sendSuccess(res, result, 201);
  } catch (err) {
    return next(err);
  }
};

export const reconcileBankAccount = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await AccountingService.reconcileBankAccount(
      req.params.id,
      req.body,
      req.user?.userId
    );
    return sendSuccess(res, result, 201);
  } catch (err) {
    return next(err);
  }
};

export const getBankReconciliations = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = await AccountingService.getBankReconciliations(req.params.id);
    return sendSuccess(res, data, 200);
  } catch (err) {
    return next(err);
  }
};

export const getAccountReport = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const isSuperAdmin = req.user?.role === 'SUPER_ADMIN' || req.user?.role === 'ADMIN';
    const companyId = (req.query.companyId as string) || (isSuperAdmin ? undefined : req.user?.effectiveCompanyId);
    const buildingId = (req.query.buildingId as string) || undefined;
    const startDate = (req.query.startDate as string) || undefined;
    const endDate = (req.query.endDate as string) || undefined;
    const data = await AccountingService.getAccountReport(req.params.id, {
      companyId,
      buildingId,
      startDate,
      endDate,
    });
    return sendSuccess(res, data, 200);
  } catch (err) {
    return next(err);
  }
};


