import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { extractApiError } from '../../api/client';
import { companiesApi } from '../../api/services';
import {
  Button,
  Card,
  ConfirmDialog,
  Dialog,
  EmptyState,
  ErrorState,
  FieldError,
  Input,
  Label,
  PageHeader,
  Pagination,
  TableSkeleton,
  Textarea,
} from '../../components/ui/primitives';
import { useAuth } from '../../context/AuthContext';
import type { Company } from '../../types/api';

const PAGE_SIZE = 10;

export function CompaniesPage() {
  const { can } = useAuth();
  const canManage = can('company.manage');

  const [companies, setCompanies] = useState<Company[]>([]);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Company | null>(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [address, setAddress] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Company | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setCompanies(await companiesApi.list());
    } catch (err) {
      setError(extractApiError(err, 'Unable to load client companies.').message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return companies;
    return companies.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.contactPerson.toLowerCase().includes(q),
    );
  }, [companies, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setCode('');
    setAddress('');
    setContactPerson('');
    setFormError(null);
    setDialogOpen(true);
  };

  const openEdit = (company: Company) => {
    setEditing(company);
    setName(company.name);
    setCode(company.code);
    setAddress(company.address);
    setContactPerson(company.contactPerson);
    setFormError(null);
    setDialogOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!name.trim() || !code.trim() || !address.trim() || !contactPerson.trim()) {
      setFormError('All company fields are required.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        code: code.trim(),
        address: address.trim(),
        contactPerson: contactPerson.trim(),
      };
      if (editing) {
        await companiesApi.update(editing.id, payload);
        toast.success('Client company updated.');
      } else {
        await companiesApi.create(payload);
        toast.success('Client company created.');
      }
      setDialogOpen(false);
      await load();
    } catch (err) {
      setFormError(extractApiError(err, 'Failed to save client company.').message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await companiesApi.remove(deleteTarget.id);
      toast.success('Client company removed.');
      setDeleteTarget(null);
      await load();
    } catch (err) {
      toast.error(extractApiError(err, 'Unable to delete client company.').message);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Client Companies"
        description="Manage client organizations associated with construction sites, projects, payroll groups, and invoices."
        actions={
          canManage && (
            <Button variant="primary" onClick={openCreate}>
              <Plus className="h-3.5 w-3.5" />
              Add Client Company
            </Button>
          )
        }
      />

      {error && <ErrorState message={error} onRetry={load} />}

      <Card>
        <div className="p-3.5 border-b border-slate-200 flex items-center gap-2">
          <div className="relative flex-1 max-w-xs">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, code, contact..."
              className="pl-8"
              aria-label="Search client companies"
            />
          </div>
        </div>

        {loading ? (
          <TableSkeleton rows={5} cols={5} />
        ) : paged.length === 0 ? (
          <EmptyState
            title="No client companies found"
            description="Create a client company before assigning sites, employees, projects, or invoices."
            action={
              canManage ? (
                <Button variant="primary" onClick={openCreate}>
                  Add Client Company
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[12.5px]">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11.5px] font-semibold text-slate-600">
                    <th className="py-2.5 px-3.5">Code</th>
                    <th className="py-2.5 px-3.5">Company Name</th>
                    <th className="py-2.5 px-3.5">Contact Person</th>
                    <th className="py-2.5 px-3.5">Address</th>
                    {canManage && <th className="py-2.5 px-3.5 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paged.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/80">
                      <td className="py-2.5 px-3.5 font-mono text-[12px] font-medium text-slate-700">
                        {c.code}
                      </td>
                      <td className="py-2.5 px-3.5 font-semibold text-slate-900">{c.name}</td>
                      <td className="py-2.5 px-3.5 text-slate-700">{c.contactPerson}</td>
                      <td className="py-2.5 px-3.5 text-slate-600 max-w-xs truncate">{c.address}</td>
                      {canManage && (
                        <td className="py-2.5 px-3.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="xs"
                              aria-label={`Edit ${c.name}`}
                              onClick={() => openEdit(c)}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="xs"
                              aria-label={`Delete ${c.name}`}
                              onClick={() => setDeleteTarget(c)}
                            >
                              <Trash2 className="h-3.5 w-3.5 text-red-700" />
                            </Button>
                          </div>
                        </td>
                      )}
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
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={editing ? 'Edit Client Company' : 'Add Client Company'}
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="company-form" loading={saving}>
              {editing ? 'Save Changes' : 'Create Company'}
            </Button>
          </>
        }
      >
        <form id="company-form" onSubmit={handleSave} className="space-y-3.5">
          {formError && <FieldError message={formError} />}
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="comp-name" required>
                Company Name
              </Label>
              <Input id="comp-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={200} />
            </div>
            <div>
              <Label htmlFor="comp-code" required>
                Company Code
              </Label>
              <Input id="comp-code" value={code} onChange={(e) => setCode(e.target.value)} maxLength={50} />
            </div>
          </div>
          <div>
            <Label htmlFor="comp-contact" required>
              Contact Person
            </Label>
            <Input
              id="comp-contact"
              value={contactPerson}
              onChange={(e) => setContactPerson(e.target.value)}
              maxLength={200}
            />
          </div>
          <div>
            <Label htmlFor="comp-address" required>
              Address
            </Label>
            <Textarea id="comp-address" value={address} onChange={(e) => setAddress(e.target.value)} maxLength={500} />
          </div>
        </form>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Client Company"
        description={`Delete "${deleteTarget?.name}"? This may fail if projects, sites, or employees are still linked.`}
        confirmLabel="Delete"
        destructive
        loading={deleting}
      />
    </div>
  );
}
