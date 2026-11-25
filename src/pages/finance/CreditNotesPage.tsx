import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FileMinus2 } from 'lucide-react';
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
  Textarea,
} from '../../components/ui/primitives';
import { useAuth } from '../../context/AuthContext';
import type { CreditNote, Invoice } from '../../types/api';
import { formatAED, formatDisplayDate, generateRequestId, todayIsoDate } from '../../utils/format';

const PAGE_SIZE = 12;

export function CreditNotesPage() {
  const { can } = useAuth();
  const canIssue = can('invoice.issue');

  const [creditNotes, setCreditNotes] = useState<CreditNote[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  // Create credit note dialog
  const [open, setOpen] = useState(false);
  const [requestId, setRequestId] = useState(() => generateRequestId('cn'));
  const [invoiceId, setInvoiceId] = useState('');
  const [creditDate, setCreditDate] = useState(todayIsoDate());
  const [reason, setReason] = useState('');
  const [lineAmounts, setLineAmounts] = useState<Record<number, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [notes, invList] = await Promise.all([
        financeApi.listCreditNotes(),
        financeApi.listInvoices().catch(() => [] as Invoice[]),
      ]);
      setCreditNotes(notes);
      setInvoices(invList);
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const selectedInvoice = useMemo(
    () => invoices.find((inv) => inv.id === invoiceId) ?? null,
    [invoices, invoiceId],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return creditNotes;
    return creditNotes.filter(
      (cn) =>
        (cn.creditNoteNumber ?? '').toLowerCase().includes(q) ||
        (cn.invoiceNumber ?? cn.invoice?.invoiceNumber ?? cn.invoiceId).toLowerCase().includes(q) ||
        cn.reason.toLowerCase().includes(q),
    );
  }, [creditNotes, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = useMemo(
    () => filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [filtered, page],
  );

  useEffect(() => {
    setPage(1);
  }, [search]);

  const totalCredited = useMemo(
    () => creditNotes.reduce((sum, cn) => sum + Number(cn.totalAmount ?? cn.subtotal ?? 0), 0),
    [creditNotes],
  );

  const openCreate = () => {
    setRequestId(generateRequestId('cn'));
    const firstId = invoices[0]?.id ?? '';
    setInvoiceId(firstId);
    setCreditDate(todayIsoDate());
    setReason('');
    setLineAmounts({});
    setFormError(null);
    setOpen(true);
  };

  const applyFullCredit = () => {
    if (!selectedInvoice) return;
    const next: Record<number, string> = {};
    (selectedInvoice.lines ?? []).forEach((line, idx) => {
      const total = line.lineTotal ?? (Number(line.quantity) * Number(line.unitPrice)).toFixed(2);
      next[idx] = String(total);
    });
    setLineAmounts(next);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invoiceId) {
      setFormError('Select an original invoice.');
      return;
    }
    if (!creditDate) {
      setFormError('Credit note date is required.');
      return;
    }
    if (!reason.trim()) {
      setFormError('Provide a reason for the credit note.');
      return;
    }

    const lines = Object.entries(lineAmounts)
      .map(([idx, amount]) => ({ lineIndex: Number(idx), amount: amount.trim() }))
      .filter((item) => item.amount !== '' && Number(item.amount) > 0);

    if (lines.length === 0) {
      setFormError('Enter a credit amount greater than 0 on at least one invoice line.');
      return;
    }

    setFormError(null);
    setSubmitting(true);
    try {
      await financeApi.issueCreditNote({
        requestId,
        invoiceId,
        creditDate,
        reason: reason.trim(),
        lines,
      });
      toast.success('Credit note issued.');
      setOpen(false);
      await loadData();
    } catch (err) {
      setFormError(extractApiError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Credit Notes"
        description="Issue full or partial credit notes linked to issued client invoices."
        actions={
          canIssue ? (
            <Button variant="primary" onClick={openCreate} disabled={invoices.length === 0}>
              <FileMinus2 className="h-3.5 w-3.5" />
              Issue Credit Note
            </Button>
          ) : null
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <KpiCard label="Credit Notes Issued" value={creditNotes.length} loading={loading} />
        <KpiCard label="Total Credited Amount" value={formatAED(totalCredited)} tone="danger" loading={loading} />
        <KpiCard label="Eligible Invoices" value={invoices.length} loading={loading} />
      </div>

      <Card>
        <CardHeader className="flex-wrap gap-2">
          <CardTitle>Credit Notes Ledger</CardTitle>
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search credit note, invoice #, or reason..."
            aria-label="Search credit notes"
            className="w-64"
          />
        </CardHeader>

        {loading ? (
          <TableSkeleton rows={5} cols={6} />
        ) : error ? (
          <CardContent>
            <ErrorState message={error} onRetry={loadData} />
          </CardContent>
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No credit notes found"
            description={
              creditNotes.length === 0
                ? 'No credit notes have been issued against client invoices.'
                : 'No credit notes match your search.'
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 px-4">Credit Note #</th>
                    <th className="py-2.5 px-4">Original Invoice</th>
                    <th className="py-2.5 px-4">Date</th>
                    <th className="py-2.5 px-4">Reason</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4 text-right">Credit Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-[12.5px]">
                  {paginated.map((cn) => (
                    <tr key={cn.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-2.5 px-4 font-mono text-[12px] font-medium text-slate-900">
                        {cn.creditNoteNumber || cn.id.slice(0, 10)}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-[12px] text-slate-700">
                        {cn.invoiceNumber || cn.invoice?.invoiceNumber || cn.invoiceId.slice(0, 10)}
                      </td>
                      <td className="py-2.5 px-4 tabular-nums text-slate-600">
                        {formatDisplayDate(cn.creditDate)}
                      </td>
                      <td className="py-2.5 px-4 text-slate-800 max-w-xs truncate">{cn.reason}</td>
                      <td className="py-2.5 px-4">
                        <StatusBadge status={cn.status || 'ISSUED'} />
                      </td>
                      <td className="py-2.5 px-4 text-right tabular-nums font-semibold text-red-700">
                        {formatAED(cn.totalAmount ?? cn.subtotal)}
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

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Issue Credit Note"
        description="Select the original invoice and specify line-level credit amounts."
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="create-cn-form" loading={submitting}>
              Issue Credit Note
            </Button>
          </>
        }
      >
        <form id="create-cn-form" onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="cn-invoice" required>
                Original Invoice
              </Label>
              <Select
                id="cn-invoice"
                value={invoiceId}
                onChange={(e) => {
                  setInvoiceId(e.target.value);
                  setLineAmounts({});
                }}
                required
              >
                <option value="">Select invoice...</option>
                {invoices.map((inv) => (
                  <option key={inv.id} value={inv.id}>
                    {inv.invoiceNumber || inv.id.slice(0, 10)} — {formatAED(inv.totalAmount ?? inv.total)} (
                    {formatDisplayDate(inv.invoiceDate)})
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="cn-date" required>
                Credit Date
              </Label>
              <Input
                id="cn-date"
                type="date"
                value={creditDate}
                onChange={(e) => setCreditDate(e.target.value)}
                required
              />
            </div>
          </div>

          <div>
            <Label htmlFor="cn-reason" required>
              Reason for Credit Note
            </Label>
            <Textarea
              id="cn-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain the billing adjustment, dispute resolution, or partial cancellation..."
              required
            />
          </div>

          {selectedInvoice && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="mb-0" required>
                  Credit Amounts by Invoice Line
                </Label>
                <Button variant="outline" size="xs" onClick={applyFullCredit}>
                  Fill Full Invoice Credit
                </Button>
              </div>
              <div className="border border-slate-200 rounded-md divide-y divide-slate-100">
                {(selectedInvoice.lines ?? []).length === 0 ? (
                  <div className="p-3 text-[12px] text-slate-500">
                    No lines returned on this invoice. Enter line 0 credit amount below.
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      value={lineAmounts[0] ?? ''}
                      onChange={(e) => setLineAmounts({ 0: e.target.value })}
                      placeholder="Credit amount (AED)"
                      className="mt-2 max-w-xs"
                    />
                  </div>
                ) : (
                  (selectedInvoice.lines ?? []).map((line, idx) => {
                    const lineTotal =
                      line.lineTotal ?? (Number(line.quantity) * Number(line.unitPrice)).toFixed(2);
                    return (
                      <div key={idx} className="p-2.5 flex items-center justify-between gap-3 text-[12px]">
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 truncate">
                            Line {idx + 1}: {line.description}
                          </div>
                          <div className="text-[11px] text-slate-500 tabular-nums">
                            Billed: {formatAED(lineTotal)} ({line.quantity} × {formatAED(line.unitPrice)})
                          </div>
                        </div>
                        <Input
                          type="number"
                          step="0.01"
                          min="0"
                          value={lineAmounts[idx] ?? ''}
                          onChange={(e) =>
                            setLineAmounts((prev) => ({ ...prev, [idx]: e.target.value }))
                          }
                          placeholder="0.00"
                          aria-label={`Credit amount for line ${idx + 1}`}
                          className="w-36 text-right tabular-nums"
                        />
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          <FieldError message={formError} />
        </form>
      </Dialog>
    </div>
  );
}
