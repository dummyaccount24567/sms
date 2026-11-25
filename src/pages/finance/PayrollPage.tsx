import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Calculator, CheckCircle2, Lock, PauseCircle, PlayCircle, Save } from 'lucide-react';
import { extractApiError } from '../../api/client';
import { companiesApi, employeesApi, payrollApi } from '../../api/services';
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
  Input,
  KpiCard,
  Label,
  PageHeader,
  Select,
  StatusBadge,
  TableSkeleton,
  Textarea,
} from '../../components/ui/primitives';
import { useAuth } from '../../context/AuthContext';
import type { Company, Employee, PayrollLine, PayrollRun } from '../../types/api';
import { formatAED, monthNumberToName } from '../../utils/format';

export function PayrollPage() {
  const { can } = useAuth();
  const canPreview = can('payroll.preview');
  const canReview = can('payroll.review');
  const canFinalize = can('payroll.finalize');

  const now = new Date();
  const [companies, setCompanies] = useState<Company[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [companyId, setCompanyId] = useState('');
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);

  const [runs, setRuns] = useState<PayrollRun[]>([]);
  const [activeSheet, setActiveSheet] = useState<PayrollRun | null>(null);
  const [deductionInputs, setDeductionInputs] = useState<
    Record<string, { advance: string; loan: string }>
  >({});
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // HR review dialog
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewDecision, setReviewDecision] = useState<'APPROVED' | 'CORRECTION_NEEDED'>('APPROVED');
  const [reviewNote, setReviewNote] = useState('');

  // Salary hold / release dialog
  const [holdTarget, setHoldTarget] = useState<{
    action: 'hold' | 'release';
    id: string;
    employeeName: string;
  } | null>(null);
  const [holdReason, setHoldReason] = useState('');

  const loadCompanies = useCallback(async () => {
    try {
      const list = await companiesApi.list();
      setCompanies(list);
      if (!companyId && list[0]) setCompanyId(list[0].id);
    } catch (err) {
      setError(extractApiError(err, 'Unable to load companies for payroll.').message);
    }
  }, [companyId]);

  const syncDeductionsFromLines = useCallback((lines: PayrollLine[], emps: Employee[]) => {
    const next: Record<string, { advance: string; loan: string }> = {};
    for (const e of emps) {
      next[e.id] = { advance: '0.00', loan: '0.00' };
    }
    for (const line of lines) {
      next[line.employeeId] = {
        advance: Number(line.advanceDeduction ?? line.advance ?? 0).toFixed(2),
        loan: Number(line.loanDeduction ?? line.loan ?? 0).toFixed(2),
      };
    }
    setDeductionInputs(next);
  }, []);

  const loadCompanyPayroll = useCallback(async () => {
    if (!companyId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [runList, empList, draftSheet] = await Promise.all([
        payrollApi.list(companyId),
        employeesApi.list(companyId).catch(() => []),
        payrollApi.draft({ companyId, year, month }).catch(() => null),
      ]);
      setRuns(runList);
      setEmployees(empList);
      setActiveSheet(draftSheet);
      syncDeductionsFromLines(draftSheet?.lines ?? [], empList);
    } catch (err) {
      setError(extractApiError(err, 'Unable to load payroll records.').message);
    } finally {
      setLoading(false);
    }
  }, [companyId, year, month, syncDeductionsFromLines]);

  useEffect(() => {
    void loadCompanies();
  }, [loadCompanies]);

  useEffect(() => {
    void loadCompanyPayroll();
  }, [loadCompanyPayroll]);

  const buildDeductionsPayload = () => {
    const ids = new Set<string>([
      ...employees.filter((e) => e.status === 'active').map((e) => e.id),
      ...(activeSheet?.lines ?? []).map((l) => l.employeeId),
    ]);
    return Array.from(ids).map((employeeId) => ({
      employeeId,
      advance: deductionInputs[employeeId]?.advance || '0.00',
      loan: deductionInputs[employeeId]?.loan || '0.00',
    }));
  };

  const handleOpenRun = async (runId: string) => {
    setWorking(true);
    try {
      const full = await payrollApi.get(runId);
      setActiveSheet(full);
      syncDeductionsFromLines(full.lines ?? [], employees);
    } catch (err) {
      toast.error(extractApiError(err, 'Unable to load payroll sheet details.').message);
    } finally {
      setWorking(false);
    }
  };

  const handlePreview = async () => {
    if (!companyId) return;
    const deductions = buildDeductionsPayload();
    if (deductions.length === 0) {
      toast.error('No employees found for this company.');
      return;
    }
    setWorking(true);
    try {
      const preview = await payrollApi.preview({ companyId, year, month, deductions });
      setActiveSheet(preview);
      toast.success('Payroll calculations refreshed from backend.');
    } catch (err) {
      toast.error(extractApiError(err, 'Payroll preview failed.').message);
    } finally {
      setWorking(false);
    }
  };

  const handleSaveDraft = async () => {
    if (!companyId) return;
    setWorking(true);
    try {
      const saved = await payrollApi.saveDraft({
        companyId,
        year,
        month,
        deductions: buildDeductionsPayload(),
        previewHash: activeSheet?.previewHash,
      });
      setActiveSheet(saved);
      toast.success('Payroll draft saved.');
      await loadCompanyPayroll();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to save draft payroll.').message);
    } finally {
      setWorking(false);
    }
  };

  const handleHrReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyId) return;
    setWorking(true);
    try {
      const reviewed = await payrollApi.review({
        companyId,
        year,
        month,
        deductions: buildDeductionsPayload(),
        previewHash: activeSheet?.previewHash,
        reviewDecision,
        reviewNote: reviewNote.trim() || undefined,
      });
      setActiveSheet(reviewed);
      setReviewOpen(false);
      setReviewNote('');
      toast.success(`HR review recorded: ${reviewDecision.replace('_', ' ')}.`);
      await loadCompanyPayroll();
    } catch (err) {
      toast.error(extractApiError(err, 'HR review rejected by backend.').message);
    } finally {
      setWorking(false);
    }
  };

  const handleFinalize = async () => {
    if (!companyId) return;
    setWorking(true);
    try {
      const finalized = await payrollApi.finalize({
        companyId,
        year,
        month,
        deductions: buildDeductionsPayload(),
        previewHash: activeSheet?.previewHash,
      });
      setActiveSheet(finalized);
      toast.success('Payroll finalized by Finance.');
      await loadCompanyPayroll();
    } catch (err) {
      toast.error(extractApiError(err, 'Payroll finalization rejected by backend.').message);
    } finally {
      setWorking(false);
    }
  };

  const handleHoldSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!holdTarget || !holdReason.trim()) {
      toast.error('Provide a reason for salary hold/release.');
      return;
    }
    setWorking(true);
    try {
      if (holdTarget.action === 'hold') {
        await payrollApi.holdSalary(holdTarget.id, holdReason.trim());
        toast.success(`Salary held for ${holdTarget.employeeName}.`);
      } else {
        await payrollApi.releaseSalaryHold(holdTarget.id, holdReason.trim());
        toast.success(`Salary hold released for ${holdTarget.employeeName}.`);
      }
      setHoldTarget(null);
      setHoldReason('');
      if (activeSheet?.id) await handleOpenRun(activeSheet.id);
    } catch (err) {
      toast.error(extractApiError(err, 'Salary hold update failed.').message);
    } finally {
      setWorking(false);
    }
  };

  const lines = activeSheet?.lines ?? [];
  const isFinalized = activeSheet?.status === 'FINALIZED';

  return (
    <div className="space-y-4">
      <PageHeader
        title="Payroll Management (AED)"
        description="Prepare drafts, enter monthly loan and advance deductions, complete HR review, finalize runs, and manage salary holds."
        actions={
          <>
            {canPreview && (
              <Button variant="outline" onClick={handlePreview} loading={working}>
                <Calculator className="h-3.5 w-3.5" />
                Preview Calculation
              </Button>
            )}
            {canFinalize && !isFinalized && (
              <Button variant="outline" onClick={handleSaveDraft} loading={working}>
                <Save className="h-3.5 w-3.5" />
                Save Draft
              </Button>
            )}
            {canReview && !isFinalized && (
              <Button variant="primary" onClick={() => setReviewOpen(true)} loading={working}>
                <CheckCircle2 className="h-3.5 w-3.5" />
                HR Review
              </Button>
            )}
            {canFinalize && !isFinalized && (
              <Button variant="accent" onClick={handleFinalize} loading={working}>
                <Lock className="h-3.5 w-3.5" />
                Finalize Payroll
              </Button>
            )}
          </>
        }
      />

      {error && <ErrorState message={error} onRetry={loadCompanyPayroll} />}

      {/* Period Selector */}
      <Card className="p-3.5 flex flex-wrap items-end gap-3">
        <div>
          <Label htmlFor="pay-company">Client Company</Label>
          <Select
            id="pay-company"
            value={companyId}
            onChange={(e) => setCompanyId(e.target.value)}
            className="w-56"
          >
            <option value="">Select company...</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.code})
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="pay-month">Month</Label>
          <Select
            id="pay-month"
            value={String(month)}
            onChange={(e) => setMonth(Number(e.target.value))}
            className="w-36"
          >
            {Array.from({ length: 12 }, (_, idx) => (
              <option key={idx + 1} value={idx + 1}>
                {monthNumberToName(idx + 1)}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="pay-year">Year</Label>
          <Input
            id="pay-year"
            type="number"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="w-28"
          />
        </div>
        {activeSheet && (
          <div className="ml-auto flex items-center gap-2">
            <span className="text-[12px] text-slate-500">Sheet Status:</span>
            <StatusBadge status={activeSheet.status} />
          </div>
        )}
      </Card>

      {/* Summary KPIs */}
      {activeSheet && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <KpiCard label="Employees in Sheet" value={lines.length} />
          <KpiCard label="Total Gross" value={formatAED(activeSheet.totalGross)} />
          <KpiCard label="Total Net Salary" value={formatAED(activeSheet.totalNet)} />
          <KpiCard label="Total Net Payable" value={formatAED(activeSheet.totalPayable ?? activeSheet.totalNet)} tone="accent" />
        </div>
      )}

      {/* Payroll Sheet Table */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>
              Payroll Sheet — {monthNumberToName(month)} {year}
            </CardTitle>
            <CardDescription>
              All figures returned by backend in AED (2 decimal places). Finance enters monthly advance & loan deductions before preview/finalization.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <TableSkeleton rows={6} cols={9} />
          ) : lines.length === 0 ? (
            <EmptyState
              title="No payroll sheet loaded for this period"
              description="Click 'Preview Calculation' to compute the payroll sheet from backend timesheets, shifts, and balances."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[11.5px]">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 font-semibold text-slate-600">
                    <th className="py-2.5 px-3">Employee</th>
                    <th className="py-2.5 px-2.5 text-right">Basic / Gross</th>
                    <th className="py-2.5 px-2.5 text-right">Monthly Abs. Ded.</th>
                    <th className="py-2.5 px-2.5 text-right">Hourly Abs. Ded.</th>
                    <th className="py-2.5 px-2.5 text-right">Prev. Unpaid</th>
                    <th className="py-2.5 px-2.5 text-right">Advance Ded.</th>
                    <th className="py-2.5 px-2.5 text-right">Loan Ded.</th>
                    <th className="py-2.5 px-2.5 text-right">Asset / Adj.</th>
                    <th className="py-2.5 px-2.5 text-right">Net Salary</th>
                    <th className="py-2.5 px-2.5 text-right">Carry-Fwd</th>
                    <th className="py-2.5 px-2.5 text-right">Payable</th>
                    {canFinalize && <th className="py-2.5 px-2.5 text-right">Hold</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {lines.map((line) => {
                    const empName = line.employee?.name || line.employeeName || line.employeeId;
                    const empCode = line.employee?.code || line.employeeCode || '';
                    const isHeld =
                      line.holdStatus === 'HELD' || line.salaryHold?.status === 'HELD';
                    const activeHoldId = line.salaryHold?.id || line.holdId;

                    return (
                      <tr key={line.id || line.employeeId} className="hover:bg-slate-50/70">
                        <td className="py-2 px-3">
                          <div className="font-semibold text-slate-900">{empName}</div>
                          <div className="text-[10.5px] text-slate-500 font-mono">
                            {empCode}
                            {line.outstandingLoan !== undefined
                              ? ` · Bal Loan ${formatAED(line.outstandingLoan)}`
                              : ''}
                          </div>
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono tabular-nums">
                          {formatAED(line.grossSalary ?? line.basicSalary)}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono tabular-nums text-red-700">
                          {formatAED(line.monthlyAbsenceDeduction ?? line.absenceDeduction)}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono tabular-nums text-red-700">
                          {formatAED(line.hourlyAbsenceDeduction)}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono tabular-nums">
                          {formatAED(line.previousUnpaid ?? line.lastMonthRemaining)}
                        </td>
                        <td className="py-2 px-2.5 text-right">
                          {canFinalize && !isFinalized ? (
                            <Input
                              aria-label={`Advance deduction for ${empName}`}
                              value={deductionInputs[line.employeeId]?.advance ?? '0.00'}
                              onChange={(e) =>
                                setDeductionInputs((prev) => ({
                                  ...prev,
                                  [line.employeeId]: {
                                    advance: e.target.value,
                                    loan: prev[line.employeeId]?.loan ?? '0.00',
                                  },
                                }))
                              }
                              className="w-24 h-7 text-right font-mono text-[11.5px] ml-auto"
                            />
                          ) : (
                            <span className="font-mono tabular-nums">
                              {formatAED(line.advanceDeduction ?? line.advance)}
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-2.5 text-right">
                          {canFinalize && !isFinalized ? (
                            <Input
                              aria-label={`Loan deduction for ${empName}`}
                              value={deductionInputs[line.employeeId]?.loan ?? '0.00'}
                              onChange={(e) =>
                                setDeductionInputs((prev) => ({
                                  ...prev,
                                  [line.employeeId]: {
                                    advance: prev[line.employeeId]?.advance ?? '0.00',
                                    loan: e.target.value,
                                  },
                                }))
                              }
                              className="w-24 h-7 text-right font-mono text-[11.5px] ml-auto"
                            />
                          ) : (
                            <span className="font-mono tabular-nums">
                              {formatAED(line.loanDeduction ?? line.loan)}
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono tabular-nums">
                          {formatAED(Number(line.assetDeduction ?? 0) + Number(line.adjustmentNet ?? 0))}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono tabular-nums font-semibold">
                          {formatAED(line.netSalary)}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono tabular-nums text-amber-700">
                          {formatAED(line.carryForward)}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono tabular-nums font-bold text-[#0C1B33]">
                          {formatAED(line.payable ?? line.netSalary)}
                        </td>
                        {canFinalize && (
                          <td className="py-2 px-2.5 text-right">
                            {isHeld && activeHoldId ? (
                              <Button
                                variant="outline"
                                size="xs"
                                onClick={() =>
                                  setHoldTarget({ action: 'release', id: activeHoldId, employeeName: empName })
                                }
                              >
                                <PlayCircle className="h-3 w-3 text-emerald-700" />
                                Release
                              </Button>
                            ) : line.id ? (
                              <Button
                                variant="ghost"
                                size="xs"
                                onClick={() =>
                                  setHoldTarget({ action: 'hold', id: line.id!, employeeName: empName })
                                }
                              >
                                <PauseCircle className="h-3 w-3 text-amber-700" />
                                Hold
                              </Button>
                            ) : (
                              '—'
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
        </CardContent>
      </Card>

      {/* Historical Payroll Periods */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Payroll Periods for Selected Company</CardTitle>
            <CardDescription>Click a payroll run to inspect its backend-verified sheet</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {runs.length === 0 ? (
            <EmptyState title="No historical payroll runs" description="Finalized and saved payroll periods will appear here." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[12.5px]">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11.5px] font-semibold text-slate-600">
                    <th className="py-2 px-3.5">Period</th>
                    <th className="py-2 px-3.5">Status</th>
                    <th className="py-2 px-3.5">HR Review</th>
                    <th className="py-2 px-3.5 text-right">Net Payable</th>
                    <th className="py-2 px-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {runs.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/80">
                      <td className="py-2 px-3.5 font-medium tabular-nums">
                        {monthNumberToName(r.month)} {r.year}
                      </td>
                      <td className="py-2 px-3.5">
                        <StatusBadge status={r.status} />
                      </td>
                      <td className="py-2 px-3.5 text-slate-600">
                        {r.reviewDecision ? <StatusBadge status={r.reviewDecision} /> : 'Pending'}
                      </td>
                      <td className="py-2 px-3.5 text-right font-mono tabular-nums font-semibold">
                        {formatAED(r.totalPayable ?? r.totalNet)}
                      </td>
                      <td className="py-2 px-3.5 text-right">
                        <Button variant="outline" size="xs" onClick={() => handleOpenRun(r.id)}>
                          Open Sheet
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* HR Review Dialog */}
      <Dialog
        open={reviewOpen}
        onClose={() => setReviewOpen(false)}
        title="HR Payroll Draft Review"
        description="Approve the payroll sheet for Finance finalization or return for corrections."
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setReviewOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="hr-review-form" loading={working}>
              Submit Review
            </Button>
          </>
        }
      >
        <form id="hr-review-form" onSubmit={handleHrReview} className="space-y-3">
          <div>
            <Label htmlFor="rev-dec" required>
              Decision
            </Label>
            <Select
              id="rev-dec"
              value={reviewDecision}
              onChange={(e) => setReviewDecision(e.target.value as 'APPROVED' | 'CORRECTION_NEEDED')}
            >
              <option value="APPROVED">Approved for Finance Finalization</option>
              <option value="CORRECTION_NEEDED">Correction Needed</option>
            </Select>
          </div>
          <div>
            <Label htmlFor="rev-note">Review Note (optional)</Label>
            <Textarea
              id="rev-note"
              value={reviewNote}
              onChange={(e) => setReviewNote(e.target.value)}
              maxLength={1000}
              placeholder="Note any discrepancies or approval confirmation..."
            />
          </div>
        </form>
      </Dialog>

      {/* Salary Hold / Release Dialog */}
      <Dialog
        open={Boolean(holdTarget)}
        onClose={() => setHoldTarget(null)}
        title={
          holdTarget?.action === 'hold'
            ? `Hold Salary: ${holdTarget.employeeName}`
            : `Release Salary Hold: ${holdTarget?.employeeName ?? ''}`
        }
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setHoldTarget(null)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="hold-form" loading={working}>
              Confirm
            </Button>
          </>
        }
      >
        <form id="hold-form" onSubmit={handleHoldSubmit} className="space-y-3">
          <div>
            <Label htmlFor="hold-reason" required>
              Reason
            </Label>
            <Textarea
              id="hold-reason"
              value={holdReason}
              onChange={(e) => setHoldReason(e.target.value)}
              maxLength={1000}
              placeholder="Document authorization reason for salary hold or release..."
            />
          </div>
        </form>
      </Dialog>
    </div>
  );
}
