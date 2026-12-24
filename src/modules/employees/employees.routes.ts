import { Router } from 'express';
import {
  listEmployees,
  getEmployee,
  createEmployee,
  updateEmployee,
  deleteEmployee,
} from './employees.controller';
import { authenticate } from '../../middlewares/auth.middleware';
import { authorizeRoles } from '../../middlewares/rbac.middleware';

const router = Router();

router.use(authenticate);

const EMPLOYEE_READ_ROLES = ['SUPER_ADMIN', 'ADMIN', 'COMPANY_ADMIN', 'PROPERTY_MANAGER', 'ACCOUNTANT', 'COWORKER'] as const;
const EMPLOYEE_WRITE_ROLES = ['SUPER_ADMIN', 'ADMIN', 'COMPANY_ADMIN', 'PROPERTY_MANAGER', 'COWORKER'] as const;

router.get('/', authorizeRoles(...EMPLOYEE_READ_ROLES), listEmployees);
router.get('/:id', authorizeRoles(...EMPLOYEE_READ_ROLES), getEmployee);
router.post('/', authorizeRoles(...EMPLOYEE_WRITE_ROLES), createEmployee);
router.put('/:id', authorizeRoles(...EMPLOYEE_WRITE_ROLES), updateEmployee);
router.patch('/:id', authorizeRoles(...EMPLOYEE_WRITE_ROLES), updateEmployee);
router.delete('/:id', authorizeRoles(...EMPLOYEE_WRITE_ROLES), deleteEmployee);

export default router;

