import test from 'node:test';
import assert from 'node:assert/strict';
import {
  basePermissionsForRole,
  clampCustomRolePermissions,
  hasEffectivePermission,
  resolveEffectivePermissions,
} from './permissions';

test('Project Manager permissions exclude admin, payroll, and HR attendance configuration', () => {
  const pmPerms = resolveEffectivePermissions({
    id: 'u-pm',
    tenantId: 't-1',
    role: 'PROJECT_MANAGER',
  });
  assert.equal(pmPerms.has('project.read'), true);
  assert.equal(pmPerms.has('project.manage'), true);
  assert.equal(pmPerms.has('attendance.read'), true);
  assert.equal(pmPerms.has('users.manage'), false);
  assert.equal(pmPerms.has('payroll.read'), false);
  assert.equal(pmPerms.has('attendance.configure'), false);
});

test('Custom role narrows permissions within base role and never escalates beyond base role', () => {
  const customFinance = resolveEffectivePermissions({
    id: 'u-fin',
    tenantId: 't-1',
    role: 'FINANCE_MANAGER',
    customRoleName: 'Invoice Viewer Only',
    permissions: ['invoice.read', 'users.manage', 'payroll.review'],
  });
  assert.equal(customFinance.has('invoice.read'), true);
  assert.equal(customFinance.has('session.read'), true);
  // Escalation attempts outside FINANCE_MANAGER base role are rejected
  assert.equal(customFinance.has('users.manage'), false);
  assert.equal(customFinance.has('payroll.review'), false);
  // Non-granted FINANCE_MANAGER permissions are narrowed out
  assert.equal(customFinance.has('payroll.finalize'), false);
});

test('clampCustomRolePermissions removes any permission outside base role', () => {
  const clamped = clampCustomRolePermissions('INVENTORY_MANAGER', [
    'inventory.read',
    'inventory.manage',
    'payroll.finalize',
    'users.manage',
  ]);
  assert.deepEqual(clamped, ['inventory.read', 'inventory.manage']);
});

test('hasEffectivePermission handles any and all modes correctly', () => {
  const hrPerms = new Set(basePermissionsForRole('HR'));
  assert.equal(hasEffectivePermission(hrPerms, ['payroll.review', 'payroll.finalize'], 'any'), true);
  assert.equal(hasEffectivePermission(hrPerms, ['payroll.review', 'payroll.finalize'], 'all'), false);
  assert.equal(hasEffectivePermission(hrPerms, ['employee.read', 'employee.manage'], 'all'), true);
});
