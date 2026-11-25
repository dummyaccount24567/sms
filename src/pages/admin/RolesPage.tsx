import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Shield } from 'lucide-react';
import { toast } from 'sonner';
import { extractApiError } from '../../api/client';
import { usersApi } from '../../api/services';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Dialog,
  EmptyState,
  ErrorState,
  FieldError,
  Input,
  KpiCard,
  Label,
  PageHeader,
  Select,
  StatusBadge,
  TableSkeleton,
} from '../../components/ui/primitives';
import type { CustomRole, PermissionCatalogResponse, UserRole } from '../../types/api';
import {
  ALL_ROLES,
  PERMISSION_GROUPS,
  ROLE_LABELS,
  basePermissionsForRole,
  clampCustomRolePermissions,
} from '../../utils/permissions';

export function RolesPage() {
  const [customRoles, setCustomRoles] = useState<CustomRole[]>([]);
  const [catalog, setCatalog] = useState<PermissionCatalogResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Create custom role dialog
  const [createOpen, setCreateOpen] = useState(false);
  const [roleName, setRoleName] = useState('');
  const [baseRole, setBaseRole] = useState<UserRole>('PROJECT_MANAGER');
  const [selectedPermissions, setSelectedPermissions] = useState<string[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [roles, permCatalog] = await Promise.all([
        usersApi.listCustomRoles(),
        usersApi.permissionCatalog().catch(() => null),
      ]);
      setCustomRoles(roles);
      setCatalog(permCatalog);
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const allowedForBaseRole = useMemo(() => {
    const backendList = catalog?.byRole?.[baseRole] ?? catalog?.roles?.[baseRole];
    if (Array.isArray(backendList) && backendList.length > 0) {
      return new Set(backendList);
    }
    return new Set(basePermissionsForRole(baseRole));
  }, [catalog, baseRole]);

  const openCreateDialog = () => {
    const initialRole: UserRole = 'PROJECT_MANAGER';
    setRoleName('');
    setBaseRole(initialRole);
    setSelectedPermissions(basePermissionsForRole(initialRole));
    setFormError(null);
    setCreateOpen(true);
  };

  const handleBaseRoleChange = (nextRole: UserRole) => {
    setBaseRole(nextRole);
    const nextAllowed = catalog?.byRole?.[nextRole] ?? catalog?.roles?.[nextRole] ?? basePermissionsForRole(nextRole);
    setSelectedPermissions(Array.from(new Set(nextAllowed)));
  };

  const togglePermission = (permKey: string) => {
    if (!allowedForBaseRole.has(permKey)) return;
    setSelectedPermissions((prev) =>
      prev.includes(permKey) ? prev.filter((p) => p !== permKey) : [...prev, permKey],
    );
  };

  const toggleModule = (modulePermKeys: string[]) => {
    const eligible = modulePermKeys.filter((k) => allowedForBaseRole.has(k));
    if (eligible.length === 0) return;
    const allSelected = eligible.every((k) => selectedPermissions.includes(k));
    if (allSelected) {
      setSelectedPermissions((prev) => prev.filter((p) => !eligible.includes(p)));
    } else {
      setSelectedPermissions((prev) => Array.from(new Set([...prev, ...eligible])));
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = roleName.trim();
    if (!trimmed) {
      setFormError('Role name is required.');
      return;
    }
    const clamped = clampCustomRolePermissions(baseRole, selectedPermissions);
    if (clamped.length === 0) {
      setFormError('Select at least one permission within the selected base role.');
      return;
    }
    setFormError(null);
    setSaving(true);
    try {
      await usersApi.createCustomRole({
        name: trimmed,
        baseRole,
        permissions: clamped,
      });
      toast.success(`Custom role "${trimmed}" created.`);
      setCreateOpen(false);
      await loadData();
    } catch (err) {
      setFormError(extractApiError(err).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Roles & Permissions"
        description="Inspect built-in role boundaries and create custom roles whose permissions remain strictly within their selected base role."
        actions={
          <Button variant="primary" onClick={openCreateDialog}>
            <Plus className="h-3.5 w-3.5" />
            Create Custom Role
          </Button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <KpiCard label="Built-in Base Roles" value={ALL_ROLES.length} />
        <KpiCard label="Custom Tenant Roles" value={customRoles.length} tone="accent" loading={loading} />
        <KpiCard
          label="Permission Modules"
          value={PERMISSION_GROUPS.length}
          subtext="Enforced server-side via AccessGuard"
        />
      </div>

      {/* Custom Roles List */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Custom Roles</CardTitle>
            <CardDescription>
              Assign custom roles to users on the Administration → Users page.
            </CardDescription>
          </div>
        </CardHeader>

        {loading ? (
          <TableSkeleton rows={4} cols={4} />
        ) : error ? (
          <CardContent>
            <ErrorState message={error} onRetry={loadData} />
          </CardContent>
        ) : customRoles.length === 0 ? (
          <EmptyState
            title="No custom roles defined"
            description="Create a custom role to grant a restricted subset of any base role's permissions."
            action={<Button onClick={openCreateDialog}>Create First Custom Role</Button>}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 px-4">Role Name</th>
                  <th className="py-2.5 px-4">Base Role Boundary</th>
                  <th className="py-2.5 px-4">Granted Permissions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[12.5px]">
                {customRoles.map((role) => (
                  <tr key={role.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-semibold text-slate-900">
                      <span className="inline-flex items-center gap-1.5">
                        <Shield className="h-3.5 w-3.5 text-[#EA580C]" />
                        {role.name}
                      </span>
                    </td>
                    <td className="py-2.5 px-4">
                      <StatusBadge status="INFO" label={ROLE_LABELS[role.baseRole] ?? role.baseRole} />
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="flex flex-wrap gap-1">
                        {role.permissions.map((p) => (
                          <span
                            key={p}
                            className="inline-block rounded bg-slate-100 border border-slate-200 px-1.5 py-0.5 font-mono text-[10.5px] text-slate-700"
                          >
                            {p}
                          </span>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Built-in Base Role Reference Matrix */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Standard Base Roles & Permission Ceiling</CardTitle>
            <CardDescription>
              Custom roles can narrow permissions within a base role but never exceed its ceiling.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {ALL_ROLES.map((r) => {
              const perms = catalog?.byRole?.[r] ?? catalog?.roles?.[r] ?? basePermissionsForRole(r);
              return (
                <div key={r} className="rounded-md border border-slate-200 p-3.5">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-[13px] font-semibold text-slate-900">{ROLE_LABELS[r]}</span>
                    <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                      {perms.length} perms
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {perms.map((p) => (
                      <span
                        key={p}
                        className="rounded bg-slate-50 border border-slate-200 px-1.5 py-0.5 font-mono text-[10px] text-slate-600"
                      >
                        {p}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Create Custom Role Dialog */}
      <Dialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Custom Role"
        description="Select a base role, then pick module permissions allowed within that base role."
        size="xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setCreateOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="create-role-form" loading={saving}>
              Create Role
            </Button>
          </>
        }
      >
        <form id="create-role-form" onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="role-name" required>
                Custom Role Name
              </Label>
              <Input
                id="role-name"
                value={roleName}
                onChange={(e) => setRoleName(e.target.value)}
                placeholder="e.g. Senior Site Coordinator"
                required
              />
            </div>
            <div>
              <Label htmlFor="role-base" required>
                Base Role Boundary
              </Label>
              <Select
                id="role-base"
                value={baseRole}
                onChange={(e) => handleBaseRoleChange(e.target.value as UserRole)}
              >
                {ALL_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between text-[12px]">
              <span className="font-semibold text-slate-800">
                Permissions by Module ({selectedPermissions.filter((p) => allowedForBaseRole.has(p)).length}{' '}
                selected)
              </span>
              <span className="text-slate-500">
                Disabled checkboxes are outside {ROLE_LABELS[baseRole]} scope
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {PERMISSION_GROUPS.map((group) => {
                const eligibleKeys = group.permissions
                  .map((p) => p.key)
                  .filter((k) => allowedForBaseRole.has(k));
                const allChecked =
                  eligibleKeys.length > 0 && eligibleKeys.every((k) => selectedPermissions.includes(k));

                return (
                  <div
                    key={group.module}
                    className="rounded-md border border-slate-200 bg-slate-50/40 p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between border-b border-slate-200 pb-1.5">
                      <span className="text-[12px] font-semibold text-slate-900">{group.module}</span>
                      {eligibleKeys.length > 0 && (
                        <button
                          type="button"
                          onClick={() => toggleModule(group.permissions.map((p) => p.key))}
                          className="text-[11px] font-medium text-[#0C1B33] hover:text-[#EA580C] cursor-pointer"
                        >
                          {allChecked ? 'Clear module' : 'Select all allowed'}
                        </button>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      {group.permissions.map((perm) => {
                        const allowed = allowedForBaseRole.has(perm.key);
                        const checked = allowed && selectedPermissions.includes(perm.key);
                        return (
                          <label
                            key={perm.key}
                            className={`flex items-start gap-2 text-[12px] ${
                              allowed ? 'cursor-pointer text-slate-800' : 'opacity-45 cursor-not-allowed text-slate-500'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={!allowed}
                              onChange={() => togglePermission(perm.key)}
                              className="mt-0.5 rounded border-slate-300 text-[#0C1B33] focus:ring-[#0C1B33]"
                            />
                            <div className="min-w-0 leading-tight">
                              <div className="font-medium">{perm.label}</div>
                              <div className="text-[10.5px] font-mono text-slate-500">
                                {perm.key} · {perm.action}
                              </div>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <FieldError message={formError} />
        </form>
      </Dialog>
    </div>
  );
}
