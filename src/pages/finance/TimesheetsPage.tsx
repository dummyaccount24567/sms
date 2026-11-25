import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { CalendarDays, Pencil, Plus, Trash2 } from 'lucide-react';
import { extractApiError } from '../../api/client';
import { companiesApi, employeesApi, timesheetsApi } from '../../api/services';
import {
  Button,
  Card,
  ConfirmDialog,
  Dialog,
  EmptyState,
  ErrorState,
  FieldError,
  Input,
  Label,
  PageHeader,
  Select,
  TableSkeleton,
} from '../../components/ui/primitives';
import { useAuth } from '../../context/AuthContext';
import type { Company, Employee, Timesheet } from '../../types/api';
import { MONTHS } from '../../utils/format';

export function TimesheetsPage() {
  const { can } = useAuth();
  const canManage = can('timesheet.manage');

  const now = new Date();
  const [companies, setCompanies] = useState<Company[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [companyId, setCompanyId] = useState('');
  const [month, setMonth] = useState<string>(MONTHS[now.getMonth()]);
  const [year, setYear] = useState<number>(now.getFullYear());
  const [timesheets, setTimesheets] = useState<Timesheet[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Create / edit dialog
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Timesheet | null>(null);
  const [employeeId, setEmployeeId] = useState('');
  const [totalHours, setTotalHours] = useState('208');
  const [absents, setAbsents] = useState('0');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Absence dates & shifts modal
  const [absenceTarget, setAbsenceTarget] = useState<Timesheet | null>(null);
  const [absenceDatesText, setAbsenceDatesText] = useState('');
  const [absenceShiftDetails, setAbsenceShiftDetails] = useState<unknown>(null);
  const [savingAbsences, setSavingAbsences] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Timesheet | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadMeta = useCallback(async () => {
    const [compList, empList] = await Promise.all([
      can('company.read') ? companiesApi.list().catch(() => []) : Promise.resolve([]),
      can('employee.read') ? employeesApi.list().catch(() => []) : Promise.resolve([]),
    ]);
    setCompanies(compList);
    setEmployees(empList);
    if (!companyId && compList[0]) setCompanyId(compList[0].id);
  }, [can, companyId]);

  const loadTimesheets = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await timesheetsApi.list({
        companyId: companyId || undefined,
        month,
        year,
      });
      setTimesheets(list);
    } catch (err) {
      setError(extractApiError(err, 'Unable to load timesheets.').message);
    } finally {
      setLoading(false);
    }
  }, [companyId, month, year]);

  useEffect(() => {
    void loadMeta();
  }, [loadMeta]);

  useEffect(() => {
    void loadTimesheets();
  }, [loadTimesheets]);

  const openCreate = () => {
    setEditing(null);
    setEmployeeId('');
    setTotalHours('208');
    setAbsents('0');
    setFormError(null);
    setDialogOpen(true);
  };

  const openEdit = (ts: Timesheet) => {
    setEditing(ts);
    setEmployeeId(ts.employeeId);
    setTotalHours(String(ts.totalHours));
    setAbsents(String(ts.absents));
    setFormError(null);
    setDialogOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const hrs = Number(totalHours);
    const abs = Math.round(Number(absents));
    if (!editing && !employeeId) {
      setFormError('Select an employee.');
      return;
    }
    if (Number.isNaN(hrs) || hrs < 0 || hrs > 744) {
      setFormError('Total hours must be between 0 and 744.');
      return;
    }
    if (Number.isNaN(abs) || abs < 0 || abs > 31) {
      setFormError('Absents must be an integer between 0 and 31.');
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await timesheetsApi.update(editing.id, { totalHours: hrs, absents: abs, month, year });
        toast.success('Timesheet updated.');
      } else {
        await timesheetsApi.create({ employeeId, totalHours: hrs, absents: abs, month, year });
        toast.success('Timesheet recorded.');
      }
      setDialogOpen(false);
      await loadTimesheets();
    } catch (err) {
      setFormError(extractApiError(err, 'Failed to save timesheet.').message);
    } finally {
      setSaving(false);
    }
  };

  const openAbsenceModal = async (ts: Timesheet) => {
    setAbsenceTarget(ts);
    setAbsenceDatesText((ts.absenceDates ?? []).join(', '));
    setAbsenceShiftDetails(null);
    try {
      const resolved = await timesheetsApi.absenceShifts(ts.id);
      setAbsenceShiftDetails(resolved);
    } catch {
      setAbsenceShiftDetails(null);
    }
  };

  const handleSaveAbsences = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!absenceTarget) return;
    const dates = absenceDatesText
      .split(/[\s,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (dates.some((d) => !/^\d{4}-\d{2}-\d{2}$/.test(d))) {
      toast.error('Every absence date must follow YYYY-MM-DD format.');
      return;
    }
    setSavingAbsences(true);
    try {
      await timesheetsApi.replaceAbsenceDates(absenceTarget.id, dates);
      toast.success('Absence dates updated.');
      setAbsenceTarget(null);
      await loadTimesheets();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to update absence dates.').message);
    } finally {
      setSavingAbsences(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await timesheetsApi.remove(deleteTarget.id);
      toast.success('Timesheet removed.');
      setDeleteTarget(null);
      await loadTimesheets();
    } catch (err) {
      toast.error(extractApiError(err, 'Unable to delete timesheet.').message);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Monthly Timesheets"
        description="Record employee worked hours, absent days, and specific absence dates used for shift-based hourly deductions."
        actions={
          canManage && (
            <Button variant="primary" onClick={openCreate}>
              <Plus className="h-3.5 w-3.5" />
              Add Timesheet
            </Button>
          )
        }
      />

      {error && <ErrorState message={error} onRetry={loadTimesheets} />}

      <Card>
        <div className="p-3.5 border-b border-slate-200 flex flex-wrap items-end gap-3">
          {companies.length > 0 && (
            <div>
              <Label htmlFor="ts-company">Company</Label>
              <Select
                id="ts-company"
                value={companyId}
                onChange={(e) => setCompanyId(e.target.value)}
                className="w-52"
              >
                <option value="">All Companies</option>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
          )}
          <div>
            <Label htmlFor="ts-month">Month</Label>
            <Select id="ts-month" value={month} onChange={(e) => setMonth(e.target.value)} className="w-36">
              {MONTHS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="ts-year">Year</Label>
            <Input
              id="ts-year"
              type="number"
              min={1900}
              max={9999}
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className="w-28"
            />
          </div>
        </div>

        {loading ? (
          <TableSkeleton rows={5} cols={6} />
        ) : timesheets.length === 0 ? (
          <EmptyState
            title={`No timesheets for ${month} ${year}`}
            description="Add employee hours and absences before running monthly payroll."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[12.5px]">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11.5px] font-semibold text-slate-600">
                  <th className="py-2.5 px-3.5">Employee</th>
                  <th className="py-2.5 px-3.5">Period</th>
                  <th className="py-2.5 px-3.5 text-right">Total Hours</th>
                  <th className="py-2.5 px-3.5 text-right">Absents (Days)</th>
                  <th className="py-2.5 px-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {timesheets.map((ts) => {
                  const emp = ts.employee || employees.find((e) => e.id === ts.employeeId);
                  return (
                    <tr key={ts.id} className="hover:bg-slate-50/80">
                      <td className="py-2.5 px-3.5 font-medium text-slate-900">
                        {emp ? `${emp.name} (${emp.code})` : ts.employeeId}
                      </td>
                      <td className="py-2.5 px-3.5 tabular-nums">
                        {ts.month} {ts.year}
                      </td>
                      <td className="py-2.5 px-3.5 text-right font-mono tabular-nums">{ts.totalHours}</td>
                      <td className="py-2.5 px-3.5 text-right font-mono tabular-nums">{ts.absents}</td>
                      <td className="py-2.5 px-3.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button variant="outline" size="xs" onClick={() => openAbsenceModal(ts)}>
                            <CalendarDays className="h-3 w-3" />
                            Absence Dates
                          </Button>
                          {canManage && (
                            <>
                              <Button variant="ghost" size="xs" aria-label="Edit timesheet" onClick={() => openEdit(ts)}>
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                              <Button variant="ghost" size="xs" aria-label="Delete timesheet" onClick={() => setDeleteTarget(ts)}>
                                <Trash2 className="h-3.5 w-3.5 text-red-700" />
                              </Button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={editing ? 'Edit Timesheet' : 'Add Timesheet'}
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="ts-form" loading={saving}>
              Save
            </Button>
          </>
        }
      >
        <form id="ts-form" onSubmit={handleSave} className="space-y-3">
          {formError && <FieldError message={formError} />}
          {!editing && (
            <div>
              <Label htmlFor="ts-emp" required>
                Employee
              </Label>
              <Select id="ts-emp" value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
                <option value="">Select employee...</option>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name} ({e.code})
                  </option>
                ))}
              </Select>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="ts-hrs" required>
                Total Hours
              </Label>
              <Input
                id="ts-hrs"
                type="number"
                min="0"
                max="744"
                step="0.5"
                value={totalHours}
                onChange={(e) => setTotalHours(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="ts-abs" required>
                Absent Days
              </Label>
              <Input
                id="ts-abs"
                type="number"
                min="0"
                max="31"
                value={absents}
                onChange={(e) => setAbsents(e.target.value)}
              />
            </div>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={Boolean(absenceTarget)}
        onClose={() => setAbsenceTarget(null)}
        title="Absence Dates & Resolved Shifts"
        description="Hourly absence deductions use the assigned shift for each absent calendar date."
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={() => setAbsenceTarget(null)}>
              Close
            </Button>
            {canManage && (
              <Button variant="primary" type="submit" form="abs-dates-form" loading={savingAbsences}>
                Save Absence Dates
              </Button>
            )}
          </>
        }
      >
        <form id="abs-dates-form" onSubmit={handleSaveAbsences} className="space-y-3">
          <div>
            <Label htmlFor="abs-dates">Absent Dates (YYYY-MM-DD, comma-separated)</Label>
            <Input
              id="abs-dates"
              value={absenceDatesText}
              onChange={(e) => setAbsenceDatesText(e.target.value)}
              placeholder="2026-11-04, 2026-11-12"
              disabled={!canManage}
            />
          </div>
          {absenceShiftDetails !== null && (
            <div className="rounded bg-slate-50 border border-slate-200 p-3 text-[11.5px]">
              <div className="font-semibold text-slate-800 mb-1">Backend Resolved Shift Hours</div>
              <pre className="font-mono text-[11px] text-slate-700 overflow-x-auto whitespace-pre-wrap">
                {JSON.stringify(absenceShiftDetails, null, 2)}
              </pre>
            </div>
          )}
        </form>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Timesheet"
        description="Remove this timesheet entry?"
        confirmLabel="Delete"
        destructive
        loading={deleting}
      />
    </div>
  );
}
