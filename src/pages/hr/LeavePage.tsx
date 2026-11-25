import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Check, Download, Plus, X } from 'lucide-react';
import { extractApiError } from '../../api/client';
import { leaveApi } from '../../api/services';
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
import type { LeaveRequest } from '../../types/api';
import { formatDisplayDate, inclusiveDurationDays, todayIsoDate } from '../../utils/format';

export function LeavePage() {
  const { can } = useAuth();
  const canReview = can('leave.review');
  const canSelf = can('leave.self');

  const [requests, setRequests] = useState<LeaveRequest[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Request leave dialog (Employee)
  const [requestOpen, setRequestOpen] = useState(false);
  const [leaveType, setLeaveType] = useState<'ANNUAL' | 'MEDICAL'>('ANNUAL');
  const [startsOn, setStartsOn] = useState(todayIsoDate());
  const [endsOn, setEndsOn] = useState(todayIsoDate());
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Decision dialog (HR/Admin)
  const [decisionTarget, setDecisionTarget] = useState<{
    req: LeaveRequest;
    decision: 'APPROVED' | 'REJECTED';
  } | null>(null);
  const [decisionNote, setDecisionNote] = useState('');
  const [deciding, setDeciding] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = canReview ? await leaveApi.listAll() : await leaveApi.mine();
      setRequests(list);
    } catch (err) {
      setError(extractApiError(err, 'Unable to load leave requests.').message);
    } finally {
      setLoading(false);
    }
  }, [canReview]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    if (!statusFilter) return requests;
    return requests.filter((r) => r.status === statusFilter);
  }, [requests, statusFilter]);

  const handleSubmitLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!startsOn || !endsOn || endsOn < startsOn) {
      setFormError('End date must be on or after start date.');
      return;
    }

    setSubmitting(true);
    try {
      let proofId: string | undefined;
      if (leaveType === 'MEDICAL' && proofFile) {
        const uploaded = await leaveApi.uploadMedicalProof(proofFile);
        proofId = uploaded.id;
      }
      await leaveApi.request({
        leaveType,
        startsOn,
        endsOn,
        proofId,
      });
      toast.success(`${leaveType === 'ANNUAL' ? 'Annual' : 'Sick / medical'} leave request submitted.`);
      setRequestOpen(false);
      setProofFile(null);
      await load();
    } catch (err) {
      setFormError(extractApiError(err, 'Unable to submit leave request.').message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDecide = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!decisionTarget) return;
    setDeciding(true);
    try {
      await leaveApi.decide(decisionTarget.req.id, {
        decision: decisionTarget.decision,
        note: decisionNote.trim() || undefined,
      });
      toast.success(`Leave request ${decisionTarget.decision.toLowerCase()}.`);
      setDecisionTarget(null);
      setDecisionNote('');
      await load();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to record leave decision.').message);
    } finally {
      setDeciding(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Leave Management"
        description={
          canReview
            ? 'Review employee annual and medical leave applications, inspect medical certificates, and record approvals.'
            : 'Submit annual leave (no medical proof required) or sick leave with medical certificate upload.'
        }
        actions={
          canSelf && (
            <Button variant="primary" onClick={() => setRequestOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Request Leave
            </Button>
          )
        }
      />

      {error && <ErrorState message={error} onRetry={load} />}

      <Card>
        <div className="p-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-44"
            aria-label="Filter leave requests by status"
          >
            <option value="">All Statuses</option>
            <option value="PENDING">Pending</option>
            <option value="APPROVED">Approved</option>
            <option value="REJECTED">Rejected</option>
          </Select>
          <span className="text-[12px] text-slate-500 tabular-nums">{filtered.length} requests</span>
        </div>

        {loading ? (
          <TableSkeleton rows={5} cols={6} />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No leave requests"
            description="Submitted annual and medical leave applications will appear here."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[12.5px]">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11.5px] font-semibold text-slate-600">
                  {canReview && <th className="py-2.5 px-3.5">Employee</th>}
                  <th className="py-2.5 px-3.5">Leave Type</th>
                  <th className="py-2.5 px-3.5">Period</th>
                  <th className="py-2.5 px-3.5">Days</th>
                  <th className="py-2.5 px-3.5">Medical Proof</th>
                  <th className="py-2.5 px-3.5">Status</th>
                  {canReview && <th className="py-2.5 px-3.5 text-right">Decision</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((req) => (
                  <tr key={req.id} className="hover:bg-slate-50/80">
                    {canReview && (
                      <td className="py-2.5 px-3.5 font-medium text-slate-900">
                        {req.employee?.name || req.employeeId || '—'}
                      </td>
                    )}
                    <td className="py-2.5 px-3.5">{req.leaveType || 'MEDICAL'}</td>
                    <td className="py-2.5 px-3.5 tabular-nums text-slate-700">
                      {formatDisplayDate(req.startsOn)} – {formatDisplayDate(req.endsOn)}
                    </td>
                    <td className="py-2.5 px-3.5 tabular-nums">
                      {inclusiveDurationDays(req.startsOn, req.endsOn)}d
                    </td>
                    <td className="py-2.5 px-3.5">
                      {req.proofId ? (
                        <Button
                          variant="outline"
                          size="xs"
                          onClick={() =>
                            leaveApi
                              .downloadMedicalProof(req.proofId!)
                              .catch((err) => toast.error(extractApiError(err, 'Download failed.').message))
                          }
                        >
                          <Download className="h-3 w-3" />
                          Certificate
                        </Button>
                      ) : (
                        <span className="text-slate-400">None</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3.5">
                      <StatusBadge status={req.status} />
                      {(req.decisionNote || req.note) && (
                        <div className="text-[11px] text-slate-500 mt-0.5 max-w-xs truncate">
                          {req.decisionNote || req.note}
                        </div>
                      )}
                    </td>
                    {canReview && (
                      <td className="py-2.5 px-3.5 text-right">
                        {req.status === 'PENDING' ? (
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              variant="primary"
                              size="xs"
                              onClick={() => setDecisionTarget({ req, decision: 'APPROVED' })}
                            >
                              <Check className="h-3 w-3" />
                              Approve
                            </Button>
                            <Button
                              variant="outline"
                              size="xs"
                              onClick={() => setDecisionTarget({ req, decision: 'REJECTED' })}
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
        )}
      </Card>

      {/* Request Leave Dialog */}
      <Dialog
        open={requestOpen}
        onClose={() => setRequestOpen(false)}
        title="Submit Leave Request"
        description="Annual leave does not require medical proof. Attach a medical certificate for sick leave when required."
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setRequestOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="leave-request-form" loading={submitting}>
              Submit Request
            </Button>
          </>
        }
      >
        <form id="leave-request-form" onSubmit={handleSubmitLeave} className="space-y-3.5">
          {formError && <FieldError message={formError} />}
          <div>
            <Label htmlFor="leave-type" required>
              Leave Type
            </Label>
            <Select
              id="leave-type"
              value={leaveType}
              onChange={(e) => setLeaveType(e.target.value as 'ANNUAL' | 'MEDICAL')}
            >
              <option value="ANNUAL">Annual Leave</option>
              <option value="MEDICAL">Sick / Medical Leave</option>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="leave-start" required>
                Start Date
              </Label>
              <Input
                id="leave-start"
                type="date"
                value={startsOn}
                onChange={(e) => setStartsOn(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="leave-end" required>
                End Date
              </Label>
              <Input
                id="leave-end"
                type="date"
                value={endsOn}
                onChange={(e) => setEndsOn(e.target.value)}
              />
            </div>
          </div>
          {leaveType === 'MEDICAL' && (
            <div>
              <Label htmlFor="leave-proof">Medical Certificate (PDF / JPG / PNG, max 5MB)</Label>
              <Input
                id="leave-proof"
                type="file"
                accept=".pdf,image/jpeg,image/png"
                onChange={(e) => setProofFile(e.target.files?.[0] ?? null)}
              />
            </div>
          )}
        </form>
      </Dialog>

      {/* HR Decision Dialog */}
      <Dialog
        open={Boolean(decisionTarget)}
        onClose={() => setDecisionTarget(null)}
        title={
          decisionTarget?.decision === 'APPROVED' ? 'Approve Leave Request' : 'Reject Leave Request'
        }
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setDecisionTarget(null)}>
              Cancel
            </Button>
            <Button
              variant={decisionTarget?.decision === 'REJECTED' ? 'destructive' : 'primary'}
              type="submit"
              form="leave-decision-form"
              loading={deciding}
            >
              Confirm {decisionTarget?.decision}
            </Button>
          </>
        }
      >
        <form id="leave-decision-form" onSubmit={handleDecide} className="space-y-3">
          <div>
            <Label htmlFor="leave-note">Note (optional)</Label>
            <Textarea
              id="leave-note"
              value={decisionNote}
              onChange={(e) => setDecisionNote(e.target.value)}
              placeholder="Add HR review comment..."
              maxLength={1000}
            />
          </div>
        </form>
      </Dialog>
    </div>
  );
}
