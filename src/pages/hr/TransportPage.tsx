import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Plus } from 'lucide-react';
import { extractApiError } from '../../api/client';
import { employeesApi, sitesApi, transportApi } from '../../api/services';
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
import type { Employee, Site, TransportSchedule } from '../../types/api';
import { formatDisplayDate, todayIsoDate } from '../../utils/format';

export function TransportPage() {
  const { can } = useAuth();
  const canManage = can('transport.manage');

  const [schedules, setSchedules] = useState<TransportSchedule[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [employeeId, setEmployeeId] = useState('');
  const [siteId, setSiteId] = useState('');
  const [pickupLocation, setPickupLocation] = useState('');
  const [pickupTime, setPickupTime] = useState('06:00');
  const [vehicle, setVehicle] = useState('');
  const [driverContact, setDriverContact] = useState('');
  const [timeZone, setTimeZone] = useState('Asia/Dubai');
  const [startsOn, setStartsOn] = useState(todayIsoDate());
  const [endsOn, setEndsOn] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [endTarget, setEndTarget] = useState<TransportSchedule | null>(null);
  const [endDate, setEndDate] = useState(todayIsoDate());
  const [ending, setEnding] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [list, empList, siteList] = await Promise.all([
        canManage ? transportApi.list() : transportApi.mine(),
        canManage ? employeesApi.list().catch(() => []) : Promise.resolve([]),
        canManage ? sitesApi.list().catch(() => []) : Promise.resolve([]),
      ]);
      setSchedules(list);
      setEmployees(empList);
      setSites(siteList);
    } catch (err) {
      setError(extractApiError(err, 'Unable to load transport schedules.').message);
    } finally {
      setLoading(false);
    }
  }, [canManage]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!employeeId || !siteId || !pickupLocation.trim() || !vehicle.trim() || !driverContact.trim()) {
      setFormError('Fill in all required transport schedule fields.');
      return;
    }
    setSaving(true);
    try {
      await transportApi.create({
        employeeId,
        siteId,
        pickupLocation: pickupLocation.trim(),
        pickupTime,
        vehicle: vehicle.trim(),
        driverContact: driverContact.trim(),
        timeZone: timeZone.trim() || 'Asia/Dubai',
        startsOn,
        endsOn: endsOn || undefined,
      });
      toast.success('Transport schedule created.');
      setCreateOpen(false);
      await load();
    } catch (err) {
      setFormError(extractApiError(err, 'Failed to create transport schedule.').message);
    } finally {
      setSaving(false);
    }
  };

  const handleEnd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!endTarget) return;
    setEnding(true);
    try {
      await transportApi.end(endTarget.id, endDate);
      toast.success('Transport assignment ended.');
      setEndTarget(null);
      await load();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to end transport schedule.').message);
    } finally {
      setEnding(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Workforce Transport"
        description={
          canManage
            ? 'Configure site pickup schedules, vehicles, and driver contacts.'
            : 'Your assigned site pickup schedule and driver contact.'
        }
        actions={
          canManage && (
            <Button variant="primary" onClick={() => setCreateOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Assign Transport
            </Button>
          )
        }
      />

      {error && <ErrorState message={error} onRetry={load} />}

      <Card>
        {loading ? (
          <TableSkeleton rows={5} cols={7} />
        ) : schedules.length === 0 ? (
          <EmptyState
            title="No transport schedules"
            description="Configured employee-to-site pickup schedules will appear here."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[12.5px]">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11.5px] font-semibold text-slate-600">
                  {canManage && <th className="py-2.5 px-3.5">Employee</th>}
                  <th className="py-2.5 px-3.5">Site</th>
                  <th className="py-2.5 px-3.5">Pickup</th>
                  <th className="py-2.5 px-3.5">Vehicle & Driver</th>
                  <th className="py-2.5 px-3.5">Effective Dates</th>
                  <th className="py-2.5 px-3.5">Status</th>
                  {canManage && <th className="py-2.5 px-3.5 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {schedules.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/80">
                    {canManage && (
                      <td className="py-2.5 px-3.5 font-medium text-slate-900">
                        {t.employee?.name || t.employeeId}
                      </td>
                    )}
                    <td className="py-2.5 px-3.5">{t.site?.name || t.siteId}</td>
                    <td className="py-2.5 px-3.5">
                      <div className="font-medium text-slate-900">{t.pickupLocation}</div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {t.pickupTime} ({t.timeZone})
                      </div>
                    </td>
                    <td className="py-2.5 px-3.5">
                      <div>{t.vehicle}</div>
                      <div className="text-[11px] text-slate-500">{t.driverContact}</div>
                    </td>
                    <td className="py-2.5 px-3.5 tabular-nums text-slate-600">
                      {formatDisplayDate(t.startsOn)} – {t.endsOn ? formatDisplayDate(t.endsOn) : 'Ongoing'}
                    </td>
                    <td className="py-2.5 px-3.5">
                      <StatusBadge status={t.endsOn ? 'INACTIVE' : 'ACTIVE'} label={t.endsOn ? 'Ended' : 'Active'} />
                    </td>
                    {canManage && (
                      <td className="py-2.5 px-3.5 text-right">
                        {!t.endsOn && (
                          <Button variant="outline" size="xs" onClick={() => setEndTarget(t)}>
                            End
                          </Button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Dialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Assign Employee Transport"
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="transport-form" loading={saving}>
              Save Schedule
            </Button>
          </>
        }
      >
        <form id="transport-form" onSubmit={handleCreate} className="space-y-3">
          {formError && <FieldError message={formError} />}
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="tr-emp" required>
                Employee
              </Label>
              <Select id="tr-emp" value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
                <option value="">Select employee...</option>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name} ({e.code})
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="tr-site" required>
                Site
              </Label>
              <Select id="tr-site" value={siteId} onChange={(e) => setSiteId(e.target.value)}>
                <option value="">Select site...</option>
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="tr-loc" required>
                Pickup Location
              </Label>
              <Input id="tr-loc" value={pickupLocation} onChange={(e) => setPickupLocation(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="tr-time" required>
                Pickup Time (HH:mm)
              </Label>
              <Input id="tr-time" type="time" value={pickupTime} onChange={(e) => setPickupTime(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="tr-veh" required>
                Vehicle
              </Label>
              <Input id="tr-veh" value={vehicle} onChange={(e) => setVehicle(e.target.value)} placeholder="Bus DXB-4120" />
            </div>
            <div>
              <Label htmlFor="tr-driver" required>
                Driver Contact
              </Label>
              <Input id="tr-driver" value={driverContact} onChange={(e) => setDriverContact(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="tr-tz" required>
                Time Zone
              </Label>
              <Input id="tr-tz" value={timeZone} onChange={(e) => setTimeZone(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="tr-start" required>
                Starts On
              </Label>
              <Input id="tr-start" type="date" value={startsOn} onChange={(e) => setStartsOn(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="tr-end">Ends On (optional)</Label>
              <Input id="tr-end" type="date" value={endsOn} onChange={(e) => setEndsOn(e.target.value)} />
            </div>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={Boolean(endTarget)}
        onClose={() => setEndTarget(null)}
        title="End Transport Schedule"
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setEndTarget(null)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="end-transport-form" loading={ending}>
              Confirm End Date
            </Button>
          </>
        }
      >
        <form id="end-transport-form" onSubmit={handleEnd} className="space-y-3">
          <div>
            <Label htmlFor="tr-end-date" required>
              End Date
            </Label>
            <Input id="tr-end-date" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </div>
        </form>
      </Dialog>
    </div>
  );
}
