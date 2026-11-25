import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { KeyRound, Pencil, ShieldCheck, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { extractApiError } from '../../api/client';
import { employeesApi, usersApi } from '../../api/services';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  Dialog,
  EmptyState,
  ErrorState,
  FieldError,
  Input,
  KpiCard,
  Label,
  PageHeader,
  Pagination,
  Select,
  StatusBadge,
  TableSkeleton,
} from '../../components/ui/primitives';
import type { CustomRole, Employee, TenantUser, UserRole } from '../../types/api';
import { ALL_ROLES, ROLE_LABELS } from '../../utils/permissions';

const PAGE_SIZE = 12;

export function UsersPage() {
  const [users, setUsers] = useState<TenantUser[]>([]);
  const [customRoles, setCustomRoles] = useState<CustomRole[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | UserRole>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  const [page, setPage] = useState(1);

  // Create user dialog
  const [createOpen, setCreateOpen] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('EMPLOYEE');
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  // Edit user dialog
  const [editUser, setEditUser] = useState<TenantUser | null>(null);
  const [editRole, setEditRole] = useState<UserRole>('EMPLOYEE');
  const [editActive, setEditActive] = useState(true);
  const [editCustomRoleId, setEditCustomRoleId] = useState('');
  const [editEmployeeId, setEditEmployeeId] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  // Reset password confirm
  const [resetTarget, setResetTarget] = useState<TenantUser | null>(null);
  const [resetting, setResetting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [uList, rolesList, empList] = await Promise.all([
        usersApi.list(),
        usersApi.listCustomRoles().catch(() => [] as CustomRole[]),
        employeesApi.list().catch(() => [] as Employee[]),
      ]);
      setUsers(uList);
      setCustomRoles(rolesList);
      setEmployees(empList);
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
      if (statusFilter === 'ACTIVE' && !u.active) return false;
      if (statusFilter === 'INACTIVE' && u.active) return false;
      if (!q) return true;
      return (
        u.email.toLowerCase().includes(q) ||
        (u.name ?? '').toLowerCase().includes(q) ||
        (u.customRole?.name ?? '').toLowerCase().includes(q)
      );
    });
  }, [users, search, roleFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = useMemo(
    () => filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [filtered, page],
  );

  useEffect(() => {
    setPage(1);
  }, [search, roleFilter, statusFilter]);

  const matchingCustomRolesForEdit = useMemo(
    () => customRoles.filter((r) => r.baseRole === editRole),
    [customRoles, editRole],
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const email = newEmail.trim();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setCreateError('Enter a valid email address.');
      return;
    }
    setCreateError(null);
    setCreating(true);
    try {
      await usersApi.create({ email, role: newRole });
      toast.success(
        `User ${email} created. An invitation / set-password link can now be used by the user to activate their account.`,
      );
      setCreateOpen(false);
      setNewEmail('');
      setNewRole('EMPLOYEE');
      await loadData();
    } catch (err) {
      setCreateError(extractApiError(err).message);
    } finally {
      setCreating(false);
    }
  };

  const openEdit = (user: TenantUser) => {
    setEditUser(user);
    setEditRole(user.role);
    setEditActive(user.active);
    setEditCustomRoleId(user.customRoleId ?? user.customRole?.id ?? '');
    setEditEmployeeId(user.employeeId ?? user.employee?.id ?? '');
    setEditError(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editUser) return;
    setEditError(null);
    setSavingEdit(true);
    try {
      if (editRole !== editUser.role || editActive !== editUser.active) {
        await usersApi.update(editUser.id, { role: editRole, active: editActive });
      }
      const prevCustom = editUser.customRoleId ?? editUser.customRole?.id ?? '';
      const validCustom = matchingCustomRolesForEdit.some((r) => r.id === editCustomRoleId)
        ? editCustomRoleId
        : '';
      if (validCustom !== prevCustom) {
        await usersApi.assignCustomRole(editUser.id, validCustom || null);
      }
      const prevEmp = editUser.employeeId ?? editUser.employee?.id ?? '';
      if (editEmployeeId && editEmployeeId !== prevEmp) {
        await usersApi.linkEmployee(editUser.id, editEmployeeId);
      }
      toast.success(`Updated account settings for ${editUser.email}.`);
      setEditUser(null);
      await loadData();
    } catch (err) {
      setEditError(extractApiError(err).message);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleSendReset = async () => {
    if (!resetTarget) return;
    setResetting(true);
    try {
      const res = await usersApi.sendReset(resetTarget.id);
      toast.success(res.message || `Password reset link sent to ${resetTarget.email}.`);
      setResetTarget(null);
    } catch (err) {
      toast.error(extractApiError(err).message);
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="User Management"
        description="Manage tenant user accounts, base roles, custom roles, linked employee records, and password reset invitations."
        actions={
          <Button
            variant="primary"
            onClick={() => {
              setCreateError(null);
              setCreateOpen(true);
            }}
          >
            <UserPlus className="h-3.5 w-3.5" />
            Invite User
          </Button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <KpiCard label="Total Users" value={users.length} loading={loading} />
        <KpiCard
          label="Active Users"
          value={users.filter((u) => u.active).length}
          tone="success"
          loading={loading}
        />
        <KpiCard
          label="Users with Custom Roles"
          value={users.filter((u) => Boolean(u.customRoleId || u.customRole)).length}
          loading={loading}
        />
      </div>

      <Card>
        <CardHeader className="flex-wrap gap-2">
          <CardTitle>Tenant Users</CardTitle>
          <div className="flex items-center gap-2 flex-wrap">
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search email or role..."
              aria-label="Search users"
              className="w-56"
            />
            <Select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as 'ALL' | UserRole)}
              aria-label="Filter by role"
              className="w-44"
            >
              <option value="ALL">All Base Roles</option>
              {ALL_ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </Select>
            <Select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'ACTIVE' | 'INACTIVE')}
              aria-label="Filter by status"
              className="w-32"
            >
              <option value="ALL">All Status</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </Select>
          </div>
        </CardHeader>

        {loading ? (
          <TableSkeleton rows={6} cols={6} />
        ) : error ? (
          <CardContent>
            <ErrorState message={error} onRetry={loadData} />
          </CardContent>
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No users found"
            description="Adjust your search filters or invite a new tenant user."
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 px-4">Email</th>
                    <th className="py-2.5 px-4">Base Role</th>
                    <th className="py-2.5 px-4">Custom Role</th>
                    <th className="py-2.5 px-4">Linked Employee</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-[12.5px]">
                  {paginated.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-2.5 px-4 font-medium text-slate-900">{u.email}</td>
                      <td className="py-2.5 px-4 text-slate-700">{ROLE_LABELS[u.role] ?? u.role}</td>
                      <td className="py-2.5 px-4 text-slate-700">
                        {u.customRole?.name ? (
                          <span className="inline-flex items-center gap-1 text-[12px] text-[#0C1B33] font-medium">
                            <ShieldCheck className="h-3.5 w-3.5 text-[#EA580C]" />
                            {u.customRole.name}
                          </span>
                        ) : (
                          <span className="text-slate-400">Default base permissions</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600">
                        {u.employee
                          ? `${u.employee.code} — ${u.employee.name}`
                          : u.employeeId
                            ? employees.find((e) => e.id === u.employeeId)?.name ?? u.employeeId
                            : '—'}
                      </td>
                      <td className="py-2.5 px-4">
                        <StatusBadge status={u.active ? 'ACTIVE' : 'INACTIVE'} />
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Button variant="outline" size="xs" onClick={() => openEdit(u)}>
                            <Pencil className="h-3.5 w-3.5" />
                            Edit
                          </Button>
                          <Button variant="ghost" size="xs" onClick={() => setResetTarget(u)}>
                            <KeyRound className="h-3.5 w-3.5" />
                            Reset Password
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              page={page}
              totalPages={totalPages}
              totalItems={filtered.length}
              pageSize={PAGE_SIZE}
              onPageChange={setPage}
            />
          </>
        )}
      </Card>

      {/* Invite / Create User Dialog */}
      <Dialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Tenant User"
        description="Users are created with an email address and set their password via an emailed invitation/reset link. No password is stored or displayed in user lists."
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setCreateOpen(false)} disabled={creating}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="create-user-form" loading={creating}>
              Create & Send Invite
            </Button>
          </>
        }
      >
        <form id="create-user-form" onSubmit={handleCreate} className="space-y-3.5">
          <div>
            <Label htmlFor="user-email" required>
              Email Address
            </Label>
            <Input
              id="user-email"
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="name@company.ae"
              required
            />
          </div>
          <div>
            <Label htmlFor="user-role" required>
              Base Role
            </Label>
            <Select
              id="user-role"
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as UserRole)}
            >
              {ALL_ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </Select>
          </div>
          <FieldError message={createError} />
        </form>
      </Dialog>

      {/* Edit User Dialog */}
      <Dialog
        open={Boolean(editUser)}
        onClose={() => setEditUser(null)}
        title={editUser ? `Edit User — ${editUser.email}` : 'Edit User'}
        description="Update base role, activation state, custom role assignment, or linked employee record."
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={() => setEditUser(null)} disabled={savingEdit}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="edit-user-form" loading={savingEdit}>
              Save Changes
            </Button>
          </>
        }
      >
        <form id="edit-user-form" onSubmit={handleSaveEdit} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="edit-role" required>
                Base Role
              </Label>
              <Select
                id="edit-role"
                value={editRole}
                onChange={(e) => {
                  const nextRole = e.target.value as UserRole;
                  setEditRole(nextRole);
                  setEditCustomRoleId('');
                }}
              >
                {ALL_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="edit-status" required>
                Account Status
              </Label>
              <Select
                id="edit-status"
                value={editActive ? 'ACTIVE' : 'INACTIVE'}
                onChange={(e) => setEditActive(e.target.value === 'ACTIVE')}
              >
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Deactivated</option>
              </Select>
            </div>
          </div>

          <div>
            <Label htmlFor="edit-custom-role">Custom Role (Optional — bounded to Base Role)</Label>
            <Select
              id="edit-custom-role"
              value={editCustomRoleId}
              onChange={(e) => setEditCustomRoleId(e.target.value)}
            >
              <option value="">None (use full base role permissions)</option>
              {matchingCustomRolesForEdit.map((cr) => (
                <option key={cr.id} value={cr.id}>
                  {cr.name} ({cr.permissions.length} permissions)
                </option>
              ))}
            </Select>
          </div>

          <div>
            <Label htmlFor="edit-employee">Linked Employee Profile</Label>
            <Select
              id="edit-employee"
              value={editEmployeeId}
              onChange={(e) => setEditEmployeeId(e.target.value)}
            >
              <option value="">Not linked</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.code} — {emp.name}
                </option>
              ))}
            </Select>
          </div>

          <FieldError message={editError} />
        </form>
      </Dialog>

      {/* Send Reset Password Confirmation */}
      <ConfirmDialog
        open={Boolean(resetTarget)}
        onClose={() => setResetTarget(null)}
        onConfirm={() => void handleSendReset()}
        title="Send Password Reset Link"
        description={
          resetTarget
            ? `Send a password reset link to ${resetTarget.email}? The user will set a new password through the emailed link.`
            : ''
        }
        confirmLabel="Send Reset Link"
        loading={resetting}
      />
    </div>
  );
}
