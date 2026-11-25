import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
import { extractApiError } from '../../api/client';
import {
  attendanceApi,
  companiesApi,
  financeApi,
  inventoryApi,
  leaveApi,
  payrollApi,
  projectsApi,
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
  Input,
  KpiCard,
  Label,
  PageHeader,
  Select,
  StatusBadge,
  TableSkeleton,
  Tabs,
} from '../../components/ui/primitives';
import { useAuth } from '../../context/AuthContext';
import type {
  AssetCustody,
  AssetSummary,
  AttendanceRecord,
  Company,
  CorporateTaxReport,
  Invoice,
  LeaveRequest,
  PayrollRun,
  Project,
  VatReport,
} from '../../types/api';
import { addDays, formatAED, formatDisplayDate, monthNumberToName, todayIsoDate } from '../../utils/format';

type ReportTab = 'projects' | 'attendance' | 'payroll' | 'inventory' | 'finance';

const CHART_COLORS = ['#0C1B33', '#EA580C', '#0284C7', '#16A34A', '#D97706', '#64748B'];

export function ReportsPage() {
  const { can } = useAuth();

  const availableTabs = useMemo(() => {
    const tabs: Array<{ id: ReportTab; label: string }> = [];
    if (can('project.read')) tabs.push({ id: 'projects', label: 'Projects & Tasks' });
    if (can(['attendance.read', 'leave.review'])) tabs.push({ id: 'attendance', label: 'Attendance & Leave' });
    if (can('payroll.read')) tabs.push({ id: 'payroll', label: 'Payroll' });
    if (can('inventory.read')) tabs.push({ id: 'inventory', label: 'Inventory & Custody' });
    if (can('invoice.read')) tabs.push({ id: 'finance', label: 'Invoices, VAT & Tax' });
    return tabs;
  }, [can]);

  const [activeTab, setActiveTab] = useState<ReportTab>(() => availableTabs[0]?.id ?? 'projects');

  // Shared date window
  const [fromDate, setFromDate] = useState(() => addDays(todayIsoDate(), -30));
  const [toDate, setToDate] = useState(() => todayIsoDate());

  // Tab states
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [projectsError, setProjectsError] = useState<string | null>(null);

  const [attendanceRows, setAttendanceRows] = useState<AttendanceRecord[]>([]);
  const [leaveRows, setLeaveRows] = useState<LeaveRequest[]>([]);
  const [attLoading, setAttLoading] = useState(false);
  const [attError, setAttError] = useState<string | null>(null);

  const [companies, setCompanies] = useState<Company[]>([]);
  const [payrollCompanyId, setPayrollCompanyId] = useState('');
  const [payrollRuns, setPayrollRuns] = useState<PayrollRun[]>([]);
  const [payrollLoading, setPayrollLoading] = useState(false);
  const [payrollError, setPayrollError] = useState<string | null>(null);

  const [assetSummary, setAssetSummary] = useState<AssetSummary | null>(null);
  const [custodies, setCustodies] = useState<AssetCustody[]>([]);
  const [invLoading, setInvLoading] = useState(false);
  const [invError, setInvError] = useState<string | null>(null);

  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [vatReport, setVatReport] = useState<VatReport | null>(null);
  const [taxReports, setTaxReports] = useState<CorporateTaxReport[]>([]);
  const [finLoading, setFinLoading] = useState(false);
  const [finError, setFinError] = useState<string | null>(null);

  useEffect(() => {
    if (availableTabs.length > 0 && !availableTabs.some((t) => t.id === activeTab)) {
      setActiveTab(availableTabs[0].id);
    }
  }, [availableTabs, activeTab]);

  const loadProjects = useCallback(async () => {
    setProjectsLoading(true);
    setProjectsError(null);
    try {
      const [active, archived] = await Promise.all([
        projectsApi.list(false),
        projectsApi.list(true).catch(() => [] as Project[]),
      ]);
      const seen = new Set(active.map((p) => p.id));
      setProjects([...active, ...archived.filter((p) => !seen.has(p.id))]);
    } catch (err) {
      setProjectsError(extractApiError(err).message);
    } finally {
      setProjectsLoading(false);
    }
  }, []);

  const loadAttendance = useCallback(async () => {
    setAttLoading(true);
    setAttError(null);
    try {
      const [att, lv] = await Promise.all([
        can('attendance.read') ? attendanceApi.report({ from: fromDate, to: toDate }) : Promise.resolve([]),
        can('leave.review') ? leaveApi.listAll() : Promise.resolve([]),
      ]);
      setAttendanceRows(att);
      setLeaveRows(lv);
    } catch (err) {
      setAttError(extractApiError(err).message);
    } finally {
      setAttLoading(false);
    }
  }, [can, fromDate, toDate]);

  const loadPayrollCompanies = useCallback(async () => {
    try {
      const list = await companiesApi.list();
      setCompanies(list);
      if (list.length > 0 && !payrollCompanyId) {
        setPayrollCompanyId(list[0].id);
      }
    } catch {
      // handled in payroll fetch
    }
  }, [payrollCompanyId]);

  const loadPayroll = useCallback(async () => {
    if (!payrollCompanyId) return;
    setPayrollLoading(true);
    setPayrollError(null);
    try {
      const runs = await payrollApi.list(payrollCompanyId);
      setPayrollRuns(runs);
    } catch (err) {
      setPayrollError(extractApiError(err).message);
    } finally {
      setPayrollLoading(false);
    }
  }, [payrollCompanyId]);

  const loadInventory = useCallback(async () => {
    setInvLoading(true);
    setInvError(null);
    try {
      const [summary, custodyList] = await Promise.all([
        inventoryApi.assetSummary(),
        inventoryApi.listCustodies(0),
      ]);
      setAssetSummary(summary);
      setCustodies(custodyList);
    } catch (err) {
      setInvError(extractApiError(err).message);
    } finally {
      setInvLoading(false);
    }
  }, []);

  const loadFinance = useCallback(async () => {
    setFinLoading(true);
    setFinError(null);
    try {
      const [invList, vat, tax] = await Promise.all([
        financeApi.listInvoices(),
        financeApi.vatReport(fromDate, toDate).catch(() => null),
        financeApi.listCorporateTax().catch(() => [] as CorporateTaxReport[]),
      ]);
      setInvoices(invList);
      setVatReport(vat);
      setTaxReports(tax);
    } catch (err) {
      setFinError(extractApiError(err).message);
    } finally {
      setFinLoading(false);
    }
  }, [fromDate, toDate]);

  useEffect(() => {
    if (activeTab === 'projects') void loadProjects();
    if (activeTab === 'attendance') void loadAttendance();
    if (activeTab === 'payroll') void loadPayrollCompanies();
    if (activeTab === 'inventory') void loadInventory();
    if (activeTab === 'finance') void loadFinance();
  }, [activeTab, loadProjects, loadAttendance, loadPayrollCompanies, loadInventory, loadFinance]);

  useEffect(() => {
    if (activeTab === 'payroll' && payrollCompanyId) {
      void loadPayroll();
    }
  }, [activeTab, payrollCompanyId, loadPayroll]);

  const projectStatusChart = useMemo(() => {
    const counts: Record<string, number> = {};
    projects.forEach((p) => {
      const status = p.archived ? 'Archived' : p.status || 'Active';
      counts[status] = (counts[status] ?? 0) + 1;
    });
    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  }, [projects]);

  const assetChartData = useMemo(() => {
    if (!assetSummary) return [];
    return [
      { name: 'Available', value: assetSummary.available ?? 0 },
      { name: 'Assigned', value: assetSummary.assigned ?? 0 },
      { name: 'Lost', value: assetSummary.lost ?? 0 },
      { name: 'Damaged', value: assetSummary.damaged ?? 0 },
      { name: 'Under Repair', value: assetSummary.underRepair ?? 0 },
    ].filter((d) => d.value > 0);
  }, [assetSummary]);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Operations & Finance Reports"
        description="Live cross-module analytics filtered to your effective permissions."
      />

      {availableTabs.length === 0 ? (
        <EmptyState
          title="No reporting modules enabled"
          description="Your current role does not have reporting read permissions."
        />
      ) : (
        <>
          <Tabs
            active={activeTab}
            onChange={(id) => setActiveTab(id as ReportTab)}
            tabs={availableTabs}
          />

          {/* PROJECTS REPORT */}
          {activeTab === 'projects' && (
            <div className="space-y-4">
              {projectsError ? (
                <ErrorState message={projectsError} onRetry={loadProjects} />
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <KpiCard label="Total Projects" value={projects.length} loading={projectsLoading} />
                    <KpiCard
                      label="Active Projects"
                      value={projects.filter((p) => !p.archived).length}
                      tone="success"
                      loading={projectsLoading}
                    />
                    <KpiCard
                      label="Archived Projects"
                      value={projects.filter((p) => p.archived).length}
                      loading={projectsLoading}
                    />
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                    <Card>
                      <CardHeader>
                        <CardTitle>Projects by Status</CardTitle>
                      </CardHeader>
                      <CardContent>
                        {projectStatusChart.length === 0 ? (
                          <EmptyState title="No project data" description="No projects available to chart." />
                        ) : (
                          <div className="h-60" role="img" aria-label="Projects by status donut chart">
                            <ResponsiveContainer width="100%" height="100%">
                              <PieChart>
                                <Pie
                                  data={projectStatusChart}
                                  dataKey="value"
                                  nameKey="name"
                                  cx="50%"
                                  cy="50%"
                                  innerRadius={48}
                                  outerRadius={78}
                                  paddingAngle={2}
                                  isAnimationActive={false}
                                >
                                  {projectStatusChart.map((entry, idx) => (
                                    <Cell key={entry.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                                  ))}
                                </Pie>
                                <Tooltip />
                                <Legend />
                              </PieChart>
                            </ResponsiveContainer>
                          </div>
                        )}
                      </CardContent>
                    </Card>

                    <Card className="lg:col-span-2">
                      <CardHeader>
                        <CardTitle>Project Portfolio Overview</CardTitle>
                      </CardHeader>
                      {projectsLoading ? (
                        <TableSkeleton rows={5} cols={4} />
                      ) : projects.length === 0 ? (
                        <EmptyState title="No projects" description="No projects returned by backend." />
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse">
                            <thead>
                              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase text-slate-500">
                                <th className="py-2 px-4">Project</th>
                                <th className="py-2 px-4">Client</th>
                                <th className="py-2 px-4">Site</th>
                                <th className="py-2 px-4">Status</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 text-[12.5px]">
                              {projects.map((p) => (
                                <tr key={p.id}>
                                  <td className="py-2 px-4 font-medium text-slate-900">{p.name}</td>
                                  <td className="py-2 px-4 text-slate-700">{p.company?.name || p.companyId}</td>
                                  <td className="py-2 px-4 text-slate-700">{p.site?.name || p.siteId}</td>
                                  <td className="py-2 px-4">
                                    <StatusBadge status={p.archived ? 'INACTIVE' : p.status || 'ACTIVE'} />
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </Card>
                  </div>
                </>
              )}
            </div>
          )}

          {/* ATTENDANCE & LEAVE REPORT */}
          {activeTab === 'attendance' && (
            <div className="space-y-4">
              <Card>
                <CardHeader className="flex-wrap gap-3">
                  <div>
                    <CardTitle>Attendance & Leave Window</CardTitle>
                    <CardDescription>Query live attendance logs for a date range.</CardDescription>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <Label htmlFor="rep-from" className="mb-0">
                      From
                    </Label>
                    <Input
                      id="rep-from"
                      type="date"
                      value={fromDate}
                      onChange={(e) => setFromDate(e.target.value)}
                      className="w-36"
                    />
                    <Label htmlFor="rep-to" className="mb-0">
                      To
                    </Label>
                    <Input
                      id="rep-to"
                      type="date"
                      value={toDate}
                      onChange={(e) => setToDate(e.target.value)}
                      className="w-36"
                    />
                    <Button variant="primary" size="sm" onClick={() => void loadAttendance()} loading={attLoading}>
                      Refresh
                    </Button>
                  </div>
                </CardHeader>
                {attError ? (
                  <CardContent>
                    <ErrorState message={attError} onRetry={loadAttendance} />
                  </CardContent>
                ) : attLoading ? (
                  <TableSkeleton rows={5} cols={5} />
                ) : (
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <KpiCard label="Attendance Records" value={attendanceRows.length} />
                      <KpiCard
                        label="Pending Leave Requests"
                        value={leaveRows.filter((l) => l.status === 'PENDING').length}
                        tone="warning"
                      />
                      <KpiCard
                        label="Approved Leave Requests"
                        value={leaveRows.filter((l) => l.status === 'APPROVED').length}
                        tone="success"
                      />
                    </div>
                    {attendanceRows.length === 0 ? (
                      <EmptyState
                        title="No attendance records in period"
                        description="Adjust the date filter above to inspect another period."
                      />
                    ) : (
                      <div className="overflow-x-auto border border-slate-200 rounded-md">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase text-slate-500">
                              <th className="py-2 px-3">Employee</th>
                              <th className="py-2 px-3">Site</th>
                              <th className="py-2 px-3">Date</th>
                              <th className="py-2 px-3">Mode</th>
                              <th className="py-2 px-3">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 text-[12px]">
                            {attendanceRows.slice(0, 50).map((row) => (
                              <tr key={row.id}>
                                <td className="py-2 px-3 font-medium text-slate-900">
                                  {row.employee?.name || row.employeeName || row.employeeId || '—'}
                                </td>
                                <td className="py-2 px-3 text-slate-700">
                                  {row.site?.name || row.siteName || '—'}
                                </td>
                                <td className="py-2 px-3 tabular-nums">
                                  {formatDisplayDate(row.date || row.checkedInAt)}
                                </td>
                                <td className="py-2 px-3">
                                  <StatusBadge status={row.mode || 'MANUAL'} />
                                </td>
                                <td className="py-2 px-3">
                                  <StatusBadge status={row.status || (row.checkedOutAt ? 'COMPLETED' : 'ACTIVE')} />
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </CardContent>
                )}
              </Card>
            </div>
          )}

          {/* PAYROLL REPORT */}
          {activeTab === 'payroll' && (
            <Card>
              <CardHeader className="flex-wrap gap-3">
                <CardTitle>Payroll Run Summary</CardTitle>
                <Select
                  value={payrollCompanyId}
                  onChange={(e) => setPayrollCompanyId(e.target.value)}
                  aria-label="Filter payroll report by company"
                  className="w-60"
                >
                  <option value="">Select company...</option>
                  {companies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </CardHeader>
              {payrollError ? (
                <CardContent>
                  <ErrorState message={payrollError} onRetry={loadPayroll} />
                </CardContent>
              ) : payrollLoading ? (
                <TableSkeleton rows={5} cols={5} />
              ) : payrollRuns.length === 0 ? (
                <EmptyState
                  title="No payroll runs found"
                  description="Select a client company with recorded payroll runs."
                />
              ) : (
                <CardContent className="space-y-4">
                  <div className="h-60" role="img" aria-label="Payroll net payable by period bar chart">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={payrollRuns.slice(0, 12).map((r) => ({
                          period: `${monthNumberToName(r.month).slice(0, 3)} ${r.year}`,
                          Gross: Number(r.totalGross ?? 0),
                          Net: Number(r.totalNet ?? r.totalPayable ?? 0),
                        }))}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                        <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip formatter={(val: unknown) => formatAED(Number(val))} />
                        <Legend />
                        <Bar dataKey="Gross" fill="#0C1B33" radius={[3, 3, 0, 0]} isAnimationActive={false} />
                        <Bar dataKey="Net" fill="#EA580C" radius={[3, 3, 0, 0]} isAnimationActive={false} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="overflow-x-auto border border-slate-200 rounded-md">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase text-slate-500">
                          <th className="py-2 px-3">Period</th>
                          <th className="py-2 px-3">Status</th>
                          <th className="py-2 px-3 text-right">Total Gross</th>
                          <th className="py-2 px-3 text-right">Total Net / Payable</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-[12px]">
                        {payrollRuns.map((run) => (
                          <tr key={run.id}>
                            <td className="py-2 px-3 font-medium">
                              {monthNumberToName(run.month)} {run.year}
                            </td>
                            <td className="py-2 px-3">
                              <StatusBadge status={run.status} />
                            </td>
                            <td className="py-2 px-3 text-right tabular-nums">{formatAED(run.totalGross)}</td>
                            <td className="py-2 px-3 text-right tabular-nums font-semibold">
                              {formatAED(run.totalPayable ?? run.totalNet)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              )}
            </Card>
          )}

          {/* INVENTORY REPORT */}
          {activeTab === 'inventory' && (
            <div className="space-y-4">
              {invError ? (
                <ErrorState message={invError} onRetry={loadInventory} />
              ) : (
                <>
                  <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                    <KpiCard label="Total Assets" value={assetSummary?.total ?? 0} loading={invLoading} />
                    <KpiCard
                      label="Available"
                      value={assetSummary?.available ?? 0}
                      tone="success"
                      loading={invLoading}
                    />
                    <KpiCard label="Assigned" value={assetSummary?.assigned ?? 0} loading={invLoading} />
                    <KpiCard
                      label="Lost"
                      value={assetSummary?.lost ?? 0}
                      tone="danger"
                      loading={invLoading}
                    />
                    <KpiCard
                      label="Damaged / Repair"
                      value={(assetSummary?.damaged ?? 0) + (assetSummary?.underRepair ?? 0)}
                      tone="warning"
                      loading={invLoading}
                    />
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                    <Card>
                      <CardHeader>
                        <CardTitle>Asset Status Breakdown</CardTitle>
                      </CardHeader>
                      <CardContent>
                        {assetChartData.length === 0 ? (
                          <EmptyState title="No asset summary" description="No asset data available." />
                        ) : (
                          <div className="h-60" role="img" aria-label="Asset status breakdown chart">
                            <ResponsiveContainer width="100%" height="100%">
                              <PieChart>
                                <Pie
                                  data={assetChartData}
                                  dataKey="value"
                                  nameKey="name"
                                  cx="50%"
                                  cy="50%"
                                  innerRadius={48}
                                  outerRadius={78}
                                  isAnimationActive={false}
                                >
                                  {assetChartData.map((d, i) => (
                                    <Cell key={d.name} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                                  ))}
                                </Pie>
                                <Tooltip />
                                <Legend />
                              </PieChart>
                            </ResponsiveContainer>
                          </div>
                        )}
                      </CardContent>
                    </Card>

                    <Card className="lg:col-span-2">
                      <CardHeader>
                        <CardTitle>Recent Asset Custody Activity</CardTitle>
                      </CardHeader>
                      {invLoading ? (
                        <TableSkeleton rows={5} cols={4} />
                      ) : custodies.length === 0 ? (
                        <EmptyState title="No custody records" description="No asset custody movements recorded." />
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse">
                            <thead>
                              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase text-slate-500">
                                <th className="py-2 px-3">Asset</th>
                                <th className="py-2 px-3">Employee</th>
                                <th className="py-2 px-3">Status</th>
                                <th className="py-2 px-3">Issued</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 text-[12px]">
                              {custodies.slice(0, 20).map((c) => (
                                <tr key={c.id}>
                                  <td className="py-2 px-3 font-medium">
                                    {c.asset ? `${c.asset.code} — ${c.asset.name}` : c.assetId}
                                  </td>
                                  <td className="py-2 px-3">{c.employee?.name || c.employeeId}</td>
                                  <td className="py-2 px-3">
                                    <StatusBadge status={c.status} />
                                  </td>
                                  <td className="py-2 px-3 tabular-nums">{formatDisplayDate(c.issuedAt)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </Card>
                  </div>
                </>
              )}
            </div>
          )}

          {/* FINANCE REPORT */}
          {activeTab === 'finance' && (
            <div className="space-y-4">
              <Card>
                <CardHeader className="flex-wrap gap-3">
                  <CardTitle>VAT & Corporate Tax Summary</CardTitle>
                  <div className="flex items-center gap-2 flex-wrap">
                    <Input
                      type="date"
                      value={fromDate}
                      onChange={(e) => setFromDate(e.target.value)}
                      aria-label="Finance report start date"
                      className="w-36"
                    />
                    <Input
                      type="date"
                      value={toDate}
                      onChange={(e) => setToDate(e.target.value)}
                      aria-label="Finance report end date"
                      className="w-36"
                    />
                    <Button variant="primary" size="sm" onClick={() => void loadFinance()} loading={finLoading}>
                      Refresh
                    </Button>
                  </div>
                </CardHeader>
                {finError ? (
                  <CardContent>
                    <ErrorState message={finError} onRetry={loadFinance} />
                  </CardContent>
                ) : (
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <KpiCard label="Issued Invoices" value={invoices.length} loading={finLoading} />
                      <KpiCard
                        label="Output VAT (Period)"
                        value={formatAED(vatReport?.outputVat)}
                        tone="accent"
                        loading={finLoading}
                      />
                      <KpiCard
                        label="Net VAT Payable"
                        value={formatAED(vatReport?.netVatPayable ?? vatReport?.outputVat)}
                        tone="success"
                        loading={finLoading}
                      />
                      <KpiCard
                        label="Corporate Tax Assessed"
                        value={formatAED(
                          taxReports.reduce((acc, r) => acc + Number(r.taxAmount ?? 0), 0),
                        )}
                        loading={finLoading}
                      />
                    </div>
                  </CardContent>
                )}
              </Card>
            </div>
          )}
        </>
      )}
    </div>
  );
}
