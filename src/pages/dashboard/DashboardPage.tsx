import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, RefreshCw } from 'lucide-react';
import { extractApiError } from '../../api/client';
import {
  attendanceApi,
  companiesApi,
  documentsApi,
  employeesApi,
  financeApi,
  inventoryApi,
  leaveApi,
  notificationsApi,
  payrollApi,
  projectsApi,
  shiftsApi,
} from '../../api/services';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  KpiCard,
  PageHeader,
  Skeleton,
  StatusBadge,
} from '../../components/ui/primitives';
import { useAuth } from '../../context/AuthContext';
import type {
  AssetCustody,
  AssetDeduction,
  AssetInvestigation,
  AssetSummary,
  AttendanceRecord,
  CorporateTaxReport,
  CurrentAttendanceResponse,
  Employee,
  EmployeeDocument,
  Invoice,
  LeaveRequest,
  NotificationItem,
  PayrollAdjustment,
  PayrollRun,
  Project,
  ProjectTask,
  ShiftAssignment,
} from '../../types/api';
import { addDays, daysUntilExpiry, formatAED, formatDateTime, formatDisplayDate, todayIsoDate } from '../../utils/format';
import { ROLE_LABELS } from '../../utils/permissions';

const CHART_COLORS = ['#0C1B33', '#EA580C', '#16A34A', '#D97706', '#2563EB', '#64748B'];

interface DashboardData {
  projects: Project[];
  myTasks: ProjectTask[];
  employees: Employee[];
  leaveRequests: LeaveRequest[];
  myLeave: LeaveRequest[];
  shiftAssignments: ShiftAssignment[];
  myShifts: ShiftAssignment[];
  documents: EmployeeDocument[];
  attendanceRecords: AttendanceRecord[];
  currentAttendance: CurrentAttendanceResponse | null;
  assetSummary: AssetSummary | null;
  custodies: AssetCustody[];
  investigations: AssetInvestigation[];
  assetDeductions: AssetDeduction[];
  payrollRuns: PayrollRun[];
  myPayslips: PayrollRun[];
  adjustments: PayrollAdjustment[];
  invoices: Invoice[];
  taxReports: CorporateTaxReport[];
  notifications: NotificationItem[];
}

const INITIAL_DATA: DashboardData = {
  projects: [],
  myTasks: [],
  employees: [],
  leaveRequests: [],
  myLeave: [],
  shiftAssignments: [],
  myShifts: [],
  documents: [],
  attendanceRecords: [],
  currentAttendance: null,
  assetSummary: null,
  custodies: [],
  investigations: [],
  assetDeductions: [],
  payrollRuns: [],
  myPayslips: [],
  adjustments: [],
  invoices: [],
  taxReports: [],
  notifications: [],
};

export function DashboardPage() {
  const { user, can } = useAuth();
  const [data, setData] = useState<DashboardData>(INITIAL_DATA);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);

    const today = todayIsoDate();
    const thirtyDaysAgo = addDays(today, -30);

    const settled = await Promise.allSettled([
      can('project.read') ? projectsApi.list(false) : Promise.resolve([]),
      can('project.read') ? projectsApi.myTasks() : Promise.resolve([]),
      can('employee.read') ? employeesApi.list() : Promise.resolve([]),
      can('leave.review') ? leaveApi.listAll() : Promise.resolve([]),
      can('leave.self') ? leaveApi.mine() : Promise.resolve([]),
      can('attendance.assignments.read') ? shiftsApi.listAssignments() : Promise.resolve([]),
      can('attendance.self') ? attendanceApi.myShifts() : Promise.resolve([]),
      can('document.manage') ? documentsApi.list() : Promise.resolve([]),
      can('attendance.read') ? attendanceApi.report({ from: thirtyDaysAgo, to: today, offset: 0 }) : Promise.resolve([]),
      can('attendance.self') ? attendanceApi.current() : Promise.resolve(null),
      can('inventory.read') ? inventoryApi.assetSummary() : Promise.resolve(null),
      can('inventory.read') ? inventoryApi.listCustodies(0) : Promise.resolve([]),
      can('inventory.read') ? inventoryApi.listInvestigations(0) : Promise.resolve([]),
      can('asset.deduction.read') ? inventoryApi.listDeductions(0) : Promise.resolve([]),
      can('payroll.read') && can('company.read')
        ? companiesApi.list().then(async (companies) => {
            if (companies.length === 0) return [];
            const runs = await Promise.allSettled(companies.slice(0, 5).map((c) => payrollApi.list(c.id)));
            return runs.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
          })
        : Promise.resolve([]),
      can('payroll.self') ? payrollApi.mine() : Promise.resolve([]),
      can('payroll.read') ? payrollApi.listAdjustments() : Promise.resolve([]),
      can('invoice.read') ? financeApi.listInvoices() : Promise.resolve([]),
      can('invoice.read') ? financeApi.listCorporateTax() : Promise.resolve([]),
      notificationsApi.list(),
    ]);

    const val = <T,>(idx: number, fallback: T): T =>
      settled[idx].status === 'fulfilled' ? (settled[idx].value as T) : fallback;

    const failures = settled.filter((s) => s.status === 'rejected') as PromiseRejectedResult[];
    if (failures.length === settled.length) {
      setError(extractApiError(failures[0].reason, 'Unable to load dashboard data from backend.').message);
    }

    setData({
      projects: val(0, []),
      myTasks: val(1, []),
      employees: val(2, []),
      leaveRequests: val(3, []),
      myLeave: val(4, []),
      shiftAssignments: val(5, []),
      myShifts: val(6, []),
      documents: val(7, []),
      attendanceRecords: val(8, []),
      currentAttendance: val(9, null),
      assetSummary: val(10, null),
      custodies: val(11, []),
      investigations: val(12, []),
      assetDeductions: val(13, []),
      payrollRuns: val(14, []),
      myPayslips: val(15, []),
      adjustments: val(16, []),
      invoices: val(17, []),
      taxReports: val(18, []),
      notifications: val(19, []),
    });
    setLoading(false);
  }, [user, can]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const role = user?.role ?? 'EMPLOYEE';

  const projectStatusChart = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of data.projects) {
      const key = p.archived ? 'Archived' : p.status ? p.status.replace(/_/g, ' ') : 'Active';
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return Array.from(counts.entries()).map(([name, value]) => ({ name, value }));
  }, [data.projects]);

  const taskStatusChart = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of data.myTasks) {
      const key = t.status ? t.status.replace(/_/g, ' ') : 'TODO';
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return Array.from(counts.entries()).map(([name, value]) => ({ name, value }));
  }, [data.myTasks]);

  const expiringDocuments = useMemo(
    () =>
      data.documents
        .map((doc) => ({ ...doc, daysLeft: daysUntilExpiry(doc.expiresOn) }))
        .filter((doc) => doc.daysLeft <= 45)
        .sort((a, b) => a.daysLeft - b.daysLeft),
    [data.documents],
  );

  const assetDistributionChart = useMemo(() => {
    if (!data.assetSummary) return [];
    const s = data.assetSummary;
    return [
      { name: 'Available', value: Number(s.available ?? 0) },
      { name: 'Assigned', value: Number(s.assigned ?? 0) },
      { name: 'Lost', value: Number(s.lost ?? 0) },
      { name: 'Damaged', value: Number(s.damaged ?? 0) },
      { name: 'Under Repair', value: Number(s.underRepair ?? 0) },
    ].filter((d) => d.value > 0);
  }, [data.assetSummary]);

  const invoiceTotals = useMemo(() => {
    let taxable = 0;
    let exempt = 0;
    let vat = 0;
    for (const inv of data.invoices) {
      const amt = Number(inv.totalAmount ?? inv.total ?? inv.subtotal ?? 0);
      if (inv.treatment === 'TAXABLE') taxable += amt;
      else exempt += amt;
      vat += Number(inv.vatAmount ?? 0);
    }
    return { taxable, exempt, vat, total: taxable + exempt };
  }, [data.invoices]);

  const financeOverviewChart = useMemo(() => {
    return [
      { name: 'Taxable Invoices', amount: Number(invoiceTotals.taxable.toFixed(2)) },
      { name: 'Exempt Invoices', amount: Number(invoiceTotals.exempt.toFixed(2)) },
      { name: 'Output VAT', amount: Number(invoiceTotals.vat.toFixed(2)) },
      {
        name: 'Corporate Tax',
        amount: Number(
          data.taxReports.reduce((sum, r) => sum + Number(r.taxAmount ?? 0), 0).toFixed(2),
        ),
      },
    ].filter((row) => row.amount > 0);
  }, [invoiceTotals, data.taxReports]);

  const pendingLeaves = data.leaveRequests.filter((l) => l.status === 'PENDING');
  const activeEmployees = data.employees.filter((e) => e.status === 'active');
  const pendingInvestigations = data.investigations.filter((i) => i.status === 'PENDING');
  const pendingDeductions = data.assetDeductions.filter((d) => d.status === 'PENDING');
  const delayedTasks = data.myTasks.filter(
    (t) => t.delayed || (t.status !== 'COMPLETED' && t.endsOn < todayIsoDate()),
  );
  const criticalTasks = data.myTasks.filter((t) => t.isCritical || t.critical);
  const activeCustodies = data.custodies.filter((c) => c.status === 'ACTIVE');
  const incidentCustodies = data.custodies.filter((c) => c.status === 'LOST' || c.status === 'DAMAGED');

  return (
    <div className="space-y-4">
      <PageHeader
        title={`${user?.customRoleName || ROLE_LABELS[role]} Dashboard`}
        description="Live operational metrics scoped to your tenant and effective permissions."
        actions={
          <Button variant="outline" size="sm" onClick={loadDashboard} loading={loading}>
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
        }
      />

      {error && <ErrorState message={error} onRetry={loadDashboard} />}

      {/* ========================= COMPANY ADMIN ========================= */}
      {role === 'ADMIN' && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <KpiCard
              label="Active Projects"
              value={data.projects.length}
              subtext="Tenant construction projects"
              loading={loading}
            />
            <KpiCard
              label="Active Workforce"
              value={activeEmployees.length}
              subtext={`${data.employees.length} total employees`}
              loading={loading}
            />
            <KpiCard
              label="Invoiced Volume"
              value={formatAED(invoiceTotals.total)}
              subtext={`${data.invoices.length} invoices · VAT ${formatAED(invoiceTotals.vat)}`}
              loading={loading}
            />
            <KpiCard
              label="Available Assets"
              value={data.assetSummary?.available ?? 0}
              subtext={`${data.assetSummary?.assigned ?? 0} assigned · ${pendingDeductions.length} pending deductions`}
              tone="accent"
              loading={loading}
            />
          </div>

          <div className="grid lg:grid-cols-2 gap-4">
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Projects by Status</CardTitle>
                  <CardDescription>Distribution across active tenant projects</CardDescription>
                </div>
                <Link to="/projects" className="text-[12px] font-medium text-[#0C1B33] hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0">
                  View all <ArrowRight className="h-3 w-3" />
                </Link>
              </CardHeader>
              <CardContent className="h-64">
                {loading ? (
                  <Skeleton className="h-full w-full" />
                ) : projectStatusChart.length === 0 ? (
                  <EmptyState title="No projects yet" description="Create your first project to track status distribution." />
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart aria-label="Projects by status chart">
                      <Pie
                        data={projectStatusChart}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={52}
                        outerRadius={82}
                        paddingAngle={2}
                        isAnimationActive={false}
                      >
                        {projectStatusChart.map((_, idx) => (
                          <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Finance, VAT & Tax Overview (AED)</CardTitle>
                  <CardDescription>Aggregated totals across issued invoices and corporate tax periods</CardDescription>
                </div>
                <Link to="/finance/invoices" className="text-[12px] font-medium text-[#0C1B33] hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0">
                  Finance <ArrowRight className="h-3 w-3" />
                </Link>
              </CardHeader>
              <CardContent className="h-64">
                {loading ? (
                  <Skeleton className="h-full w-full" />
                ) : financeOverviewChart.length === 0 ? (
                  <EmptyState title="No financial records" description="Issued invoices and corporate tax reports will appear here." />
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={financeOverviewChart} aria-label="Finance overview bar chart">
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip formatter={(val: unknown) => formatAED(Number(val))} />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar dataKey="amount" name="Amount (AED)" fill="#0C1B33" radius={[3, 3, 0, 0]} isAnimationActive={false} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="grid lg:grid-cols-2 gap-4">
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Workforce & Payroll Summary</CardTitle>
                  <CardDescription>30-day attendance logs and recent payroll sheets</CardDescription>
                </div>
              </CardHeader>
              <CardContent className="space-y-2.5 text-[12.5px]">
                <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-600">Attendance logs (last 30 days)</span>
                  <span className="font-semibold tabular-nums">{data.attendanceRecords.length}</span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-600">Pending leave approvals</span>
                  <span className="font-semibold tabular-nums">{pendingLeaves.length}</span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-600">Documents expiring within 45 days</span>
                  <span className="font-semibold tabular-nums text-amber-700">{expiringDocuments.length}</span>
                </div>
                <div className="flex items-center justify-between py-1.5">
                  <span className="text-slate-600">Payroll runs on record</span>
                  <span className="font-semibold tabular-nums">{data.payrollRuns.length}</span>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Recent Activity & Alerts</CardTitle>
                  <CardDescription>Latest alerts and workflow updates across your tenant</CardDescription>
                </div>
              </CardHeader>
              <CardContent>
                {loading ? (
                  <Skeleton className="h-36 w-full" />
                ) : data.notifications.length === 0 ? (
                  <EmptyState title="No recent alerts" description="System and workflow alerts will appear here." />
                ) : (
                  <ul className="divide-y divide-slate-100 text-[12px]">
                    {data.notifications.slice(0, 6).map((n) => (
                      <li key={n.id} className="py-2 flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          {n.title && <div className="font-medium text-slate-900">{n.title}</div>}
                          <div className="text-slate-600 truncate">{n.message}</div>
                        </div>
                        <span className="text-[11px] text-slate-400 whitespace-nowrap tabular-nums">
                          {formatDateTime(n.createdAt)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}

      {/* ========================= HR MANAGER ========================= */}
      {role === 'HR' && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <KpiCard
              label="Active Employees"
              value={activeEmployees.length}
              subtext={`${data.employees.length - activeEmployees.length} inactive`}
              loading={loading}
            />
            <KpiCard
              label="Pending Leave Requests"
              value={pendingLeaves.length}
              subtext={`${data.leaveRequests.length} total requests`}
              tone={pendingLeaves.length > 0 ? 'warning' : 'default'}
              loading={loading}
            />
            <KpiCard
              label="Shift Assignments"
              value={data.shiftAssignments.length}
              subtext="Active & scheduled assignments"
              loading={loading}
            />
            <KpiCard
              label="Upcoming Document Expiries"
              value={expiringDocuments.length}
              subtext="Expiring within 45 days"
              tone={expiringDocuments.length > 0 ? 'danger' : 'success'}
              loading={loading}
            />
          </div>

          <div className="grid lg:grid-cols-2 gap-4">
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Pending Leave Approvals</CardTitle>
                  <CardDescription>Annual and sick leave requests awaiting HR decision</CardDescription>
                </div>
                <Link to="/hr/leave" className="text-[12px] font-medium text-[#0C1B33] hover:underline whitespace-nowrap shrink-0">
                  Manage leave
                </Link>
              </CardHeader>
              <CardContent className="p-0">
                {pendingLeaves.length === 0 ? (
                  <EmptyState title="No pending leave requests" description="All submitted leave requests have been reviewed." />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-[12px]">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-600">
                          <th className="py-2 px-3 font-medium">Employee</th>
                          <th className="py-2 px-3 font-medium">Type</th>
                          <th className="py-2 px-3 font-medium">Dates</th>
                          <th className="py-2 px-3 font-medium">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {pendingLeaves.slice(0, 6).map((lv) => (
                          <tr key={lv.id}>
                            <td className="py-2 px-3 font-medium text-slate-900">
                              {lv.employee?.name || lv.employeeId || 'Employee'}
                            </td>
                            <td className="py-2 px-3">{lv.leaveType || 'MEDICAL'}</td>
                            <td className="py-2 px-3 tabular-nums">
                              {formatDisplayDate(lv.startsOn)} – {formatDisplayDate(lv.endsOn)}
                            </td>
                            <td className="py-2 px-3">
                              <StatusBadge status={lv.status} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Document Expiry Alerts</CardTitle>
                  <CardDescription>Employee documents expiring within 45 days or already expired</CardDescription>
                </div>
                <Link to="/hr/documents" className="text-[12px] font-medium text-[#0C1B33] hover:underline whitespace-nowrap shrink-0">
                  All documents
                </Link>
              </CardHeader>
              <CardContent className="p-0">
                {expiringDocuments.length === 0 ? (
                  <EmptyState title="No upcoming expiries" description="No tracked employee documents expire in the next 45 days." />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-[12px]">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-600">
                          <th className="py-2 px-3 font-medium">Employee</th>
                          <th className="py-2 px-3 font-medium">Document</th>
                          <th className="py-2 px-3 font-medium">Expires On</th>
                          <th className="py-2 px-3 font-medium">Alert</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {expiringDocuments.slice(0, 6).map((doc) => (
                          <tr key={doc.id}>
                            <td className="py-2 px-3 font-medium text-slate-900">
                              {doc.employee?.name || doc.employeeId}
                            </td>
                            <td className="py-2 px-3">{doc.documentType}</td>
                            <td className="py-2 px-3 tabular-nums">{formatDisplayDate(doc.expiresOn)}</td>
                            <td className="py-2 px-3">
                              <StatusBadge
                                status={doc.daysLeft < 0 ? 'EXPIRED' : 'PENDING'}
                                label={doc.daysLeft < 0 ? `Expired ${Math.abs(doc.daysLeft)}d ago` : `${doc.daysLeft}d left`}
                              />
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
        </>
      )}

      {/* ========================= FINANCE MANAGER ========================= */}
      {role === 'FINANCE_MANAGER' && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <KpiCard
              label="Payroll Runs"
              value={data.payrollRuns.length}
              subtext={`${data.payrollRuns.filter((r) => r.status === 'FINALIZED').length} finalized`}
              loading={loading}
            />
            <KpiCard
              label="Pending Asset Deductions"
              value={pendingDeductions.length}
              subtext={`${data.adjustments.length} payroll adjustments`}
              tone={pendingDeductions.length > 0 ? 'warning' : 'default'}
              loading={loading}
            />
            <KpiCard
              label="Invoices & Output VAT"
              value={formatAED(invoiceTotals.total)}
              subtext={`VAT: ${formatAED(invoiceTotals.vat)}`}
              loading={loading}
            />
            <KpiCard
              label="Corporate Tax Reports"
              value={data.taxReports.length}
              subtext={formatAED(data.taxReports.reduce((s, t) => s + Number(t.taxAmount ?? 0), 0))}
              tone="accent"
              loading={loading}
            />
          </div>

          <div className="grid lg:grid-cols-2 gap-4">
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Revenue, VAT & Corporate Tax (AED)</CardTitle>
                  <CardDescription>Aggregated from issued client invoices and corporate tax periods</CardDescription>
                </div>
              </CardHeader>
              <CardContent className="h-64">
                {financeOverviewChart.length === 0 ? (
                  <EmptyState title="No financial data yet" description="Issue invoices or submit corporate tax periods to view metrics." />
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={financeOverviewChart} aria-label="Finance manager bar chart">
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip formatter={(val: unknown) => formatAED(Number(val))} />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar dataKey="amount" name="AED" fill="#EA580C" radius={[3, 3, 0, 0]} isAnimationActive={false} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Recent Payroll Sheets</CardTitle>
                  <CardDescription>Review and finalization status across client companies</CardDescription>
                </div>
                <Link to="/finance/payroll" className="text-[12px] font-medium text-[#0C1B33] hover:underline whitespace-nowrap shrink-0">
                  Open payroll
                </Link>
              </CardHeader>
              <CardContent className="p-0">
                {data.payrollRuns.length === 0 ? (
                  <EmptyState title="No payroll runs found" description="Select a company in Payroll to prepare or review a sheet." />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-[12px]">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-600">
                          <th className="py-2 px-3 font-medium">Period</th>
                          <th className="py-2 px-3 font-medium">Status</th>
                          <th className="py-2 px-3 font-medium text-right">Net Payable</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {data.payrollRuns.slice(0, 6).map((run) => (
                          <tr key={run.id}>
                            <td className="py-2 px-3 font-medium tabular-nums">
                              {run.year}-{String(run.month).padStart(2, '0')}
                            </td>
                            <td className="py-2 px-3">
                              <StatusBadge status={run.status} />
                            </td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums">
                              {formatAED(run.totalPayable ?? run.totalNet)}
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
        </>
      )}

      {/* ========================= PROJECT MANAGER ========================= */}
      {role === 'PROJECT_MANAGER' && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <KpiCard
              label="Assigned Projects"
              value={data.projects.length}
              subtext="Enrolled tenant projects only"
              loading={loading}
            />
            <KpiCard
              label="My Tasks"
              value={data.myTasks.length}
              subtext={`${data.myTasks.filter((t) => t.status === 'COMPLETED').length} completed`}
              loading={loading}
            />
            <KpiCard
              label="Delayed & Critical Tasks"
              value={`${delayedTasks.length} / ${criticalTasks.length}`}
              subtext="Delayed / backend critical path"
              tone={delayedTasks.length > 0 ? 'danger' : 'default'}
              loading={loading}
            />
            <KpiCard
              label="Own Attendance Logs"
              value={data.attendanceRecords.length}
              subtext="Last 30 days (own records only)"
              loading={loading}
            />
          </div>

          <div className="grid lg:grid-cols-2 gap-4">
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Assigned Projects</CardTitle>
                  <CardDescription>Open project details or launch the Gantt workspace</CardDescription>
                </div>
                <Link to="/projects" className="text-[12px] font-medium text-[#0C1B33] hover:underline whitespace-nowrap shrink-0">
                  All projects
                </Link>
              </CardHeader>
              <CardContent className="p-0">
                {data.projects.length === 0 ? (
                  <EmptyState title="No assigned projects" description="You will see projects here once enrolled by an Admin or HR." />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-[12px]">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-600">
                          <th className="py-2 px-3 font-medium">Project</th>
                          <th className="py-2 px-3 font-medium">Site</th>
                          <th className="py-2 px-3 font-medium text-right">Workspace</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {data.projects.slice(0, 6).map((p) => (
                          <tr key={p.id}>
                            <td className="py-2 px-3 font-medium text-slate-900">{p.name}</td>
                            <td className="py-2 px-3 text-slate-600">{p.site?.name || p.siteId}</td>
                            <td className="py-2 px-3 text-right space-x-2 whitespace-nowrap">
                              <Link to={`/projects/${p.id}`} className="text-[#0C1B33] hover:underline font-medium">
                                Details
                              </Link>
                              <Link to={`/projects/${p.id}/gantt`} className="text-[#EA580C] hover:underline font-medium">
                                Gantt
                              </Link>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Task Status Breakdown</CardTitle>
                  <CardDescription>Tasks assigned to you across enrolled projects</CardDescription>
                </div>
                <Link to="/projects/my-tasks" className="text-[12px] font-medium text-[#0C1B33] hover:underline whitespace-nowrap shrink-0">
                  My tasks
                </Link>
              </CardHeader>
              <CardContent className="h-60">
                {taskStatusChart.length === 0 ? (
                  <EmptyState title="No assigned tasks" description="Assigned tasks will display status metrics here." />
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart aria-label="Task status distribution">
                      <Pie data={taskStatusChart} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={48} outerRadius={78} isAnimationActive={false}>
                        {taskStatusChart.map((_, idx) => (
                          <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}

      {/* ========================= INVENTORY MANAGER ========================= */}
      {role === 'INVENTORY_MANAGER' && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <KpiCard
              label="Available Assets"
              value={data.assetSummary?.available ?? 0}
              subtext={`${data.assetSummary?.total ?? 0} total catalogued`}
              tone="success"
              loading={loading}
            />
            <KpiCard
              label="Assigned Assets"
              value={data.assetSummary?.assigned ?? activeCustodies.length}
              subtext="Active employee custodies"
              loading={loading}
            />
            <KpiCard
              label="Lost / Damaged Incidents"
              value={incidentCustodies.length}
              subtext="Reported custody closures"
              tone={incidentCustodies.length > 0 ? 'danger' : 'default'}
              loading={loading}
            />
            <KpiCard
              label="Pending Investigations"
              value={pendingInvestigations.length}
              subtext="Awaiting negligence determination"
              tone={pendingInvestigations.length > 0 ? 'warning' : 'default'}
              loading={loading}
            />
          </div>

          <div className="grid lg:grid-cols-2 gap-4">
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Asset Availability Breakdown</CardTitle>
                  <CardDescription>Live availability and custody breakdown</CardDescription>
                </div>
                <Link to="/inventory/assign" className="text-[12px] font-medium text-[#EA580C] hover:underline whitespace-nowrap shrink-0">
                  Assign asset
                </Link>
              </CardHeader>
              <CardContent className="h-64">
                {assetDistributionChart.length === 0 ? (
                  <EmptyState title="No inventory summary" description="Create assets to track availability and custody." />
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart aria-label="Asset status breakdown">
                      <Pie data={assetDistributionChart} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={50} outerRadius={80} isAnimationActive={false}>
                        {assetDistributionChart.map((_, idx) => (
                          <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Open Investigations</CardTitle>
                  <CardDescription>Pending negligence determinations</CardDescription>
                </div>
                <Link to="/inventory/investigations" className="text-[12px] font-medium text-[#0C1B33] hover:underline whitespace-nowrap shrink-0">
                  Review all
                </Link>
              </CardHeader>
              <CardContent className="p-0">
                {pendingInvestigations.length === 0 ? (
                  <EmptyState title="No pending investigations" description="Reported lost or damaged asset cases will appear here." />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-[12px]">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-600">
                          <th className="py-2 px-3 font-medium">Asset</th>
                          <th className="py-2 px-3 font-medium">Employee</th>
                          <th className="py-2 px-3 font-medium text-right">Incident Value</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {pendingInvestigations.slice(0, 6).map((inv) => (
                          <tr key={inv.id}>
                            <td className="py-2 px-3 font-medium">{inv.asset?.name || inv.custody?.asset?.name || inv.id}</td>
                            <td className="py-2 px-3">{inv.employee?.name || inv.custody?.employee?.name || '—'}</td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums">
                              {inv.incidentValue !== undefined && inv.incidentValue !== null ? formatAED(inv.incidentValue) : '—'}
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
        </>
      )}

      {/* ========================= EMPLOYEE ========================= */}
      {role === 'EMPLOYEE' && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <KpiCard
              label="Attendance Status"
              value={data.currentAttendance?.activeSession || data.currentAttendance?.checkedIn ? 'Checked In' : 'Not Checked In'}
              subtext={data.currentAttendance?.activeSession?.siteName || 'Open My Attendance for check-in'}
              tone={data.currentAttendance?.activeSession || data.currentAttendance?.checkedIn ? 'success' : 'default'}
              loading={loading}
            />
            <KpiCard
              label="Assigned Shifts"
              value={data.myShifts.length}
              subtext="Active site shift schedule"
              loading={loading}
            />
            <KpiCard
              label="My Leave Requests"
              value={data.myLeave.length}
              subtext={`${data.myLeave.filter((l) => l.status === 'PENDING').length} pending review`}
              loading={loading}
            />
            <KpiCard
              label="Assigned Tasks"
              value={data.myTasks.length}
              subtext={`${data.myPayslips.length} payslips available`}
              tone="accent"
              loading={loading}
            />
          </div>

          <div className="grid lg:grid-cols-2 gap-4">
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>My Assigned Tasks</CardTitle>
                  <CardDescription>Tasks assigned to you across projects</CardDescription>
                </div>
                <Link to="/projects/my-tasks" className="text-[12px] font-medium text-[#0C1B33] hover:underline whitespace-nowrap shrink-0">
                  View all
                </Link>
              </CardHeader>
              <CardContent className="p-0">
                {data.myTasks.length === 0 ? (
                  <EmptyState title="No tasks assigned" description="Tasks assigned by your Project Manager will appear here." />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-[12px]">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-600">
                          <th className="py-2 px-3 font-medium">Task</th>
                          <th className="py-2 px-3 font-medium">Schedule</th>
                          <th className="py-2 px-3 font-medium">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {data.myTasks.slice(0, 6).map((t) => (
                          <tr key={t.id}>
                            <td className="py-2 px-3 font-medium text-slate-900">{t.title}</td>
                            <td className="py-2 px-3 tabular-nums">
                              {formatDisplayDate(t.startsOn)} – {formatDisplayDate(t.endsOn)}
                            </td>
                            <td className="py-2 px-3">
                              <StatusBadge status={t.status} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Recent Leave & Shifts</CardTitle>
                  <CardDescription>Quick overview of your submitted requests and active shifts</CardDescription>
                </div>
                <Link to="/attendance/my-attendance" className="text-[12px] font-medium text-[#EA580C] hover:underline whitespace-nowrap shrink-0">
                  My attendance
                </Link>
              </CardHeader>
              <CardContent className="space-y-2.5 text-[12px]">
                {data.myShifts.slice(0, 3).map((s) => (
                  <div key={s.id} className="flex items-center justify-between py-1.5 border-b border-slate-100">
                    <div>
                      <div className="font-medium text-slate-900">{s.shift?.name || 'Assigned Shift'}</div>
                      <div className="text-slate-500">
                        {s.shift?.startTime} – {s.shift?.endTime} ({s.shift?.timeZone || 'UTC'})
                      </div>
                    </div>
                    <span className="tabular-nums text-slate-500">From {formatDisplayDate(s.startsOn)}</span>
                  </div>
                ))}
                {data.myLeave.slice(0, 3).map((l) => (
                  <div key={l.id} className="flex items-center justify-between py-1.5 border-b border-slate-100 last:border-0">
                    <div>
                      <div className="font-medium text-slate-900">{l.leaveType || 'Leave'} Request</div>
                      <div className="text-slate-500 tabular-nums">
                        {formatDisplayDate(l.startsOn)} – {formatDisplayDate(l.endsOn)}
                      </div>
                    </div>
                    <StatusBadge status={l.status} />
                  </div>
                ))}
                {data.myShifts.length === 0 && data.myLeave.length === 0 && (
                  <EmptyState title="No shifts or leave history" description="Your assigned shifts and leave requests will appear here." />
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
