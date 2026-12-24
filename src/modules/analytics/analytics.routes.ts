import { Router } from 'express';
import {
  getDashboardStats,
  getRevenueTrajectory,
  getVacancyAnalytics,
} from './analytics.controller';
import { authenticate } from '../../middlewares/auth.middleware';
import { authorizeRoles } from '../../middlewares/rbac.middleware';

const router = Router();

router.use(authenticate);

router.get(
  '/dashboard/stats',
  authorizeRoles('SUPER_ADMIN', 'COMPANY_ADMIN', 'PROPERTY_MANAGER', 'ACCOUNTANT', 'OWNER', 'COWORKER', 'ADMIN'),
  getDashboardStats
);

router.get(
  '/stats',
  authorizeRoles('SUPER_ADMIN', 'COMPANY_ADMIN', 'PROPERTY_MANAGER', 'ACCOUNTANT', 'OWNER', 'COWORKER', 'ADMIN'),
  getDashboardStats
);

router.get(
  '/revenue',
  authorizeRoles('SUPER_ADMIN', 'COMPANY_ADMIN', 'ACCOUNTANT', 'OWNER', 'COWORKER', 'ADMIN'),
  getRevenueTrajectory
);

router.get(
  '/vacancy',
  authorizeRoles('SUPER_ADMIN', 'COMPANY_ADMIN', 'PROPERTY_MANAGER', 'OWNER', 'COWORKER', 'ADMIN'),
  getVacancyAnalytics
);

export default router;

