import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Calculator, Plus, Search, UserCheck } from 'lucide-react';
import { extractApiError } from '../../api/client';
import { inventoryApi } from '../../api/services';
import {
  Button,
  Card,
  Dialog,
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
import type { AssetSummary, InventoryAsset } from '../../types/api';
import { formatAED, formatDisplayDate, todayIsoDate } from '../../utils/format';

export function AssetsPage() {
  const { can } = useAuth();
  const canManage = can('inventory.manage');
  const canValuation = can('asset.valuation.configure');

  const [assets, setAssets] = useState<InventoryAsset[]>([]);
  const [summary, setSummary] = useState<AssetSummary | null>(null);
  const [offset, setOffset] = useState(0);
  const [availableOnly, setAvailableOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Create Asset dialog
  const [createOpen, setCreateOpen] = useState(false);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Valuation / Correction dialog
  const [valTarget, setValTarget] = useState<{ asset: InventoryAsset; isCorrection: boolean } | null>(null);
  const [purchaseValue, setPurchaseValue] = useState('');
  const [annualRate, setAnnualRate] = useState('20');
  const [purchasedOn, setPurchasedOn] = useState(todayIsoDate());
  const [correctionReason, setCorrectionReason] = useState('');
  const [valError, setValError] = useState<string | null>(null);
  const [savingVal, setSavingVal] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [assetList, sum] = await Promise.all([
        inventoryApi.listAssets({ offset, available: availableOnly }),
        inventoryApi.assetSummary().catch(() => null),
      ]);
      setAssets(assetList);
      setSummary(sum);
    } catch (err) {
      setError(extractApiError(err, 'Unable to load inventory assets.').message);
    } finally {
      setLoading(false);
    }
  }, [offset, availableOnly]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return assets;
    return assets.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.code.toLowerCase().includes(q) ||
        (a.assignedEmployee?.name ?? a.currentCustody?.employee?.name ?? '').toLowerCase().includes(q),
    );
  }, [assets, search]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!code.trim() || !name.trim()) {
      setFormError('Asset code and name are required.');
      return;
    }
    setSaving(true);
    try {
      await inventoryApi.createAsset({ code: code.trim(), name: name.trim() });
      toast.success('Asset registered.');
      setCreateOpen(false);
      setCode('');
      setName('');
      await load();
    } catch (err) {
      setFormError(extractApiError(err, 'Failed to create asset.').message);
    } finally {
      setSaving(false);
    }
  };

  const openValuation = (asset: InventoryAsset, isCorrection: boolean) => {
    setValTarget({ asset, isCorrection });
    setPurchaseValue(String(asset.valuation?.purchaseValue ?? asset.purchaseValue ?? ''));
    setAnnualRate(String(asset.valuation?.annualRate ?? asset.annualRate ?? '20'));
    setPurchasedOn((asset.valuation?.purchasedOn ?? asset.purchasedOn ?? todayIsoDate()).slice(0, 10));
    setCorrectionReason('');
    setValError(null);
  };

  const handleSaveValuation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valTarget) return;
    setValError(null);
    if (!/^\d{1,12}(\.\d{1,2})?$/.test(purchaseValue.trim())) {
      setValError('Purchase value must be a valid AED amount (up to 2 decimals).');
      return;
    }
    if (!/^\d{1,3}(\.\d{1,2})?$/.test(annualRate.trim())) {
      setValError('Annual depreciation rate must be a percentage number (e.g. 20 or 12.5).');
      return;
    }
    if (valTarget.isCorrection && !correctionReason.trim()) {
      setValError('Provide a reason for this valuation correction.');
      return;
    }
    setSavingVal(true);
    try {
      if (valTarget.isCorrection) {
        await inventoryApi.correctValuation(valTarget.asset.id, {
          purchaseValue: purchaseValue.trim(),
          annualRate: annualRate.trim(),
          purchasedOn,
          reason: correctionReason.trim(),
        });
        toast.success('Asset valuation correction saved.');
      } else {
        await inventoryApi.configureValuation(valTarget.asset.id, {
          purchaseValue: purchaseValue.trim(),
          annualRate: annualRate.trim(),
          purchasedOn,
        });
        toast.success('Asset valuation configured.');
      }
      setValTarget(null);
      await load();
    } catch (err) {
      setValError(extractApiError(err, 'Backend rejected asset valuation.').message);
    } finally {
      setSavingVal(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Assets & Valuation"
        description="Track construction tools, machinery, assigned custody, purchase values, and per-asset annual depreciation rates."
        actions={
          <>
            {canManage && (
              <Link to="/inventory/assign">
                <Button variant="accent">
                  <UserCheck className="h-3.5 w-3.5" />
                  Assign Asset
                </Button>
              </Link>
            )}
            {canManage && (
              <Button variant="primary" onClick={() => setCreateOpen(true)}>
                <Plus className="h-3.5 w-3.5" />
                Add Asset
              </Button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard label="Total Assets" value={summary?.total ?? assets.length} loading={loading} />
        <KpiCard label="Available" value={summary?.available ?? 0} tone="success" loading={loading} />
        <KpiCard label="Assigned" value={summary?.assigned ?? 0} loading={loading} />
        <KpiCard
          label="Lost / Damaged"
          value={(summary?.lost ?? 0) + (summary?.damaged ?? 0)}
          tone={(summary?.lost ?? 0) + (summary?.damaged ?? 0) > 0 ? 'danger' : 'default'}
          loading={loading}
        />
      </div>

      {error && <ErrorState message={error} onRetry={load} />}

      <Card>
        <div className="p-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2.5">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search code, asset, or employee..."
              className="pl-8"
              aria-label="Search assets"
            />
          </div>
          <label className="inline-flex items-center gap-2 text-[12px] text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={availableOnly}
              onChange={(e) => {
                setAvailableOnly(e.target.checked);
                setOffset(0);
              }}
              className="accent-[#0C1B33]"
            />
            Available assets only
          </label>
        </div>

        {loading ? (
          <TableSkeleton rows={6} cols={6} />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No assets found"
            description="Register construction equipment and tools to manage custody and depreciation."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[12.5px]">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11.5px] font-semibold text-slate-600">
                  <th className="py-2.5 px-3.5">Code</th>
                  <th className="py-2.5 px-3.5">Asset Name</th>
                  <th className="py-2.5 px-3.5">Status</th>
                  <th className="py-2.5 px-3.5">Assigned Employee</th>
                  {canValuation && <th className="py-2.5 px-3.5 text-right">Purchase Value</th>}
                  {canValuation && <th className="py-2.5 px-3.5 text-right">Annual Dep. Rate</th>}
                  {canValuation && <th className="py-2.5 px-3.5 text-right">Valuation</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((asset) => {
                  const pVal = asset.valuation?.purchaseValue ?? asset.purchaseValue;
                  const aRate = asset.valuation?.annualRate ?? asset.annualRate;
                  const pDate = asset.valuation?.purchasedOn ?? asset.purchasedOn;
                  const assignee = asset.assignedEmployee || asset.currentCustody?.employee;
                  const hasValuation = pVal !== null && pVal !== undefined && pVal !== '';

                  return (
                    <tr key={asset.id} className="hover:bg-slate-50/80">
                      <td className="py-2.5 px-3.5 font-mono text-[12px] font-medium text-slate-700">
                        {asset.code}
                      </td>
                      <td className="py-2.5 px-3.5 font-semibold text-slate-900">{asset.name}</td>
                      <td className="py-2.5 px-3.5">
                        <StatusBadge
                          status={asset.status || (asset.available ? 'AVAILABLE' : 'ASSIGNED')}
                        />
                      </td>
                      <td className="py-2.5 px-3.5 text-slate-700">
                        {assignee ? `${assignee.name}${assignee.code ? ` (${assignee.code})` : ''}` : '—'}
                      </td>
                      {canValuation && (
                        <td className="py-2.5 px-3.5 text-right font-mono tabular-nums">
                          {hasValuation ? formatAED(pVal) : '—'}
                          {pDate && (
                            <div className="text-[10.5px] text-slate-400">
                              {formatDisplayDate(pDate)}
                            </div>
                          )}
                        </td>
                      )}
                      {canValuation && (
                        <td className="py-2.5 px-3.5 text-right font-mono tabular-nums">
                          {aRate !== null && aRate !== undefined ? `${aRate}%/yr` : '—'}
                        </td>
                      )}
                      {canValuation && (
                        <td className="py-2.5 px-3.5 text-right">
                          <Button
                            variant="outline"
                            size="xs"
                            onClick={() => openValuation(asset, hasValuation)}
                          >
                            <Calculator className="h-3 w-3" />
                            {hasValuation ? 'Correct' : 'Configure'}
                          </Button>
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
          <span className="tabular-nums">Offset: {offset} · Showing {filtered.length} assets</span>
          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="xs"
              disabled={offset === 0}
              onClick={() => setOffset((o) => Math.max(0, o - 50))}
            >
              Prev Batch
            </Button>
            <Button
              variant="outline"
              size="xs"
              disabled={assets.length < 50}
              onClick={() => setOffset((o) => o + 50)}
            >
              Next Batch
            </Button>
          </div>
        </div>
      </Card>

      {/* Create Asset Dialog */}
      <Dialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Register New Asset"
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="create-asset-form" loading={saving}>
              Create Asset
            </Button>
          </>
        }
      >
        <form id="create-asset-form" onSubmit={handleCreate} className="space-y-3">
          {formError && <FieldError message={formError} />}
          <div>
            <Label htmlFor="asset-code" required>
              Asset Code
            </Label>
            <Input
              id="asset-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="e.g. HILTI-DRL-014"
              maxLength={50}
            />
          </div>
          <div>
            <Label htmlFor="asset-name" required>
              Asset Name
            </Label>
            <Input
              id="asset-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Hilti TE 60 Rotary Hammer"
              maxLength={200}
            />
          </div>
        </form>
      </Dialog>

      {/* Valuation / Correction Dialog */}
      <Dialog
        open={Boolean(valTarget)}
        onClose={() => setValTarget(null)}
        title={
          valTarget?.isCorrection
            ? `Correct Valuation: ${valTarget.asset.name}`
            : `Configure Valuation: ${valTarget?.asset.name ?? ''}`
        }
        description="Set purchase value (AED), per-asset annual depreciation rate (%), and purchase date."
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setValTarget(null)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="valuation-form" loading={savingVal}>
              Save Valuation
            </Button>
          </>
        }
      >
        <form id="valuation-form" onSubmit={handleSaveValuation} className="space-y-3">
          {valError && <FieldError message={valError} />}
          <div>
            <Label htmlFor="val-purchase" required>
              Purchase Value (AED)
            </Label>
            <Input
              id="val-purchase"
              value={purchaseValue}
              onChange={(e) => setPurchaseValue(e.target.value)}
              placeholder="3500.00"
            />
          </div>
          <div>
            <Label htmlFor="val-rate" required>
              Annual Depreciation Rate (%)
            </Label>
            <Input
              id="val-rate"
              value={annualRate}
              onChange={(e) => setAnnualRate(e.target.value)}
              placeholder="20"
            />
          </div>
          <div>
            <Label htmlFor="val-date" required>
              Purchased On
            </Label>
            <Input
              id="val-date"
              type="date"
              value={purchasedOn}
              onChange={(e) => setPurchasedOn(e.target.value)}
            />
          </div>
          {valTarget?.isCorrection && (
            <div>
              <Label htmlFor="val-reason" required>
                Correction Reason
              </Label>
              <Textarea
                id="val-reason"
                value={correctionReason}
                onChange={(e) => setCorrectionReason(e.target.value)}
                placeholder="Explain why valuation is being corrected..."
                maxLength={1000}
              />
            </div>
          )}
        </form>
      </Dialog>
    </div>
  );
}
