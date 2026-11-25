import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { CheckCircle2, UserCheck } from 'lucide-react';
import { extractApiError } from '../../api/client';
import { inventoryApi } from '../../api/services';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  FieldError,
  Label,
  PageHeader,
  Select,
  StatusBadge,
  TableSkeleton,
} from '../../components/ui/primitives';
import type { AssetCustody, Employee, InventoryAsset } from '../../types/api';
import { formatDateTime } from '../../utils/format';

export function AssignAssetPage() {
  const [availableAssets, setAvailableAssets] = useState<InventoryAsset[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [custodies, setCustodies] = useState<AssetCustody[]>([]);
  const [assetId, setAssetId] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [avail, empList, custList] = await Promise.all([
        inventoryApi.listAssets({ offset: 0, available: true }),
        inventoryApi.listEmployees(),
        inventoryApi.listCustodies(0),
      ]);
      setAvailableAssets(avail);
      setEmployees(empList.filter((e) => e.status === 'active'));
      setCustodies(custList);
    } catch (err) {
      setError(extractApiError(err, 'Unable to load available assets or employees.').message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const selectedAsset = availableAssets.find((a) => a.id === assetId);
  const selectedEmployee = employees.find((e) => e.id === employeeId);

  const handleReviewSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!assetId || !employeeId) {
      setFormError('Select both an available asset and an active employee.');
      return;
    }
    setConfirmOpen(true);
  };

  const handleConfirmIssue = async () => {
    setSubmitting(true);
    try {
      await inventoryApi.issueCustody({ assetId, employeeId });
      toast.success('Asset custody issued and recorded.');
      setConfirmOpen(false);
      setAssetId('');
      setEmployeeId('');
      await load();
    } catch (err) {
      toast.error(extractApiError(err, 'Backend rejected asset assignment.').message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Assign Asset to Employee"
        description="Select an available asset and an active employee to confirm custody handover."
      />

      {error && <ErrorState message={error} onRetry={load} />}

      <div className="grid lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-5">
          <CardHeader>
            <div>
              <CardTitle>Custody Assignment</CardTitle>
              <CardDescription>Only available assets and active employees are eligible</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleReviewSubmit} className="space-y-4">
              {formError && <FieldError message={formError} />}
              <div>
                <Label htmlFor="assign-asset" required>
                  Available Asset ({availableAssets.length})
                </Label>
                <Select
                  id="assign-asset"
                  value={assetId}
                  onChange={(e) => setAssetId(e.target.value)}
                  disabled={loading}
                >
                  <option value="">Select available asset...</option>
                  {availableAssets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.code} — {a.name}
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <Label htmlFor="assign-emp" required>
                  Active Employee ({employees.length})
                </Label>
                <Select
                  id="assign-emp"
                  value={employeeId}
                  onChange={(e) => setEmployeeId(e.target.value)}
                  disabled={loading}
                >
                  <option value="">Select active employee...</option>
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.code} — {e.name}
                    </option>
                  ))}
                </Select>
              </div>

              {selectedAsset && selectedEmployee && (
                <div className="rounded-md bg-slate-50 border border-slate-200 p-3 text-[12px] space-y-1">
                  <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                    Ready to Confirm Custody
                  </div>
                  <div className="text-slate-600">
                    Asset: <span className="font-medium text-slate-900">{selectedAsset.code} · {selectedAsset.name}</span>
                  </div>
                  <div className="text-slate-600">
                    Custodian: <span className="font-medium text-slate-900">{selectedEmployee.name} ({selectedEmployee.code})</span>
                  </div>
                </div>
              )}

              <Button type="submit" variant="primary" className="w-full" disabled={loading}>
                <UserCheck className="h-3.5 w-3.5" />
                Review & Confirm Assignment
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader>
            <div>
              <CardTitle>Recent Custody History</CardTitle>
              <CardDescription>Live custody ledger returned by GET /inventory/custodies</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {loading ? (
              <TableSkeleton rows={5} cols={4} />
            ) : custodies.length === 0 ? (
              <EmptyState title="No custody records yet" description="Assigned assets will appear here immediately." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[12px]">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-600">
                      <th className="py-2 px-3.5 font-medium">Asset</th>
                      <th className="py-2 px-3.5 font-medium">Employee</th>
                      <th className="py-2 px-3.5 font-medium">Issued At</th>
                      <th className="py-2 px-3.5 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {custodies.slice(0, 12).map((c) => (
                      <tr key={c.id}>
                        <td className="py-2 px-3.5 font-medium text-slate-900">
                          {c.asset ? `${c.asset.code} · ${c.asset.name}` : c.assetId}
                        </td>
                        <td className="py-2 px-3.5 text-slate-700">
                          {c.employee ? `${c.employee.name} (${c.employee.code ?? ''})` : c.employeeId}
                        </td>
                        <td className="py-2 px-3.5 tabular-nums text-slate-500">
                          {formatDateTime(c.issuedAt)}
                        </td>
                        <td className="py-2 px-3.5">
                          <StatusBadge status={c.status} />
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

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={handleConfirmIssue}
        title="Confirm Asset Assignment"
        description={`Issue "${selectedAsset?.name}" (${selectedAsset?.code}) to ${selectedEmployee?.name} (${selectedEmployee?.code})?`}
        confirmLabel="Confirm Custody"
        loading={submitting}
      />
    </div>
  );
}
