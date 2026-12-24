import { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcrypt';
import { TenantsService } from './tenants.service';
import { sendSuccess } from '../../utils/apiResponse.util';
import { AppError } from '../../middlewares/errorHandler';
import { prisma } from '../../config/db';
import { sendPortalInviteEmail } from '../../utils/mailer.util';

export const listTenants = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const requestedCompanyId = (req.query.companyId as string) || req.user?.effectiveCompanyId;
    const isSuperAdminOrAdmin = req.user?.role === 'SUPER_ADMIN' || req.user?.role === 'ADMIN';
    const companyId = isSuperAdminOrAdmin
      ? (requestedCompanyId && requestedCompanyId !== 'all' ? requestedCompanyId : undefined)
      : (req.user?.effectiveCompanyId || req.user?.companyId || undefined);
    if (!isSuperAdminOrAdmin && !companyId) {
      return sendSuccess(res, [], 200);
    }
    const search = req.query.search as string | undefined;

    const tenants = await TenantsService.listTenants(companyId, search);
    return sendSuccess(res, tenants, 200);
  } catch (err) {
    return next(err);
  }
};

export const getTenant = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const isSuperAdmin = req.user?.role === 'SUPER_ADMIN';
    const companyId = isSuperAdmin ? undefined : req.user?.effectiveCompanyId;

    const tenant = await TenantsService.getTenantById(req.params.id, companyId);
    return sendSuccess(res, tenant, 200);
  } catch (err) {
    return next(err);
  }
};

export const createTenant = async (req: Request, res: Response, next: NextFunction) => {
  try {
    let companyId = req.body.companyId || req.user?.effectiveCompanyId || req.user?.companyId;
    if (!companyId) {
      const firstComp = await prisma.company.findFirst({ where: { isActive: true } });
      companyId = firstComp?.id;
    }
    if (!companyId) {
      throw new AppError('companyId is required', 400, 'COMPANY_ID_REQUIRED');
    }

    const tenant = await TenantsService.createTenant(
      { ...req.body, companyId },
      req.user?.userId
    );

    if (tenant?.email && !tenant.email.includes('@occupant.internal')) {
      await sendPortalInviteEmail({
        recipientId: tenant.id,
        recipientType: 'TENANT',
        email: tenant.email,
        firstName: tenant.firstName,
        lastName: tenant.lastName,
        password: typeof req.body?.password === 'string' ? req.body.password.trim() : undefined,
        companyId,
      });
    }

    return sendSuccess(res, tenant, 201);
  } catch (err) {
    return next(err);
  }
};

export const bulkImportTenants = async (req: Request, res: Response, next: NextFunction) => {
  try {
    let companyId =
      req.body?.companyId ||
      (req.headers['x-company-context'] as string) ||
      req.user?.effectiveCompanyId ||
      req.user?.companyId;

    if (!companyId || companyId === 'all') {
      const firstComp = await prisma.company.findFirst({
        where: { isActive: true },
        select: { id: true },
      });
      companyId = firstComp?.id;
    }

    if (!companyId) {
      throw new AppError('companyId is required', 400, 'COMPANY_ID_REQUIRED');
    }

    const rows = Array.isArray(req.body?.tenants) ? req.body.tenants : [];
    const result = await TenantsService.bulkImportTenants(rows, companyId, req.user?.userId);
    return sendSuccess(res, result, 200);
  } catch (err) {
    return next(err);
  }
};

export const updateTenant = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const requestedCompanyId = (req.query.companyId as string) || req.user?.effectiveCompanyId;
    const isSuperAdminOrAdmin = req.user?.role === 'SUPER_ADMIN' || req.user?.role === 'ADMIN';
    const companyId = requestedCompanyId || (isSuperAdminOrAdmin ? undefined : req.user?.companyId);

    const updated = await TenantsService.updateTenant(
      req.params.id,
      companyId,
      req.body,
      req.user?.userId
    );
    return sendSuccess(res, updated, 200);
  } catch (err) {
    return next(err);
  }
};

export const deleteTenant = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const isSuperAdmin = req.user?.role === 'SUPER_ADMIN' || req.user?.role === 'ADMIN';
    const companyId = isSuperAdmin ? undefined : req.user?.effectiveCompanyId;

    const result = await TenantsService.deleteTenant(req.params.id, companyId, req.user?.userId);
    return sendSuccess(res, result, 200);
  } catch (err) {
    return next(err);
  }
};

export const sendTenantInvite = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const tenant = await TenantsService.getTenantById(req.params.id);
    const methods: string[] = req.body.methods || ['email', 'sms'];
    const rawPassword = typeof req.body?.password === 'string' ? req.body.password.trim() : '';

    const results = {
      email: { attempted: methods.includes('email'), success: false, error: null as string | null },
      sms: { attempted: methods.includes('sms'), success: false, error: null as string | null },
    };

    if (methods.includes('email')) {
      if (!tenant.email || tenant.email.includes('@occupant.internal')) {
        results.email.error = 'Valid email address missing';
      } else {
        if (rawPassword) {
          const passwordHash = await bcrypt.hash(rawPassword, 10);
          const existingUser = await prisma.user.findUnique({ where: { email: tenant.email } });
          if (existingUser) {
            await prisma.user.update({
              where: { id: existingUser.id },
              data: { passwordHash },
            });
          } else {
            await prisma.user.create({
              data: {
                email: tenant.email,
                passwordHash,
                firstName: tenant.firstName || 'Resident',
                lastName: tenant.lastName || '',
                phone: tenant.phone || null,
                companyId: tenant.companyId || null,
                role: 'TENANT',
              },
            });
          }
        }

        results.email = {
          attempted: true,
          ...(await sendPortalInviteEmail({
            recipientId: tenant.id,
            recipientType: 'TENANT',
            email: tenant.email,
            firstName: tenant.firstName,
            lastName: tenant.lastName,
            password: rawPassword || undefined,
            companyId: tenant.companyId,
          })),
        };
      }
    }

    if (methods.includes('sms')) {
      if (!tenant.phone) {
        results.sms.error = 'Phone number missing';
      } else {
        results.sms.success = true;
      }
    }

    return sendSuccess(res, { message: 'Invitations processed successfully', results }, 200);
  } catch (err) {
    return next(err);
  }
};

export const listVehicles = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const requestedCompanyId = (req.query.companyId as string) || req.user?.effectiveCompanyId;
    const isSuperAdminOrAdmin = req.user?.role === 'SUPER_ADMIN' || req.user?.role === 'ADMIN';
    const companyId = requestedCompanyId || (isSuperAdminOrAdmin ? undefined : req.user?.companyId);

    const vehicles = await TenantsService.listVehicles(companyId, req.query as any);
    return sendSuccess(res, vehicles, 200);
  } catch (err) {
    return next(err);
  }
};

export const createVehicle = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const payload = {
      tenantId: req.body.tenantId,
      unitId: req.body.unitId,
      make: req.body.make,
      model: req.body.model,
      color: req.body.color,
      licensePlate: req.body.licensePlate,
      permitNumber: req.body.permitNumber || req.body.parkingSpace,
    };
    const vehicle = await TenantsService.createVehicle(payload, req.user?.userId);
    return sendSuccess(res, vehicle, 201);
  } catch (err) {
    return next(err);
  }
};

export const updateVehicle = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const payload = {
      ...(req.body.tenantId ? { tenantId: req.body.tenantId } : {}),
      ...(req.body.unitId ? { unitId: req.body.unitId } : {}),
      ...(req.body.make ? { make: req.body.make } : {}),
      ...(req.body.model ? { model: req.body.model } : {}),
      ...(req.body.color !== undefined ? { color: req.body.color } : {}),
      ...(req.body.licensePlate ? { licensePlate: req.body.licensePlate } : {}),
      ...(req.body.permitNumber !== undefined || req.body.parkingSpace !== undefined
        ? { permitNumber: req.body.permitNumber || req.body.parkingSpace }
        : {}),
    };
    const vehicle = await TenantsService.updateVehicle(req.params.id, payload, req.user?.userId);
    return sendSuccess(res, vehicle, 200);
  } catch (err) {
    return next(err);
  }
};

export const deleteVehicle = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await TenantsService.deleteVehicle(req.params.id, req.user?.userId);
    return sendSuccess(res, result, 200);
  } catch (err) {
    return next(err);
  }
};
