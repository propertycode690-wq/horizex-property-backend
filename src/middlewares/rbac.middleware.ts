import { Request, Response, NextFunction } from 'express';
import { sendError } from '../utils/apiResponse.util';

export const authorizeRoles = (...allowedRoles: string[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return sendError(res, 'UNAUTHORIZED', 'Authentication required', 401);
    }

    // ADMIN always has full superuser bypass
    if (req.user.role === 'ADMIN') {
      return next();
    }

    const effectiveAllowed = [...allowedRoles];
    if (effectiveAllowed.includes('SUPER_ADMIN') && !effectiveAllowed.includes('ADMIN')) {
      effectiveAllowed.push('ADMIN');
    }

    // Delegated COWORKER accounts can access operational modules permitted to managers/accountants
    // (granular per-module permissions are managed in Team Access Control; companies edit remains restricted)
    if (
      req.user.role === 'COWORKER' &&
      !req.baseUrl.includes('/companies') &&
      (effectiveAllowed.includes('COMPANY_ADMIN') ||
        effectiveAllowed.includes('PROPERTY_MANAGER') ||
        effectiveAllowed.includes('ACCOUNTANT'))
    ) {
      return next();
    }

    if (!effectiveAllowed.includes(req.user.role)) {
      return sendError(
        res,
        'FORBIDDEN',
        `Access denied. Role '${req.user.role}' is not authorized to perform this action`,
        403
      );
    }

    return next();
  };
};
