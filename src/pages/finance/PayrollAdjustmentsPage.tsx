import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Plus } from 'lucide-react';
import { extractApiError } from '../../api/client';
import { payrollApi } from '../../api/services';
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
  Textarea,
} from '../../components/ui/primitives';
import { useAuth } from '../../context/AuthContext';
import type { PayrollAdjustment } from '../../types/api';
import { formatAED, formatDateTime, generateRequestId } from '../../utils/format';

export function PayrollAdjustmentsPage() {
  const { can } = useAuth();
  const canCreate = can('payroll.finalize');

  const [items, setItems] = useState<PayrollAdjustment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [open, setOpen] = useState(false);
  const [sourceLineId, setSourceLineId] = useState('');
  const [kind, setKind] = useState<'EARNING' | 'DEDUCTION'>('EARNING');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setItems(await payrollApi.listAdjustments());
    } catch (err) {
      setError(extractApiError(err, 'Unable to load payroll adjustments.').message);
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
    if (!sourceLineId.trim() || !/^\d{1,12}(\.\d{1,2})?$/.test(amount.trim()) || !reason.trim()) {
      setFormError('Source payroll line ID, valid AED amount, and reason are required.');
      return;
    }
    setSaving(true);
    try {
      await payrollApi.createAdjustment({
        requestId: generateRequestId('adj'),
        sourceLineId: sourceLineId.trim(),
        kind,
        amount: amount.trim(),
        reason: reason.trim(),
      });
      toast.success('Payroll adjustment recorded for next payroll cycle.');
      setOpen(false);
      setSourceLineId('');
      setAmount('');
      setReason('');
      await load();
    } catch (err) {
      setFormError(extractApiError(err, 'Backend rejected payroll adjustment.').message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Payroll Adjustments"
        description="Track approved post-finalization earnings and deductions applied to a subsequent payroll period."
        actions={
          canCreate && (
            <Button variant="primary" onClick={() => setOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              New Adjustment
            </Button>
          )
        }
      />

      {error && <ErrorState message={error} onRetry={load} />}

      <Card>
        {loading ? (
          <TableSkeleton rows={5} cols={6} />
        ) : items.length === 0 ? (
          <EmptyState
            title="No payroll adjustments"
            description="Recorded additions and deductions linked to finalized payroll lines will appear here."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[12.5px]">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11.5px] font-semibold text-slate-600">
                  <th className="py-2.5 px-3.5">Employee / Source Line</th>
                  <th className="py-2.5 px-3.5">Type</th>
                  <th className="py-2.5 px-3.5 text-right">Amount (AED)</th>
                  <th className="py-2.5 px-3.5">Reason</th>
                  <th className="py-2.5 px-3.5">Status</th>
                  <th className="py-2.5 px-3.5">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((adj) => (
                  <tr key={adj.id} className="hover:bg-slate-50/80">
                    <td className="py-2.5 px-3.5">
                      <div className="font-medium text-slate-900">
                        {adj.employee?.name || adj.sourceLineId}
                      </div>
                      <div className="text-[11px] font-mono text-slate-400">{adj.sourceLineId}</div>
                    </td>
                    <td className="py-2.5 px-3.5">
                      <StatusBadge
                        status={adj.kind === 'EARNING' ? 'APPROVED' : 'REJECTED'}
                        label={adj.kind === 'EARNING' ? 'Addition' : 'Deduction'}
                      />
                    </td>
                    <td className="py-2.5 px-3.5 text-right font-mono tabular-nums font-semibold">
                      {formatAED(adj.amount)}
                    </td>
                    <td className="py-2.5 px-3.5 text-slate-700 max-w-md">{adj.reason}</td>
                    <td className="py-2.5 px-3.5">
                      <StatusBadge status={adj.status || (adj.appliedInRunId ? 'COMPLETED' : 'PENDING')} />
                    </td>
                    <td className="py-2.5 px-3.5 tabular-nums text-slate-500">
                      {formatDateTime(adj.createdAt)}
                    </td>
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
        title="Record Payroll Adjustment"
        description="Creates an approved earning or deduction against a finalized payroll line."
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="adj-form" loading={saving}>
              Save Adjustment
            </Button>
          </>
        }
      >
        <form id="adj-form" onSubmit={handleCreate} className="space-y-3">
          {formError && <FieldError message={formError} />}
          <div>
            <Label htmlFor="adj-line" required>
              Source Payroll Line ID
            </Label>
            <Input
              id="adj-line"
              value={sourceLineId}
              onChange={(e) => setSourceLineId(e.target.value)}
              placeholder="Paste finalized payroll line ID"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="adj-kind" required>
                Kind
              </Label>
              <Select
                id="adj-kind"
                value={kind}
                onChange={(e) => setKind(e.target.value as 'EARNING' | 'DEDUCTION')}
              >
                <option value="EARNING">Addition (Earning)</option>
                <option value="DEDUCTION">Deduction</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="adj-amt" required>
                Amount (AED)
              </Label>
              <Input
                id="adj-amt"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="250.00"
              />
            </div>
          </div>
          <div>
            <Label htmlFor="adj-reason" required>
              Reason
            </Label>
            <Textarea
              id="adj-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={1000}
              placeholder="Document justification for audit log..."
            />
          </div>
        </form>
      </Dialog>
    </div>
  );
}
