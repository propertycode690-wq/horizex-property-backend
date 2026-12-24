import { Router } from 'express';
import {
  getTemplates,
  createTemplate,
  updateTemplate,
  deleteTemplate,
  getSignature,
  sendBulk,
  getHistory,
  getLogById,
  resendEmail,
} from './email.controller';
import { authenticate } from '../../middlewares/auth.middleware';
import { authorizeRoles } from '../../middlewares/rbac.middleware';

const router = Router();

router.use(authenticate);

const EMAIL_READ_ROLES = ['SUPER_ADMIN', 'ADMIN', 'COMPANY_ADMIN', 'PROPERTY_MANAGER', 'COWORKER'] as const;
const EMAIL_WRITE_ROLES = ['SUPER_ADMIN', 'ADMIN', 'COMPANY_ADMIN', 'PROPERTY_MANAGER', 'COWORKER'] as const;

// 1. Email Templates
router.get('/templates', authorizeRoles(...EMAIL_READ_ROLES), getTemplates);
router.post('/templates', authorizeRoles(...EMAIL_WRITE_ROLES), createTemplate);
router.put('/templates/:id', authorizeRoles(...EMAIL_WRITE_ROLES), updateTemplate);
router.delete('/templates/:id', authorizeRoles(...EMAIL_WRITE_ROLES), deleteTemplate);

// 2. Admin Signature
router.get('/signature', authorizeRoles(...EMAIL_READ_ROLES), getSignature);

// 3. Bulk Sender (Composer)
router.post('/send-bulk', authorizeRoles(...EMAIL_WRITE_ROLES), sendBulk);

// 4. Sent Emails History & Resend
router.get('/history', authorizeRoles(...EMAIL_READ_ROLES), getHistory);
router.get('/history/:id', authorizeRoles(...EMAIL_READ_ROLES), getLogById);
router.post('/history/:id/resend', authorizeRoles(...EMAIL_WRITE_ROLES), resendEmail);

export default router;

