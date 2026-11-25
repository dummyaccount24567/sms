import type { SessionUser, UserRole } from '../types/api';

/**
 * Exact canonical permission map mirroring backend `src/access/permissions.ts`.
 * Used strictly for UI navigation and control visibility — the backend enforces all authorization.
 */
export const ROLE_PERMISSIONS_MAP: Readonly<Record<string, readonly UserRole[]>> = {
  'session.read': ['ADMIN', 'HR', 'FINANCE_MANAGER', 'PROJECT_MANAGER', 'INVENTORY_MANAGER', 'EMPLOYEE'],
  'attendance.configure': ['HR'],
  'attendance.read': ['ADMIN', 'HR', 'PROJECT_MANAGER'],
  'transport.manage': ['HR'],
  'project.assign': ['ADMIN', 'HR'],
  'project.read': ['ADMIN', 'HR', 'FINANCE_MANAGER', 'PROJECT_MANAGER', 'INVENTORY_MANAGER', 'EMPLOYEE'],
  'project.manage': ['ADMIN', 'HR', 'PROJECT_MANAGER'],
  'finance.manage': ['ADMIN', 'FINANCE_MANAGER'],
  'payroll.read': ['ADMIN', 'HR', 'FINANCE_MANAGER'],
  'payroll.self': ['EMPLOYEE'],
  'payroll.finalize': ['FINANCE_MANAGER'],
  'payroll.preview': ['HR', 'FINANCE_MANAGER'],
  'payroll.review': ['HR'],
  'invoice.read': ['ADMIN', 'FINANCE_MANAGER'],
  'invoice.issue': ['FINANCE_MANAGER'],
  'company.read': ['ADMIN', 'HR', 'FINANCE_MANAGER'],
  'company.manage': ['ADMIN', 'HR'],
  'employee.read': ['ADMIN', 'HR', 'FINANCE_MANAGER'],
  'employee.manage': ['ADMIN', 'HR'],
  'users.manage': ['ADMIN'],
  'timesheet.read': ['ADMIN', 'HR', 'FINANCE_MANAGER'],
  'timesheet.manage': ['ADMIN', 'HR'],
  'site.read': ['ADMIN', 'HR'],
  'attendance.assignments.read': ['ADMIN', 'HR'],
  'attendance.self': ['EMPLOYEE'],
  'leave.self': ['EMPLOYEE'],
  'leave.review': ['ADMIN', 'HR'],
  'document.manage': ['ADMIN', 'HR'],
  'medicalProof.read': ['ADMIN', 'HR', 'EMPLOYEE'],
  'inventory.read': ['ADMIN', 'HR', 'FINANCE_MANAGER', 'INVENTORY_MANAGER'],
  'inventory.manage': ['ADMIN', 'INVENTORY_MANAGER'],
  'asset.investigate': ['HR', 'INVENTORY_MANAGER'],
  'asset.valuation.configure': ['ADMIN', 'HR', 'FINANCE_MANAGER'],
  'asset.deduction.read': ['ADMIN', 'HR', 'FINANCE_MANAGER'],
  'asset.deduction.approve': ['FINANCE_MANAGER'],
};

export const ALL_ROLES: readonly UserRole[] = [
  'ADMIN',
  'HR',
  'FINANCE_MANAGER',
  'PROJECT_MANAGER',
  'INVENTORY_MANAGER',
  'EMPLOYEE',
];

export const ROLE_LABELS: Record<UserRole, string> = {
  ADMIN: 'Company Admin',
  HR: 'HR Manager',
  FINANCE_MANAGER: 'Finance Manager',
  PROJECT_MANAGER: 'Project Manager',
  INVENTORY_MANAGER: 'Inventory Manager',
  EMPLOYEE: 'Employee',
};

export interface PermissionGroup {
  module: string;
  permissions: Array<{ key: string; label: string; action: string }>;
}

export const PERMISSION_GROUPS: readonly PermissionGroup[] = [
  {
    module: 'Projects & Scheduling',
    permissions: [
      { key: 'project.read', label: 'View projects & tasks', action: 'Read' },
      { key: 'project.manage', label: 'Manage projects, Gantt & templates', action: 'Manage' },
      { key: 'project.assign', label: 'Assign project & site managers', action: 'Assign' },
    ],
  },
  {
    module: 'HR & Workforce',
    permissions: [
      { key: 'company.read', label: 'View client companies', action: 'Read' },
      { key: 'company.manage', label: 'Create & edit client companies', action: 'Manage' },
      { key: 'employee.read', label: 'View employees', action: 'Read' },
      { key: 'employee.manage', label: 'Create & edit employees', action: 'Manage' },
      { key: 'document.manage', label: 'Manage employee documents', action: 'Manage' },
      { key: 'leave.review', label: 'Review & approve leave requests', action: 'Approve' },
      { key: 'leave.self', label: 'Submit own leave requests', action: 'Self' },
      { key: 'medicalProof.read', label: 'Download medical certificates', action: 'Read' },
      { key: 'transport.manage', label: 'Manage transport schedules', action: 'Manage' },
    ],
  },
  {
    module: 'Attendance & Shifts',
    permissions: [
      { key: 'site.read', label: 'View sites & shifts', action: 'Read' },
      { key: 'attendance.configure', label: 'Configure sites, shifts & assignments', action: 'Configure' },
      { key: 'attendance.assignments.read', label: 'View site & shift assignments', action: 'Read' },
      { key: 'attendance.read', label: 'View attendance reports', action: 'Read' },
      { key: 'attendance.self', label: 'Own check-in, check-out & shifts', action: 'Self' },
    ],
  },
  {
    module: 'Inventory & Assets',
    permissions: [
      { key: 'inventory.read', label: 'View assets & custody history', action: 'Read' },
      { key: 'inventory.manage', label: 'Create assets, assign, return & recover', action: 'Manage' },
      { key: 'asset.investigate', label: 'Conduct negligence investigations', action: 'Investigate' },
      { key: 'asset.valuation.configure', label: 'Configure asset valuation & depreciation', action: 'Configure' },
      { key: 'asset.deduction.read', label: 'View asset deductions & reversals', action: 'Read' },
      { key: 'asset.deduction.approve', label: 'Approve asset deductions & reversals', action: 'Approve' },
    ],
  },
  {
    module: 'Finance & Payroll',
    permissions: [
      { key: 'timesheet.read', label: 'View timesheets', action: 'Read' },
      { key: 'timesheet.manage', label: 'Create & import timesheets', action: 'Manage' },
      { key: 'payroll.read', label: 'View payroll runs & sheets', action: 'Read' },
      { key: 'payroll.preview', label: 'Preview payroll calculations', action: 'Preview' },
      { key: 'payroll.review', label: 'HR review & approve draft payroll', action: 'Review' },
      { key: 'payroll.finalize', label: 'Finalize payroll, holds & adjustments', action: 'Finalize' },
      { key: 'payroll.self', label: 'View own payslips', action: 'Self' },
      { key: 'finance.manage', label: 'Finance oversight', action: 'Manage' },
      { key: 'invoice.read', label: 'View invoices, VAT & corporate tax', action: 'Read' },
      { key: 'invoice.issue', label: 'Issue invoices, credit notes & tax reports', action: 'Issue' },
    ],
  },
  {
    module: 'Administration',
    permissions: [
      { key: 'users.manage', label: 'Manage users & custom roles', action: 'Manage' },
      { key: 'session.read', label: 'Access authenticated session', action: 'Read' },
    ],
  },
];

export function basePermissionsForRole(role: UserRole): string[] {
  return Object.keys(ROLE_PERMISSIONS_MAP).filter((perm) =>
    ROLE_PERMISSIONS_MAP[perm].includes(role),
  );
}

/**
 * Mirrors backend `AccessGuard` logic:
 * - A user's effective permissions are bounded by their base role.
 * - If a customRole permission list is present on the session, effective permissions
 *   are the intersection of customRole permissions and the base role's permissions,
 *   always preserving `session.read`.
 */
export function resolveEffectivePermissions(user: SessionUser | null): Set<string> {
  if (!user) return new Set();
  const base = new Set(basePermissionsForRole(user.role));
  if (!user.permissions || user.permissions.length === 0) {
    return base;
  }
  const effective = new Set<string>(['session.read']);
  for (const perm of user.permissions) {
    if (base.has(perm)) {
      effective.add(perm);
    }
  }
  return effective;
}

export function hasEffectivePermission(
  effectivePermissions: Set<string>,
  required: string | string[],
  mode: 'any' | 'all' = 'any',
): boolean {
  const list = Array.isArray(required) ? required : [required];
  if (list.length === 0) return true;
  if (mode === 'all') {
    return list.every((perm) => effectivePermissions.has(perm));
  }
  return list.some((perm) => effectivePermissions.has(perm));
}

export function clampCustomRolePermissions(baseRole: UserRole, selected: string[]): string[] {
  const allowed = new Set(basePermissionsForRole(baseRole));
  return Array.from(new Set(selected.filter((p) => allowed.has(p))));
}
