import { Router } from 'express';
import {
  getCustomReport,
  getReportTemplates,
  saveReportTemplate,
  deleteReportTemplate,
  logReportAudit,
  getReportAuditLogs,
} from './reports.controller';
import { getAdminRentRoll, updatePotentialRent } from './rentRoll.controller';
import { authenticate } from '../../middlewares/auth.middleware';
import { authorizeRoles } from '../../middlewares/rbac.middleware';

const router = Router();

router.use(authenticate);

// Rent Roll Endpoints
router.get(
  '/rent-roll',
  authorizeRoles('SUPER_ADMIN', 'COMPANY_ADMIN', 'PROPERTY_MANAGER', 'ACCOUNTANT', 'OWNER', 'COWORKER', 'ADMIN'),
  getAdminRentRoll
);

router.put(
  '/potential-rent',
  authorizeRoles('SUPER_ADMIN', 'COMPANY_ADMIN', 'PROPERTY_MANAGER', 'ADMIN'),
  updatePotentialRent
);

// Custom Report Builder Queries
router.get(
  '/custom-builder',
  authorizeRoles('SUPER_ADMIN', 'COMPANY_ADMIN', 'PROPERTY_MANAGER', 'ACCOUNTANT', 'COWORKER', 'ADMIN'),
  getCustomReport
);
router.post(
  '/custom-builder',
  authorizeRoles('SUPER_ADMIN', 'COMPANY_ADMIN', 'PROPERTY_MANAGER', 'ACCOUNTANT', 'COWORKER', 'ADMIN'),
  getCustomReport
);

// Report Templates
router.get(
  '/templates',
  authorizeRoles('SUPER_ADMIN', 'COMPANY_ADMIN', 'PROPERTY_MANAGER', 'ACCOUNTANT', 'COWORKER', 'ADMIN'),
  getReportTemplates
);
router.post(
  '/templates',
  authorizeRoles('SUPER_ADMIN', 'COMPANY_ADMIN', 'PROPERTY_MANAGER', 'ACCOUNTANT', 'ADMIN'),
  saveReportTemplate
);
router.delete(
  '/templates/:id',
  authorizeRoles('SUPER_ADMIN', 'COMPANY_ADMIN', 'PROPERTY_MANAGER', 'ADMIN'),
  deleteReportTemplate
);

// Audit Logs
router.get(
  '/audit-logs',
  authorizeRoles('SUPER_ADMIN', 'COMPANY_ADMIN', 'PROPERTY_MANAGER', 'ACCOUNTANT', 'COWORKER', 'ADMIN'),
  getReportAuditLogs
);
router.post(
  '/audit-logs',
  authorizeRoles('SUPER_ADMIN', 'COMPANY_ADMIN', 'PROPERTY_MANAGER', 'ACCOUNTANT', 'COWORKER', 'ADMIN'),
  logReportAudit
);

export default router;
