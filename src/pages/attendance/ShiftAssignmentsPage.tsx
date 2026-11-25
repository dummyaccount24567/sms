import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Plus } from 'lucide-react';
import { extractApiError } from '../../api/client';
import { employeesApi, shiftsApi } from '../../api/services';
import {
  Button,
  Card,
  Dialog,
  EmptyState,
  ErrorState,
  FieldError,
  Input,
  Label,
  PageHeader,
  Select,
  StatusBadge,
  TableSkeleton,
} from '../../components/ui/primitives';
import { useAuth } from '../../context/AuthContext';
import type { Employee, Shift, ShiftAssignment } from '../../types/api';
import { formatDisplayDate, todayIsoDate } from '../../utils/format';

export function ShiftAssignmentsPage() {
  const { can } = useAuth();
  const canConfigure = can('attendance.configure');

  const [assignments, setAssignments] = useState<ShiftAssignment[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [open, setOpen] = useState(false);
  const [employeeId, setEmployeeId] = useState('');
  const [shiftId, setShiftId] = useState('');
  const [startsOn, setStartsOn] = useState(todayIsoDate());
  const [endsOn, setEndsOn] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [endTarget, setEndTarget] = useState<ShiftAssignment | null>(null);
  const [endDate, setEndDate] = useState(todayIsoDate());
  const [ending, setEnding] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [aList, empList, shList] = await Promise.all([
        shiftsApi.listAssignments(),
        employeesApi.list().catch(() => []),
        shiftsApi.list().catch(() => []),
      ]);
      setAssignments(aList);
      setEmployees(empList);
      setShifts(shList);
    } catch (err) {
      setError(extractApiError(err, 'Unable to load shift assignments.').message);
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
    if (!employeeId || !shiftId || !startsOn) {
      setFormError('Employee, shift, and start date are required.');
      return;
    }
    setSaving(true);
    try {
      await shiftsApi.assign({
        employeeId,
        shiftId,
        startsOn,
        endsOn: endsOn || undefined,
      });
      toast.success('Shift assigned to employee.');
      setOpen(false);
      setEmployeeId('');
      setShiftId('');
      setEndsOn('');
      await load();
    } catch (err) {
      setFormError(extractApiError(err, 'Failed to assign shift.').message);
    } finally {
      setSaving(false);
    }
  };

  const handleEnd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!endTarget) return;
    setEnding(true);
    try {
      await shiftsApi.endAssignment(endTarget.id, endDate);
      toast.success('Shift assignment ended.');
      setEndTarget(null);
      await load();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to end shift assignment.').message);
    } finally {
      setEnding(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Shift Assignments"
        description="Assign employees to site work shifts and manage effective date ranges."
        actions={
          canConfigure && (
            <Button variant="primary" onClick={() => setOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Assign Shift
            </Button>
          )
        }
      />

      {error && <ErrorState message={error} onRetry={load} />}

      <Card>
        {loading ? (
          <TableSkeleton rows={5} cols={6} />
        ) : assignments.length === 0 ? (
          <EmptyState
            title="No shift assignments"
            description="Assign shifts to active employees to track expected daily hours."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[12.5px]">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11.5px] font-semibold text-slate-600">
                  <th className="py-2.5 px-3.5">Employee</th>
                  <th className="py-2.5 px-3.5">Shift</th>
                  <th className="py-2.5 px-3.5">Starts On</th>
                  <th className="py-2.5 px-3.5">Ends On</th>
                  <th className="py-2.5 px-3.5">Status</th>
                  {canConfigure && <th className="py-2.5 px-3.5 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {assignments.map((a) => {
                  const emp = a.employee || employees.find((e) => e.id === a.employeeId);
                  const sh = a.shift || shifts.find((s) => s.id === a.shiftId);
                  return (
                    <tr key={a.id} className="hover:bg-slate-50/80">
                      <td className="py-2.5 px-3.5 font-medium text-slate-900">
                        {emp ? `${emp.name} (${emp.code})` : a.employeeId}
                      </td>
                      <td className="py-2.5 px-3.5">
                        <div className="font-medium text-slate-800">{sh?.name || a.shiftId}</div>
                        {sh && (
                          <div className="text-[11px] font-mono text-slate-500">
                            {sh.startTime}–{sh.endTime} ({sh.timeZone})
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3.5 tabular-nums">{formatDisplayDate(a.startsOn)}</td>
                      <td className="py-2.5 px-3.5 tabular-nums">
                        {a.endsOn ? formatDisplayDate(a.endsOn) : 'Ongoing'}
                      </td>
                      <td className="py-2.5 px-3.5">
                        <StatusBadge status={a.endsOn ? 'INACTIVE' : 'ACTIVE'} label={a.endsOn ? 'Ended' : 'Active'} />
                      </td>
                      {canConfigure && (
                        <td className="py-2.5 px-3.5 text-right">
                          {!a.endsOn && (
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
        title="Assign Shift to Employee"
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="assign-shift-form" loading={saving}>
              Assign Shift
            </Button>
          </>
        }
      >
        <form id="assign-shift-form" onSubmit={handleAssign} className="space-y-3">
          {formError && <FieldError message={formError} />}
          <div>
            <Label htmlFor="sa-emp" required>
              Employee
            </Label>
            <Select id="sa-emp" value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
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
            <Label htmlFor="sa-shift" required>
              Shift
            </Label>
            <Select id="sa-shift" value={shiftId} onChange={(e) => setShiftId(e.target.value)}>
              <option value="">Select shift...</option>
              {shifts.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.startTime}–{s.endTime})
                </option>
              ))}
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="sa-start" required>
                Starts On
              </Label>
              <Input id="sa-start" type="date" value={startsOn} onChange={(e) => setStartsOn(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="sa-end">Ends On (optional)</Label>
              <Input id="sa-end" type="date" value={endsOn} onChange={(e) => setEndsOn(e.target.value)} />
            </div>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={Boolean(endTarget)}
        onClose={() => setEndTarget(null)}
        title="End Shift Assignment"
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setEndTarget(null)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="end-shift-form" loading={ending}>
              Save End Date
            </Button>
          </>
        }
      >
        <form id="end-shift-form" onSubmit={handleEnd} className="space-y-3">
          <div>
            <Label htmlFor="sa-end-date" required>
              End Date
            </Label>
            <Input id="sa-end-date" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </div>
        </form>
      </Dialog>
    </div>
  );
}
