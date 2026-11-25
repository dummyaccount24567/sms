import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Plus } from 'lucide-react';
import { extractApiError } from '../../api/client';
import { attendanceApi, employeesApi, sitesApi } from '../../api/services';
import {
  Button,
  Card,
  ConfirmDialog,
  Dialog,
  EmptyState,
  ErrorState,
  FieldError,
  Label,
  PageHeader,
  Select,
  StatusBadge,
  TableSkeleton,
} from '../../components/ui/primitives';
import { useAuth } from '../../context/AuthContext';
import type { Employee, Site, SiteAssignment } from '../../types/api';
import { formatDisplayDate } from '../../utils/format';

export function SiteAssignmentsPage() {
  const { can } = useAuth();
  const canConfigure = can('attendance.configure');

  const [assignments, setAssignments] = useState<SiteAssignment[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [open, setOpen] = useState(false);
  const [employeeId, setEmployeeId] = useState('');
  const [siteId, setSiteId] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [endTarget, setEndTarget] = useState<SiteAssignment | null>(null);
  const [ending, setEnding] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [aList, empList, siteList] = await Promise.all([
        attendanceApi.listSiteAssignments(),
        employeesApi.list().catch(() => []),
        sitesApi.list().catch(() => []),
      ]);
      setAssignments(aList);
      setEmployees(empList);
      setSites(siteList);
    } catch (err) {
      setError(extractApiError(err, 'Unable to load site assignments.').message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!employeeId || !siteId) {
      setFormError('Select both an employee and a site.');
      return;
    }
    setSaving(true);
    try {
      await attendanceApi.assignSite(employeeId, siteId);
      toast.success('Employee assigned to site.');
      setOpen(false);
      setEmployeeId('');
      setSiteId('');
      await load();
    } catch (err) {
      setFormError(extractApiError(err, 'Failed to assign employee to site.').message);
    } finally {
      setSaving(false);
    }
  };

  const handleEnd = async () => {
    if (!endTarget) return;
    setEnding(true);
    try {
      await attendanceApi.endSiteAssignment(endTarget.id);
      toast.success('Site assignment ended.');
      setEndTarget(null);
      await load();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to end site assignment.').message);
    } finally {
      setEnding(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Employee-to-Site Assignments"
        description="Assign construction personnel to active project sites for attendance tracking."
        actions={
          canConfigure && (
            <Button variant="primary" onClick={() => setOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Assign to Site
            </Button>
          )
        }
      />

      {error && <ErrorState message={error} onRetry={load} />}

      <Card>
        {loading ? (
          <TableSkeleton rows={5} cols={5} />
        ) : assignments.length === 0 ? (
          <EmptyState
            title="No site assignments"
            description="Assign active employees to configured sites to enable geofence or manual check-ins."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[12.5px]">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11.5px] font-semibold text-slate-600">
                  <th className="py-2.5 px-3.5">Employee</th>
                  <th className="py-2.5 px-3.5">Site</th>
                  <th className="py-2.5 px-3.5">Assigned Date</th>
                  <th className="py-2.5 px-3.5">Status</th>
                  {canConfigure && <th className="py-2.5 px-3.5 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {assignments.map((a) => {
                  const emp = a.employee || employees.find((e) => e.id === a.employeeId);
                  const site = a.site || sites.find((s) => s.id === a.siteId);
                  const isEnded = Boolean(a.endedAt) || a.active === false;
                  return (
                    <tr key={a.id} className="hover:bg-slate-50/80">
                      <td className="py-2.5 px-3.5 font-medium text-slate-900">
                        {emp ? `${emp.name} (${emp.code})` : a.employeeId}
                      </td>
                      <td className="py-2.5 px-3.5">
                        <div className="font-medium text-slate-800">{site?.name || a.siteId}</div>
                        {site && (
                          <div className="text-[11px] text-slate-500">Mode: {site.attendanceMode}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-3.5 tabular-nums text-slate-600">
                        {formatDisplayDate(a.startsOn || a.assignedAt)}
                      </td>
                      <td className="py-2.5 px-3.5">
                        <StatusBadge status={isEnded ? 'INACTIVE' : 'ACTIVE'} label={isEnded ? 'Ended' : 'Active'} />
                      </td>
                      {canConfigure && (
                        <td className="py-2.5 px-3.5 text-right">
                          {!isEnded && (
                            <Button variant="outline" size="xs" onClick={() => setEndTarget(a)}>
                              End Assignment
                            </Button>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Assign Employee to Site"
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="site-assign-form" loading={saving}>
              Assign
            </Button>
          </>
        }
      >
        <form id="site-assign-form" onSubmit={handleAssign} className="space-y-3">
          {formError && <FieldError message={formError} />}
          <div>
            <Label htmlFor="site-a-emp" required>
              Active Employee
            </Label>
            <Select id="site-a-emp" value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
              <option value="">Select employee...</option>
              {employees
                .filter((e) => e.status === 'active')
                .map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name} ({e.code})
                  </option>
                ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="site-a-site" required>
              Site
            </Label>
            <Select id="site-a-site" value={siteId} onChange={(e) => setSiteId(e.target.value)}>
              <option value="">Select site...</option>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.attendanceMode})
                </option>
              ))}
            </Select>
          </div>
        </form>
      </Dialog>

      <ConfirmDialog
        open={Boolean(endTarget)}
        onClose={() => setEndTarget(null)}
        onConfirm={handleEnd}
        title="End Site Assignment"
        description="End this employee's active assignment to the site?"
        confirmLabel="End Assignment"
        loading={ending}
      />
    </div>
  );
}
