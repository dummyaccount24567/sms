import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Eye, FilePlus2, Plus, Receipt, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { extractApiError } from '../../api/client';
import { companiesApi, financeApi, type InvoiceMutationPayload } from '../../api/services';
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
  Pagination,
  Select,
  StatusBadge,
  TableSkeleton,
  Tabs,
} from '../../components/ui/primitives';
import { useAuth } from '../../context/AuthContext';
import type { Company, Invoice, InvoiceTreatment, VatReport } from '../../types/api';
import { formatAED, formatDisplayDate, generateRequestId, todayIsoDate } from '../../utils/format';

interface DraftLine {
  description: string;
  quantity: string;
  unitPrice: string;
}

const PAGE_SIZE = 12;

export function InvoicesPage() {
  const { can } = useAuth();
  const canIssue = can('invoice.issue');

  const [activeTab, setActiveTab] = useState<'invoices' | 'vat'>('invoices');
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [treatmentFilter, setTreatmentFilter] = useState<'ALL' | InvoiceTreatment>('ALL');
  const [page, setPage] = useState(1);

  // Detail drawer
  const [detailInvoice, setDetailInvoice] = useState<Invoice | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Create invoice dialog
  const [createOpen, setCreateOpen] = useState(false);
  const [requestId, setRequestId] = useState(() => generateRequestId('inv'));
  const [companyId, setCompanyId] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(todayIsoDate());
  const [treatment, setTreatment] = useState<InvoiceTreatment>('TAXABLE');
  const [supplierVatNumber, setSupplierVatNumber] = useState('');
  const [clientVatNumber, setClientVatNumber] = useState('');
  const [lines, setLines] = useState<DraftLine[]>([{ description: '', quantity: '1', unitPrice: '' }]);
  const [formError, setFormError] = useState<string | null>(null);
  const [previewResult, setPreviewResult] = useState<Invoice | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // VAT report state
  const currentYear = new Date().getFullYear();
  const [vatFrom, setVatFrom] = useState(`${currentYear}-01-01`);
  const [vatTo, setVatTo] = useState(todayIsoDate());
  const [vatReport, setVatReport] = useState<VatReport | null>(null);
  const [vatLoading, setVatLoading] = useState(false);
  const [vatError, setVatError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [invList, compList] = await Promise.all([
        financeApi.listInvoices(),
        companiesApi.list().catch(() => [] as Company[]),
      ]);
      setInvoices(invList);
      setCompanies(compList);
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const loadVatReport = useCallback(async () => {
    if (!vatFrom || !vatTo) return;
    setVatLoading(true);
    setVatError(null);
    try {
      const data = await financeApi.vatReport(vatFrom, vatTo);
      setVatReport(data);
    } catch (err) {
      setVatError(extractApiError(err).message);
      setVatReport(null);
    } finally {
      setVatLoading(false);
    }
  }, [vatFrom, vatTo]);

  useEffect(() => {
    if (activeTab === 'vat') {
      void loadVatReport();
    }
  }, [activeTab, loadVatReport]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (treatmentFilter !== 'ALL' && inv.treatment !== treatmentFilter) return false;
      if (!q) return true;
      const compName = inv.company?.name ?? '';
      return (
        (inv.invoiceNumber ?? '').toLowerCase().includes(q) ||
        inv.id.toLowerCase().includes(q) ||
        compName.toLowerCase().includes(q)
      );
    });
  }, [invoices, search, treatmentFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = useMemo(
    () => filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [filtered, page],
  );

  useEffect(() => {
    setPage(1);
  }, [search, treatmentFilter]);

  const summaryStats = useMemo(() => {
    const totalBilled = invoices.reduce((acc, inv) => acc + Number(inv.totalAmount ?? inv.total ?? 0), 0);
    const totalVat = invoices.reduce((acc, inv) => acc + Number(inv.vatAmount ?? 0), 0);
    const taxableCount = invoices.filter((i) => i.treatment === 'TAXABLE').length;
    return { totalBilled, totalVat, taxableCount };
  }, [invoices]);

  const openDetail = async (invoice: Invoice) => {
    setDetailInvoice(invoice);
    setDetailLoading(true);
    try {
      const full = await financeApi.getInvoice(invoice.id);
      setDetailInvoice(full);
    } catch (err) {
      toast.error(extractApiError(err).message);
    } finally {
      setDetailLoading(false);
    }
  };

  const openCreateDialog = () => {
    setRequestId(generateRequestId('inv'));
    setCompanyId(companies[0]?.id ?? '');
    setInvoiceDate(todayIsoDate());
    setTreatment('TAXABLE');
    setSupplierVatNumber('');
    setClientVatNumber('');
    setLines([{ description: '', quantity: '1', unitPrice: '' }]);
    setPreviewResult(null);
    setFormError(null);
    setCreateOpen(true);
  };

  const addLine = () => {
    setLines((prev) => [...prev, { description: '', quantity: '1', unitPrice: '' }]);
    setPreviewResult(null);
  };

  const updateLine = (idx: number, patch: Partial<DraftLine>) => {
    setLines((prev) => prev.map((line, i) => (i === idx ? { ...line, ...patch } : line)));
    setPreviewResult(null);
  };

  const removeLine = (idx: number) => {
    if (lines.length <= 1) return;
    setLines((prev) => prev.filter((_, i) => i !== idx));
    setPreviewResult(null);
  };

  const buildPayload = (): InvoiceMutationPayload | null => {
    if (!companyId) {
      setFormError('Select a client company.');
      return null;
    }
    if (!invoiceDate) {
      setFormError('Invoice date is required.');
      return null;
    }
    const cleanLines = lines.map((l) => ({
      description: l.description.trim(),
      quantity: l.quantity.trim(),
      unitPrice: l.unitPrice.trim(),
    }));
    if (cleanLines.some((l) => !l.description || !l.quantity || !l.unitPrice)) {
      setFormError('Every line item requires a description, quantity, and unit price.');
      return null;
    }
    if (
      cleanLines.some(
        (l) => !Number.isFinite(Number(l.quantity)) || Number(l.quantity) <= 0 || !Number.isFinite(Number(l.unitPrice)) || Number(l.unitPrice) < 0,
      )
    ) {
      setFormError('Quantity must be greater than 0 and unit price must be a valid non-negative number.');
      return null;
    }
    setFormError(null);
    return {
      requestId,
      companyId,
      invoiceDate,
      treatment,
      ...(supplierVatNumber.trim() ? { supplierVatNumber: supplierVatNumber.trim() } : {}),
      ...(clientVatNumber.trim() ? { clientVatNumber: clientVatNumber.trim() } : {}),
      lines: cleanLines,
    };
  };

  const handlePreview = async () => {
    const payload = buildPayload();
    if (!payload) return;
    setPreviewing(true);
    try {
      const result = await financeApi.previewInvoice(payload);
      setPreviewResult(result);
    } catch (err) {
      setFormError(extractApiError(err).message);
    } finally {
      setPreviewing(false);
    }
  };

  const handleIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = buildPayload();
    if (!payload) return;
    setSubmitting(true);
    try {
      await financeApi.issueInvoice(payload);
      toast.success('Client invoice issued successfully.');
      setCreateOpen(false);
      await loadData();
    } catch (err) {
      setFormError(extractApiError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  const companyNameFor = (inv: Invoice) =>
    inv.company?.name ?? companies.find((c) => c.id === inv.companyId)?.name ?? inv.companyId;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Client Invoices & VAT"
        description="Issue taxable (5% UAE VAT) or exempt client invoices, inspect invoice details, and review VAT reporting periods."
        actions={
          canIssue ? (
            <Button variant="primary" onClick={openCreateDialog}>
              <FilePlus2 className="h-3.5 w-3.5" />
              Create Invoice
            </Button>
          ) : null
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard label="Issued Invoices" value={invoices.length} loading={loading} />
        <KpiCard label="Taxable (5% VAT)" value={summaryStats.taxableCount} loading={loading} />
        <KpiCard label="Total Output VAT" value={formatAED(summaryStats.totalVat)} tone="accent" loading={loading} />
        <KpiCard label="Total Invoiced Value" value={formatAED(summaryStats.totalBilled)} loading={loading} />
      </div>

      <Tabs
        active={activeTab}
        onChange={(id) => setActiveTab(id as 'invoices' | 'vat')}
        tabs={[
          { id: 'invoices', label: 'Client Invoices', count: invoices.length },
          { id: 'vat', label: 'VAT Report' },
        ]}
      />

      {activeTab === 'invoices' ? (
        <Card>
          <CardHeader className="flex-wrap gap-2">
            <CardTitle>Issued Invoices</CardTitle>
            <div className="flex items-center gap-2 flex-wrap">
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search invoice # or client..."
                aria-label="Search invoices"
                className="w-56"
              />
              <Select
                value={treatmentFilter}
                onChange={(e) => setTreatmentFilter(e.target.value as 'ALL' | InvoiceTreatment)}
                aria-label="Filter by VAT treatment"
                className="w-40"
              >
                <option value="ALL">All Treatments</option>
                <option value="TAXABLE">Taxable (5%)</option>
                <option value="EXEMPT">Exempt (0%)</option>
              </Select>
            </div>
          </CardHeader>

          {loading ? (
            <TableSkeleton rows={6} cols={7} />
          ) : error ? (
            <CardContent>
              <ErrorState message={error} onRetry={loadData} />
            </CardContent>
          ) : filtered.length === 0 ? (
            <EmptyState
              title="No invoices found"
              description={
                invoices.length === 0
                  ? 'No client invoices have been issued yet.'
                  : 'No invoices match your search or VAT treatment filter.'
              }
              action={
                canIssue && invoices.length === 0 ? (
                  <Button onClick={openCreateDialog}>Create First Invoice</Button>
                ) : undefined
              }
            />
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-2.5 px-4">Invoice #</th>
                      <th className="py-2.5 px-4">Client Company</th>
                      <th className="py-2.5 px-4">Date</th>
                      <th className="py-2.5 px-4">VAT Treatment</th>
                      <th className="py-2.5 px-4 text-right">Subtotal</th>
                      <th className="py-2.5 px-4 text-right">VAT</th>
                      <th className="py-2.5 px-4 text-right">Total</th>
                      <th className="py-2.5 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-[12.5px]">
                    {paginated.map((inv) => (
                      <tr key={inv.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-2.5 px-4 font-mono text-[12px] font-medium text-slate-900">
                          {inv.invoiceNumber || inv.id.slice(0, 10)}
                        </td>
                        <td className="py-2.5 px-4 text-slate-800">{companyNameFor(inv)}</td>
                        <td className="py-2.5 px-4 text-slate-600 tabular-nums">
                          {formatDisplayDate(inv.invoiceDate)}
                        </td>
                        <td className="py-2.5 px-4">
                          <StatusBadge
                            status={inv.treatment}
                            label={inv.treatment === 'TAXABLE' ? 'Taxable 5%' : 'Exempt'}
                          />
                        </td>
                        <td className="py-2.5 px-4 text-right tabular-nums text-slate-700">
                          {formatAED(inv.subtotal)}
                        </td>
                        <td className="py-2.5 px-4 text-right tabular-nums text-slate-700">
                          {formatAED(inv.vatAmount)}
                        </td>
                        <td className="py-2.5 px-4 text-right tabular-nums font-semibold text-slate-900">
                          {formatAED(inv.totalAmount ?? inv.total)}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          <Button variant="outline" size="xs" onClick={() => void openDetail(inv)}>
                            <Eye className="h-3.5 w-3.5" />
                            View
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination
                page={page}
                totalPages={totalPages}
                totalItems={filtered.length}
                pageSize={PAGE_SIZE}
                onPageChange={setPage}
              />
            </>
          )}
        </Card>
      ) : (
        <Card>
          <CardHeader className="flex-wrap gap-3">
            <CardTitle>VAT Summary Report</CardTitle>
            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex items-center gap-1.5">
                <Label htmlFor="vat-from" className="mb-0">
                  From
                </Label>
                <Input
                  id="vat-from"
                  type="date"
                  value={vatFrom}
                  onChange={(e) => setVatFrom(e.target.value)}
                  className="w-36"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <Label htmlFor="vat-to" className="mb-0">
                  To
                </Label>
                <Input
                  id="vat-to"
                  type="date"
                  value={vatTo}
                  onChange={(e) => setVatTo(e.target.value)}
                  className="w-36"
                />
              </div>
              <Button variant="primary" size="sm" onClick={() => void loadVatReport()} loading={vatLoading}>
                Run VAT Report
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {vatError ? (
              <ErrorState message={vatError} onRetry={loadVatReport} />
            ) : vatLoading ? (
              <TableSkeleton rows={4} cols={4} />
            ) : !vatReport ? (
              <EmptyState
                title="No VAT report loaded"
                description="Select a date range and run the VAT report to view backend-computed VAT figures."
              />
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  <KpiCard label="Taxable Sales" value={formatAED(vatReport.taxableSales)} />
                  <KpiCard label="Exempt Sales" value={formatAED(vatReport.exemptSales)} />
                  <KpiCard label="Output VAT (5%)" value={formatAED(vatReport.outputVat)} tone="accent" />
                  <KpiCard
                    label="Credit Note Adjustments"
                    value={formatAED(vatReport.creditNoteAdjustments)}
                  />
                  <KpiCard
                    label="Net VAT Payable"
                    value={formatAED(vatReport.netVatPayable ?? vatReport.outputVat)}
                    tone="success"
                  />
                </div>
                {vatReport.invoices && vatReport.invoices.length > 0 && (
                  <div className="overflow-x-auto border border-slate-200 rounded-md">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                          <th className="py-2 px-3">Invoice #</th>
                          <th className="py-2 px-3">Date</th>
                          <th className="py-2 px-3">Treatment</th>
                          <th className="py-2 px-3 text-right">Subtotal</th>
                          <th className="py-2 px-3 text-right">VAT</th>
                          <th className="py-2 px-3 text-right">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-[12px]">
                        {vatReport.invoices.map((inv) => (
                          <tr key={inv.id}>
                            <td className="py-2 px-3 font-mono">{inv.invoiceNumber || inv.id.slice(0, 10)}</td>
                            <td className="py-2 px-3 tabular-nums">{formatDisplayDate(inv.invoiceDate)}</td>
                            <td className="py-2 px-3">
                              <StatusBadge status={inv.treatment} />
                            </td>
                            <td className="py-2 px-3 text-right tabular-nums">{formatAED(inv.subtotal)}</td>
                            <td className="py-2 px-3 text-right tabular-nums">{formatAED(inv.vatAmount)}</td>
                            <td className="py-2 px-3 text-right tabular-nums font-medium">
                              {formatAED(inv.totalAmount ?? inv.total)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Invoice Detail Drawer */}
      <Drawer
        open={Boolean(detailInvoice)}
        onClose={() => setDetailInvoice(null)}
        title={detailInvoice ? `Invoice ${detailInvoice.invoiceNumber || detailInvoice.id.slice(0, 10)}` : 'Invoice Details'}
        subtitle={detailInvoice ? companyNameFor(detailInvoice) : undefined}
        width="max-w-2xl"
      >
        {detailInvoice && (
          <div className="p-5 space-y-5">
            {detailLoading && (
              <div className="text-[12px] text-slate-500">Refreshing latest invoice record...</div>
            )}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-[12px]">
              <div>
                <div className="text-slate-500">Invoice Date</div>
                <div className="font-medium text-slate-900 tabular-nums mt-0.5">
                  {formatDisplayDate(detailInvoice.invoiceDate)}
                </div>
              </div>
              <div>
                <div className="text-slate-500">VAT Treatment</div>
                <div className="mt-0.5">
                  <StatusBadge status={detailInvoice.treatment} />
                </div>
              </div>
              <div>
                <div className="text-slate-500">Status</div>
                <div className="mt-0.5">
                  <StatusBadge status={detailInvoice.status || 'ISSUED'} />
                </div>
              </div>
              <div>
                <div className="text-slate-500">Supplier TRN / VAT #</div>
                <div className="font-mono text-slate-800 mt-0.5">{detailInvoice.supplierVatNumber || '—'}</div>
              </div>
              <div>
                <div className="text-slate-500">Client TRN / VAT #</div>
                <div className="font-mono text-slate-800 mt-0.5">{detailInvoice.clientVatNumber || '—'}</div>
              </div>
            </div>

            <div>
              <h3 className="text-[12.5px] font-semibold text-slate-900 mb-2">Line Items</h3>
              <div className="border border-slate-200 rounded-md overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase text-slate-500">
                      <th className="py-2 px-3">#</th>
                      <th className="py-2 px-3">Description</th>
                      <th className="py-2 px-3 text-right">Qty</th>
                      <th className="py-2 px-3 text-right">Unit Price</th>
                      <th className="py-2 px-3 text-right">Line Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-[12px]">
                    {(detailInvoice.lines ?? []).map((line, i) => (
                      <tr key={i}>
                        <td className="py-2 px-3 tabular-nums text-slate-500">{i + 1}</td>
                        <td className="py-2 px-3 text-slate-800">{line.description}</td>
                        <td className="py-2 px-3 text-right tabular-nums">{line.quantity}</td>
                        <td className="py-2 px-3 text-right tabular-nums">{formatAED(line.unitPrice)}</td>
                        <td className="py-2 px-3 text-right tabular-nums font-medium">
                          {formatAED(
                            line.lineTotal ?? Number(line.quantity) * Number(line.unitPrice),
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="ml-auto max-w-xs space-y-1.5 text-[12.5px] border-t border-slate-200 pt-3">
              <div className="flex justify-between">
                <span className="text-slate-600">Subtotal</span>
                <span className="tabular-nums font-medium">{formatAED(detailInvoice.subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">
                  VAT ({detailInvoice.treatment === 'TAXABLE' ? '5%' : 'Exempt'})
                </span>
                <span className="tabular-nums font-medium">{formatAED(detailInvoice.vatAmount)}</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-1.5 text-[13.5px] font-bold text-slate-900">
                <span>Total Payable</span>
                <span className="tabular-nums">{formatAED(detailInvoice.totalAmount ?? detailInvoice.total)}</span>
              </div>
            </div>

            {detailInvoice.creditNotes && detailInvoice.creditNotes.length > 0 && (
              <div>
                <h3 className="text-[12.5px] font-semibold text-slate-900 mb-2">Linked Credit Notes</h3>
                <div className="space-y-2">
                  {detailInvoice.creditNotes.map((cn) => (
                    <div
                      key={cn.id}
                      className="flex items-center justify-between border border-slate-200 rounded-md px-3 py-2 text-[12px]"
                    >
                      <div>
                        <div className="font-mono font-medium text-slate-900">
                          {cn.creditNoteNumber || cn.id.slice(0, 10)}
                        </div>
                        <div className="text-slate-500">
                          {formatDisplayDate(cn.creditDate)} — {cn.reason}
                        </div>
                      </div>
                      <div className="font-semibold tabular-nums text-red-700">
                        -{formatAED(cn.totalAmount ?? cn.subtotal)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Drawer>

      {/* Create Invoice Dialog */}
      <Dialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Client Invoice"
        description="Preview backend VAT calculation before issuing the final invoice."
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setCreateOpen(false)} disabled={submitting || previewing}>
              Cancel
            </Button>
            <Button variant="secondary" onClick={handlePreview} loading={previewing} disabled={submitting}>
              <Receipt className="h-3.5 w-3.5" />
              Preview Totals
            </Button>
            <Button variant="primary" type="submit" form="create-invoice-form" loading={submitting}>
              Issue Invoice
            </Button>
          </>
        }
      >
        <form id="create-invoice-form" onSubmit={handleIssue} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <Label htmlFor="inv-company" required>
                Client Company
              </Label>
              <Select
                id="inv-company"
                value={companyId}
                onChange={(e) => {
                  setCompanyId(e.target.value);
                  setPreviewResult(null);
                }}
                required
              >
                <option value="">Select client...</option>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="inv-date" required>
                Invoice Date
              </Label>
              <Input
                id="inv-date"
                type="date"
                value={invoiceDate}
                onChange={(e) => {
                  setInvoiceDate(e.target.value);
                  setPreviewResult(null);
                }}
                required
              />
            </div>
            <div>
              <Label htmlFor="inv-treatment" required>
                VAT Treatment
              </Label>
              <Select
                id="inv-treatment"
                value={treatment}
                onChange={(e) => {
                  setTreatment(e.target.value as InvoiceTreatment);
                  setPreviewResult(null);
                }}
              >
                <option value="TAXABLE">Taxable (5% VAT)</option>
                <option value="EXEMPT">Exempt (0% VAT)</option>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="inv-supplier-vat">Supplier VAT / TRN Number</Label>
              <Input
                id="inv-supplier-vat"
                value={supplierVatNumber}
                onChange={(e) => setSupplierVatNumber(e.target.value)}
                placeholder="e.g. 100123456700003"
              />
            </div>
            <div>
              <Label htmlFor="inv-client-vat">Client VAT / TRN Number</Label>
              <Input
                id="inv-client-vat"
                value={clientVatNumber}
                onChange={(e) => setClientVatNumber(e.target.value)}
                placeholder="Optional client TRN"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="mb-0" required>
                Invoice Line Items
              </Label>
              <Button variant="outline" size="xs" onClick={addLine}>
                <Plus className="h-3.5 w-3.5" />
                Add Line
              </Button>
            </div>

            <div className="space-y-2">
              {lines.map((line, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <div className="col-span-6">
                    <Input
                      value={line.description}
                      onChange={(e) => updateLine(idx, { description: e.target.value })}
                      placeholder="Line item description"
                      aria-label={`Line ${idx + 1} description`}
                      required
                    />
                  </div>
                  <div className="col-span-2">
                    <Input
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={line.quantity}
                      onChange={(e) => updateLine(idx, { quantity: e.target.value })}
                      placeholder="Qty"
                      aria-label={`Line ${idx + 1} quantity`}
                      required
                    />
                  </div>
                  <div className="col-span-3">
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      value={line.unitPrice}
                      onChange={(e) => updateLine(idx, { unitPrice: e.target.value })}
                      placeholder="Unit Price (AED)"
                      aria-label={`Line ${idx + 1} unit price`}
                      required
                    />
                  </div>
                  <div className="col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => removeLine(idx)}
                      disabled={lines.length <= 1}
                      aria-label={`Remove line ${idx + 1}`}
                      className="h-8 w-8 rounded-md inline-flex items-center justify-center text-slate-400 hover:text-red-700 hover:bg-red-50 disabled:opacity-35 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {previewResult && (
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3.5 space-y-1 text-[12.5px]">
              <div className="font-semibold text-slate-900 mb-1">Backend Calculation Preview</div>
              <div className="flex justify-between">
                <span className="text-slate-600">Subtotal</span>
                <span className="tabular-nums font-medium">{formatAED(previewResult.subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">VAT Amount</span>
                <span className="tabular-nums font-medium">{formatAED(previewResult.vatAmount)}</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-1 font-bold text-slate-900">
                <span>Total Invoice Amount</span>
                <span className="tabular-nums">
                  {formatAED(previewResult.totalAmount ?? previewResult.total)}
                </span>
              </div>
            </div>
          )}

          <FieldError message={formError} />
        </form>
      </Dialog>
    </div>
  );
}
