import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { History, Plus, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { extractApiError } from '../../api/client';
import { financeApi } from '../../api/services';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Dialog,
  Drawer,
  EmptyState,
  ErrorState,
  FieldError,
  Input,
  KpiCard,
  Label,
  PageHeader,
  StatusBadge,
  TableSkeleton,
  Textarea,
} from '../../components/ui/primitives';
import { useAuth } from '../../context/AuthContext';
import type { CorporateTaxReport } from '../../types/api';
import { formatAED, formatDateTime, formatDisplayDate } from '../../utils/format';

export function CorporateTaxPage() {
  const { can } = useAuth();
  const canIssue = can('invoice.issue');

  const [reports, setReports] = useState<CorporateTaxReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Create period report dialog
  const [createOpen, setCreateOpen] = useState(false);
  const currentYear = new Date().getFullYear();
  const [startsOn, setStartsOn] = useState(`${currentYear}-01-01`);
  const [endsOn, setEndsOn] = useState(`${currentYear}-12-31`);
  const [taxableProfit, setTaxableProfit] = useState('');
  const [taxRate, setTaxRate] = useState('9');
  const [note, setNote] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  // Revise dialog
  const [reviseTarget, setReviseTarget] = useState<CorporateTaxReport | null>(null);
  const [revProfit, setRevProfit] = useState('');
  const [revRate, setRevRate] = useState('');
  const [revNote, setRevNote] = useState('');
  const [revError, setRevError] = useState<string | null>(null);
  const [revising, setRevising] = useState(false);

  // Revision history drawer
  const [historyTarget, setHistoryTarget] = useState<CorporateTaxReport | null>(null);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await financeApi.listCorporateTax();
      setReports(list);
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  const totals = useMemo(() => {
    const totalProfit = reports.reduce((sum, r) => sum + Number(r.taxableProfit ?? 0), 0);
    const totalTax = reports.reduce((sum, r) => sum + Number(r.taxAmount ?? 0), 0);
    const lossPeriods = reports.filter((r) => Number(r.taxableProfit ?? 0) <= 0).length;
    return { totalProfit, totalTax, lossPeriods };
  }, [reports]);

  const openCreate = () => {
    setStartsOn(`${currentYear}-01-01`);
    setEndsOn(`${currentYear}-12-31`);
    setTaxableProfit('');
    setTaxRate('9');
    setNote('');
    setCreateError(null);
    setCreateOpen(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!startsOn || !endsOn) {
      setCreateError('Period start and end dates are required.');
      return;
    }
    if (endsOn < startsOn) {
      setCreateError('Period end date must be on or after the start date.');
      return;
    }
    if (!/^-?\d{1,12}(\.\d{1,2})?$/.test(taxableProfit.trim())) {
      setCreateError('Enter a valid signed decimal amount for taxable profit (negative values represent a loss period).');
      return;
    }
    if (!/^\d{1,3}(\.\d{1,2})?$/.test(taxRate.trim())) {
      setCreateError('Enter a valid tax rate percentage (e.g. 9 or 9.00).');
      return;
    }

    setCreateError(null);
    setCreating(true);
    try {
      await financeApi.createCorporateTax({
        startsOn,
        endsOn,
        taxableProfit: taxableProfit.trim(),
        taxRate: taxRate.trim(),
        ...(note.trim() ? { note: note.trim() } : {}),
      });
      toast.success('Corporate tax report recorded.');
      setCreateOpen(false);
      await loadReports();
    } catch (err) {
      setCreateError(extractApiError(err).message);
    } finally {
      setCreating(false);
    }
  };

  const openRevise = (report: CorporateTaxReport) => {
    setReviseTarget(report);
    setRevProfit(String(report.taxableProfit ?? ''));
    setRevRate(String(report.taxRate ?? '9'));
    setRevNote('');
    setRevError(null);
  };

  const handleRevise = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviseTarget) return;
    if (!/^-?\d{1,12}(\.\d{1,2})?$/.test(revProfit.trim())) {
      setRevError('Enter a valid signed decimal amount for revised taxable profit.');
      return;
    }
    if (!/^\d{1,3}(\.\d{1,2})?$/.test(revRate.trim())) {
      setRevError('Enter a valid tax rate percentage.');
      return;
    }
    if (!revNote.trim()) {
      setRevError('Provide a revision audit note.');
      return;
    }

    setRevError(null);
    setRevising(true);
    try {
      await financeApi.reviseCorporateTax(reviseTarget.id, {
        taxableProfit: revProfit.trim(),
        taxRate: revRate.trim(),
        note: revNote.trim(),
      });
      toast.success('Corporate tax revision recorded.');
      setReviseTarget(null);
      await loadReports();
    } catch (err) {
      setRevError(extractApiError(err).message);
    } finally {
      setRevising(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Corporate Tax"
        description="Manage period-based corporate tax assessments and revisions. Loss periods automatically assess zero tax."
        actions={
          canIssue ? (
            <Button variant="primary" onClick={openCreate}>
              <Plus className="h-3.5 w-3.5" />
              New Tax Period
            </Button>
          ) : null
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard label="Tax Periods" value={reports.length} loading={loading} />
        <KpiCard label="Cumulative Taxable Profit" value={formatAED(totals.totalProfit)} loading={loading} />
        <KpiCard label="Total Tax Assessed" value={formatAED(totals.totalTax)} tone="accent" loading={loading} />
        <KpiCard
          label="Loss Periods (Zero Tax)"
          value={totals.lossPeriods}
          subtext="Periods with ≤ AED 0.00 profit"
          loading={loading}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Corporate Tax Periods</CardTitle>
        </CardHeader>

        {loading ? (
          <TableSkeleton rows={5} cols={7} />
        ) : error ? (
          <CardContent>
            <ErrorState message={error} onRetry={loadReports} />
          </CardContent>
        ) : reports.length === 0 ? (
          <EmptyState
            title="No corporate tax reports"
            description="Record a corporate tax assessment period to calculate and track tax liabilities."
            action={canIssue ? <Button onClick={openCreate}>Record Tax Period</Button> : undefined}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 px-4">Period</th>
                  <th className="py-2.5 px-4 text-right">Taxable Profit / Loss</th>
                  <th className="py-2.5 px-4 text-right">Tax Rate</th>
                  <th className="py-2.5 px-4 text-right">Assessed Tax</th>
                  <th className="py-2.5 px-4">Classification</th>
                  <th className="py-2.5 px-4">Note</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[12.5px]">
                {reports.map((report) => {
                  const isLoss = Number(report.taxableProfit ?? 0) <= 0;
                  const revisionCount = report.revisions?.length ?? 0;
                  return (
                    <tr key={report.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-2.5 px-4 tabular-nums font-medium text-slate-900">
                        {formatDisplayDate(report.startsOn)} — {formatDisplayDate(report.endsOn)}
                      </td>
                      <td
                        className={`py-2.5 px-4 text-right tabular-nums font-medium ${
                          isLoss ? 'text-red-700' : 'text-slate-900'
                        }`}
                      >
                        {formatAED(report.taxableProfit)}
                      </td>
                      <td className="py-2.5 px-4 text-right tabular-nums text-slate-700">
                        {report.taxRate}%
                      </td>
                      <td className="py-2.5 px-4 text-right tabular-nums font-semibold text-slate-900">
                        {formatAED(isLoss ? 0 : report.taxAmount)}
                      </td>
                      <td className="py-2.5 px-4">
                        <StatusBadge
                          status={isLoss ? 'EXEMPT' : 'TAXABLE'}
                          label={isLoss ? 'Loss — Zero Tax' : 'Profitable'}
                        />
                      </td>
                      <td className="py-2.5 px-4 text-slate-600 max-w-xs truncate">
                        {report.note || '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            variant="outline"
                            size="xs"
                            onClick={() => setHistoryTarget(report)}
                          >
                            <History className="h-3.5 w-3.5" />
                            Revisions ({revisionCount})
                          </Button>
                          {canIssue && (
                            <Button variant="secondary" size="xs" onClick={() => openRevise(report)}>
                              <RefreshCw className="h-3.5 w-3.5" />
                              Revise
                            </Button>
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

      {/* Create Dialog */}
      <Dialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Record Corporate Tax Period"
        description="Enter signed taxable profit (negative for loss periods, which yield AED 0.00 tax)."
        footer={
          <>
            <Button variant="outline" onClick={() => setCreateOpen(false)} disabled={creating}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="create-ct-form" loading={creating}>
              Save Period Report
            </Button>
          </>
        }
      >
        <form id="create-ct-form" onSubmit={handleCreate} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="ct-start" required>
                Period Start Date
              </Label>
              <Input
                id="ct-start"
                type="date"
                value={startsOn}
                onChange={(e) => setStartsOn(e.target.value)}
                required
              />
            </div>
            <div>
              <Label htmlFor="ct-end" required>
                Period End Date
              </Label>
              <Input
                id="ct-end"
                type="date"
                value={endsOn}
                onChange={(e) => setEndsOn(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="ct-profit" required>
                Taxable Profit / Loss (AED)
              </Label>
              <Input
                id="ct-profit"
                value={taxableProfit}
                onChange={(e) => setTaxableProfit(e.target.value)}
                placeholder="e.g. 520000.00 or -45000.00"
                required
              />
            </div>
            <div>
              <Label htmlFor="ct-rate" required>
                Tax Rate (%)
              </Label>
              <Input
                id="ct-rate"
                value={taxRate}
                onChange={(e) => setTaxRate(e.target.value)}
                placeholder="9"
                required
              />
            </div>
          </div>

          <div>
            <Label htmlFor="ct-note">Assessment Note</Label>
            <Textarea
              id="ct-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional filing reference or accounting remarks..."
            />
          </div>
          <FieldError message={createError} />
        </form>
      </Dialog>

      {/* Revise Dialog */}
      <Dialog
        open={Boolean(reviseTarget)}
        onClose={() => setReviseTarget(null)}
        title="Revise Corporate Tax Report"
        description={
          reviseTarget
            ? `Recording a revision for ${formatDisplayDate(reviseTarget.startsOn)} — ${formatDisplayDate(reviseTarget.endsOn)}`
            : undefined
        }
        footer={
          <>
            <Button variant="outline" onClick={() => setReviseTarget(null)} disabled={revising}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="revise-ct-form" loading={revising}>
              Submit Revision
            </Button>
          </>
        }
      >
        <form id="revise-ct-form" onSubmit={handleRevise} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="rev-profit" required>
                Revised Taxable Profit / Loss (AED)
              </Label>
              <Input
                id="rev-profit"
                value={revProfit}
                onChange={(e) => setRevProfit(e.target.value)}
                required
              />
            </div>
            <div>
              <Label htmlFor="rev-rate" required>
                Revised Tax Rate (%)
              </Label>
              <Input
                id="rev-rate"
                value={revRate}
                onChange={(e) => setRevRate(e.target.value)}
                required
              />
            </div>
          </div>
          <div>
            <Label htmlFor="rev-note" required>
              Revision Audit Note
            </Label>
            <Textarea
              id="rev-note"
              value={revNote}
              onChange={(e) => setRevNote(e.target.value)}
              placeholder="Explain why the tax assessment is being revised..."
              required
            />
          </div>
          <FieldError message={revError} />
        </form>
      </Dialog>

      {/* Revision History Drawer */}
      <Drawer
        open={Boolean(historyTarget)}
        onClose={() => setHistoryTarget(null)}
        title="Corporate Tax Revision History"
        subtitle={
          historyTarget
            ? `${formatDisplayDate(historyTarget.startsOn)} — ${formatDisplayDate(historyTarget.endsOn)}`
            : undefined
        }
      >
        <div className="p-5 space-y-3">
          {!historyTarget?.revisions || historyTarget.revisions.length === 0 ? (
            <EmptyState
              title="No revisions recorded"
              description="This tax period currently holds its initial assessment."
            />
          ) : (
            historyTarget.revisions.map((rev, idx) => (
              <div key={rev.id || idx} className="rounded-md border border-slate-200 p-3.5 text-[12px] space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900">Revision #{idx + 1}</span>
                  <span className="text-[11px] text-slate-500 tabular-nums">
                    {formatDateTime(rev.createdAt)}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 pt-1">
                  <div>
                    <div className="text-slate-500 text-[11px]">Profit / Loss</div>
                    <div className="font-medium tabular-nums">{formatAED(rev.taxableProfit)}</div>
                  </div>
                  <div>
                    <div className="text-slate-500 text-[11px]">Rate</div>
                    <div className="font-medium tabular-nums">{rev.taxRate}%</div>
                  </div>
                  <div>
                    <div className="text-slate-500 text-[11px]">Assessed Tax</div>
                    <div className="font-semibold tabular-nums">{formatAED(rev.taxAmount)}</div>
                  </div>
                </div>
                <p className="text-slate-700 pt-1">{rev.note}</p>
              </div>
            ))
          )}
        </div>
      </Drawer>
    </div>
  );
}
