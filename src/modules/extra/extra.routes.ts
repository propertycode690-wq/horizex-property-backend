import { Router } from 'express';
import {
  listUnitTypes,
  createUnitType,
  updateUnitType,
  deleteUnitType,
  listInsurance,
  createInsurance,
  listNotes,
  createNote,
  getNote,
  updateNote,
  deleteNote,
  listClockLogs,
  clockIn,
  clockOut,
  getSettings,
  saveSettings,
  forceLogoutAllUsers,
} from './extra.controller';
import { authenticate } from '../../middlewares/auth.middleware';
import { authorizeRoles } from '../../middlewares/rbac.middleware';

const router = Router();

router.use(authenticate);

// Unit Types
router.get('/unit-types', listUnitTypes);
router.post('/unit-types', authorizeRoles('SUPER_ADMIN', 'COMPANY_ADMIN', 'PROPERTY_MANAGER'), createUnitType);
router.put('/unit-types/:id', authorizeRoles('SUPER_ADMIN', 'COMPANY_ADMIN', 'PROPERTY_MANAGER'), updateUnitType);
router.delete('/unit-types/:id', authorizeRoles('SUPER_ADMIN', 'COMPANY_ADMIN', 'PROPERTY_MANAGER'), deleteUnitType);

// Insurance Policies
router.get('/insurance', listInsurance);
router.post('/insurance', authorizeRoles('SUPER_ADMIN', 'COMPANY_ADMIN', 'PROPERTY_MANAGER'), createInsurance);

// Notes Hub (Admin & Staff only — never TENANT/OWNER)
const INTERNAL_STAFF_ROLES = ['SUPER_ADMIN', 'ADMIN', 'COMPANY_ADMIN', 'PROPERTY_MANAGER', 'ACCOUNTANT', 'COWORKER', 'MAINTENANCE_STAFF'] as const;

router.get('/notes', authorizeRoles(...INTERNAL_STAFF_ROLES), listNotes);
router.post('/notes', authorizeRoles(...INTERNAL_STAFF_ROLES), createNote);
router.get('/notes/:id', authorizeRoles(...INTERNAL_STAFF_ROLES), getNote);
router.put('/notes/:id', authorizeRoles(...INTERNAL_STAFF_ROLES), updateNote);
router.delete('/notes/:id', authorizeRoles('SUPER_ADMIN', 'ADMIN', 'COMPANY_ADMIN', 'PROPERTY_MANAGER', 'COWORKER'), deleteNote);

// Clock Logs & Timesheet
router.get('/clock-logs', authorizeRoles(...INTERNAL_STAFF_ROLES), listClockLogs);
router.post('/clock-in', authorizeRoles(...INTERNAL_STAFF_ROLES), clockIn);
router.post('/clock-out', authorizeRoles(...INTERNAL_STAFF_ROLES), clockOut);

// System Settings
router.get('/settings', authorizeRoles(...INTERNAL_STAFF_ROLES), getSettings);
router.post('/settings', authorizeRoles('SUPER_ADMIN', 'ADMIN', 'COMPANY_ADMIN'), saveSettings);
router.post('/settings/force-logout-all', authorizeRoles('SUPER_ADMIN', 'ADMIN', 'COMPANY_ADMIN'), forceLogoutAllUsers);

export default router;

