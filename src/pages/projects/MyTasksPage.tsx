import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { CheckCircle2, FolderKanban, Search, Upload } from 'lucide-react';
import { extractApiError } from '../../api/client';
import { projectsApi } from '../../api/services';
import {
  Button,
  Card,
  Dialog,
  EmptyState,
  ErrorState,
  Input,
  Label,
  PageHeader,
  Pagination,
  Select,
  StatusBadge,
  TableSkeleton,
} from '../../components/ui/primitives';
import type { ProjectTask } from '../../types/api';
import { formatDisplayDate } from '../../utils/format';

const PAGE_SIZE = 12;

export function MyTasksPage() {
  const [tasks, setTasks] = useState<ProjectTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  const [completeTarget, setCompleteTarget] = useState<ProjectTask | null>(null);
  const [evidenceFile, setEvidenceFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await projectsApi.myTasks();
      setTasks(list);
    } catch (err) {
      setError(extractApiError(err, 'Unable to load your assigned tasks.').message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (statusFilter && t.status !== statusFilter) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        (t.project?.name ?? '').toLowerCase().includes(q)
      );
    });
  }, [tasks, search, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const handleStatusChange = async (task: ProjectTask, nextStatus: 'TODO' | 'IN_PROGRESS') => {
    try {
      await projectsApi.updateStatus(task.projectId, task.id, nextStatus);
      toast.success(`Task marked ${nextStatus.replace('_', ' ')}.`);
      await load();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to update task status.').message);
    }
  };

  const handleCompleteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!completeTarget || !evidenceFile) {
      toast.error('Upload an image as completion evidence.');
      return;
    }
    setSubmitting(true);
    try {
      await projectsApi.completeTask(completeTarget.projectId, completeTarget.id, evidenceFile);
      toast.success('Task completed with verified evidence.');
      setCompleteTarget(null);
      setEvidenceFile(null);
      await load();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to complete task.').message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="My Tasks"
        description="Tasks assigned to you across your enrolled projects. Task completion requires image evidence."
      />

      {error && <ErrorState message={error} onRetry={load} />}

      <Card>
        <div className="p-3.5 border-b border-slate-200 flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 max-w-xs">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2.5" aria-hidden="true" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search task or project..."
              className="pl-8"
              aria-label="Search my tasks"
            />
          </div>
          <Select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="w-44"
            aria-label="Filter by status"
          >
            <option value="">All Statuses</option>
            <option value="TODO">To Do</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="COMPLETED">Completed</option>
          </Select>
        </div>

        {loading ? (
          <TableSkeleton rows={6} cols={5} />
        ) : paged.length === 0 ? (
          <EmptyState
            title="No assigned tasks"
            description="Tasks assigned to your account will appear here."
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[12.5px]">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11.5px] font-semibold text-slate-600">
                    <th className="py-2.5 px-3.5">Task</th>
                    <th className="py-2.5 px-3.5">Project</th>
                    <th className="py-2.5 px-3.5">Planned Schedule</th>
                    <th className="py-2.5 px-3.5">Status</th>
                    <th className="py-2.5 px-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paged.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50/80">
                      <td className="py-2.5 px-3.5">
                        <div className="font-medium text-slate-900">{t.title}</div>
                        <div className="text-[11px] text-slate-500">
                          {t.taskType}
                          {t.isCritical || t.critical ? ' · Critical Path' : ''}
                        </div>
                      </td>
                      <td className="py-2.5 px-3.5 text-slate-700">{t.project?.name || t.projectId}</td>
                      <td className="py-2.5 px-3.5 tabular-nums text-slate-600">
                        {formatDisplayDate(t.startsOn)} – {formatDisplayDate(t.endsOn)}
                      </td>
                      <td className="py-2.5 px-3.5">
                        <StatusBadge status={t.status} />
                      </td>
                      <td className="py-2.5 px-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {t.status !== 'COMPLETED' && (
                            <>
                              {t.status === 'TODO' ? (
                                <Button
                                  variant="outline"
                                  size="xs"
                                  onClick={() => handleStatusChange(t, 'IN_PROGRESS')}
                                >
                                  Start
                                </Button>
                              ) : (
                                <Button
                                  variant="outline"
                                  size="xs"
                                  onClick={() => handleStatusChange(t, 'TODO')}
                                >
                                  Reset To Do
                                </Button>
                              )}
                              <Button
                                variant="primary"
                                size="xs"
                                onClick={() => setCompleteTarget(t)}
                              >
                                <CheckCircle2 className="h-3 w-3" />
                                Complete
                              </Button>
                            </>
                          )}
                          <Link to={`/projects/${t.projectId}/gantt`}>
                            <Button variant="ghost" size="xs" aria-label={`Open Gantt for ${t.title}`}>
                              <FolderKanban className="h-3.5 w-3.5" />
                            </Button>
                          </Link>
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

      <Dialog
        open={Boolean(completeTarget)}
        onClose={() => {
          setCompleteTarget(null);
          setEvidenceFile(null);
        }}
        title="Complete Task with Evidence"
        description={`Upload a completion photo for "${completeTarget?.title ?? ''}". Summary tasks cannot be completed until all subtasks are complete.`}
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setCompleteTarget(null)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="complete-mytask-form" loading={submitting}>
              <Upload className="h-3.5 w-3.5" />
              Upload & Complete
            </Button>
          </>
        }
      >
        <form id="complete-mytask-form" onSubmit={handleCompleteSubmit} className="space-y-3">
          <div>
            <Label htmlFor="mytask-evidence" required>
              Completion Evidence Image (JPG / PNG, max 10MB)
            </Label>
            <Input
              id="mytask-evidence"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => setEvidenceFile(e.target.files?.[0] ?? null)}
            />
          </div>
        </form>
      </Dialog>
    </div>
  );
}
