import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import {
  BookmarkCheck,
  Calendar as CalendarIcon,
  ChevronDown,
  ChevronRight,
  Flag,
  FolderKanban,
  Layers,
  List as ListIcon,
  Plus,
  Search,
  Upload,
} from 'lucide-react';
import { extractApiError } from '../../api/client';
import { projectsApi } from '../../api/services';
import {
  Button,
  Card,
  Dialog,
  DropdownMenu,
  EmptyState,
  ErrorState,
  Input,
  Label,
  Select,
  Skeleton,
  StatusBadge,
  Textarea,
} from '../../components/ui/primitives';
import { useAuth } from '../../context/AuthContext';
import { cn } from '../../lib/utils';
import type {
  ProjectHierarchyResponse,
  ProjectMember,
  ProjectMilestone,
  ProjectPhase,
  ProjectTask,
  TaskDependency,
  TaskType,
} from '../../types/api';
import {
  addDays,
  buildTimelineTicks,
  dateToPx,
  diffDays,
  formatDisplayDate,
  inclusiveDurationDays,
  pxPerDayForZoom,
  pxToDayOffset,
  todayIsoDate,
  type GanttZoom,
} from '../../utils/format';
import { TaskDetailDrawer } from './TaskDetailDrawer';

type ViewMode = 'gantt' | 'calendar' | 'list';
type CreationKind = 'milestone' | 'phase' | 'task' | 'subtask' | null;

interface FlatRow {
  key: string;
  level: 'milestone' | 'phase' | 'task' | 'subtask';
  id: string;
  label: string;
  startsOn: string;
  endsOn: string;
  baselineStartsOn?: string | null;
  baselineEndsOn?: string | null;
  status?: string;
  taskType?: TaskType;
  isCritical?: boolean;
  task?: ProjectTask;
}

const ROW_HEIGHT = 36;

export function GanttWorkspacePage() {
  const { projectId } = useParams<{ projectId: string }>();
  const { can, user } = useAuth();
  const canManage = can('project.manage');

  const [hierarchy, setHierarchy] = useState<ProjectHierarchyResponse | null>(null);
  const [members, setMembers] = useState<ProjectMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<ViewMode>('gantt');
  const [zoom, setZoom] = useState<GanttZoom>('week');
  const [showBaseline, setShowBaseline] = useState(true);
  const [showCriticalPath, setShowCriticalPath] = useState(true);
  const [myTasksOnly, setMyTasksOnly] = useState(false);
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({});
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [savingBaseline, setSavingBaseline] = useState(false);

  // Calendar month cursor
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });

  // Add dialog state
  const [createKind, setCreateKind] = useState<CreationKind>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formStartsOn, setFormStartsOn] = useState(todayIsoDate());
  const [formEndsOn, setFormEndsOn] = useState(addDays(todayIsoDate(), 7));
  const [formMilestoneId, setFormMilestoneId] = useState('');
  const [formPhaseId, setFormPhaseId] = useState('');
  const [formParentId, setFormParentId] = useState('');
  const [formTaskType, setFormTaskType] = useState<TaskType>('ATOMIC');
  const [formTags, setFormTags] = useState('');
  const [formAssigneeIds, setFormAssigneeIds] = useState<string[]>([]);
  const [formPredIds, setFormPredIds] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);

  // Dragging state for Gantt task bars
  const [dragState, setDragState] = useState<{
    task: ProjectTask;
    startX: number;
    deltaDays: number;
  } | null>(null);

  const timelineScrollRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    if (!projectId) return;
    setLoading(true);
    setError(null);
    try {
      const [hier, people] = await Promise.all([
        projectsApi.hierarchy(projectId),
        canManage
          ? projectsApi.people(projectId).catch(() => ({ members: [], eligible: [] }))
          : Promise.resolve({ members: [], eligible: [] }),
      ]);
      setHierarchy(hier);
      setMembers(people.members);
    } catch (err) {
      setError(extractApiError(err, 'Unable to load project schedule hierarchy.').message);
    } finally {
      setLoading(false);
    }
  }, [projectId, canManage]);

  useEffect(() => {
    void load();
  }, [load]);

  // Normalize milestones, phases, tasks, dependencies from backend hierarchy shape
  const normalized = useMemo(() => {
    const milestones: ProjectMilestone[] = hierarchy?.milestones ?? [];
    const phases: ProjectPhase[] = [];
    const taskMap = new Map<string, ProjectTask>();
    const criticalSet = new Set<string>(hierarchy?.criticalTaskIds ?? []);
    const baselineMap = hierarchy?.baseline ?? {};

    const registerTask = (t: ProjectTask) => {
      const base = baselineMap[t.id];
      const enriched: ProjectTask = {
        ...t,
        baselineStartsOn: t.baselineStartsOn ?? base?.startsOn ?? null,
        baselineEndsOn: t.baselineEndsOn ?? base?.endsOn ?? null,
        isCritical: Boolean(t.isCritical || t.critical || criticalSet.has(t.id)),
      };
      taskMap.set(t.id, enriched);
      if (Array.isArray(t.subtasks)) {
        for (const sub of t.subtasks) {
          registerTask({ ...sub, parentId: sub.parentId ?? t.id, phaseId: sub.phaseId ?? t.phaseId });
        }
      }
    };

    for (const m of milestones) {
      if (Array.isArray(m.phases)) {
        for (const ph of m.phases) {
          phases.push({ ...ph, milestoneId: ph.milestoneId || m.id });
          if (Array.isArray(ph.tasks)) {
            for (const t of ph.tasks) registerTask({ ...t, phaseId: t.phaseId || ph.id });
          }
        }
      }
    }
    for (const ph of hierarchy?.phases ?? []) {
      if (!phases.some((p) => p.id === ph.id)) phases.push(ph);
      for (const t of ph.tasks ?? []) registerTask({ ...t, phaseId: t.phaseId || ph.id });
    }
    for (const t of hierarchy?.tasks ?? []) {
      registerTask(t);
    }

    const allTasks = Array.from(taskMap.values());
    const dependencies: TaskDependency[] = hierarchy?.dependencies ?? [];
    return { milestones, phases, allTasks, dependencies };
  }, [hierarchy]);

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return normalized.allTasks.filter((t) => {
      if (statusFilter && t.status !== statusFilter) return false;
      if (myTasksOnly && user) {
        const assignedToMe = (t.assignees ?? []).some(
          (a) => a.userId === user.id || a.user?.id === user.id,
        );
        if (!assignedToMe && t.owner?.id !== user.id) return false;
      }
      if (q && !t.title.toLowerCase().includes(q) && !(t.tags ?? []).some((tag) => tag.toLowerCase().includes(q))) {
        return false;
      }
      return true;
    });
  }, [normalized.allTasks, statusFilter, myTasksOnly, user, search]);

  const filteredTaskIds = useMemo(() => new Set(filteredTasks.map((t) => t.id)), [filteredTasks]);

  // Build ordered hierarchy rows: Milestone -> Phase -> Task -> Subtask
  const rows = useMemo<FlatRow[]>(() => {
    const list: FlatRow[] = [];
    const filterActive = Boolean(search.trim() || statusFilter || myTasksOnly);

    for (const m of normalized.milestones) {
      const mPhases = normalized.phases.filter((p) => p.milestoneId === m.id);
      const mTasks = normalized.allTasks.filter((t) => mPhases.some((p) => p.id === t.phaseId));
      if (filterActive && !mTasks.some((t) => filteredTaskIds.has(t.id))) continue;

      list.push({
        key: `m-${m.id}`,
        level: 'milestone',
        id: m.id,
        label: m.name,
        startsOn: m.startsOn,
        endsOn: m.endsOn,
      });

      if (collapsedIds[`m-${m.id}`]) continue;

      for (const ph of mPhases) {
        const phTopTasks = normalized.allTasks.filter(
          (t) => t.phaseId === ph.id && !t.parentId,
        );
        const phHasMatch = phTopTasks.some(
          (t) =>
            filteredTaskIds.has(t.id) ||
            normalized.allTasks.some((sub) => sub.parentId === t.id && filteredTaskIds.has(sub.id)),
        );
        if (filterActive && !phHasMatch) continue;

        list.push({
          key: `p-${ph.id}`,
          level: 'phase',
          id: ph.id,
          label: ph.name,
          startsOn: ph.startsOn,
          endsOn: ph.endsOn,
        });

        if (collapsedIds[`p-${ph.id}`]) continue;

        for (const task of phTopTasks) {
          const subs = normalized.allTasks.filter((s) => s.parentId === task.id);
          const taskMatches =
            filteredTaskIds.has(task.id) || subs.some((s) => filteredTaskIds.has(s.id));
          if (filterActive && !taskMatches) continue;

          list.push({
            key: `t-${task.id}`,
            level: 'task',
            id: task.id,
            label: task.title,
            startsOn: task.startsOn,
            endsOn: task.endsOn,
            baselineStartsOn: task.baselineStartsOn,
            baselineEndsOn: task.baselineEndsOn,
            status: task.status,
            taskType: task.taskType,
            isCritical: task.isCritical,
            task,
          });

          if (collapsedIds[`t-${task.id}`]) continue;

          for (const sub of subs) {
            if (filterActive && !filteredTaskIds.has(sub.id)) continue;
            list.push({
              key: `s-${sub.id}`,
              level: 'subtask',
              id: sub.id,
              label: sub.title,
              startsOn: sub.startsOn,
              endsOn: sub.endsOn,
              baselineStartsOn: sub.baselineStartsOn,
              baselineEndsOn: sub.baselineEndsOn,
              status: sub.status,
              taskType: sub.taskType,
              isCritical: sub.isCritical,
              task: sub,
            });
          }
        }
      }
    }
    return list;
  }, [normalized, filteredTaskIds, search, statusFilter, myTasksOnly, collapsedIds]);

  // Compute timeline bounds
  const timelineBounds = useMemo(() => {
    const today = todayIsoDate();
    const dates: string[] = [today];
    for (const r of rows) {
      if (r.startsOn) dates.push(r.startsOn.slice(0, 10));
      if (r.endsOn) dates.push(r.endsOn.slice(0, 10));
      if (r.baselineStartsOn) dates.push(r.baselineStartsOn.slice(0, 10));
      if (r.baselineEndsOn) dates.push(r.baselineEndsOn.slice(0, 10));
    }
    dates.sort();
    const minDate = addDays(dates[0], -7);
    const maxDate = addDays(dates[dates.length - 1], 14);
    const totalDays = Math.max(45, diffDays(minDate, maxDate));
    return { start: minDate, totalDays, pxPerDay: pxPerDayForZoom(zoom) };
  }, [rows, zoom]);

  const ticks = useMemo(
    () => buildTimelineTicks(timelineBounds.start, timelineBounds.totalDays, zoom),
    [timelineBounds, zoom],
  );
  const timelineWidth = timelineBounds.totalDays * timelineBounds.pxPerDay;
  const todayX = dateToPx(todayIsoDate(), timelineBounds.start, zoom);

  // Project health & metrics
  const metrics = useMemo(() => {
    const today = todayIsoDate();
    const total = normalized.allTasks.length;
    const completed = normalized.allTasks.filter((t) => t.status === 'COMPLETED').length;
    const delayed = normalized.allTasks.filter(
      (t) => t.delayed || (t.status !== 'COMPLETED' && t.endsOn < today),
    ).length;
    const critical = normalized.allTasks.filter((t) => t.isCritical).length;
    const health =
      hierarchy?.summary?.health ||
      (delayed === 0 ? 'ON_TRACK' : delayed <= 2 ? 'AT_RISK' : 'DELAYED');
    return {
      total,
      completed,
      delayed,
      critical,
      milestones: normalized.milestones.length,
      health,
    };
  }, [normalized, hierarchy]);

  // Drag handlers for rescheduling tasks on Gantt
  useEffect(() => {
    if (!dragState) return;
    const onMove = (e: MouseEvent) => {
      const deltaDays = pxToDayOffset(e.clientX - dragState.startX, zoom);
      setDragState((prev) => (prev ? { ...prev, deltaDays } : null));
    };
    const onUp = async () => {
      const finalDrag = dragState;
      setDragState(null);
      if (!projectId || finalDrag.deltaDays === 0) return;

      try {
        if (finalDrag.task.taskType === 'SUMMARY') {
          await projectsApi.shiftSummary(projectId, finalDrag.task.id, finalDrag.deltaDays);
          toast.success(
            `Summary task and subtasks shifted by ${finalDrag.deltaDays > 0 ? '+' : ''}${finalDrag.deltaDays} days.`,
          );
        } else {
          const nextStart = addDays(finalDrag.task.startsOn, finalDrag.deltaDays);
          const nextEnd = addDays(finalDrag.task.endsOn, finalDrag.deltaDays);
          await projectsApi.updateSchedule(projectId, finalDrag.task.id, {
            startsOn: nextStart,
            endsOn: nextEnd,
          });
          toast.success(`Schedule updated to ${formatDisplayDate(nextStart)} – ${formatDisplayDate(nextEnd)}.`);
        }
        await load();
      } catch (err) {
        toast.error(extractApiError(err, 'Schedule move rejected by backend validation.').message);
      }
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [dragState, zoom, projectId, load]);

  const scrollToToday = () => {
    if (timelineScrollRef.current) {
      timelineScrollRef.current.scrollTo({
        left: Math.max(0, todayX - 240),
        behavior: 'smooth',
      });
    }
  };

  const handleSaveBaseline = async () => {
    if (!projectId) return;
    setSavingBaseline(true);
    try {
      await projectsApi.saveBaseline(projectId);
      toast.success('Project baseline saved.');
      await load();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to save baseline.').message);
    } finally {
      setSavingBaseline(false);
    }
  };

  const openCreateDialog = (kind: CreationKind) => {
    setCreateKind(kind);
    setFormTitle('');
    setFormDesc('');
    setFormStartsOn(todayIsoDate());
    setFormEndsOn(addDays(todayIsoDate(), 7));
    setFormMilestoneId(normalized.milestones[0]?.id ?? '');
    setFormPhaseId(normalized.phases[0]?.id ?? '');
    const firstSummary = normalized.allTasks.find((t) => t.taskType === 'SUMMARY');
    setFormParentId(firstSummary?.id ?? '');
    setFormTaskType('ATOMIC');
    setFormTags('');
    setFormAssigneeIds([]);
    setFormPredIds([]);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId || !createKind) return;
    if (!formTitle.trim()) {
      toast.error('Name / title is required.');
      return;
    }
    if (!formStartsOn || !formEndsOn || formEndsOn < formStartsOn) {
      toast.error('End date must be on or after start date.');
      return;
    }

    setCreating(true);
    try {
      if (createKind === 'milestone') {
        await projectsApi.createMilestone(projectId, {
          name: formTitle.trim(),
          startsOn: formStartsOn,
          endsOn: formEndsOn,
        });
        toast.success('Milestone created.');
      } else if (createKind === 'phase') {
        if (!formMilestoneId) {
          toast.error('Select a parent milestone.');
          setCreating(false);
          return;
        }
        await projectsApi.createPhase(projectId, {
          milestoneId: formMilestoneId,
          name: formTitle.trim(),
          startsOn: formStartsOn,
          endsOn: formEndsOn,
        });
        toast.success('Phase created.');
      } else {
        const isSubtask = createKind === 'subtask';
        const parentTask = isSubtask
          ? normalized.allTasks.find((t) => t.id === formParentId)
          : undefined;
        const targetPhaseId = isSubtask ? parentTask?.phaseId || formPhaseId : formPhaseId;
        if (!targetPhaseId) {
          toast.error('Select a phase first.');
          setCreating(false);
          return;
        }
        if (isSubtask && !formParentId) {
          toast.error('Select a parent summary task for this subtask.');
          setCreating(false);
          return;
        }

        const created = await projectsApi.createTask(projectId, {
          phaseId: targetPhaseId,
          parentId: isSubtask ? formParentId : undefined,
          taskType: isSubtask ? 'ATOMIC' : formTaskType,
          title: formTitle.trim(),
          description: formDesc.trim() || undefined,
          startsOn: formStartsOn,
          endsOn: formEndsOn,
          tags: formTags
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean),
        });

        // Apply optional assignees & predecessor dependencies after task creation
        if (created?.id) {
          for (const uid of formAssigneeIds) {
            await projectsApi.assignTask(projectId, created.id, uid).catch(() => null);
          }
          for (const predId of formPredIds) {
            await projectsApi.addDependency(projectId, predId, created.id).catch(() => null);
          }
        }
        toast.success(isSubtask ? 'Subtask created.' : 'Task created.');
      }

      setCreateKind(null);
      await load();
    } catch (err) {
      toast.error(extractApiError(err, `Failed to create ${createKind}.`).message);
    } finally {
      setCreating(false);
    }
  };

  // Dependency SVG lines between rendered rows
  const dependencyPaths = useMemo(() => {
    const rowIndexByTaskId = new Map<string, { index: number; row: FlatRow }>();
    rows.forEach((row, index) => {
      if (row.task) rowIndexByTaskId.set(row.task.id, { index, row });
    });

    return normalized.dependencies
      .map((dep) => {
        const from = rowIndexByTaskId.get(dep.predecessorId);
        const to = rowIndexByTaskId.get(dep.successorId);
        if (!from || !to) return null;
        const x1 =
          dateToPx(from.row.endsOn, timelineBounds.start, zoom) + timelineBounds.pxPerDay;
        const y1 = from.index * ROW_HEIGHT + ROW_HEIGHT / 2;
        const x2 = dateToPx(to.row.startsOn, timelineBounds.start, zoom);
        const y2 = to.index * ROW_HEIGHT + ROW_HEIGHT / 2;
        const midX = x2 > x1 + 14 ? x1 + (x2 - x1) / 2 : x1 + 12;
        const isCrit =
          showCriticalPath && Boolean(from.row.isCritical && to.row.isCritical);

        const d =
          x2 >= x1 + 10
            ? `M ${x1} ${y1} L ${midX} ${y1} L ${midX} ${y2} L ${x2} ${y2}`
            : `M ${x1} ${y1} L ${x1 + 10} ${y1} L ${x1 + 10} ${(y1 + y2) / 2} L ${x2 - 10} ${(y1 + y2) / 2} L ${x2 - 10} ${y2} L ${x2} ${y2}`;

        return {
          key: `${dep.predecessorId}-${dep.successorId}`,
          d,
          x2,
          y2,
          isCrit,
        };
      })
      .filter(Boolean) as Array<{ key: string; d: string; x2: number; y2: number; isCrit: boolean }>;
  }, [rows, normalized.dependencies, timelineBounds, zoom, showCriticalPath]);

  const selectedTask = useMemo(
    () => normalized.allTasks.find((t) => t.id === selectedTaskId) ?? null,
    [normalized.allTasks, selectedTaskId],
  );

  // Calendar grid helper
  const calendarDays = useMemo(() => {
    const firstOfMonth = new Date(Date.UTC(calendarMonth.year, calendarMonth.month, 1));
    const startDow = firstOfMonth.getUTCDay();
    const startGrid = new Date(firstOfMonth);
    startGrid.setUTCDate(firstOfMonth.getUTCDate() - startDow);
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(startGrid);
      d.setUTCDate(startGrid.getUTCDate() + i);
      const iso = d.toISOString().slice(0, 10);
      return {
        iso,
        day: d.getUTCDate(),
        inMonth: d.getUTCMonth() === calendarMonth.month,
        tasks: filteredTasks.filter((t) => t.startsOn.slice(0, 10) <= iso && t.endsOn.slice(0, 10) >= iso),
      };
    });
  }, [calendarMonth, filteredTasks]);

  if (!projectId) return null;

  return (
    <div className="space-y-3">
      {/* Compact Workspace Header */}
      <Card className="px-4 py-3">
        <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-[15.5px] font-bold text-slate-900 truncate">
                {hierarchy?.project?.name || 'Project Schedule'}
              </h1>
              <StatusBadge status={metrics.health} />
            </div>
            <div className="text-[11.5px] text-slate-500 tabular-nums mt-0.5">
              {metrics.completed}/{metrics.total} completed · {metrics.delayed} delayed ·{' '}
              {metrics.milestones} milestones · {metrics.critical} critical
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap xl:flex-nowrap shrink-0">
            {/* View switcher */}
            <div className="inline-flex items-center p-0.5 rounded-md bg-slate-100 border border-slate-200">
              {(
                [
                  { id: 'gantt', label: 'Gantt', icon: FolderKanban },
                  { id: 'calendar', label: 'Calendar', icon: CalendarIcon },
                  { id: 'list', label: 'List', icon: ListIcon },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setViewMode(id)}
                  className={cn(
                    'inline-flex items-center gap-1 px-2.5 py-1 text-[12px] font-medium rounded cursor-pointer transition-colors',
                    viewMode === id
                      ? 'bg-white text-[#0C1B33] shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900',
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              ))}
            </div>

            {canManage && (
              <>
                <Link to={`/projects/templates?projectId=${projectId}`}>
                  <Button variant="outline" size="sm">
                    <Upload className="h-3.5 w-3.5" />
                    Import / Templates
                  </Button>
                </Link>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleSaveBaseline}
                  loading={savingBaseline}
                >
                  <BookmarkCheck className="h-3.5 w-3.5" />
                  Save Baseline
                </Button>

                {/* Single Add Dropdown for Milestone / Phase / Task / Subtask */}
                <DropdownMenu
                  trigger={
                    <Button variant="accent" size="sm">
                      <Plus className="h-3.5 w-3.5" />
                      Add
                      <ChevronDown className="h-3.5 w-3.5" />
                    </Button>
                  }
                  items={[
                    {
                      label: 'Add Milestone',
                      icon: <Flag className="h-3.5 w-3.5 text-[#EA580C]" />,
                      onClick: () => openCreateDialog('milestone'),
                    },
                    {
                      label: 'Add Phase',
                      icon: <Layers className="h-3.5 w-3.5 text-[#0C1B33]" />,
                      disabled: normalized.milestones.length === 0,
                      onClick: () => openCreateDialog('phase'),
                    },
                    {
                      label: 'Add Task',
                      icon: <Plus className="h-3.5 w-3.5 text-slate-700" />,
                      disabled: normalized.phases.length === 0,
                      onClick: () => openCreateDialog('task'),
                    },
                    {
                      label: 'Add Subtask',
                      icon: <Plus className="h-3.5 w-3.5 text-slate-500" />,
                      disabled: !normalized.allTasks.some((t) => t.taskType === 'SUMMARY'),
                      onClick: () => openCreateDialog('subtask'),
                    },
                  ]}
                />
              </>
            )}
          </div>
        </div>

        {/* Filter, Overlay & Zoom Toolbar */}
        <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative w-52">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter tasks or tags..."
                className="pl-8 h-8"
                aria-label="Filter schedule tasks"
              />
            </div>

            <Select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-36 h-8"
              aria-label="Filter tasks by status"
            >
              <option value="">All Statuses</option>
              <option value="TODO">To Do</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="COMPLETED">Completed</option>
            </Select>

            <button
              type="button"
              onClick={() => setMyTasksOnly((v) => !v)}
              aria-pressed={myTasksOnly}
              className={cn(
                'h-8 px-2.5 rounded-md border text-[12px] font-medium cursor-pointer transition-colors',
                myTasksOnly
                  ? 'bg-[#0C1B33] text-white border-[#0C1B33]'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50',
              )}
            >
              My Tasks
            </button>
          </div>

          {viewMode === 'gantt' && (
            <div className="flex items-center gap-2 flex-wrap">
              <label className="inline-flex items-center gap-1.5 text-[12px] text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showBaseline}
                  onChange={(e) => setShowBaseline(e.target.checked)}
                  className="rounded border-slate-300 accent-[#0C1B33]"
                />
                Baseline
              </label>

              <label className="inline-flex items-center gap-1.5 text-[12px] text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showCriticalPath}
                  onChange={(e) => setShowCriticalPath(e.target.checked)}
                  className="rounded border-slate-300 accent-[#EA580C]"
                />
                Critical Path
              </label>

              <Button variant="outline" size="xs" onClick={scrollToToday}>
                Today
              </Button>

              <div className="inline-flex items-center p-0.5 rounded bg-slate-100 border border-slate-200">
                {(['day', 'week', 'month'] as const).map((scale) => (
                  <button
                    key={scale}
                    type="button"
                    onClick={() => setZoom(scale)}
                    className={cn(
                      'px-2 py-0.5 text-[11.5px] font-medium rounded capitalize cursor-pointer',
                      zoom === scale ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600',
                    )}
                  >
                    {scale}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </Card>

      {error && <ErrorState message={error} onRetry={load} />}

      {/* ========================= GANTT VIEW ========================= */}
      {viewMode === 'gantt' && (
        <Card className="overflow-hidden">
          {loading ? (
            <div className="p-4 space-y-2.5">
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
            </div>
          ) : rows.length === 0 ? (
            <EmptyState
              title="Schedule hierarchy is empty"
              description="Use the Add menu above to create your first Milestone, Phase, Task, or Subtask, or import a CSV/Excel schedule."
            />
          ) : (
            <div className="flex min-h-[340px] max-h-[calc(100vh-250px)]">
              {/* Left WBS Tree */}
              <div className="w-[310px] sm:w-[340px] shrink-0 border-r border-slate-200 bg-white overflow-y-auto">
                <div className="h-9 px-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between text-[11.5px] font-semibold text-slate-600 sticky top-0 z-10">
                  <span>Hierarchy (Milestone → Subtask)</span>
                  <span>Days</span>
                </div>
                <div>
                  {rows.map((row) => {
                    const indent =
                      row.level === 'milestone'
                        ? 0
                        : row.level === 'phase'
                          ? 14
                          : row.level === 'task'
                            ? 28
                            : 44;
                    const isCollapsible =
                      row.level === 'milestone' ||
                      row.level === 'phase' ||
                      row.taskType === 'SUMMARY';
                    const isCollapsed = Boolean(collapsedIds[row.key]);
                    const days = inclusiveDurationDays(row.startsOn, row.endsOn);

                    return (
                      <div
                        key={row.key}
                        style={{ height: ROW_HEIGHT, paddingLeft: 10 + indent }}
                        className={cn(
                          'pr-2.5 border-b border-slate-100 flex items-center justify-between gap-2 text-[12px]',
                          row.level === 'milestone' && 'bg-slate-50/90 font-semibold text-slate-900',
                          row.level === 'phase' && 'bg-slate-50/40 font-medium text-slate-800',
                          row.task && 'hover:bg-orange-50/40',
                        )}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          {isCollapsible ? (
                            <button
                              type="button"
                              aria-label={`Toggle ${row.label}`}
                              onClick={() =>
                                setCollapsedIds((prev) => ({ ...prev, [row.key]: !prev[row.key] }))
                              }
                              className="h-5 w-5 rounded inline-flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
                            >
                              {isCollapsed ? (
                                <ChevronRight className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronDown className="h-3.5 w-3.5" />
                              )}
                            </button>
                          ) : (
                            <span className="w-5 shrink-0" />
                          )}

                          {row.task ? (
                            <button
                              type="button"
                              onClick={() => setSelectedTaskId(row.task!.id)}
                              className="truncate text-left hover:text-[#EA580C] cursor-pointer"
                            >
                              {row.label}
                            </button>
                          ) : (
                            <span className="truncate">{row.label}</span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {showCriticalPath && row.isCritical && (
                            <span className="text-[10px] font-semibold text-red-700">CRIT</span>
                          )}
                          <span className="text-[11px] font-mono tabular-nums text-slate-500">
                            {days}d
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Right Interactive Gantt Timeline */}
              <div ref={timelineScrollRef} className="flex-1 overflow-auto relative bg-white">
                <div style={{ width: timelineWidth, minWidth: '100%' }}>
                  {/* Timeline Header */}
                  <div className="h-9 border-b border-slate-200 bg-slate-50 relative sticky top-0 z-10">
                    {ticks.map((tick) => (
                      <div
                        key={tick.iso}
                        style={{ left: tick.x, width: tick.width }}
                        className={cn(
                          'absolute top-0 bottom-0 border-r border-slate-200 px-1.5 flex items-center text-[11px] font-medium text-slate-600 truncate tabular-nums',
                          tick.isWeekend && 'bg-slate-100/80',
                        )}
                      >
                        {tick.label}
                      </div>
                    ))}
                  </div>

                  {/* Timeline Grid Body */}
                  <div
                    className="relative"
                    style={{ height: rows.length * ROW_HEIGHT }}
                  >
                    {/* Vertical gridlines */}
                    {ticks.map((tick) => (
                      <div
                        key={`grid-${tick.iso}`}
                        style={{ left: tick.x, width: tick.width }}
                        className={cn(
                          'absolute top-0 bottom-0 border-r border-slate-100 pointer-events-none',
                          tick.isWeekend && 'bg-slate-50/60',
                        )}
                      />
                    ))}

                    {/* Today line */}
                    {todayX >= 0 && todayX <= timelineWidth && (
                      <div
                        style={{ left: todayX }}
                        className="absolute top-0 bottom-0 w-px bg-[#EA580C] z-10 pointer-events-none"
                      />
                    )}

                    {/* Finish-to-Start Dependency Connectors */}
                    <svg
                      width={timelineWidth}
                      height={rows.length * ROW_HEIGHT}
                      className="absolute inset-0 pointer-events-none z-10"
                      aria-hidden="true"
                    >
                      {dependencyPaths.map((dep) => (
                        <g key={dep.key}>
                          <path
                            d={dep.d}
                            fill="none"
                            stroke={dep.isCrit ? '#DC2626' : '#64748B'}
                            strokeWidth={dep.isCrit ? 1.75 : 1.25}
                          />
                          <polygon
                            points={`${dep.x2},${dep.y2} ${dep.x2 - 5},${dep.y2 - 3.5} ${dep.x2 - 5},${dep.y2 + 3.5}`}
                            fill={dep.isCrit ? '#DC2626' : '#64748B'}
                          />
                        </g>
                      ))}
                    </svg>

                    {/* Task / Milestone / Phase Bars */}
                    {rows.map((row, idx) => {
                      const isDraggingThis = dragState?.task.id === row.id;
                      const offsetDays = isDraggingThis ? dragState.deltaDays : 0;
                      const effStart = addDays(row.startsOn, offsetDays);
                      const effEnd = addDays(row.endsOn, offsetDays);
                      const left = dateToPx(effStart, timelineBounds.start, zoom);
                      const width = Math.max(
                        12,
                        inclusiveDurationDays(effStart, effEnd) * timelineBounds.pxPerDay,
                      );

                      const hasBaseline =
                        showBaseline && row.baselineStartsOn && row.baselineEndsOn;
                      const baseLeft = hasBaseline
                        ? dateToPx(row.baselineStartsOn!, timelineBounds.start, zoom)
                        : 0;
                      const baseWidth = hasBaseline
                        ? Math.max(
                            8,
                            inclusiveDurationDays(row.baselineStartsOn!, row.baselineEndsOn!) *
                              timelineBounds.pxPerDay,
                          )
                        : 0;

                      const isCrit = showCriticalPath && Boolean(row.isCritical);

                      return (
                        <div
                          key={`bar-${row.key}`}
                          style={{ top: idx * ROW_HEIGHT, height: ROW_HEIGHT }}
                          className="absolute left-0 right-0 border-b border-slate-100"
                        >
                          {/* Baseline bar */}
                          {hasBaseline && (
                            <div
                              style={{ left: baseLeft, width: baseWidth }}
                              title={`Baseline: ${formatDisplayDate(row.baselineStartsOn)} – ${formatDisplayDate(row.baselineEndsOn)}`}
                              className="absolute bottom-1 h-1.5 rounded-xs bg-slate-300 z-10 pointer-events-none"
                            />
                          )}

                          {/* Milestone / Phase / Task bar */}
                          {row.level === 'milestone' ? (
                            <div
                              style={{ left, width }}
                              className="absolute top-2.5 h-3.5 rounded-xs bg-[#EA580C]/20 border border-[#EA580C] z-20 flex items-center px-1.5 text-[10px] font-semibold text-[#9A3412] truncate"
                            >
                              {row.label}
                            </div>
                          ) : row.level === 'phase' ? (
                            <div
                              style={{ left, width }}
                              className="absolute top-3 h-2.5 rounded-xs bg-[#0C1B33]/18 border border-[#0C1B33]/50 z-20"
                            />
                          ) : (
                            <button
                              type="button"
                              style={{ left, width }}
                              onClick={() => row.task && setSelectedTaskId(row.task.id)}
                              onMouseDown={(e) => {
                                if (!canManage || !row.task) return;
                                e.stopPropagation();
                                setDragState({
                                  task: row.task,
                                  startX: e.clientX,
                                  deltaDays: 0,
                                });
                              }}
                              title={`${row.label} (${formatDisplayDate(effStart)} – ${formatDisplayDate(effEnd)})${canManage ? ' · Drag to reschedule' : ''}`}
                              className={cn(
                                'absolute top-1.5 h-5 rounded-xs px-1.5 text-[10.5px] font-medium text-white truncate text-left z-20 transition-shadow',
                                canManage ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer',
                                row.status === 'COMPLETED'
                                  ? 'bg-emerald-700'
                                  : isCrit
                                    ? 'bg-red-600 ring-1 ring-red-800'
                                    : row.taskType === 'SUMMARY'
                                      ? 'bg-[#0C1B33]'
                                      : 'bg-[#1D4E89]',
                                isDraggingThis && 'opacity-85 shadow-md ring-2 ring-[#EA580C]',
                              )}
                            >
                              {row.label}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}
        </Card>
      )}

      {/* ========================= CALENDAR VIEW ========================= */}
      {viewMode === 'calendar' && (
        <Card className="p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-[14px] font-semibold text-slate-900">
              {new Date(Date.UTC(calendarMonth.year, calendarMonth.month, 1)).toLocaleDateString(
                'en-GB',
                { month: 'long', year: 'numeric', timeZone: 'UTC' },
              )}
            </h2>
            <div className="flex items-center gap-1.5">
              <Button
                variant="outline"
                size="xs"
                onClick={() =>
                  setCalendarMonth((c) =>
                    c.month === 0 ? { year: c.year - 1, month: 11 } : { year: c.year, month: c.month - 1 },
                  )
                }
              >
                Prev Month
              </Button>
              <Button
                variant="outline"
                size="xs"
                onClick={() => {
                  const now = new Date();
                  setCalendarMonth({ year: now.getFullYear(), month: now.getMonth() });
                }}
              >
                Today
              </Button>
              <Button
                variant="outline"
                size="xs"
                onClick={() =>
                  setCalendarMonth((c) =>
                    c.month === 11 ? { year: c.year + 1, month: 0 } : { year: c.year, month: c.month + 1 },
                  )
                }
              >
                Next Month
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-7 border-t border-l border-slate-200 text-[11.5px]">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div
                key={d}
                className="py-1.5 px-2 bg-slate-50 border-r border-b border-slate-200 font-semibold text-slate-600"
              >
                {d}
              </div>
            ))}
            {calendarDays.map((cell) => (
              <div
                key={cell.iso}
                className={cn(
                  'min-h-[86px] p-1.5 border-r border-b border-slate-200 space-y-1',
                  !cell.inMonth && 'bg-slate-50/70 text-slate-400',
                  cell.iso === todayIsoDate() && 'bg-orange-50/40',
                )}
              >
                <div className="text-[11px] font-medium tabular-nums">{cell.day}</div>
                {cell.tasks.slice(0, 3).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedTaskId(t.id)}
                    className={cn(
                      'w-full text-left px-1.5 py-0.5 rounded-xs text-[10.5px] font-medium truncate text-white cursor-pointer',
                      t.status === 'COMPLETED'
                        ? 'bg-emerald-700'
                        : t.isCritical
                          ? 'bg-red-600'
                          : 'bg-[#0C1B33]',
                    )}
                  >
                    {t.title}
                  </button>
                ))}
                {cell.tasks.length > 3 && (
                  <div className="text-[10px] text-slate-500">+{cell.tasks.length - 3} more</div>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* ========================= LIST VIEW ========================= */}
      {viewMode === 'list' && (
        <Card className="overflow-hidden">
          {filteredTasks.length === 0 ? (
            <EmptyState
              title="No matching tasks"
              description="Adjust filters or create tasks via the Add menu."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[12.5px]">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11.5px] font-semibold text-slate-600">
                    <th className="py-2.5 px-3.5">Task</th>
                    <th className="py-2.5 px-3.5">Type</th>
                    <th className="py-2.5 px-3.5">Planned Schedule</th>
                    <th className="py-2.5 px-3.5">Actual Dates</th>
                    <th className="py-2.5 px-3.5">Status</th>
                    <th className="py-2.5 px-3.5 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTasks.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50/80">
                      <td className="py-2.5 px-3.5">
                        <div className="font-medium text-slate-900">{t.title}</div>
                        <div className="text-[11px] text-slate-500">
                          {(t.tags ?? []).join(' · ')}
                          {t.isCritical ? (t.tags?.length ? ' · Critical Path' : 'Critical Path') : ''}
                        </div>
                      </td>
                      <td className="py-2.5 px-3.5">
                        <StatusBadge status={t.taskType} />
                      </td>
                      <td className="py-2.5 px-3.5 tabular-nums text-slate-700">
                        {formatDisplayDate(t.startsOn)} – {formatDisplayDate(t.endsOn)}
                      </td>
                      <td className="py-2.5 px-3.5 tabular-nums text-slate-500">
                        {t.actualStartsOn || t.actualEndsOn
                          ? `${formatDisplayDate(t.actualStartsOn)} – ${formatDisplayDate(t.actualEndsOn)}`
                          : '—'}
                      </td>
                      <td className="py-2.5 px-3.5">
                        <StatusBadge status={t.status} />
                      </td>
                      <td className="py-2.5 px-3.5 text-right">
                        <Button variant="outline" size="xs" onClick={() => setSelectedTaskId(t.id)}>
                          Inspect
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* ========================= ADD ITEM DIALOG ========================= */}
      <Dialog
        open={Boolean(createKind)}
        onClose={() => setCreateKind(null)}
        title={
          createKind === 'milestone'
            ? 'Add Milestone'
            : createKind === 'phase'
              ? 'Add Phase'
              : createKind === 'subtask'
                ? 'Add Subtask'
                : 'Add Task'
        }
        description="Configure details, scheduling, dependencies, and assignment."
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setCreateKind(null)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="gantt-add-form" loading={creating}>
              Create {createKind}
            </Button>
          </>
        }
      >
        <form id="gantt-add-form" onSubmit={handleCreateSubmit} className="space-y-4">
          {/* Section 1: Details */}
          <div className="space-y-3">
            <div className="text-[12px] font-semibold text-slate-800 border-b border-slate-100 pb-1">
              Details
            </div>
            {createKind === 'phase' && (
              <div>
                <Label htmlFor="add-milestone" required>
                  Parent Milestone
                </Label>
                <Select
                  id="add-milestone"
                  value={formMilestoneId}
                  onChange={(e) => setFormMilestoneId(e.target.value)}
                >
                  {normalized.milestones.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </Select>
              </div>
            )}

            {createKind === 'task' && (
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="add-phase" required>
                    Phase
                  </Label>
                  <Select
                    id="add-phase"
                    value={formPhaseId}
                    onChange={(e) => setFormPhaseId(e.target.value)}
                  >
                    {normalized.phases.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Label htmlFor="add-task-type" required>
                    Task Type
                  </Label>
                  <Select
                    id="add-task-type"
                    value={formTaskType}
                    onChange={(e) => setFormTaskType(e.target.value as TaskType)}
                  >
                    <option value="ATOMIC">Atomic (no subtasks)</option>
                    <option value="SUMMARY">Summary (contains subtasks)</option>
                  </Select>
                </div>
              </div>
            )}

            {createKind === 'subtask' && (
              <div>
                <Label htmlFor="add-parent" required>
                  Parent Summary Task
                </Label>
                <Select
                  id="add-parent"
                  value={formParentId}
                  onChange={(e) => setFormParentId(e.target.value)}
                >
                  {normalized.allTasks
                    .filter((t) => t.taskType === 'SUMMARY')
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                      </option>
                    ))}
                </Select>
              </div>
            )}

            <div>
              <Label htmlFor="add-title" required>
                {createKind === 'milestone' || createKind === 'phase' ? 'Name' : 'Task Title'}
              </Label>
              <Input
                id="add-title"
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder="Enter concise work package name"
                maxLength={200}
              />
            </div>

            {(createKind === 'task' || createKind === 'subtask') && (
              <>
                <div>
                  <Label htmlFor="add-desc">Description</Label>
                  <Textarea
                    id="add-desc"
                    value={formDesc}
                    onChange={(e) => setFormDesc(e.target.value)}
                    placeholder="Deliverables, drawings, or quality gate notes"
                  />
                </div>
                <div>
                  <Label htmlFor="add-tags">Tags (comma-separated)</Label>
                  <Input
                    id="add-tags"
                    value={formTags}
                    onChange={(e) => setFormTags(e.target.value)}
                    placeholder="Civil, QA, Concrete"
                  />
                </div>
              </>
            )}
          </div>

          {/* Section 2: Scheduling */}
          <div className="space-y-3">
            <div className="text-[12px] font-semibold text-slate-800 border-b border-slate-100 pb-1">
              Scheduling (Calendar Days)
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <Label htmlFor="add-start" required>
                  Planned Start Date
                </Label>
                <Input
                  id="add-start"
                  type="date"
                  value={formStartsOn}
                  onChange={(e) => setFormStartsOn(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="add-end" required>
                  Planned End Date
                </Label>
                <Input
                  id="add-end"
                  type="date"
                  value={formEndsOn}
                  onChange={(e) => setFormEndsOn(e.target.value)}
                />
              </div>
            </div>
          </div>

          {/* Section 3 & 4: Dependencies & Assignment (Tasks / Subtasks) */}
          {(createKind === 'task' || createKind === 'subtask') && (
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="text-[12px] font-semibold text-slate-800 border-b border-slate-100 pb-1">
                  Predecessor Dependencies (FS)
                </div>
                <div className="max-h-32 overflow-y-auto border border-slate-200 rounded p-2 space-y-1 text-[12px]">
                  {normalized.allTasks.length === 0 ? (
                    <span className="text-slate-400">No existing tasks to link.</span>
                  ) : (
                    normalized.allTasks.map((t) => (
                      <label key={t.id} className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={formPredIds.includes(t.id)}
                          onChange={(e) =>
                            setFormPredIds((prev) =>
                              e.target.checked ? [...prev, t.id] : prev.filter((id) => id !== t.id),
                            )
                          }
                        />
                        <span className="truncate">{t.title}</span>
                      </label>
                    ))
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-[12px] font-semibold text-slate-800 border-b border-slate-100 pb-1">
                  Assign Eligible Members
                </div>
                <div className="max-h-32 overflow-y-auto border border-slate-200 rounded p-2 space-y-1 text-[12px]">
                  {members.length === 0 ? (
                    <span className="text-slate-400">Enroll project members to assign tasks.</span>
                  ) : (
                    members.map((m) => {
                      const uid = m.userId || m.id || '';
                      return (
                        <label key={uid} className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={formAssigneeIds.includes(uid)}
                            onChange={(e) =>
                              setFormAssigneeIds((prev) =>
                                e.target.checked ? [...prev, uid] : prev.filter((id) => id !== uid),
                              )
                            }
                          />
                          <span className="truncate">{m.email}</span>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          )}
        </form>
      </Dialog>

      {/* Full-Height Task Detail Drawer */}
      <TaskDetailDrawer
        projectId={projectId}
        task={selectedTask}
        allTasks={normalized.allTasks}
        dependencies={normalized.dependencies}
        members={members}
        canManage={canManage}
        onClose={() => setSelectedTaskId(null)}
        onRefresh={load}
      />
    </div>
  );
}
