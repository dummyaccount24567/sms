import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import { extractApiError } from '../../api/client';
import { attendanceApi } from '../../api/services';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  Label,
  PageHeader,
  StatusBadge,
  TableSkeleton,
} from '../../components/ui/primitives';
import { useAuth } from '../../context/AuthContext';
import type { AttendanceRecord } from '../../types/api';
import { addDays, formatDateTime, todayIsoDate } from '../../utils/format';

export function AttendanceRecordsPage() {
  const { user } = useAuth();
  const [from, setFrom] = useState(addDays(todayIsoDate(), -14));
  const [to, setTo] = useState(todayIsoDate());
  const [offset, setOffset] = useState(0);
  const [search, setSearch] = useState('');
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await attendanceApi.report({ from, to, offset });
      setRecords(list);
    } catch (err) {
      setError(extractApiError(err, 'Unable to load attendance records.').message);
    } finally {
      setLoading(false);
    }
  }, [from, to, offset]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return records;
    return records.filter((r) => {
      const emp = r.employee?.name || r.employeeName || '';
      const site = r.site?.name || r.siteName || '';
      return emp.toLowerCase().includes(q) || site.toLowerCase().includes(q);
    });
  }, [records, search]);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Attendance Records"
        description={
          user?.role === 'PROJECT_MANAGER'
            ? 'Showing your own attendance records as scoped by the backend.'
            : 'Filter tenant attendance check-in and check-out logs returned by GET /attendance/report.'
        }
        actions={
          <Button variant="outline" onClick={load} loading={loading}>
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
        }
      />

      {error && <ErrorState message={error} onRetry={load} />}

      <Card>
        <div className="p-3.5 border-b border-slate-200 flex flex-wrap items-end gap-3">
          <div>
            <Label htmlFor="att-from">From</Label>
            <Input
              id="att-from"
              type="date"
              value={from}
              onChange={(e) => {
                setFrom(e.target.value);
                setOffset(0);
              }}
              className="w-40"
            />
          </div>
          <div>
            <Label htmlFor="att-to">To</Label>
            <Input
              id="att-to"
              type="date"
              value={to}
              onChange={(e) => {
                setTo(e.target.value);
                setOffset(0);
              }}
              className="w-40"
            />
          </div>
          <div className="flex-1 min-w-[200px] max-w-xs">
            <Label htmlFor="att-search">Filter loaded records</Label>
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              <Input
                id="att-search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Employee or site..."
                className="pl-8"
              />
            </div>
          </div>
        </div>

        {loading ? (
          <TableSkeleton rows={6} cols={6} />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No attendance records for this period"
            description="Adjust the date range to inspect earlier attendance logs."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[12.5px]">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11.5px] font-semibold text-slate-600">
                  <th className="py-2.5 px-3.5">Employee</th>
                  <th className="py-2.5 px-3.5">Site</th>
                  <th className="py-2.5 px-3.5">Check-In</th>
                  <th className="py-2.5 px-3.5">Check-Out</th>
                  <th className="py-2.5 px-3.5">Mode</th>
                  <th className="py-2.5 px-3.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50/80">
                    <td className="py-2.5 px-3.5 font-medium text-slate-900">
                      {rec.employee?.name || rec.employeeName || rec.employeeId || '—'}
                    </td>
                    <td className="py-2.5 px-3.5 text-slate-700">
                      {rec.site?.name || rec.siteName || rec.siteId || '—'}
                    </td>
                    <td className="py-2.5 px-3.5 tabular-nums text-slate-700">
                      {formatDateTime(rec.checkedInAt || rec.date)}
                    </td>
                    <td className="py-2.5 px-3.5 tabular-nums text-slate-700">
                      {rec.checkedOutAt ? formatDateTime(rec.checkedOutAt) : 'Active'}
                    </td>
                    <td className="py-2.5 px-3.5">
                      {rec.mode ? <StatusBadge status={rec.mode} /> : '—'}
                    </td>
                    <td className="py-2.5 px-3.5">
                      <StatusBadge status={rec.status || (rec.checkedOutAt ? 'COMPLETED' : 'ACTIVE')} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex items-center justify-between px-4 py-2.5 border-t border-slate-200 bg-slate-50/40 text-[12px] text-slate-600">
          <span className="tabular-nums">Offset: {offset} · Showing {filtered.length} rows</span>
          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="xs"
              disabled={offset === 0}
              onClick={() => setOffset((o) => Math.max(0, o - 50))}
            >
              Previous Batch
            </Button>
            <Button
              variant="outline"
              size="xs"
              disabled={records.length < 50}
              onClick={() => setOffset((o) => o + 50)}
            >
              Next Batch
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
