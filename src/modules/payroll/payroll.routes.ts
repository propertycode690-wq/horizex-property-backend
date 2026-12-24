import { Router } from 'express';
import {
  listShifts,
  getShift,
  createShift,
  updateShift,
  deleteShift,
  listLeaves,
  getLeave,
  createLeave,
  updateLeaveStatus,
  deleteLeave,
  listOvertime,
  getOvertime,
  createOvertime,
  updateOvertimeStatus,
  deleteOvertime,
  listPayrollRuns,
  getPayrollRun,
  createPayrollRun,
  generatePayrollRuns,
  approvePayrollRun,
  rejectPayrollRun,
  markPaidPayrollRun,
  uploadPayrollRunReceipt,
} from './payroll.controller';
import { authenticate } from '../../middlewares/auth.middleware';
import { authorizeRoles } from '../../middlewares/rbac.middleware';

const STAFF_AND_ADMIN = ['SUPER_ADMIN', 'ADMIN', 'COMPANY_ADMIN', 'PROPERTY_MANAGER', 'ACCOUNTANT', 'COWORKER', 'MAINTENANCE_STAFF'] as const;
const PAYROLL_ADMIN_ROLES = ['SUPER_ADMIN', 'ADMIN', 'COMPANY_ADMIN', 'PROPERTY_MANAGER', 'ACCOUNTANT', 'COWORKER'] as const;

export const shiftsRouter = Router();
shiftsRouter.use(authenticate);
shiftsRouter.get('/', authorizeRoles(...STAFF_AND_ADMIN), listShifts);
shiftsRouter.get('/:id', authorizeRoles(...STAFF_AND_ADMIN), getShift);
shiftsRouter.post('/', authorizeRoles(...PAYROLL_ADMIN_ROLES), createShift);
shiftsRouter.put('/:id', authorizeRoles(...PAYROLL_ADMIN_ROLES), updateShift);
shiftsRouter.delete('/:id', authorizeRoles(...PAYROLL_ADMIN_ROLES), deleteShift);

export const leavesRouter = Router();
leavesRouter.use(authenticate);
leavesRouter.get('/', authorizeRoles(...STAFF_AND_ADMIN), listLeaves);
leavesRouter.get('/:id', authorizeRoles(...STAFF_AND_ADMIN), getLeave);
leavesRouter.post('/', authorizeRoles(...STAFF_AND_ADMIN), createLeave);
leavesRouter.put('/:id', authorizeRoles(...PAYROLL_ADMIN_ROLES), updateLeaveStatus);
leavesRouter.patch('/:id/status', authorizeRoles(...PAYROLL_ADMIN_ROLES), updateLeaveStatus);
leavesRouter.delete('/:id', authorizeRoles(...PAYROLL_ADMIN_ROLES), deleteLeave);

export const overtimeRouter = Router();
overtimeRouter.use(authenticate);
overtimeRouter.get('/', authorizeRoles(...STAFF_AND_ADMIN), listOvertime);
overtimeRouter.get('/:id', authorizeRoles(...STAFF_AND_ADMIN), getOvertime);
overtimeRouter.post('/', authorizeRoles(...STAFF_AND_ADMIN), createOvertime);
overtimeRouter.put('/:id', authorizeRoles(...PAYROLL_ADMIN_ROLES), updateOvertimeStatus);
overtimeRouter.patch('/:id/status', authorizeRoles(...PAYROLL_ADMIN_ROLES), updateOvertimeStatus);
overtimeRouter.delete('/:id', authorizeRoles(...PAYROLL_ADMIN_ROLES), deleteOvertime);

export const runsRouter = Router();
runsRouter.use(authenticate);
runsRouter.get('/', authorizeRoles(...PAYROLL_ADMIN_ROLES), listPayrollRuns);
runsRouter.get('/:id', authorizeRoles(...PAYROLL_ADMIN_ROLES), getPayrollRun);
runsRouter.post('/', authorizeRoles(...PAYROLL_ADMIN_ROLES), createPayrollRun);
runsRouter.post('/generate', authorizeRoles(...PAYROLL_ADMIN_ROLES), generatePayrollRuns);
runsRouter.patch('/:id/approve', authorizeRoles(...PAYROLL_ADMIN_ROLES), approvePayrollRun);
runsRouter.patch('/:id/reject', authorizeRoles(...PAYROLL_ADMIN_ROLES), rejectPayrollRun);
runsRouter.patch('/:id/pay', authorizeRoles(...PAYROLL_ADMIN_ROLES), markPaidPayrollRun);
runsRouter.post('/:id/receipt', authorizeRoles(...PAYROLL_ADMIN_ROLES), uploadPayrollRunReceipt);

const payrollRouter = Router();
payrollRouter.use('/shifts', shiftsRouter);
payrollRouter.use('/leaves', leavesRouter);
payrollRouter.use('/overtime', overtimeRouter);
payrollRouter.use('/runs', runsRouter);

export default payrollRouter;
