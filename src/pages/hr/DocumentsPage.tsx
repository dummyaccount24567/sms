import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Download, Search, Upload } from 'lucide-react';
import { extractApiError } from '../../api/client';
import { documentsApi, employeesApi } from '../../api/services';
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
  Pagination,
  Select,
  StatusBadge,
  TableSkeleton,
} from '../../components/ui/primitives';
import type { Employee, EmployeeDocument } from '../../types/api';
import { daysUntilExpiry, formatDisplayDate } from '../../utils/format';

const PAGE_SIZE = 12;

export function DocumentsPage() {
  const [docs, setDocs] = useState<EmployeeDocument[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [search, setSearch] = useState('');
  const [expiryFilter, setExpiryFilter] = useState<'all' | 'expiring' | 'expired'>('all');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [employeeId, setEmployeeId] = useState('');
  const [documentType, setDocumentType] = useState('Emirates ID');
  const [issuedOn, setIssuedOn] = useState('');
  const [expiresOn, setExpiresOn] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [docList, empList] = await Promise.all([
        documentsApi.list(),
        employeesApi.list().catch(() => []),
      ]);
      setDocs(docList);
      setEmployees(empList);
    } catch (err) {
      setError(extractApiError(err, 'Unable to load employee documents.').message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const enriched = useMemo(
    () => docs.map((d) => ({ ...d, daysLeft: daysUntilExpiry(d.expiresOn) })),
    [docs],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched.filter((d) => {
      if (expiryFilter === 'expired' && d.daysLeft >= 0) return false;
      if (expiryFilter === 'expiring' && (d.daysLeft < 0 || d.daysLeft > 45)) return false;
      if (!q) return true;
      const empName =
        d.employee?.name || employees.find((e) => e.id === d.employeeId)?.name || d.employeeId;
      return (
        empName.toLowerCase().includes(q) || d.documentType.toLowerCase().includes(q)
      );
    });
  }, [enriched, expiryFilter, search, employees]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const expiredCount = enriched.filter((d) => d.daysLeft < 0).length;
  const expiringSoonCount = enriched.filter((d) => d.daysLeft >= 0 && d.daysLeft <= 45).length;

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!employeeId || !documentType.trim() || !expiresOn || !file) {
      setFormError('Select employee, document type, expiry date, and PDF/JPG/PNG file.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setFormError('File exceeds the 5MB backend limit.');
      return;
    }
    setUploading(true);
    try {
      await documentsApi.upload({
        employeeId,
        documentType: documentType.trim(),
        issuedOn: issuedOn || undefined,
        expiresOn,
        file,
      });
      toast.success('Employee document uploaded.');
      setUploadOpen(false);
      setFile(null);
      setIssuedOn('');
      setExpiresOn('');
      await load();
    } catch (err) {
      setFormError(extractApiError(err, 'Failed to upload document.').message);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Employee Documents & Expiry Alerts"
        description="Track passports, visas, Emirates IDs, and safety certifications (PDF, JPG, PNG up to 5MB)."
        actions={
          <Button variant="primary" onClick={() => setUploadOpen(true)}>
            <Upload className="h-3.5 w-3.5" />
            Upload Document
          </Button>
        }
      />

      <div className="grid grid-cols-3 gap-3">
        <KpiCard label="Total Documents" value={docs.length} loading={loading} />
        <KpiCard
          label="Expiring Within 45 Days"
          value={expiringSoonCount}
          tone={expiringSoonCount > 0 ? 'warning' : 'success'}
          loading={loading}
        />
        <KpiCard
          label="Expired"
          value={expiredCount}
          tone={expiredCount > 0 ? 'danger' : 'success'}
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
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search employee or document type..."
              className="pl-8"
              aria-label="Search documents"
            />
          </div>
          <Select
            value={expiryFilter}
            onChange={(e) => {
              setExpiryFilter(e.target.value as typeof expiryFilter);
              setPage(1);
            }}
            className="w-48"
            aria-label="Filter by expiry"
          >
            <option value="all">All Documents</option>
            <option value="expiring">Expiring in 45 Days</option>
            <option value="expired">Expired Only</option>
          </Select>
        </div>

        {loading ? (
          <TableSkeleton rows={5} cols={6} />
        ) : paged.length === 0 ? (
          <EmptyState
            title="No documents recorded"
            description="Upload employee compliance documents with expiry dates to receive alerts."
            action={
              <Button variant="primary" onClick={() => setUploadOpen(true)}>
                Upload Document
              </Button>
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[12.5px]">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11.5px] font-semibold text-slate-600">
                    <th className="py-2.5 px-3.5">Employee</th>
                    <th className="py-2.5 px-3.5">Document Type</th>
                    <th className="py-2.5 px-3.5">Issued On</th>
                    <th className="py-2.5 px-3.5">Expires On</th>
                    <th className="py-2.5 px-3.5">Status</th>
                    <th className="py-2.5 px-3.5 text-right">File</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paged.map((doc) => {
                    const emp = doc.employee || employees.find((e) => e.id === doc.employeeId);
                    return (
                      <tr key={doc.id} className="hover:bg-slate-50/80">
                        <td className="py-2.5 px-3.5 font-medium text-slate-900">
                          {emp ? `${emp.name} (${emp.code ?? ''})` : doc.employeeId}
                        </td>
                        <td className="py-2.5 px-3.5 text-slate-800">{doc.documentType}</td>
                        <td className="py-2.5 px-3.5 tabular-nums text-slate-600">
                          {formatDisplayDate(doc.issuedOn)}
                        </td>
                        <td className="py-2.5 px-3.5 tabular-nums text-slate-800">
                          {formatDisplayDate(doc.expiresOn)}
                        </td>
                        <td className="py-2.5 px-3.5">
                          <StatusBadge
                            status={
                              doc.daysLeft < 0
                                ? 'EXPIRED'
                                : doc.daysLeft <= 45
                                  ? 'PENDING'
                                  : 'ACTIVE'
                            }
                            label={
                              doc.daysLeft < 0
                                ? `Expired (${Math.abs(doc.daysLeft)}d)`
                                : doc.daysLeft <= 45
                                  ? `Expiring (${doc.daysLeft}d)`
                                  : 'Valid'
                            }
                          />
                        </td>
                        <td className="py-2.5 px-3.5 text-right">
                          <Button
                            variant="outline"
                            size="xs"
                            onClick={() =>
                              documentsApi
                                .download(doc.id, `${doc.documentType}-${doc.id}`)
                                .catch((err) => toast.error(extractApiError(err, 'Download failed.').message))
                            }
                          >
                            <Download className="h-3.5 w-3.5" />
                            Download
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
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
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title="Upload Employee Document"
        description="Accepted formats: PDF, JPG, PNG (max 5MB)."
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={() => setUploadOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="doc-upload-form" loading={uploading}>
              Upload
            </Button>
          </>
        }
      >
        <form id="doc-upload-form" onSubmit={handleUpload} className="space-y-3.5">
          {formError && <FieldError message={formError} />}
          <div>
            <Label htmlFor="doc-emp" required>
              Employee
            </Label>
            <Select id="doc-emp" value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
              <option value="">Select employee...</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name} ({e.code})
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="doc-type" required>
              Document Type
            </Label>
            <Input
              id="doc-type"
              value={documentType}
              onChange={(e) => setDocumentType(e.target.value)}
              placeholder="Emirates ID, Residence Visa, Passport, HSE Card"
              maxLength={100}
            />
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="doc-issued">Issued On (optional)</Label>
              <Input
                id="doc-issued"
                type="date"
                value={issuedOn}
                onChange={(e) => setIssuedOn(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="doc-expires" required>
                Expires On
              </Label>
              <Input
                id="doc-expires"
                type="date"
                value={expiresOn}
                onChange={(e) => setExpiresOn(e.target.value)}
              />
            </div>
          </div>
          <div>
            <Label htmlFor="doc-file" required>
              Document File (PDF, JPG, PNG)
            </Label>
            <Input
              id="doc-file"
              type="file"
              accept=".pdf,image/jpeg,image/png"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          </div>
        </form>
      </Dialog>
    </div>
  );
}
