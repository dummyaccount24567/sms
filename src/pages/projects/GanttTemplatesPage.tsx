import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { CheckCircle2, FileSpreadsheet, FolderPlus, Layers, Upload } from 'lucide-react';
import { extractApiError } from '../../api/client';
import { projectsApi } from '../../api/services';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Dialog,
  EmptyState,
  ErrorState,
  Input,
  Label,
  PageHeader,
  Select,
  StatusBadge,
  TableSkeleton,
} from '../../components/ui/primitives';
import type { ImportPreviewResponse, Project, ProjectTemplate } from '../../types/api';
import { formatDisplayDate } from '../../utils/format';

export function GanttTemplatesPage() {
  const [searchParams] = useSearchParams();
  const initialProjectId = searchParams.get('projectId') ?? '';

  const [projects, setProjects] = useState<Project[]>([]);
  const [templates, setTemplates] = useState<ProjectTemplate[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState(initialProjectId);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Import Preview state
  const [importFile, setImportFile] = useState<File | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [previewData, setPreviewData] = useState<ImportPreviewResponse | null>(null);
  const [importError, setImportError] = useState<{ message: string; details: string[] } | null>(null);
  const [confirming, setConfirming] = useState(false);

  // Save as Template dialog
  const [saveTplOpen, setSaveTplOpen] = useState(false);
  const [tplName, setTplName] = useState('');
  const [tplFile, setTplFile] = useState<File | null>(null);
  const [savingTpl, setSavingTpl] = useState(false);

  // Apply Template preview state
  const [activeTemplate, setActiveTemplate] = useState<ProjectTemplate | null>(null);
  const [applyingTpl, setApplyingTpl] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [projList, tplList] = await Promise.all([
        projectsApi.list(false),
        projectsApi.listTemplates(),
      ]);
      setProjects(projList);
      setTemplates(tplList);
      if (!selectedProjectId && projList[0]) {
        setSelectedProjectId(projList[0].id);
      }
    } catch (err) {
      setError(extractApiError(err, 'Unable to load templates or projects.').message);
    } finally {
      setLoading(false);
    }
  }, [selectedProjectId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handlePreviewImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setImportError(null);
    setPreviewData(null);

    if (!selectedProjectId) {
      toast.error('Select a target project first.');
      return;
    }
    if (!importFile) {
      toast.error('Choose a CSV or Excel (.xlsx/.xls) schedule file.');
      return;
    }

    setPreviewing(true);
    try {
      const res = await projectsApi.previewImport(selectedProjectId, importFile);
      setPreviewData(res);
      if (res.errors && res.errors.length > 0) {
        toast.warning(`Preview returned ${res.errors.length} validation error(s). Review below.`);
      } else {
        toast.success('Schedule validated. Review rows before confirming import.');
      }
    } catch (err) {
      const parsed = extractApiError(err, 'Schedule validation failed.');
      setImportError({ message: parsed.message, details: parsed.details });
    } finally {
      setPreviewing(false);
    }
  };

  const handleConfirmImport = async () => {
    if (!selectedProjectId || !previewData?.rows?.length) return;
    setConfirming(true);
    setImportError(null);
    try {
      await projectsApi.confirmImport(selectedProjectId, previewData.rows);
      toast.success('Schedule imported and confirmed by backend.');
      setPreviewData(null);
      setImportFile(null);
    } catch (err) {
      const parsed = extractApiError(err, 'Import confirmation rejected by backend.');
      setImportError({ message: parsed.message, details: parsed.details });
    } finally {
      setConfirming(false);
    }
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tplName.trim() || !tplFile) {
      toast.error('Provide both a template name and a CSV/Excel file.');
      return;
    }
    setSavingTpl(true);
    try {
      await projectsApi.createTemplate(tplName.trim(), tplFile);
      toast.success('Reusable Gantt template saved.');
      setSaveTplOpen(false);
      setTplName('');
      setTplFile(null);
      await load();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to save template.').message);
    } finally {
      setSavingTpl(false);
    }
  };

  const handleInspectTemplate = async (tpl: ProjectTemplate) => {
    try {
      const full = await projectsApi.getTemplate(tpl.id);
      setActiveTemplate(full);
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to load template rows.').message);
    }
  };

  const handleApplyTemplate = async () => {
    if (!activeTemplate || !selectedProjectId) {
      toast.error('Select a target project to apply this template.');
      return;
    }
    setApplyingTpl(true);
    try {
      await projectsApi.applyTemplate(
        selectedProjectId,
        activeTemplate.id,
        activeTemplate.rows ?? [],
      );
      toast.success(`Template "${activeTemplate.name}" applied to project.`);
      setActiveTemplate(null);
    } catch (err) {
      toast.error(extractApiError(err, 'Backend rejected template application.').message);
    } finally {
      setApplyingTpl(false);
    }
  };

  const hasRowErrors = Boolean(
    (previewData?.errors && previewData.errors.length > 0) ||
      previewData?.rows?.some((r) => r.error || (r.errors && r.errors.length > 0) || r.valid === false),
  );

  return (
    <div className="space-y-4">
      <PageHeader
        title="Gantt Templates & Schedule Import"
        description="Upload CSV or Excel schedules for backend validation, preview hierarchy and dependencies, and manage reusable project templates."
        actions={
          <Button variant="primary" onClick={() => setSaveTplOpen(true)}>
            <FolderPlus className="h-3.5 w-3.5" />
            Save New Template
          </Button>
        }
      />

      {error && <ErrorState message={error} onRetry={load} />}

      {/* Upload & Validate Schedule */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Import CSV / Excel Schedule into Project</CardTitle>
            <CardDescription>
              Files are validated by POST /projects/:projectId/import/preview before confirmation.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={handlePreviewImport} className="grid md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-4">
              <Label htmlFor="import-project" required>
                Target Project
              </Label>
              <Select
                id="import-project"
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
              >
                <option value="">Select project...</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="md:col-span-5">
              <Label htmlFor="import-file" required>
                Schedule File (CSV / XLSX, max 2MB)
              </Label>
              <Input
                id="import-file"
                type="file"
                accept=".csv,.xlsx,.xls"
                onChange={(e) => setImportFile(e.target.files?.[0] ?? null)}
              />
            </div>
            <div className="md:col-span-3">
              <Button type="submit" variant="primary" loading={previewing} className="w-full">
                <Upload className="h-3.5 w-3.5" />
                Validate & Preview
              </Button>
            </div>
          </form>

          {importError && (
            <ErrorState message={importError.message} details={importError.details} />
          )}

          {previewData && (
            <div className="space-y-3 pt-2 border-t border-slate-200">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="text-[12.5px] font-semibold text-slate-900">
                  Validation Preview ({previewData.rows.length} rows)
                </div>
                <Button
                  variant="accent"
                  size="sm"
                  disabled={hasRowErrors || previewData.rows.length === 0}
                  loading={confirming}
                  onClick={handleConfirmImport}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Confirm Import
                </Button>
              </div>

              {previewData.errors && previewData.errors.length > 0 && (
                <ErrorState
                  message={`Backend reported ${previewData.errors.length} row-level validation issue(s).`}
                  details={previewData.errors.map(
                    (e) => `${e.row !== undefined ? `Row ${e.row}: ` : ''}${e.field ? `[${e.field}] ` : ''}${e.message}`,
                  )}
                />
              )}

              <div className="overflow-x-auto border border-slate-200 rounded-md">
                <table className="w-full text-left border-collapse text-[12px]">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                      <th className="py-2 px-3 font-medium">Row</th>
                      <th className="py-2 px-3 font-medium">Level / Type</th>
                      <th className="py-2 px-3 font-medium">Name / Title</th>
                      <th className="py-2 px-3 font-medium">Dates</th>
                      <th className="py-2 px-3 font-medium">Dependencies</th>
                      <th className="py-2 px-3 font-medium">Feedback</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {previewData.rows.map((row, idx) => {
                      const rowErrs = row.errors ?? (row.error ? [row.error] : []);
                      return (
                        <tr key={idx} className={rowErrs.length > 0 ? 'bg-red-50/50' : ''}>
                          <td className="py-2 px-3 font-mono tabular-nums">{row.rowNumber ?? row.row ?? idx + 1}</td>
                          <td className="py-2 px-3">{row.level || row.type || '—'}</td>
                          <td className="py-2 px-3 font-medium text-slate-900">{row.title || row.name || '—'}</td>
                          <td className="py-2 px-3 tabular-nums">
                            {row.startsOn || row.endsOn ? `${row.startsOn ?? ''} – ${row.endsOn ?? ''}` : '—'}
                          </td>
                          <td className="py-2 px-3 font-mono text-[11px]">
                            {Array.isArray(row.dependencies)
                              ? row.dependencies.join(', ')
                              : row.dependencies || '—'}
                          </td>
                          <td className="py-2 px-3">
                            {rowErrs.length > 0 ? (
                              <span className="text-red-700 font-medium">{rowErrs.join('; ')}</span>
                            ) : (
                              <StatusBadge status="APPROVED" label="Valid" />
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Saved Reusable Templates */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-[#0C1B33]" />
            <div>
              <CardTitle>Saved Gantt Templates</CardTitle>
              <CardDescription>Browse and apply tenant schedule templates to any project</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <TableSkeleton rows={4} cols={4} />
          ) : templates.length === 0 ? (
            <EmptyState
              title="No templates saved yet"
              description="Save a validated CSV or Excel schedule as a reusable template for future construction projects."
              action={
                <Button variant="primary" onClick={() => setSaveTplOpen(true)}>
                  Save First Template
                </Button>
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[12.5px]">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11.5px] font-semibold text-slate-600">
                    <th className="py-2.5 px-3.5">Template Name</th>
                    <th className="py-2.5 px-3.5">Items</th>
                    <th className="py-2.5 px-3.5">Created</th>
                    <th className="py-2.5 px-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {templates.map((tpl) => (
                    <tr key={tpl.id} className="hover:bg-slate-50/80">
                      <td className="py-2.5 px-3.5 font-semibold text-slate-900 flex items-center gap-2">
                        <FileSpreadsheet className="h-4 w-4 text-[#EA580C]" />
                        {tpl.name}
                      </td>
                      <td className="py-2.5 px-3.5 tabular-nums text-slate-600">
                        {tpl.rowCount ?? tpl.rows?.length ?? '—'}
                      </td>
                      <td className="py-2.5 px-3.5 tabular-nums text-slate-600">
                        {formatDisplayDate(tpl.createdAt)}
                      </td>
                      <td className="py-2.5 px-3.5 text-right">
                        <Button variant="outline" size="xs" onClick={() => handleInspectTemplate(tpl)}>
                          Preview & Apply
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Save Template Dialog */}
      <Dialog
        open={saveTplOpen}
        onClose={() => setSaveTplOpen(false)}
        title="Save Schedule as Reusable Template"
        description="Uploads to POST /projects/templates for reuse across projects."
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setSaveTplOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="save-template-form" loading={savingTpl}>
              Save Template
            </Button>
          </>
        }
      >
        <form id="save-template-form" onSubmit={handleSaveTemplate} className="space-y-3.5">
          <div>
            <Label htmlFor="tpl-name" required>
              Template Name
            </Label>
            <Input
              id="tpl-name"
              value={tplName}
              onChange={(e) => setTplName(e.target.value)}
              placeholder="e.g. Standard Villa Fit-Out 90 Days"
              maxLength={120}
            />
          </div>
          <div>
            <Label htmlFor="tpl-file" required>
              Template File (CSV / XLSX)
            </Label>
            <Input
              id="tpl-file"
              type="file"
              accept=".csv,.xlsx,.xls"
              onChange={(e) => setTplFile(e.target.files?.[0] ?? null)}
            />
          </div>
        </form>
      </Dialog>

      {/* Apply Template Dialog */}
      <Dialog
        open={Boolean(activeTemplate)}
        onClose={() => setActiveTemplate(null)}
        title={`Apply Template: ${activeTemplate?.name ?? ''}`}
        description="Select the target project and review template rows before applying."
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setActiveTemplate(null)}>
              Cancel
            </Button>
            <Button variant="accent" loading={applyingTpl} onClick={handleApplyTemplate}>
              Apply to Project
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <Label htmlFor="apply-tpl-project" required>
              Target Project
            </Label>
            <Select
              id="apply-tpl-project"
              value={selectedProjectId}
              onChange={(e) => setSelectedProjectId(e.target.value)}
            >
              <option value="">Select project...</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="max-h-64 overflow-y-auto border border-slate-200 rounded">
            <table className="w-full text-left border-collapse text-[12px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="py-2 px-3">Level</th>
                  <th className="py-2 px-3">Title</th>
                  <th className="py-2 px-3">Schedule</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(activeTemplate?.rows ?? []).map((r, i) => (
                  <tr key={i}>
                    <td className="py-1.5 px-3">{r.level || r.type || 'Item'}</td>
                    <td className="py-1.5 px-3 font-medium">{r.title || r.name || '—'}</td>
                    <td className="py-1.5 px-3 tabular-nums">
                      {r.startsOn ?? ''} – {r.endsOn ?? ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
