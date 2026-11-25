import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Check, X } from 'lucide-react';
import { extractApiError } from '../../api/client';
import { inventoryApi } from '../../api/services';
import {
  Button,
  Card,
  Dialog,
  EmptyState,
  ErrorState,
  FieldError,
  Label,
  PageHeader,
  StatusBadge,
  TableSkeleton,
  Tabs,
  Textarea,
} from '../../components/ui/primitives';
import { useAuth } from '../../context/AuthContext';
import type { AssetDeduction, AssetReversal } from '../../types/api';
import { formatAED, formatDateTime } from '../../utils/format';

export function AssetDeductionsPage() {
  const { can } = useAuth();
  const canApprove = can('asset.deduction.approve');

  const [tab, setTab] = useState<'deductions' | 'reversals'>('deductions');
  const [deductions, setDeductions] = useState<AssetDeduction[]>([]);
  const [reversals, setReversals] = useState<AssetReversal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [decisionTarget, setDecisionTarget] = useState<{
    kind: 'deduction' | 'reversal';
    id: string;
    decision: 'APPROVED' | 'REJECTED';
  } | null>(null);
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [dedList, revList] = await Promise.all([
        inventoryApi.listDeductions(0),
        inventoryApi.listReversals(0),
      ]);
      setDeductions(dedList);
      setReversals(revList);
    } catch (err) {
      setError(extractApiError(err, 'Unable to load asset deductions and reversals.').message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!decisionTarget) return;
    setFormError(null);
    if (decisionTarget.kind === 'reversal' && !note.trim()) {
      setFormError('A reason/note is required when deciding a recovery reversal.');
      return;
    }
    setSaving(true);
    try {
      if (decisionTarget.kind === 'deduction') {
        await inventoryApi.decideDeduction(decisionTarget.id, {
          decision: decisionTarget.decision,
          note: note.trim() || undefined,
        });
      } else {
        await inventoryApi.decideReversal(decisionTarget.id, {
          decision: decisionTarget.decision,
          note: note.trim(),
        });
      }
      toast.success(
        `${decisionTarget.kind === 'deduction' ? 'Asset deduction' : 'Recovery reversal'} ${decisionTarget.decision.toLowerCase()}.`,
      );
      setDecisionTarget(null);
      setNote('');
      await load();
    } catch (err) {
      setFormError(extractApiError(err, 'Unable to record finance decision.').message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Asset Deductions & Recovery Reversals"
        description="Finance review and approval of asset-related payroll deductions and post-recovery reversals."
      />

      {error && <ErrorState message={error} onRetry={load} />}

      <Card>
        <div className="px-4 pt-2">
          <Tabs
            active={tab}
            onChange={(id) => setTab(id as typeof tab)}
            tabs={[
              { id: 'deductions', label: 'Payroll Deductions', count: deductions.length },
              { id: 'reversals', label: 'Recovery Reversals', count: reversals.length },
            ]}
          />
        </div>

        {loading ? (
          <TableSkeleton rows={5} cols={6} />
        ) : tab === 'deductions' ? (
          deductions.length === 0 ? (
            <EmptyState
              title="No asset deductions"
              description="Confirmed negligence cases appear here for Finance approval."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[12.5px]">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11.5px] font-semibold text-slate-600">
                    <th className="py-2.5 px-3.5">Employee</th>
                    <th className="py-2.5 px-3.5">Asset</th>
                    <th className="py-2.5 px-3.5 text-right">Amount (AED)</th>
                    <th className="py-2.5 px-3.5">Status</th>
                    <th className="py-2.5 px-3.5">Recorded</th>
                    {canApprove && <th className="py-2.5 px-3.5 text-right">Finance Decision</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {deductions.map((d) => (
                    <tr key={d.id} className="hover:bg-slate-50/80">
                      <td className="py-2.5 px-3.5 font-medium text-slate-900">
                        {d.employee?.name || d.id}
                      </td>
                      <td className="py-2.5 px-3.5 text-slate-700">{d.asset?.name || '—'}</td>
                      <td className="py-2.5 px-3.5 text-right font-mono tabular-nums font-semibold">
                        {formatAED(d.amount)}
                      </td>
                      <td className="py-2.5 px-3.5">
                        <StatusBadge status={d.status} />
                      </td>
                      <td className="py-2.5 px-3.5 tabular-nums text-slate-500">
                        {formatDateTime(d.createdAt)}
                      </td>
                      {canApprove && (
                        <td className="py-2.5 px-3.5 text-right">
                          {d.status === 'PENDING' ? (
                            <div className="inline-flex items-center gap-1.5">
                              <Button
                                variant="primary"
                                size="xs"
                                onClick={() =>
                                  setDecisionTarget({ kind: 'deduction', id: d.id, decision: 'APPROVED' })
                                }
                              >
                                <Check className="h-3 w-3" />
                                Approve
                              </Button>
                              <Button
                                variant="outline"
                                size="xs"
                                onClick={() =>
                                  setDecisionTarget({ kind: 'deduction', id: d.id, decision: 'REJECTED' })
                                }
                              >
                                <X className="h-3 w-3 text-red-700" />
                                Reject
                              </Button>
                            </div>
                          ) : (
                            <span className="text-[11.5px] text-slate-400">Decided</span>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : reversals.length === 0 ? (
          <EmptyState
            title="No recovery reversals"
            description="Recovered or repaired asset deduction reversals appear here for Finance approval."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[12.5px]">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11.5px] font-semibold text-slate-600">
                  <th className="py-2.5 px-3.5">Employee</th>
                  <th className="py-2.5 px-3.5 text-right">Reversal Amount (AED)</th>
                  <th className="py-2.5 px-3.5">Status</th>
                  <th className="py-2.5 px-3.5">Note</th>
                  {canApprove && <th className="py-2.5 px-3.5 text-right">Finance Decision</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reversals.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/80">
                    <td className="py-2.5 px-3.5 font-medium text-slate-900">
                      {r.employee?.name || r.custody?.employee?.name || r.id}
                    </td>
                    <td className="py-2.5 px-3.5 text-right font-mono tabular-nums font-semibold">
                      {formatAED(r.amount)}
                    </td>
                    <td className="py-2.5 px-3.5">
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="py-2.5 px-3.5 text-slate-600">{r.note || r.reason || '—'}</td>
                    {canApprove && (
                      <td className="py-2.5 px-3.5 text-right">
                        {r.status === 'PENDING' ? (
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              variant="primary"
                              size="xs"
                              onClick={() =>
                                setDecisionTarget({ kind: 'reversal', id: r.id, decision: 'APPROVED' })
                              }
                            >
                              Approve
                            </Button>
                            <Button
                              variant="outline"
                              size="xs"
                              onClick={() =>
                                setDecisionTarget({ kind: 'reversal', id: r.id, decision: 'REJECTED' })
                              }
                            >
                              Reject
                            </Button>
                          </div>
                        ) : (
                          <span className="text-[11.5px] text-slate-400">Decided</span>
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
        open={Boolean(decisionTarget)}
        onClose={() => setDecisionTarget(null)}
        title={`${decisionTarget?.decision === 'APPROVED' ? 'Approve' : 'Reject'} ${
          decisionTarget?.kind === 'deduction' ? 'Asset Deduction' : 'Recovery Reversal'
        }`}
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setDecisionTarget(null)}>
              Cancel
            </Button>
            <Button
              variant={decisionTarget?.decision === 'REJECTED' ? 'destructive' : 'primary'}
              type="submit"
              form="asset-fin-decision"
              loading={saving}
            >
              Confirm {decisionTarget?.decision}
            </Button>
          </>
        }
      >
        <form id="asset-fin-decision" onSubmit={handleDecision} className="space-y-3">
          {formError && <FieldError message={formError} />}
          <div>
            <Label htmlFor="fin-note" required={decisionTarget?.kind === 'reversal'}>
              Finance Audit Note
            </Label>
            <Textarea
              id="fin-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={1000}
              placeholder="Document authorization reference..."
            />
          </div>
        </form>
      </Dialog>
    </div>
  );
}
