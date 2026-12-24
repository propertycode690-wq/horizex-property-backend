import { Request, Response, NextFunction } from 'express';
import { EmailService } from './email.service';
import { sendSuccess } from '../../utils/apiResponse.util';

function resolveCompanyId(req: Request): string | undefined {
  const isAdmin = req.user?.role === 'ADMIN' || req.user?.role === 'SUPER_ADMIN';
  if (!isAdmin) {
    return req.user?.effectiveCompanyId || req.user?.companyId || undefined;
  }
  const reqComp = (req.query.companyId as string) || (req.headers['x-company-context'] as string) || req.user?.effectiveCompanyId;
  if (reqComp && reqComp !== 'all' && reqComp !== 'null' && reqComp !== 'undefined') {
    return reqComp;
  }
  return undefined;
}

export const getTemplates = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const companyId = resolveCompanyId(req);
    const templates = await EmailService.getTemplates(companyId);
    return sendSuccess(res, templates);
  } catch (err) {
    return next(err);
  }
};

export const createTemplate = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const isAdmin = req.user?.role === 'ADMIN' || req.user?.role === 'SUPER_ADMIN';
    const companyId = resolveCompanyId(req);
    const template = await EmailService.createTemplate({
      ...req.body,
      companyId: isAdmin ? (req.body.companyId || companyId) : companyId,
    });
    return sendSuccess(res, template, 201);
  } catch (err) {
    return next(err);
  }
};

export const updateTemplate = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const isAdmin = req.user?.role === 'ADMIN' || req.user?.role === 'SUPER_ADMIN';
    const scopedCompanyId = isAdmin ? undefined : resolveCompanyId(req);
    const template = await EmailService.updateTemplate(id, req.body, scopedCompanyId);
    return sendSuccess(res, template);
  } catch (err) {
    return next(err);
  }
};

export const deleteTemplate = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const isAdmin = req.user?.role === 'ADMIN' || req.user?.role === 'SUPER_ADMIN';
    const scopedCompanyId = isAdmin ? undefined : resolveCompanyId(req);
    await EmailService.deleteTemplate(id, scopedCompanyId);
    return sendSuccess(res, { message: 'Email template deleted successfully' });
  } catch (err) {
    return next(err);
  }
};

export const getSignature = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const sig = await EmailService.getSignature(req.user?.userId);
    return sendSuccess(res, sig);
  } catch (err) {
    return next(err);
  }
};

export const sendBulk = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const isAdmin = req.user?.role === 'ADMIN' || req.user?.role === 'SUPER_ADMIN';
    const companyId = isAdmin ? (req.body.companyId || resolveCompanyId(req)) : resolveCompanyId(req);
    const result = await EmailService.sendBulk(req.body, companyId, req.user?.userId);
    return sendSuccess(res, result);
  } catch (err) {
    return next(err);
  }
};

export const getHistory = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const companyId = resolveCompanyId(req);
    const history = await EmailService.getHistory({
      ...req.query,
      companyId,
    });
    return sendSuccess(res, history);
  } catch (err) {
    return next(err);
  }
};

export const getLogById = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const isAdmin = req.user?.role === 'ADMIN' || req.user?.role === 'SUPER_ADMIN';
    const scopedCompanyId = isAdmin ? undefined : resolveCompanyId(req);
    const log = await EmailService.getLogById(id, scopedCompanyId);
    return sendSuccess(res, log);
  } catch (err) {
    return next(err);
  }
};

export const resendEmail = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const isAdmin = req.user?.role === 'ADMIN' || req.user?.role === 'SUPER_ADMIN';
    const scopedCompanyId = isAdmin ? undefined : resolveCompanyId(req);
    const result = await EmailService.resendEmail(id, req.user?.userId, scopedCompanyId);
    return sendSuccess(res, result);
  } catch (err) {
    return next(err);
  }
};

