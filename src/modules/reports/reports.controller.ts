import { Request, Response, NextFunction } from 'express';
import { ReportsService } from './reports.service';
import { sendSuccess } from '../../utils/apiResponse.util';
import { AppError } from '../../middlewares/errorHandler';
import { prisma } from '../../config/db';

const getScopedCompanyId = (req: Request): string | null => {
  const isGlobalAdmin = req.user?.role === 'SUPER_ADMIN' || req.user?.role === 'ADMIN';
  if (isGlobalAdmin) {
    const requested =
      (req.query.companyId as string) ||
      (req.body?.companyId as string) ||
      req.user?.effectiveCompanyId ||
      (req.headers['x-company-context'] as string);
    return requested && requested !== 'all' ? requested : null;
  }
  return req.user?.effectiveCompanyId || req.user?.companyId || null;
};

export const getCustomReport = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const isGlobalAdmin = req.user?.role === 'SUPER_ADMIN' || req.user?.role === 'ADMIN';
    const companyId = getScopedCompanyId(req);
    if (!isGlobalAdmin && !companyId) {
      throw new AppError('Company access required', 403, 'FORBIDDEN');
    }

    const buildingId =
      (req.query.buildingId as string) ||
      (req.body?.buildingId as string) ||
      (req.query.propertyId as string);

    const module = (req.query.module as any) || (req.body?.module as any) || 'Financials';

    if (req.user?.role === 'COWORKER' && module === 'Payroll') {
      const payrollPerm = await prisma.permission.findFirst({
        where: {
          userId: req.user.userId,
          moduleName: { in: ['Payroll', 'Time & Payroll', 'Payroll Processing', 'Payroll Dashboard'] },
          canView: true,
        },
        select: { id: true },
      });
      if (!payrollPerm) {
        throw new AppError('Payroll permission required to run Payroll reports', 403, 'FORBIDDEN');
      }
    }

    const search = (req.query.search as string) || (req.body?.search as string) || null;
    const sortColumn = (req.query.sortColumn as string) || (req.body?.sortColumn as string) || null;
    const sortDirection = (req.query.sortDirection as any) || (req.body?.sortDirection as any) || 'asc';

    const result = await ReportsService.executeCustomReportQuery({
      module,
      companyId,
      buildingId: buildingId && buildingId !== 'all' ? buildingId : null,
      search,
      sortColumn,
      sortDirection,
    });

    return sendSuccess(res, result);
  } catch (err) {
    return next(err);
  }
};

export const getReportTemplates = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const module = req.query.module as string | undefined;
    const isGlobalAdmin = req.user?.role === 'SUPER_ADMIN' || req.user?.role === 'ADMIN';
    const scopedCompanyId = isGlobalAdmin ? null : getScopedCompanyId(req);
    const templates = await ReportsService.getTemplates(module, scopedCompanyId);
    return sendSuccess(res, templates);
  } catch (err) {
    return next(err);
  }
};

export const saveReportTemplate = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const companyId = getScopedCompanyId(req);
    const saved = await ReportsService.saveTemplate(
      { ...req.body, companyId: companyId || req.body?.companyId || null },
      req.user?.userId
    );
    return sendSuccess(res, saved, 201);
  } catch (err) {
    return next(err);
  }
};

export const deleteReportTemplate = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = req.params.id;
    const isGlobalAdmin = req.user?.role === 'SUPER_ADMIN' || req.user?.role === 'ADMIN';
    const scopedCompanyId = isGlobalAdmin ? null : getScopedCompanyId(req);
    const result = await ReportsService.deleteTemplate(id, scopedCompanyId, req.user?.userId);
    return sendSuccess(res, result);
  } catch (err) {
    return next(err);
  }
};

export const logReportAudit = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { reportType, filtersUsed, exportType } = req.body;
    const companyId = getScopedCompanyId(req);
    const log = await ReportsService.logAudit(
      reportType,
      { ...(filtersUsed || {}), companyId: companyId || filtersUsed?.companyId || null },
      exportType,
      req.user?.userId
    );
    return sendSuccess(res, log, 201);
  } catch (err) {
    return next(err);
  }
};

export const getReportAuditLogs = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 50;
    const isGlobalAdmin = req.user?.role === 'SUPER_ADMIN' || req.user?.role === 'ADMIN';
    const scopedCompanyId = isGlobalAdmin ? null : getScopedCompanyId(req);
    const logs = await ReportsService.getAuditLogs(limit, scopedCompanyId);
    return sendSuccess(res, logs);
  } catch (err) {
    return next(err);
  }
};
