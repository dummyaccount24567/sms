import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Archive, ArchiveRestore, FolderKanban, Plus, Search } from 'lucide-react';
import { extractApiError } from '../../api/client';
import { companiesApi, projectsApi, sitesApi } from '../../api/services';
import {
  Button,
  Card,
  ConfirmDialog,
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
import { useAuth } from '../../context/AuthContext';
import type { Company, Project, Site } from '../../types/api';
import { formatDisplayDate } from '../../utils/format';

const PAGE_SIZE = 10;

export function ProjectsListPage() {
  const { can } = useAuth();
  const canManage = can('project.manage');

  const [projects, setProjects] = useState<Project[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [showArchived, setShowArchived] = useState(false);
  const [search, setSearch] = useState('');
  const [companyFilter, setCompanyFilter] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Create Dialog state
  const [createOpen, setCreateOpen] = useState(false);
  const [formName, setFormName] = useState('');
  const [formCompanyId, setFormCompanyId] = useState('');
  const [formSiteId, setFormSiteId] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Archive confirm state
  const [archiveTarget, setArchiveTarget] = useState<Project | null>(null);
  const [archiving, setArchiving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [projList, compList, siteList] = await Promise.all([
        projectsApi.list(showArchived),
        can('company.read') ? companiesApi.list().catch(() => []) : Promise.resolve([]),
        can('site.read') ? sitesApi.list().catch(() => []) : Promise.resolve([]),
      ]);
      setProjects(projList);
      setCompanies(compList);
      setSites(siteList);
    } catch (err) {
      setError(extractApiError(err, 'Unable to load projects.').message);
    } finally {
      setLoading(false);
    }
  }, [showArchived, can]);

  useEffect(() => {
    void load();
  }, [load]);

  const filteredSitesForForm = useMemo(() => {
    if (!formCompanyId) return sites;
    return sites.filter((s) => s.companyId === formCompanyId);
  }, [sites, formCompanyId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects.filter((p) => {
      if (companyFilter && p.companyId !== companyFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.code ?? '').toLowerCase().includes(q) ||
        (p.company?.name ?? '').toLowerCase().includes(q) ||
        (p.site?.name ?? '').toLowerCase().includes(q)
      );
    });
  }, [projects, search, companyFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const selectedSite = sites.find((s) => s.id === formSiteId);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!formName.trim()) {
      setFormError('Project name is required.');
      return;
    }
    if (!formCompanyId || !formSiteId) {
      setFormError('Select both a client company and a site.');
      return;
    }
    setSaving(true);
    try {
      await projectsApi.create({
        name: formName.trim(),
        companyId: formCompanyId,
        siteId: formSiteId,
      });
      toast.success('Project created.');
      setCreateOpen(false);
      setFormName('');
      setFormCompanyId('');
      setFormSiteId('');
      await load();
    } catch (err) {
      setFormError(extractApiError(err, 'Failed to create project.').message);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleArchive = async () => {
    if (!archiveTarget) return;
    setArchiving(true);
    try {
      const nextState = !archiveTarget.archived;
      await projectsApi.archive(archiveTarget.id, nextState);
      toast.success(nextState ? 'Project archived.' : 'Project restored.');
      setArchiveTarget(null);
      await load();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to update project archive state.').message);
    } finally {
      setArchiving(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Projects"
        description="Manage construction projects, assigned sites, teams, and Gantt schedules."
        actions={
          <>
            {canManage && (
              <Link to="/projects/templates">
                <Button variant="outline">Gantt Templates</Button>
              </Link>
            )}
            {canManage && (
              <Button variant="primary" onClick={() => setCreateOpen(true)}>
                <Plus className="h-3.5 w-3.5" />
                New Project
              </Button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard label={showArchived ? 'Archived Projects' : 'Active Projects'} value={projects.length} loading={loading} />
        <KpiCard
          label="Client Companies"
          value={new Set(projects.map((p) => p.companyId)).size}
          subtext="Represented in view"
          loading={loading}
        />
        <KpiCard
          label="Geofence Sites"
          value={projects.filter((p) => p.site?.attendanceMode === 'GEOFENCE').length}
          subtext="Configured by HR"
          loading={loading}
        />
        <KpiCard
          label="Manual Attendance Sites"
          value={projects.filter((p) => p.site?.attendanceMode === 'MANUAL').length}
          subtext="Configured by HR"
          loading={loading}
        />
      </div>

      {error && <ErrorState message={error} onRetry={load} />}

      <Card>
        <div className="p-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 flex-wrap flex-1 min-w-[240px]">
            <div className="relative flex-1 max-w-xs">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2.5" aria-hidden="true" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search project, client, or site..."
                className="pl-8"
                aria-label="Search projects"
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
                aria-label="Filter by client company"
              >
                <option value="">All Client Companies</option>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            )}
          </div>

          <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md border border-slate-200">
            <button
              type="button"
              onClick={() => {
                setShowArchived(false);
                setPage(1);
              }}
              className={`px-2.5 py-1 text-[12px] font-medium rounded cursor-pointer transition-colors ${
                !showArchived ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Active
            </button>
            <button
              type="button"
              onClick={() => {
                setShowArchived(true);
                setPage(1);
              }}
              className={`px-2.5 py-1 text-[12px] font-medium rounded cursor-pointer transition-colors ${
                showArchived ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Archived
            </button>
          </div>
        </div>

        {loading ? (
          <TableSkeleton rows={6} cols={6} />
        ) : paged.length === 0 ? (
          <EmptyState
            title={showArchived ? 'No archived projects' : 'No projects found'}
            description={
              search || companyFilter
                ? 'Adjust your search or company filter to see matching projects.'
                : 'Create a project linked to an existing client company and site.'
            }
            action={
              canManage && !showArchived ? (
                <Button variant="primary" onClick={() => setCreateOpen(true)}>
                  <Plus className="h-3.5 w-3.5" />
                  New Project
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
                    <th className="py-2.5 px-3.5">Project</th>
                    <th className="py-2.5 px-3.5">Client Company</th>
                    <th className="py-2.5 px-3.5">Site & Mode</th>
                    <th className="py-2.5 px-3.5">Schedule</th>
                    <th className="py-2.5 px-3.5">Status</th>
                    <th className="py-2.5 px-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paged.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-2.5 px-3.5">
                        <Link
                          to={`/projects/${p.id}`}
                          className="font-semibold text-[#0C1B33] hover:text-[#EA580C] transition-colors"
                        >
                          {p.name}
                        </Link>
                        {p.code && (
                          <div className="text-[11px] font-mono text-slate-500">{p.code}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-3.5 text-slate-700">
                        {p.company?.name || companies.find((c) => c.id === p.companyId)?.name || p.companyId}
                      </td>
                      <td className="py-2.5 px-3.5">
                        <div className="text-slate-800">
                          {p.site?.name || sites.find((s) => s.id === p.siteId)?.name || p.siteId}
                        </div>
                        {p.site?.attendanceMode && (
                          <div className="text-[11px] text-slate-500">
                            Attendance: {p.site.attendanceMode}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3.5 tabular-nums text-slate-600">
                        {p.startsOn || p.endsOn
                          ? `${formatDisplayDate(p.startsOn)} – ${formatDisplayDate(p.endsOn)}`
                          : p.createdAt
                            ? `Created ${formatDisplayDate(p.createdAt)}`
                            : '—'}
                      </td>
                      <td className="py-2.5 px-3.5">
                        <StatusBadge status={p.archived ? 'INACTIVE' : p.status || 'ACTIVE'} label={p.archived ? 'Archived' : p.status || 'Active'} />
                      </td>
                      <td className="py-2.5 px-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Link to={`/projects/${p.id}`}>
                            <Button variant="outline" size="xs">
                              Details
                            </Button>
                          </Link>
                          <Link to={`/projects/${p.id}/gantt`}>
                            <Button variant="accent" size="xs">
                              <FolderKanban className="h-3 w-3" />
                              Gantt
                            </Button>
                          </Link>
                          {canManage && (
                            <Button
                              variant="ghost"
                              size="xs"
                              aria-label={p.archived ? `Restore ${p.name}` : `Archive ${p.name}`}
                              onClick={() => setArchiveTarget(p)}
                            >
                              {p.archived ? (
                                <ArchiveRestore className="h-3.5 w-3.5" />
                              ) : (
                                <Archive className="h-3.5 w-3.5" />
                              )}
                            </Button>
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

      {/* Create Project Dialog */}
      <Dialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Project"
        description="Link a new construction project to an existing client company and site."
        footer={
          <>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="create-project-form" loading={saving}>
              Create Project
            </Button>
          </>
        }
      >
        <form id="create-project-form" onSubmit={handleCreate} className="space-y-4">
          {formError && <FieldError message={formError} />}
          <div>
            <Label htmlFor="proj-name" required>
              Project Name
            </Label>
            <Input
              id="proj-name"
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
              placeholder="e.g. Marina Tower MEP Phase 2"
              maxLength={200}
            />
          </div>
          <div>
            <Label htmlFor="proj-company" required>
              Client Company
            </Label>
            <Select
              id="proj-company"
              value={formCompanyId}
              onChange={(e) => {
                setFormCompanyId(e.target.value);
                setFormSiteId('');
              }}
            >
              <option value="">Select client company...</option>
              {companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.code})
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="proj-site" required>
              Project Site
            </Label>
            <Select
              id="proj-site"
              value={formSiteId}
              onChange={(e) => setFormSiteId(e.target.value)}
            >
              <option value="">Select site...</option>
              {filteredSitesForForm.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} — {s.attendanceMode}
                </option>
              ))}
            </Select>
          </div>

          {selectedSite && (
            <div className="rounded-md bg-slate-50 border border-slate-200 p-3 text-[12px] space-y-1">
              <div className="font-semibold text-slate-800">HR Attendance Configuration</div>
              <div className="text-slate-600">
                Mode: <span className="font-medium text-slate-900">{selectedSite.attendanceMode}</span>
              </div>
              {selectedSite.attendanceMode === 'GEOFENCE' && (
                <div className="text-slate-600 font-mono text-[11.5px]">
                  Lat {selectedSite.latitude}, Lng {selectedSite.longitude} · Radius {selectedSite.radiusMeters}m
                </div>
              )}
            </div>
          )}
        </form>
      </Dialog>

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        onConfirm={handleToggleArchive}
        title={archiveTarget?.archived ? 'Restore Project' : 'Archive Project'}
        description={
          archiveTarget?.archived
            ? `Restore "${archiveTarget.name}" to active projects?`
            : `Archive "${archiveTarget?.name}"? It will be hidden from the default active list.`
        }
        confirmLabel={archiveTarget?.archived ? 'Restore' : 'Archive'}
        loading={archiving}
      />
    </div>
  );
}
