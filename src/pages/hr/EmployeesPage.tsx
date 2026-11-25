import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Eye, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { extractApiError } from '../../api/client';
import { companiesApi, employeesApi } from '../../api/services';
import {
  Button,
  Card,
  ConfirmDialog,
  Dialog,
  Drawer,
  EmptyState,
  ErrorState,
  FieldError,
  Input,
  Label,
  PageHeader,
  Pagination,
  Select,
  StatusBadge,
  TableSkeleton,
} from '../../components/ui/primitives';
import { useAuth } from '../../context/AuthContext';
import type { Company, Employee, EmployeeStatus, PayType } from '../../types/api';
import { formatAED, isDuplicateEmployeeCode } from '../../utils/format';

const PAGE_SIZE = 12;

export function EmployeesPage() {
  const { can } = useAuth();
  const canManage = can('employee.manage');
  const canViewSalary = can(['employee.manage', 'payroll.read', 'finance.manage']);

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [companyFilter, setCompanyFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Employee | null>(null);
  const [detailTarget, setDetailTarget] = useState<Employee | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Employee | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Form state
  const [companyId, setCompanyId] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [payType, setPayType] = useState<PayType>('basic');
  const [status, setStatus] = useState<EmployeeStatus>('active');
  const [rate, setRate] = useState('0');
  const [basicSalary, setBasicSalary] = useState('0');
  const [advance, setAdvance] = useState('0');
  const [loan, setLoan] = useState('0');
  const [lastMonthRemaining, setLastMonthRemaining] = useState('0');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [empList, compList] = await Promise.all([
        employeesApi.list(companyFilter || undefined),
        can('company.read') ? companiesApi.list().catch(() => []) : Promise.resolve([]),
      ]);
      setEmployees(empList);
      setCompanies(compList);
    } catch (err) {
      setError(extractApiError(err, 'Unable to load employees.').message);
    } finally {
      setLoading(false);
    }
  }, [companyFilter, can]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return employees.filter((e) => {
      if (statusFilter && e.status !== statusFilter) return false;
      if (!q) return true;
      return (
        e.name.toLowerCase().includes(q) ||
        e.code.toLowerCase().includes(q) ||
        (e.email ?? '').toLowerCase().includes(q)
      );
    });
  }, [employees, statusFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const openCreate = () => {
    setEditing(null);
    setCompanyId(companies[0]?.id ?? '');
    setCode('');
    setName('');
    setEmail('');
    setPayType('basic');
    setStatus('active');
    setRate('0');
    setBasicSalary('0');
    setAdvance('0');
    setLoan('0');
    setLastMonthRemaining('0');
    setFormError(null);
    setDialogOpen(true);
  };

  const openEdit = (emp: Employee) => {
    setEditing(emp);
    setCompanyId(emp.companyId);
    setCode(emp.code);
    setName(emp.name);
    setEmail(emp.email ?? '');
    setPayType(emp.payType);
    setStatus(emp.status);
    setRate(String(emp.rate ?? 0));
    setBasicSalary(String(emp.basicSalary ?? 0));
    setAdvance(String(emp.advance ?? 0));
    setLoan(String(emp.loan ?? 0));
    setLastMonthRemaining(String(emp.lastMonthRemaining ?? 0));
    setFormError(null);
    setDialogOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!name.trim() || !code.trim()) {
      setFormError('Employee name and code are required.');
      return;
    }
    if (!editing && !companyId) {
      setFormError('Select a client company.');
      return;
    }
    if (isDuplicateEmployeeCode(code, employees, editing?.id)) {
      setFormError(
        `Employee code "${code.trim()}" is already used in this tenant (codes are unique case-insensitively).`,
      );
      return;
    }

    const numAdvance = Number(advance || 0);
    const numLoan = Number(loan || 0);
    const numRemaining = Number(lastMonthRemaining || 0);
    const numRate = Number(rate || 0);
    const numBasic = Number(basicSalary || 0);
    if ([numAdvance, numLoan, numRemaining, numRate, numBasic].some((n) => Number.isNaN(n) || n < 0)) {
      setFormError('Monetary values must be non-negative numbers.');
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        await employeesApi.update(editing.id, {
          name: name.trim(),
          code: code.trim(),
          payType,
          status,
          rate: payType === 'hourly' ? numRate : undefined,
          basicSalary: payType === 'basic' ? numBasic : undefined,
          advance: numAdvance,
          loan: numLoan,
          lastMonthRemaining: numRemaining,
        });
        toast.success('Employee updated.');
      } else {
        await employeesApi.create({
          companyId,
          name: name.trim(),
          code: code.trim(),
          email: email.trim() || undefined,
          payType,
          status,
          rate: payType === 'hourly' ? numRate : undefined,
          basicSalary: payType === 'basic' ? numBasic : undefined,
          advance: numAdvance,
          loan: numLoan,
          lastMonthRemaining: numRemaining,
        });
        toast.success('Employee created.');
      }
      setDialogOpen(false);
      await load();
    } catch (err) {
      setFormError(extractApiError(err, 'Backend rejected employee record.').message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await employeesApi.remove(deleteTarget.id);
      toast.success('Employee deleted.');
      setDeleteTarget(null);
      await load();
    } catch (err) {
      toast.error(extractApiError(err, 'Unable to delete employee.').message);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Employees"
        description="Manage workforce profiles, case-insensitive unique employee codes, employment status, and salary configuration."
        actions={
          canManage && (
            <Button variant="primary" onClick={openCreate}>
              <Plus className="h-3.5 w-3.5" />
              Add Employee
            </Button>
          )
        }
      />

      {error && <ErrorState message={error} onRetry={load} />}

      <Card>
        <div className="p-3.5 border-b border-slate-200 flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search code, name, or email..."
              className="pl-8"
              aria-label="Search employees"
            />
          </div>
          {companies.length > 0 && (
            <Select
              value={companyFilter}
              onChange={(e) => {
                setCompanyFilter(e.target.value);
                setPage(1);
              }}
              className="w-48"
              aria-label="Filter by company"
            >
              <option value="">All Companies</option>
              {companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          )}
          <Select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="w-36"
            aria-label="Filter by status"
          >
            <option value="">All Statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </Select>
        </div>

        {loading ? (
          <TableSkeleton rows={6} cols={6} />
        ) : paged.length === 0 ? (
          <EmptyState
            title="No employees found"
            description="Add workforce records or adjust your filters."
            action={
              canManage ? (
                <Button variant="primary" onClick={openCreate}>
                  Add Employee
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
                    <th className="py-2.5 px-3.5">Employee</th>
                    <th className="py-2.5 px-3.5">Company</th>
                    <th className="py-2.5 px-3.5">Pay Type</th>
                    {canViewSalary && <th className="py-2.5 px-3.5 text-right">Base / Rate</th>}
                    <th className="py-2.5 px-3.5">Status</th>
                    <th className="py-2.5 px-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paged.map((emp) => (
                    <tr key={emp.id} className="hover:bg-slate-50/80">
                      <td className="py-2.5 px-3.5 font-mono text-[12px] font-medium text-slate-700">
                        {emp.code}
                      </td>
                      <td className="py-2.5 px-3.5">
                        <div className="font-semibold text-slate-900">{emp.name}</div>
                        {emp.email && <div className="text-[11px] text-slate-500">{emp.email}</div>}
                      </td>
                      <td className="py-2.5 px-3.5 text-slate-700">
                        {emp.company?.name || companies.find((c) => c.id === emp.companyId)?.name || emp.companyId}
                      </td>
                      <td className="py-2.5 px-3.5 capitalize text-slate-700">{emp.payType}</td>
                      {canViewSalary && (
                        <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-slate-800">
                          {emp.payType === 'hourly'
                            ? `${formatAED(emp.rate)}/hr`
                            : formatAED(emp.basicSalary)}
                        </td>
                      )}
                      <td className="py-2.5 px-3.5">
                        <StatusBadge status={emp.status} />
                      </td>
                      <td className="py-2.5 px-3.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="xs"
                            aria-label={`View ${emp.name}`}
                            onClick={() => setDetailTarget(emp)}
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </Button>
                          {canManage && (
                            <>
                              <Button
                                variant="ghost"
                                size="xs"
                                aria-label={`Edit ${emp.name}`}
                                onClick={() => openEdit(emp)}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="xs"
                                aria-label={`Delete ${emp.name}`}
                                onClick={() => setDeleteTarget(emp)}
                              >
                                <Trash2 className="h-3.5 w-3.5 text-red-700" />
                              </Button>
                            </>
                          )}
                        </div>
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

      {/* Create / Edit Dialog */}
      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={editing ? `Edit Employee: ${editing.name}` : 'Create Employee'}
        description="Employee codes must be unique per tenant (case-insensitive)."
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="employee-form" loading={saving}>
              {editing ? 'Save Changes' : 'Create Employee'}
            </Button>
          </>
        }
      >
        <form id="employee-form" onSubmit={handleSave} className="space-y-4">
          {formError && <FieldError message={formError} />}
          <div className="grid sm:grid-cols-2 gap-3">
            {!editing && (
              <div>
                <Label htmlFor="emp-company" required>
                  Client Company
                </Label>
                <Select
                  id="emp-company"
                  value={companyId}
                  onChange={(e) => setCompanyId(e.target.value)}
                >
                  <option value="">Select company...</option>
                  {companies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.code})
                    </option>
                  ))}
                </Select>
              </div>
            )}
            <div>
              <Label htmlFor="emp-code" required>
                Employee Code
              </Label>
              <Input
                id="emp-code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="e.g. EMP-1042"
                maxLength={50}
              />
            </div>
            <div>
              <Label htmlFor="emp-name" required>
                Full Name
              </Label>
              <Input
                id="emp-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={200}
              />
            </div>
            {!editing && (
              <div>
                <Label htmlFor="emp-email">Email (optional)</Label>
                <Input
                  id="emp-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="employee@company.ae"
                />
              </div>
            )}
            <div>
              <Label htmlFor="emp-status" required>
                Employment Status
              </Label>
              <Select
                id="emp-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as EmployeeStatus)}
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="emp-paytype" required>
                Pay Type
              </Label>
              <Select
                id="emp-paytype"
                value={payType}
                onChange={(e) => setPayType(e.target.value as PayType)}
              >
                <option value="basic">Basic Monthly Salary</option>
                <option value="hourly">Hourly Rate</option>
              </Select>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 grid sm:grid-cols-2 gap-3">
            {payType === 'basic' ? (
              <div>
                <Label htmlFor="emp-basic">Basic Salary (AED)</Label>
                <Input
                  id="emp-basic"
                  type="number"
                  min="0"
                  step="0.01"
                  value={basicSalary}
                  onChange={(e) => setBasicSalary(e.target.value)}
                />
              </div>
            ) : (
              <div>
                <Label htmlFor="emp-rate">Hourly Rate (AED)</Label>
                <Input
                  id="emp-rate"
                  type="number"
                  min="0"
                  step="0.01"
                  value={rate}
                  onChange={(e) => setRate(e.target.value)}
                />
              </div>
            )}
            <div>
              <Label htmlFor="emp-advance">Advance Balance (AED)</Label>
              <Input
                id="emp-advance"
                type="number"
                min="0"
                step="0.01"
                value={advance}
                onChange={(e) => setAdvance(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="emp-loan">Loan Balance (AED)</Label>
              <Input
                id="emp-loan"
                type="number"
                min="0"
                step="0.01"
                value={loan}
                onChange={(e) => setLoan(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="emp-prev">Previous Unpaid / Last Month Remaining (AED)</Label>
              <Input
                id="emp-prev"
                type="number"
                min="0"
                step="0.01"
                value={lastMonthRemaining}
                onChange={(e) => setLastMonthRemaining(e.target.value)}
              />
            </div>
          </div>
        </form>
      </Dialog>

      {/* Employee Details Drawer */}
      <Drawer
        open={Boolean(detailTarget)}
        onClose={() => setDetailTarget(null)}
        title={detailTarget?.name ?? ''}
        subtitle={detailTarget ? `Code ${detailTarget.code} · ${detailTarget.status}` : undefined}
        headerActions={detailTarget ? <StatusBadge status={detailTarget.status} /> : undefined}
      >
        {detailTarget && (
          <div className="p-5 space-y-4 text-[12.5px]">
            <div className="rounded-md border border-slate-200 p-4 space-y-2">
              <div className="font-semibold text-slate-900 mb-2">Employment Details</div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">Employee Code</span>
                <span className="font-mono font-medium">{detailTarget.code}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">Email</span>
                <span>{detailTarget.email || '—'}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">Company</span>
                <span>{detailTarget.company?.name || detailTarget.companyId}</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-slate-500">Pay Type</span>
                <span className="capitalize">{detailTarget.payType}</span>
              </div>
            </div>

            {canViewSalary && (
              <div className="rounded-md border border-slate-200 p-4 space-y-2">
                <div className="font-semibold text-slate-900 mb-2">Compensation & Balances (AED)</div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">
                    {detailTarget.payType === 'hourly' ? 'Hourly Rate' : 'Basic Monthly Salary'}
                  </span>
                  <span className="font-mono tabular-nums font-semibold">
                    {detailTarget.payType === 'hourly'
                      ? `${formatAED(detailTarget.rate)}/hr`
                      : formatAED(detailTarget.basicSalary)}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">Outstanding Advance</span>
                  <span className="font-mono tabular-nums">{formatAED(detailTarget.advance)}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">Outstanding Loan</span>
                  <span className="font-mono tabular-nums">{formatAED(detailTarget.loan)}</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-slate-500">Last Month Remaining</span>
                  <span className="font-mono tabular-nums">{formatAED(detailTarget.lastMonthRemaining)}</span>
                </div>
              </div>
            )}
          </div>
        )}
      </Drawer>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Employee"
        description={`Delete employee "${deleteTarget?.name}" (${deleteTarget?.code})?`}
        confirmLabel="Delete"
        destructive
        loading={deleting}
      />
    </div>
  );
}
