import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { FolderKanban, MapPin, UserPlus } from 'lucide-react';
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
  KpiCard,
  Label,
  PageHeader,
  Select,
  Skeleton,
  StatusBadge,
} from '../../components/ui/primitives';
import { useAuth } from '../../context/AuthContext';
import type { Project, ProjectHierarchyResponse, ProjectMember, ProjectTask } from '../../types/api';
import { formatDisplayDate, todayIsoDate } from '../../utils/format';
import { ROLE_LABELS } from '../../utils/permissions';

export function ProjectDetailPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const { can } = useAuth();
  const canManage = can('project.manage');

  const [project, setProject] = useState<Project | null>(null);
  const [hierarchy, setHierarchy] = useState<ProjectHierarchyResponse | null>(null);
  const [tasks, setTasks] = useState<ProjectTask[]>([]);
  const [members, setMembers] = useState<ProjectMember[]>([]);
  const [eligible, setEligible] = useState<ProjectMember[]>([]);
  const [myTasksOnly, setMyTasksOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [addingMember, setAddingMember] = useState(false);

  const load = useCallback(async () => {
    if (!projectId) return;
    setLoading(true);
    setError(null);
    try {
      const [hierRes, taskList, projList, peopleRes] = await Promise.all([
        projectsApi.hierarchy(projectId),
        projectsApi.tasks(projectId, myTasksOnly),
        projectsApi.list(false).catch(() => []),
        canManage ? projectsApi.people(projectId).catch(() => ({ members: [], eligible: [] })) : Promise.resolve({ members: [], eligible: [] }),
      ]);
      setHierarchy(hierRes);
      setTasks(taskList);
      setProject(hierRes.project ?? projList.find((p) => p.id === projectId) ?? null);
      setMembers(peopleRes.members);
      setEligible(peopleRes.eligible);
    } catch (err) {
      setError(extractApiError(err, 'Unable to load project details.').message);
    } finally {
      setLoading(false);
    }
  }, [projectId, myTasksOnly, canManage]);

  useEffect(() => {
    void load();
  }, [load]);

  const stats = useMemo(() => {
    const total = tasks.length;
    const completed = tasks.filter((t) => t.status === 'COMPLETED').length;
    const delayed = tasks.filter(
      (t) => t.delayed || (t.status !== 'COMPLETED' && t.endsOn < todayIsoDate()),
    ).length;
    const progress = total > 0 ? Math.round((completed / total) * 100) : 0;
    return {
      total,
      completed,
      delayed,
      progress: hierarchy?.summary?.progress ?? progress,
      milestones: hierarchy?.milestones?.length ?? 0,
    };
  }, [tasks, hierarchy]);

  const availableToEnroll = useMemo(() => {
    const memberIds = new Set(members.map((m) => m.userId || m.id));
    return eligible.filter((u) => !memberIds.has(u.userId || u.id));
  }, [members, eligible]);

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId || !selectedUserId) return;
    setAddingMember(true);
    try {
      await projectsApi.addMember(projectId, selectedUserId);
      toast.success('Project member added.');
      setAddMemberOpen(false);
      setSelectedUserId('');
      await load();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to add project member.').message);
    } finally {
      setAddingMember(false);
    }
  };

  if (!projectId) return null;

  return (
    <div className="space-y-4">
      <PageHeader
        title={project?.name || 'Project Details'}
        description={
          project?.company?.name
            ? `${project.company.name} · Site: ${project.site?.name || project.siteId}`
            : 'Project schedule, site configuration, members, and milestones.'
        }
        actions={
          <>
            {canManage && (
              <Button variant="outline" onClick={() => setAddMemberOpen(true)}>
                <UserPlus className="h-3.5 w-3.5" />
                Add Member
              </Button>
            )}
            <Link to={`/projects/${projectId}/gantt`}>
              <Button variant="accent">
                <FolderKanban className="h-3.5 w-3.5" />
                Open Gantt Workspace
              </Button>
            </Link>
          </>
        }
      />

      {error && <ErrorState message={error} onRetry={load} />}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard label="Completion Progress" value={`${stats.progress}%`} subtext={`${stats.completed} of ${stats.total} tasks`} loading={loading} />
        <KpiCard label="Milestones" value={stats.milestones} subtext="Hierarchy top-level gates" loading={loading} />
        <KpiCard
          label="Delayed Tasks"
          value={stats.delayed}
          tone={stats.delayed > 0 ? 'danger' : 'success'}
          loading={loading}
        />
        <KpiCard label="Enrolled Members" value={members.length || project?.members?.length || 0} subtext="Eligible for task assignment" loading={loading} />
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Tasks & Milestones</CardTitle>
              <CardDescription>Toggle between all project tasks and your assigned tasks</CardDescription>
            </div>
            <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded border border-slate-200">
              <button
                type="button"
                onClick={() => setMyTasksOnly(false)}
                className={`px-2.5 py-1 text-[11.5px] font-medium rounded cursor-pointer ${
                  !myTasksOnly ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                }`}
              >
                All Tasks
              </button>
              <button
                type="button"
                onClick={() => setMyTasksOnly(true)}
                className={`px-2.5 py-1 text-[11.5px] font-medium rounded cursor-pointer ${
                  myTasksOnly ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                }`}
              >
                My Tasks
              </button>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {loading ? (
              <div className="p-4 space-y-2">
                <Skeleton className="h-7 w-full" />
                <Skeleton className="h-7 w-full" />
                <Skeleton className="h-7 w-full" />
              </div>
            ) : tasks.length === 0 ? (
              <EmptyState
                title="No tasks to display"
                description="Open the Gantt workspace to add milestones, phases, tasks, and subtasks."
                action={
                  <Link to={`/projects/${projectId}/gantt`}>
                    <Button variant="primary">Open Gantt</Button>
                  </Link>
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[12px]">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-600">
                      <th className="py-2 px-3 font-medium">Task</th>
                      <th className="py-2 px-3 font-medium">Type</th>
                      <th className="py-2 px-3 font-medium">Planned Dates</th>
                      <th className="py-2 px-3 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {tasks.slice(0, 15).map((task) => (
                      <tr key={task.id} className="hover:bg-slate-50/70">
                        <td className="py-2 px-3 font-medium text-slate-900">{task.title}</td>
                        <td className="py-2 px-3">
                          <StatusBadge status={task.taskType} />
                        </td>
                        <td className="py-2 px-3 tabular-nums text-slate-600">
                          {formatDisplayDate(task.startsOn)} – {formatDisplayDate(task.endsOn)}
                        </td>
                        <td className="py-2 px-3">
                          <StatusBadge status={task.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-[#EA580C]" />
                <CardTitle>Client & Site Location</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="space-y-2 text-[12px]">
              <div className="flex justify-between gap-2 py-1 border-b border-slate-100">
                <span className="text-slate-500">Client</span>
                <span className="font-medium text-slate-900">{project?.company?.name || project?.companyId || '—'}</span>
              </div>
              <div className="flex justify-between gap-2 py-1 border-b border-slate-100">
                <span className="text-slate-500">Site</span>
                <span className="font-medium text-slate-900">{project?.site?.name || project?.siteId || '—'}</span>
              </div>
              <div className="flex justify-between gap-2 py-1 border-b border-slate-100">
                <span className="text-slate-500">Attendance Mode</span>
                <StatusBadge status={project?.site?.attendanceMode || 'MANUAL'} />
              </div>
              {project?.site && (
                <div className="flex justify-between gap-2 py-1">
                  <span className="text-slate-500">Geofence</span>
                  <span className="font-mono text-[11px] tabular-nums text-slate-700">
                    {project.site.latitude}, {project.site.longitude} ({project.site.radiusMeters}m)
                  </span>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Project Members</CardTitle>
                <CardDescription>Eligible assignees for tasks in this project</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {members.length === 0 ? (
                <div className="p-4 text-[12px] text-slate-500">
                  {canManage ? 'No members enrolled yet.' : 'Member directory visible to project managers.'}
                </div>
              ) : (
                <ul className="divide-y divide-slate-100 text-[12px]">
                  {members.map((m) => (
                    <li key={m.userId || m.id} className="px-4 py-2 flex items-center justify-between gap-2">
                      <span className="font-medium text-slate-900 truncate">{m.name || m.email}</span>
                      <span className="text-[11px] text-slate-500 shrink-0">
                        {ROLE_LABELS[m.role] ?? m.role}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <Dialog
        open={addMemberOpen}
        onClose={() => setAddMemberOpen(false)}
        title="Enroll Project Member"
        description="Add a tenant user so they can view this project and be assigned to tasks."
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setAddMemberOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="enroll-member-form" loading={addingMember}>
              Add Member
            </Button>
          </>
        }
      >
        <form id="enroll-member-form" onSubmit={handleAddMember} className="space-y-3">
          <div>
            <Label htmlFor="member-select" required>
              Eligible Tenant User
            </Label>
            <Select
              id="member-select"
              value={selectedUserId}
              onChange={(e) => setSelectedUserId(e.target.value)}
            >
              <option value="">Select user...</option>
              {availableToEnroll.map((u) => (
                <option key={u.userId || u.id} value={u.userId || u.id}>
                  {u.email} ({ROLE_LABELS[u.role] ?? u.role})
                </option>
              ))}
            </Select>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
