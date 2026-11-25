import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Plus } from 'lucide-react';
import { extractApiError } from '../../api/client';
import { shiftsApi, sitesApi } from '../../api/services';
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
  TableSkeleton,
} from '../../components/ui/primitives';
import { useAuth } from '../../context/AuthContext';
import type { Shift, Site } from '../../types/api';

export function ShiftsPage() {
  const { can } = useAuth();
  const canConfigure = can('attendance.configure');

  const [shifts, setShifts] = useState<Shift[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [open, setOpen] = useState(false);
  const [siteId, setSiteId] = useState('');
  const [name, setName] = useState('');
  const [startTime, setStartTime] = useState('07:00');
  const [endTime, setEndTime] = useState('16:00');
  const [breakMinutes, setBreakMinutes] = useState('60');
  const [timeZone, setTimeZone] = useState('Asia/Dubai');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [shiftList, siteList] = await Promise.all([
        shiftsApi.list(),
        sitesApi.list().catch(() => []),
      ]);
      setShifts(shiftList);
      setSites(siteList);
    } catch (err) {
      setError(extractApiError(err, 'Unable to load shifts.').message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!siteId || !name.trim()) {
      setFormError('Site and shift name are required.');
      return;
    }
    const brk = Math.round(Number(breakMinutes));
    if (Number.isNaN(brk) || brk < 0 || brk > 1438) {
      setFormError('Break minutes must be between 0 and 1438.');
      return;
    }
    setSaving(true);
    try {
      await shiftsApi.create({
        siteId,
        name: name.trim(),
        startTime,
        endTime,
        breakMinutes: brk,
        timeZone: timeZone.trim() || 'Asia/Dubai',
      });
      toast.success('Shift created.');
      setOpen(false);
      setName('');
      await load();
    } catch (err) {
      setFormError(extractApiError(err, 'Failed to create shift.').message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Work Shifts"
        description="Define site shift windows, break durations, and time zones used for scheduling and hourly absence calculations."
        actions={
          canConfigure && (
            <Button variant="primary" onClick={() => setOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Create Shift
            </Button>
          )
        }
      />

      {error && <ErrorState message={error} onRetry={load} />}

      <Card>
        {loading ? (
          <TableSkeleton rows={5} cols={5} />
        ) : shifts.length === 0 ? (
          <EmptyState
            title="No shifts defined"
            description="Create shifts for your construction sites before assigning them to employees."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[12.5px]">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11.5px] font-semibold text-slate-600">
                  <th className="py-2.5 px-3.5">Shift Name</th>
                  <th className="py-2.5 px-3.5">Site</th>
                  <th className="py-2.5 px-3.5">Hours</th>
                  <th className="py-2.5 px-3.5">Break</th>
                  <th className="py-2.5 px-3.5">Time Zone</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {shifts.map((sh) => (
                  <tr key={sh.id} className="hover:bg-slate-50/80">
                    <td className="py-2.5 px-3.5 font-semibold text-slate-900">{sh.name}</td>
                    <td className="py-2.5 px-3.5 text-slate-700">
                      {sh.site?.name || sites.find((s) => s.id === sh.siteId)?.name || sh.siteId}
                    </td>
                    <td className="py-2.5 px-3.5 font-mono tabular-nums text-slate-800">
                      {sh.startTime} – {sh.endTime}
                    </td>
                    <td className="py-2.5 px-3.5 tabular-nums text-slate-600">{sh.breakMinutes} min</td>
                    <td className="py-2.5 px-3.5 font-mono text-[11.5px] text-slate-600">{sh.timeZone}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Create Work Shift"
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="shift-form" loading={saving}>
              Create Shift
            </Button>
          </>
        }
      >
        <form id="shift-form" onSubmit={handleCreate} className="space-y-3">
          {formError && <FieldError message={formError} />}
          <div>
            <Label htmlFor="sh-site" required>
              Site
            </Label>
            <Select id="sh-site" value={siteId} onChange={(e) => setSiteId(e.target.value)}>
              <option value="">Select site...</option>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="sh-name" required>
              Shift Name
            </Label>
            <Input
              id="sh-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Morning Civil Crew"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="sh-start" required>
                Start Time (HH:mm)
              </Label>
              <Input id="sh-start" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="sh-end" required>
                End Time (HH:mm)
              </Label>
              <Input id="sh-end" type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="sh-break" required>
                Break (minutes)
              </Label>
              <Input
                id="sh-break"
                type="number"
                min="0"
                max="1438"
                value={breakMinutes}
                onChange={(e) => setBreakMinutes(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="sh-tz" required>
                Time Zone
              </Label>
              <Input id="sh-tz" value={timeZone} onChange={(e) => setTimeZone(e.target.value)} />
            </div>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
