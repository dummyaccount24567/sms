import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ShieldAlert } from 'lucide-react';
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
  Select,
  StatusBadge,
  TableSkeleton,
  Textarea,
} from '../../components/ui/primitives';
import { useAuth } from '../../context/AuthContext';
import type { AssetInvestigation } from '../../types/api';
import { formatAED, formatDateTime } from '../../utils/format';

export function InvestigationsPage() {
  const { can } = useAuth();
  const canInvestigate = can('asset.investigate');

  const [items, setItems] = useState<AssetInvestigation[]>([]);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [target, setTarget] = useState<AssetInvestigation | null>(null);
  const [decision, setDecision] = useState<'CONFIRMED' | 'NOT_NEGLIGENT'>('CONFIRMED');
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setItems(await inventoryApi.listInvestigations(offset));
    } catch (err) {
      setError(extractApiError(err, 'Unable to load negligence investigations.').message);
    } finally {
      setLoading(false);
    }
  }, [offset]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleDecide = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target) return;
    setFormError(null);
    if (!note.trim()) {
      setFormError('A documented investigation note is required.');
      return;
    }
    setSaving(true);
    try {
      await inventoryApi.decideInvestigation(target.id, { status: decision, note: note.trim() });
      toast.success(`Investigation concluded as ${decision.replace('_', ' ')}.`);
      setTarget(null);
      setNote('');
      await load();
    } catch (err) {
      setFormError(extractApiError(err, 'Failed to submit investigation outcome.').message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Negligence Investigations"
        description="HR and Inventory Managers review lost or damaged asset incidents and record negligence findings with backend-recorded incident values."
      />

      {error && <ErrorState message={error} onRetry={load} />}

      <Card>
        {loading ? (
          <TableSkeleton rows={5} cols={6} />
        ) : items.length === 0 ? (
          <EmptyState
            title="No asset investigations"
            description="Reported lost or damaged asset incidents requiring negligence review will appear here."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[12.5px]">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11.5px] font-semibold text-slate-600">
                  <th className="py-2.5 px-3.5">Asset</th>
                  <th className="py-2.5 px-3.5">Employee</th>
                  <th className="py-2.5 px-3.5">Incident Value</th>
                  <th className="py-2.5 px-3.5">Status</th>
                  <th className="py-2.5 px-3.5">Findings Note</th>
                  {canInvestigate && <th className="py-2.5 px-3.5 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((inv) => {
                  const val = inv.incidentValue ?? inv.custody?.incidentValue;
                  return (
                    <tr key={inv.id} className="hover:bg-slate-50/80">
                      <td className="py-2.5 px-3.5 font-medium text-slate-900">
                        {inv.asset?.name || inv.custody?.asset?.name || inv.id}
                      </td>
                      <td className="py-2.5 px-3.5 text-slate-700">
                        {inv.employee?.name || inv.custody?.employee?.name || '—'}
                      </td>
                      <td className="py-2.5 px-3.5 font-mono tabular-nums text-slate-800">
                        {val !== null && val !== undefined ? formatAED(val) : '—'}
                      </td>
                      <td className="py-2.5 px-3.5">
                        <StatusBadge status={inv.status} />
                      </td>
                      <td className="py-2.5 px-3.5 text-slate-600 max-w-xs truncate">
                        {inv.note || (inv.createdAt ? `Opened ${formatDateTime(inv.createdAt)}` : '—')}
                      </td>
                      {canInvestigate && (
                        <td className="py-2.5 px-3.5 text-right">
                          {inv.status === 'PENDING' ? (
                            <Button
                              variant="primary"
                              size="xs"
                              onClick={() => {
                                setTarget(inv);
                                setDecision('CONFIRMED');
                                setNote('');
                                setFormError(null);
                              }}
                            >
                              <ShieldAlert className="h-3 w-3" />
                              Decide
                            </Button>
                          ) : (
                            <span className="text-[11.5px] text-slate-400">Closed</span>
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
        <div className="flex items-center justify-between px-4 py-2.5 border-t border-slate-200 bg-slate-50/40 text-[12px] text-slate-600">
          <span className="tabular-nums">Offset: {offset}</span>
          <div className="flex items-center gap-1.5">
            <Button variant="outline" size="xs" disabled={offset === 0} onClick={() => setOffset((o) => Math.max(0, o - 50))}>
              Prev Batch
            </Button>
            <Button variant="outline" size="xs" disabled={items.length < 50} onClick={() => setOffset((o) => o + 50)}>
              Next Batch
            </Button>
          </div>
        </div>
      </Card>

      <Dialog
        open={Boolean(target)}
        onClose={() => setTarget(null)}
        title="Record Negligence Investigation Outcome"
        description="Confirming negligence forwards the incident value to Finance for payroll deduction approval."
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setTarget(null)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="inv-decision-form" loading={saving}>
              Submit Decision
            </Button>
          </>
        }
      >
        <form id="inv-decision-form" onSubmit={handleDecide} className="space-y-3">
          {formError && <FieldError message={formError} />}
          <div>
            <Label htmlFor="inv-status" required>
              Determination
            </Label>
            <Select
              id="inv-status"
              value={decision}
              onChange={(e) => setDecision(e.target.value as 'CONFIRMED' | 'NOT_NEGLIGENT')}
            >
              <option value="CONFIRMED">Confirmed Negligence</option>
              <option value="NOT_NEGLIGENT">Not Negligent (No Deduction)</option>
            </Select>
          </div>
          <div>
            <Label htmlFor="inv-note" required>
              Investigation Findings
            </Label>
            <Textarea
              id="inv-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Document site inspection findings and statements..."
              maxLength={1000}
            />
          </div>
        </form>
      </Dialog>
    </div>
  );
}
