import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { RotateCcw, Wrench } from 'lucide-react';
import { extractApiError } from '../../api/client';
import { inventoryApi } from '../../api/services';
import {
  Button,
  Card,
  Dialog,
  EmptyState,
  ErrorState,
  Input,
  Label,
  PageHeader,
  Select,
  StatusBadge,
  TableSkeleton,
  Textarea,
} from '../../components/ui/primitives';
import { useAuth } from '../../context/AuthContext';
import type { AssetCustody } from '../../types/api';
import { formatAED, formatDateTime } from '../../utils/format';

export function CustodyReturnsPage() {
  const { can } = useAuth();
  const canManage = can('inventory.manage');

  const [custodies, setCustodies] = useState<AssetCustody[]>([]);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Close custody (Return / Lost / Damaged)
  const [closeTarget, setCloseTarget] = useState<AssetCustody | null>(null);
  const [closeStatus, setCloseStatus] = useState<'RETURNED' | 'LOST' | 'DAMAGED'>('RETURNED');
  const [fault, setFault] = useState('NEGLIGENCE');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Recovery / Repair dialog
  const [actionTarget, setActionTarget] = useState<{
    custody: AssetCustody;
    type: 'recovery' | 'repair';
  } | null>(null);
  const [actionNote, setActionNote] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setCustodies(await inventoryApi.listCustodies(offset));
    } catch (err) {
      setError(extractApiError(err, 'Unable to load custody records.').message);
    } finally {
      setLoading(false);
    }
  }, [offset]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCloseCustody = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!closeTarget) return;
    setSubmitting(true);
    try {
      await inventoryApi.closeCustody(closeTarget.id, {
        status: closeStatus,
        fault: closeStatus === 'RETURNED' ? undefined : fault,
        note: note.trim() || undefined,
      });
      toast.success(`Custody closed as ${closeStatus}.`);
      setCloseTarget(null);
      setNote('');
      await load();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to close custody.').message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRecoveryOrRepair = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionTarget) return;
    if (actionTarget.type === 'repair' && !actionNote.trim()) {
      toast.error('Enter repair details.');
      return;
    }
    setSubmitting(true);
    try {
      if (actionTarget.type === 'recovery') {
        await inventoryApi.recoverCustody(actionTarget.custody.id, actionNote.trim() || undefined);
        toast.success('Lost asset recovery recorded.');
      } else {
        await inventoryApi.repairCustody(actionTarget.custody.id, actionNote.trim());
        toast.success('Damaged asset repair recorded.');
      }
      setActionTarget(null);
      setActionNote('');
      await load();
    } catch (err) {
      toast.error(extractApiError(err, 'Unable to submit recovery/repair action.').message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Custody, Returns & Incident Reporting"
        description="Process asset returns, report lost or damaged incidents, and log recoveries or repairs."
      />

      {error && <ErrorState message={error} onRetry={load} />}

      <Card>
        {loading ? (
          <TableSkeleton rows={6} cols={6} />
        ) : custodies.length === 0 ? (
          <EmptyState title="No custody records" description="Issued assets and return logs will appear here." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[12.5px]">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11.5px] font-semibold text-slate-600">
                  <th className="py-2.5 px-3.5">Asset</th>
                  <th className="py-2.5 px-3.5">Employee</th>
                  <th className="py-2.5 px-3.5">Issued / Closed</th>
                  <th className="py-2.5 px-3.5">Status & Fault</th>
                  <th className="py-2.5 px-3.5 text-right">Incident Value</th>
                  {canManage && <th className="py-2.5 px-3.5 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {custodies.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/80">
                    <td className="py-2.5 px-3.5 font-medium text-slate-900">
                      {c.asset ? `${c.asset.code} · ${c.asset.name}` : c.assetId}
                    </td>
                    <td className="py-2.5 px-3.5 text-slate-700">
                      {c.employee ? `${c.employee.name} (${c.employee.code ?? ''})` : c.employeeId}
                    </td>
                    <td className="py-2.5 px-3.5 tabular-nums text-slate-600">
                      <div>{formatDateTime(c.issuedAt)}</div>
                      {c.closedAt && <div className="text-[11px] text-slate-400">Closed {formatDateTime(c.closedAt)}</div>}
                    </td>
                    <td className="py-2.5 px-3.5">
                      <StatusBadge status={c.status} />
                      {c.fault && <div className="text-[11px] text-slate-500 mt-0.5">Fault: {c.fault}</div>}
                    </td>
                    <td className="py-2.5 px-3.5 text-right font-mono tabular-nums">
                      {c.incidentValue !== null && c.incidentValue !== undefined
                        ? formatAED(c.incidentValue)
                        : '—'}
                    </td>
                    {canManage && (
                      <td className="py-2.5 px-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {c.status === 'ACTIVE' && (
                            <Button
                              variant="outline"
                              size="xs"
                              onClick={() => {
                                setCloseTarget(c);
                                setCloseStatus('RETURNED');
                                setNote('');
                              }}
                            >
                              Return / Report
                            </Button>
                          )}
                          {c.status === 'LOST' && (
                            <Button
                              variant="outline"
                              size="xs"
                              onClick={() => {
                                setActionTarget({ custody: c, type: 'recovery' });
                                setActionNote('');
                              }}
                            >
                              <RotateCcw className="h-3 w-3" />
                              Recover
                            </Button>
                          )}
                          {c.status === 'DAMAGED' && (
                            <Button
                              variant="outline"
                              size="xs"
                              onClick={() => {
                                setActionTarget({ custody: c, type: 'repair' });
                                setActionNote('');
                              }}
                            >
                              <Wrench className="h-3 w-3" />
                              Repair
                            </Button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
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
            <Button variant="outline" size="xs" disabled={custodies.length < 50} onClick={() => setOffset((o) => o + 50)}>
              Next Batch
            </Button>
          </div>
        </div>
      </Card>

      {/* Close Custody Dialog */}
      <Dialog
        open={Boolean(closeTarget)}
        onClose={() => setCloseTarget(null)}
        title="Return Asset or Report Incident"
        description={`Closing custody for ${closeTarget?.asset?.name ?? closeTarget?.assetId ?? ''}.`}
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setCloseTarget(null)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="close-custody-form" loading={submitting}>
              Confirm Closure
            </Button>
          </>
        }
      >
        <form id="close-custody-form" onSubmit={handleCloseCustody} className="space-y-3">
          <div>
            <Label htmlFor="cust-status" required>
              Outcome
            </Label>
            <Select
              id="cust-status"
              value={closeStatus}
              onChange={(e) => setCloseStatus(e.target.value as 'RETURNED' | 'LOST' | 'DAMAGED')}
            >
              <option value="RETURNED">Returned in Good Condition</option>
              <option value="LOST">Reported Lost</option>
              <option value="DAMAGED">Reported Damaged</option>
            </Select>
          </div>
          {closeStatus !== 'RETURNED' && (
            <div>
              <Label htmlFor="cust-fault">Initial Fault Assessment</Label>
              <Select id="cust-fault" value={fault} onChange={(e) => setFault(e.target.value)}>
                <option value="NEGLIGENCE">Negligence</option>
                <option value="ACCIDENTAL">Accidental</option>
                <option value="WEAR_AND_TEAR">Wear & Tear</option>
              </Select>
            </div>
          )}
          <div>
            <Label htmlFor="cust-note">Notes / Incident Description</Label>
            <Textarea
              id="cust-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={1000}
              placeholder="Condition notes or incident summary..."
            />
          </div>
        </form>
      </Dialog>

      {/* Recovery / Repair Dialog */}
      <Dialog
        open={Boolean(actionTarget)}
        onClose={() => setActionTarget(null)}
        title={actionTarget?.type === 'recovery' ? 'Record Asset Recovery' : 'Record Asset Repair'}
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setActionTarget(null)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="rec-repair-form" loading={submitting}>
              Save
            </Button>
          </>
        }
      >
        <form id="rec-repair-form" onSubmit={handleRecoveryOrRepair} className="space-y-3">
          <div>
            <Label htmlFor="rec-note" required={actionTarget?.type === 'repair'}>
              {actionTarget?.type === 'recovery' ? 'Recovery Note (optional)' : 'Repair Details'}
            </Label>
            <Input
              id="rec-note"
              value={actionNote}
              onChange={(e) => setActionNote(e.target.value)}
              placeholder="Enter verification note..."
              maxLength={1000}
            />
          </div>
        </form>
      </Dialog>
    </div>
  );
}
