import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { LogIn, LogOut, RefreshCw } from 'lucide-react';
import { extractApiError } from '../../api/client';
import { attendanceApi } from '../../api/services';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  Input,
  Label,
  PageHeader,
  Select,
  StatusBadge,
  TableSkeleton,
} from '../../components/ui/primitives';
import { useAuth } from '../../context/AuthContext';
import type { AttendanceMode, AttendanceRecord, CurrentAttendanceResponse, ShiftAssignment } from '../../types/api';
import { addDays, formatDateTime, formatDisplayDate, todayIsoDate } from '../../utils/format';

export function MyAttendancePage() {
  const { can } = useAuth();
  const canSelf = can('attendance.self');
  const canReadReport = can('attendance.read');

  const [current, setCurrent] = useState<CurrentAttendanceResponse | null>(null);
  const [shifts, setShifts] = useState<ShiftAssignment[]>([]);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [siteId, setSiteId] = useState('');
  const [mode, setMode] = useState<AttendanceMode>('MANUAL');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const today = todayIsoDate();
    try {
      const [currRes, shiftList, reportList] = await Promise.all([
        canSelf ? attendanceApi.current() : Promise.resolve(null),
        canSelf ? attendanceApi.myShifts().catch(() => []) : Promise.resolve([]),
        canReadReport
          ? attendanceApi.report({ from: addDays(today, -30), to: today, offset: 0 }).catch(() => [])
          : Promise.resolve([]),
      ]);
      setCurrent(currRes);
      setShifts(shiftList);
      setRecords(currRes?.recentRecords ?? reportList);
      const assignedSites = currRes?.assignedSites ?? currRes?.sites ?? (currRes?.site ? [currRes.site] : []);
      if (!siteId && assignedSites[0]) {
        setSiteId(assignedSites[0].id);
        setMode(assignedSites[0].attendanceMode);
      }
    } catch (err) {
      setError(extractApiError(err, 'Unable to load your attendance details.').message);
    } finally {
      setLoading(false);
    }
  }, [canSelf, canReadReport, siteId]);

  useEffect(() => {
    void load();
  }, [load]);

  const activeSession = current?.activeSession ?? null;
  const availableSites = current?.assignedSites ?? current?.sites ?? (current?.site ? [current.site] : []);

  const handleCheckIn = async () => {
    if (!siteId) {
      toast.error('Select your assigned site before checking in.');
      return;
    }
    setActing(true);
    try {
      await attendanceApi.checkIn({
        siteId,
        mode,
        latitude: latitude ? Number(latitude) : undefined,
        longitude: longitude ? Number(longitude) : undefined,
      });
      toast.success('Checked in successfully.');
      await load();
    } catch (err) {
      toast.error(extractApiError(err, 'Check-in rejected by backend.').message);
    } finally {
      setActing(false);
    }
  };

  const handleCheckOut = async () => {
    setActing(true);
    try {
      await attendanceApi.checkOut({
        mode: activeSession?.mode || mode,
        latitude: latitude ? Number(latitude) : undefined,
        longitude: longitude ? Number(longitude) : undefined,
      });
      toast.success('Checked out successfully.');
      await load();
    } catch (err) {
      toast.error(extractApiError(err, 'Check-out rejected by backend.').message);
    } finally {
      setActing(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="My Attendance"
        description="View your active attendance session, assigned shifts, and own attendance history."
        actions={
          <Button variant="outline" onClick={load} loading={loading}>
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
        }
      />

      {error && <ErrorState message={error} onRetry={load} />}

      {canSelf && (
        <div className="grid lg:grid-cols-2 gap-4">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Daily Check-In / Check-Out</CardTitle>
                <CardDescription>
                  Manual check-in/out or verified site check-in via POST /attendance/check-in
                </CardDescription>
              </div>
              <StatusBadge
                status={activeSession || current?.checkedIn ? 'ACTIVE' : 'INACTIVE'}
                label={activeSession || current?.checkedIn ? 'Checked In' : 'Checked Out'}
              />
            </CardHeader>
            <CardContent className="space-y-3.5">
              {activeSession ? (
                <div className="rounded-md bg-emerald-50 border border-emerald-200 p-3 text-[12.5px] space-y-1">
                  <div className="font-semibold text-emerald-900">
                    Active session at {activeSession.siteName || activeSession.siteId}
                  </div>
                  <div className="text-emerald-800 tabular-nums">
                    Checked in: {formatDateTime(activeSession.checkedInAt)} · Mode: {activeSession.mode}
                  </div>
                </div>
              ) : (
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <Label htmlFor="my-att-site" required>
                      Assigned Site
                    </Label>
                    {availableSites.length > 0 ? (
                      <Select
                        id="my-att-site"
                        value={siteId}
                        onChange={(e) => {
                          setSiteId(e.target.value);
                          const s = availableSites.find((item) => item.id === e.target.value);
                          if (s) setMode(s.attendanceMode);
                        }}
                      >
                        {availableSites.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({s.attendanceMode})
                          </option>
                        ))}
                      </Select>
                    ) : (
                      <Input
                        id="my-att-site"
                        value={siteId}
                        onChange={(e) => setSiteId(e.target.value)}
                        placeholder="Enter assigned Site ID"
                      />
                    )}
                  </div>
                  <div>
                    <Label htmlFor="my-att-mode" required>
                      Mode
                    </Label>
                    <Select
                      id="my-att-mode"
                      value={mode}
                      onChange={(e) => setMode(e.target.value as AttendanceMode)}
                    >
                      <option value="MANUAL">Manual</option>
                      <option value="GEOFENCE">Geofence</option>
                    </Select>
                  </div>
                </div>
              )}

              {mode === 'GEOFENCE' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label htmlFor="my-lat">Latitude (optional)</Label>
                    <Input
                      id="my-lat"
                      type="number"
                      step="any"
                      value={latitude}
                      onChange={(e) => setLatitude(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label htmlFor="my-lng">Longitude (optional)</Label>
                    <Input
                      id="my-lng"
                      type="number"
                      step="any"
                      value={longitude}
                      onChange={(e) => setLongitude(e.target.value)}
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2 pt-1">
                {activeSession || current?.checkedIn ? (
                  <Button variant="accent" onClick={handleCheckOut} loading={acting}>
                    <LogOut className="h-3.5 w-3.5" />
                    Check Out
                  </Button>
                ) : (
                  <Button variant="primary" onClick={handleCheckIn} loading={acting}>
                    <LogIn className="h-3.5 w-3.5" />
                    Check In
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>My Assigned Shifts</CardTitle>
                <CardDescription>Returned by GET /attendance/my-shifts</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {shifts.length === 0 ? (
                <EmptyState title="No shifts assigned" description="Your active shift schedule will appear here." />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-[12px]">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-600">
                        <th className="py-2 px-3.5">Shift</th>
                        <th className="py-2 px-3.5">Hours</th>
                        <th className="py-2 px-3.5">Effective</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {shifts.map((sa) => (
                        <tr key={sa.id}>
                          <td className="py-2 px-3.5 font-medium text-slate-900">
                            {sa.shift?.name || sa.shiftId}
                          </td>
                          <td className="py-2 px-3.5 font-mono tabular-nums">
                            {sa.shift ? `${sa.shift.startTime} – ${sa.shift.endTime}` : '—'}
                          </td>
                          <td className="py-2 px-3.5 tabular-nums text-slate-600">
                            {formatDisplayDate(sa.startsOn)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Own Attendance History (Last 30 Days)</CardTitle>
            <CardDescription>Your personal check-in and check-out logs</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <TableSkeleton rows={5} cols={4} />
          ) : records.length === 0 ? (
            <EmptyState title="No recent attendance logs" description="Your recorded check-ins will appear here." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[12.5px]">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11.5px] font-semibold text-slate-600">
                    <th className="py-2.5 px-3.5">Site</th>
                    <th className="py-2.5 px-3.5">Check-In</th>
                    <th className="py-2.5 px-3.5">Check-Out</th>
                    <th className="py-2.5 px-3.5">Mode</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {records.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2.5 px-3.5 font-medium text-slate-900">
                        {r.site?.name || r.siteName || r.siteId || '—'}
                      </td>
                      <td className="py-2.5 px-3.5 tabular-nums">{formatDateTime(r.checkedInAt || r.date)}</td>
                      <td className="py-2.5 px-3.5 tabular-nums">
                        {r.checkedOutAt ? formatDateTime(r.checkedOutAt) : 'Active'}
                      </td>
                      <td className="py-2.5 px-3.5">
                        {r.mode ? <StatusBadge status={r.mode} /> : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
