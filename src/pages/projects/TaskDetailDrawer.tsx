import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  CheckCircle2,
  Download,
  GitBranch,
  History,
  MessageSquare,
  Paperclip,
  Plus,
  Send,
  Trash2,
  Upload,
  UserMinus,
  UserPlus,
} from 'lucide-react';
import { extractApiError } from '../../api/client';
import { projectsApi } from '../../api/services';
import {
  Button,
  Drawer,
  EmptyState,
  Input,
  Label,
  Select,
  StatusBadge,
  Tabs,
  Textarea,
} from '../../components/ui/primitives';
import type {
  ProjectMember,
  ProjectTask,
  TaskComment,
  TaskDependency,
  TaskHistoryEntry,
} from '../../types/api';
import { formatDateTime, formatDisplayDate, inclusiveDurationDays } from '../../utils/format';

interface TaskDetailDrawerProps {
  projectId: string;
  task: ProjectTask | null;
  allTasks: ProjectTask[];
  dependencies: TaskDependency[];
  members: ProjectMember[];
  canManage: boolean;
  onClose: () => void;
  onRefresh: () => Promise<void>;
}

export function TaskDetailDrawer({
  projectId,
  task,
  allTasks,
  dependencies,
  members,
  canManage,
  onClose,
  onRefresh,
}: TaskDetailDrawerProps) {
  const [activeTab, setActiveTab] = useState<'summary' | 'dependencies' | 'communications' | 'activity'>('summary');

  // Editable summary fields
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [startsOn, setStartsOn] = useState('');
  const [endsOn, setEndsOn] = useState('');
  const [actualStartsOn, setActualStartsOn] = useState('');
  const [actualEndsOn, setActualEndsOn] = useState('');
  const [savingMeta, setSavingMeta] = useState(false);
  const [savingDates, setSavingDates] = useState(false);

  // Completion evidence
  const [evidenceFile, setEvidenceFile] = useState<File | null>(null);
  const [completing, setCompleting] = useState(false);

  // Assignees
  const [selectedAssigneeId, setSelectedAssigneeId] = useState('');
  const [assigning, setAssigning] = useState(false);

  // Dependencies
  const [predecessorId, setPredecessorId] = useState('');
  const [addingDep, setAddingDep] = useState(false);

  // Communications (Comments & Attachments)
  const [comments, setComments] = useState<TaskComment[]>([]);
  const [commentBody, setCommentBody] = useState('');
  const [postingComment, setPostingComment] = useState(false);
  const [uploadingAttach, setUploadingAttach] = useState(false);

  // Activity history
  const [history, setHistory] = useState<TaskHistoryEntry[]>([]);
  const [loadingSub, setLoadingSub] = useState(false);

  useEffect(() => {
    if (!task) return;
    setTitle(task.title);
    setDescription(task.description ?? '');
    setTagsText((task.tags ?? []).join(', '));
    setStartsOn(task.startsOn?.slice(0, 10) ?? '');
    setEndsOn(task.endsOn?.slice(0, 10) ?? '');
    setActualStartsOn(task.actualStartsOn?.slice(0, 10) ?? '');
    setActualEndsOn(task.actualEndsOn?.slice(0, 10) ?? '');
    setEvidenceFile(null);
    setCommentBody('');
  }, [task]);

  const loadSubResources = useCallback(async () => {
    if (!task) return;
    setLoadingSub(true);
    try {
      const [cList, hList] = await Promise.all([
        projectsApi.comments(projectId, task.id).catch(() => []),
        projectsApi.history(projectId, task.id, 0).catch(() => []),
      ]);
      setComments(cList);
      setHistory(hList);
    } finally {
      setLoadingSub(false);
    }
  }, [projectId, task]);

  useEffect(() => {
    if (task) void loadSubResources();
  }, [task, loadSubResources]);

  if (!task) return null;

  const subtasks = allTasks.filter((t) => t.parentId === task.id);
  const hasIncompleteSubtasks =
    task.taskType === 'SUMMARY' && subtasks.some((s) => s.status !== 'COMPLETED');

  const taskPredecessors = dependencies.filter((d) => d.successorId === task.id);
  const taskSuccessors = dependencies.filter((d) => d.predecessorId === task.id);

  const currentAssigneeIds = new Set(
    (task.assignees ?? []).map((a) => a.userId || a.user?.id).filter(Boolean),
  );
  const eligibleUnassigned = members.filter((m) => !currentAssigneeIds.has(m.userId || m.id || ''));

  const handleSaveDetails = async () => {
    if (!title.trim()) {
      toast.error('Task title is required.');
      return;
    }
    setSavingMeta(true);
    try {
      const tags = tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      await projectsApi.editTask(projectId, task.id, {
        title: title.trim(),
        description: description.trim() || undefined,
        tags,
      });
      toast.success('Task details updated.');
      await onRefresh();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to update task details.').message);
    } finally {
      setSavingMeta(false);
    }
  };

  const handleSaveSchedule = async () => {
    if (!startsOn || !endsOn) {
      toast.error('Planned start and end dates are required.');
      return;
    }
    setSavingDates(true);
    try {
      await projectsApi.updateSchedule(projectId, task.id, { startsOn, endsOn });
      toast.success('Planned schedule updated.');
      await onRefresh();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to update planned schedule.').message);
    } finally {
      setSavingDates(false);
    }
  };

  const handleSaveActualDates = async () => {
    setSavingDates(true);
    try {
      await projectsApi.updateActualDates(projectId, task.id, {
        actualStartsOn: actualStartsOn || null,
        actualEndsOn: actualEndsOn || null,
      });
      toast.success('Actual dates saved.');
      await onRefresh();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to save actual dates.').message);
    } finally {
      setSavingDates(false);
    }
  };

  const handleStatusChange = async (status: 'TODO' | 'IN_PROGRESS') => {
    try {
      await projectsApi.updateStatus(projectId, task.id, status);
      toast.success(`Status updated to ${status.replace('_', ' ')}.`);
      await onRefresh();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to update task status.').message);
    }
  };

  const handleComplete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (hasIncompleteSubtasks) {
      toast.error('Complete all subtasks before marking this summary task complete.');
      return;
    }
    if (!evidenceFile) {
      toast.error('Upload an image file as completion evidence.');
      return;
    }
    setCompleting(true);
    try {
      await projectsApi.completeTask(projectId, task.id, evidenceFile);
      toast.success('Task completed with verified image evidence.');
      setEvidenceFile(null);
      await onRefresh();
    } catch (err) {
      toast.error(extractApiError(err, 'Unable to complete task.').message);
    } finally {
      setCompleting(false);
    }
  };

  const handleAssignMember = async () => {
    if (!selectedAssigneeId) return;
    setAssigning(true);
    try {
      await projectsApi.assignTask(projectId, task.id, selectedAssigneeId);
      toast.success('Member assigned to task.');
      setSelectedAssigneeId('');
      await onRefresh();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to assign member.').message);
    } finally {
      setAssigning(false);
    }
  };

  const handleUnassignMember = async (userId: string) => {
    try {
      await projectsApi.unassignTask(projectId, task.id, userId);
      toast.success('Member unassigned.');
      await onRefresh();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to remove assignee.').message);
    }
  };

  const handleAddDependency = async () => {
    if (!predecessorId || predecessorId === task.id) return;
    setAddingDep(true);
    try {
      await projectsApi.addDependency(projectId, predecessorId, task.id);
      toast.success('Finish-to-start dependency added.');
      setPredecessorId('');
      await onRefresh();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to add dependency.').message);
    } finally {
      setAddingDep(false);
    }
  };

  const handleRemoveDependency = async (predId: string, succId: string) => {
    try {
      await projectsApi.removeDependency(projectId, predId, succId);
      toast.success('Dependency removed.');
      await onRefresh();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to remove dependency.').message);
    }
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentBody.trim()) return;
    setPostingComment(true);
    try {
      await projectsApi.addComment(projectId, task.id, commentBody.trim());
      setCommentBody('');
      toast.success('Comment posted.');
      await loadSubResources();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to post comment.').message);
    } finally {
      setPostingComment(false);
    }
  };

  const handleUploadAttachment = async (file: File | null) => {
    if (!file) return;
    setUploadingAttach(true);
    try {
      await projectsApi.uploadAttachment(projectId, task.id, file);
      toast.success('Attachment uploaded.');
      await onRefresh();
      await loadSubResources();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to upload attachment.').message);
    } finally {
      setUploadingAttach(false);
    }
  };

  return (
    <Drawer
      open={Boolean(task)}
      onClose={onClose}
      title={task.title}
      subtitle={`${task.taskType} · ${inclusiveDurationDays(task.startsOn, task.endsOn)} calendar days${task.isCritical || task.critical ? ' · Critical Path' : ''}`}
      width="max-w-2xl"
      headerActions={<StatusBadge status={task.status} />}
    >
      <div className="px-5 pt-2 shrink-0 bg-slate-50/70">
        <Tabs
          active={activeTab}
          onChange={(id) => setActiveTab(id as typeof activeTab)}
          tabs={[
            { id: 'summary', label: 'Summary' },
            { id: 'dependencies', label: 'Dependencies', count: taskPredecessors.length + taskSuccessors.length },
            { id: 'communications', label: 'Communications', count: comments.length },
            { id: 'activity', label: 'Activity', count: history.length },
          ]}
        />
      </div>

      <div className="p-5 flex-1 overflow-y-auto space-y-5">
        {/* ================= SUMMARY TAB ================= */}
        {activeTab === 'summary' && (
          <>
            {/* Status & Completion */}
            <div className="rounded-md border border-slate-200 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <div className="text-[12.5px] font-semibold text-slate-900">Workflow Status</div>
                  <div className="text-[11.5px] text-slate-500">
                    Completion requires an uploaded image as evidence.
                  </div>
                </div>
                {task.status !== 'COMPLETED' && (
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant={task.status === 'TODO' ? 'primary' : 'outline'}
                      size="xs"
                      onClick={() => handleStatusChange('TODO')}
                    >
                      To Do
                    </Button>
                    <Button
                      variant={task.status === 'IN_PROGRESS' ? 'primary' : 'outline'}
                      size="xs"
                      onClick={() => handleStatusChange('IN_PROGRESS')}
                    >
                      In Progress
                    </Button>
                  </div>
                )}
              </div>

              {task.status !== 'COMPLETED' && (
                <form onSubmit={handleComplete} className="pt-3 border-t border-slate-100 space-y-2.5">
                  <Label htmlFor="drawer-evidence-upload">
                    Mark Complete (Upload Evidence Image)
                  </Label>
                  {hasIncompleteSubtasks && (
                    <p className="text-[11.5px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-2.5 py-1.5">
                      This summary task has incomplete subtasks. All subtasks must be completed first.
                    </p>
                  )}
                  <div className="flex items-center gap-2 flex-wrap">
                    <Input
                      id="drawer-evidence-upload"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => setEvidenceFile(e.target.files?.[0] ?? null)}
                      className="flex-1 min-w-[200px]"
                      disabled={hasIncompleteSubtasks}
                    />
                    <Button
                      type="submit"
                      variant="accent"
                      size="sm"
                      loading={completing}
                      disabled={hasIncompleteSubtasks || !evidenceFile}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Complete Task
                    </Button>
                  </div>
                </form>
              )}

              {task.status === 'COMPLETED' && task.completionAttachmentId && (
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[12px]">
                  <span className="text-emerald-800 font-medium">Completion evidence archived</span>
                  <Button
                    variant="outline"
                    size="xs"
                    onClick={() =>
                      projectsApi.downloadAttachment(
                        projectId,
                        task.id,
                        task.completionAttachmentId!,
                        'completion-evidence',
                      )
                    }
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download Evidence
                  </Button>
                </div>
              )}
            </div>

            {/* Task Metadata */}
            <div className="rounded-md border border-slate-200 p-4 space-y-3">
              <div className="text-[12.5px] font-semibold text-slate-900">Task Details</div>
              <div>
                <Label htmlFor="drawer-title">Title</Label>
                <Input
                  id="drawer-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  disabled={!canManage}
                />
              </div>
              <div>
                <Label htmlFor="drawer-desc">Description</Label>
                <Textarea
                  id="drawer-desc"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  disabled={!canManage}
                  placeholder="Scope, technical specifications, or site safety instructions..."
                />
              </div>
              <div>
                <Label htmlFor="drawer-tags">Tags (comma-separated)</Label>
                <Input
                  id="drawer-tags"
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                  disabled={!canManage}
                  placeholder="MEP, Electrical, Inspection"
                />
              </div>
              {canManage && (
                <div className="flex justify-end">
                  <Button variant="primary" size="xs" loading={savingMeta} onClick={handleSaveDetails}>
                    Save Details
                  </Button>
                </div>
              )}
            </div>

            {/* Planned vs Baseline vs Actual Dates */}
            <div className="rounded-md border border-slate-200 p-4 space-y-3">
              <div className="text-[12.5px] font-semibold text-slate-900">Scheduling & Actual Dates</div>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="drawer-start">Planned Start</Label>
                  <Input
                    id="drawer-start"
                    type="date"
                    value={startsOn}
                    onChange={(e) => setStartsOn(e.target.value)}
                    disabled={!canManage}
                  />
                </div>
                <div>
                  <Label htmlFor="drawer-end">Planned End</Label>
                  <Input
                    id="drawer-end"
                    type="date"
                    value={endsOn}
                    onChange={(e) => setEndsOn(e.target.value)}
                    disabled={!canManage}
                  />
                </div>
              </div>
              {canManage && (
                <div className="flex justify-end">
                  <Button variant="outline" size="xs" loading={savingDates} onClick={handleSaveSchedule}>
                    Update Planned Schedule
                  </Button>
                </div>
              )}

              {(task.baselineStartsOn || task.baselineEndsOn) && (
                <div className="rounded bg-slate-50 border border-slate-200 px-3 py-2 text-[11.5px] text-slate-600 flex items-center justify-between">
                  <span>Saved Baseline Schedule</span>
                  <span className="font-mono tabular-nums text-slate-800">
                    {formatDisplayDate(task.baselineStartsOn)} – {formatDisplayDate(task.baselineEndsOn)}
                  </span>
                </div>
              )}

              <div className="pt-2 border-t border-slate-100 grid sm:grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="drawer-actual-start">Actual Start Date</Label>
                  <Input
                    id="drawer-actual-start"
                    type="date"
                    value={actualStartsOn}
                    onChange={(e) => setActualStartsOn(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="drawer-actual-end">Actual End Date</Label>
                  <Input
                    id="drawer-actual-end"
                    type="date"
                    value={actualEndsOn}
                    onChange={(e) => setActualEndsOn(e.target.value)}
                  />
                </div>
              </div>
              <div className="flex justify-end">
                <Button variant="primary" size="xs" loading={savingDates} onClick={handleSaveActualDates}>
                  Save Actual Dates
                </Button>
              </div>
            </div>

            {/* Assignees */}
            <div className="rounded-md border border-slate-200 p-4 space-y-3">
              <div className="text-[12.5px] font-semibold text-slate-900">Assigned Project Members</div>
              {(task.assignees ?? []).length === 0 ? (
                <p className="text-[12px] text-slate-500">No members assigned yet.</p>
              ) : (
                <ul className="divide-y divide-slate-100 text-[12px]">
                  {(task.assignees ?? []).map((a) => {
                    const uid = a.userId || a.user?.id || '';
                    return (
                      <li key={uid} className="py-1.5 flex items-center justify-between gap-2">
                        <span className="text-slate-800 font-medium">{a.email || a.user?.email || uid}</span>
                        {canManage && (
                          <Button
                            variant="ghost"
                            size="xs"
                            aria-label={`Unassign ${a.email || uid}`}
                            onClick={() => handleUnassignMember(uid)}
                          >
                            <UserMinus className="h-3.5 w-3.5 text-red-700" />
                          </Button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
              {canManage && (
                <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                  <Select
                    value={selectedAssigneeId}
                    onChange={(e) => setSelectedAssigneeId(e.target.value)}
                    aria-label="Select eligible project member"
                  >
                    <option value="">Select enrolled project member...</option>
                    {eligibleUnassigned.map((m) => (
                      <option key={m.userId || m.id} value={m.userId || m.id}>
                        {m.email}
                      </option>
                    ))}
                  </Select>
                  <Button
                    variant="outline"
                    size="sm"
                    loading={assigning}
                    disabled={!selectedAssigneeId}
                    onClick={handleAssignMember}
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    Assign
                  </Button>
                </div>
              )}
            </div>
          </>
        )}

        {/* ================= DEPENDENCIES TAB ================= */}
        {activeTab === 'dependencies' && (
          <div className="space-y-4">
            <div className="rounded-md border border-slate-200 p-4 space-y-3">
              <div className="flex items-center gap-2">
                <GitBranch className="h-4 w-4 text-[#EA580C]" />
                <div>
                  <div className="text-[12.5px] font-semibold text-slate-900">
                    Predecessors (Finish-to-Start, Calendar Days)
                  </div>
                  <div className="text-[11.5px] text-slate-500">
                    This task starts after its predecessor tasks finish.
                  </div>
                </div>
              </div>

              {taskPredecessors.length === 0 ? (
                <p className="text-[12px] text-slate-500 py-2">No predecessor dependencies configured.</p>
              ) : (
                <ul className="divide-y divide-slate-100 text-[12px]">
                  {taskPredecessors.map((dep) => {
                    const pred = allTasks.find((t) => t.id === dep.predecessorId);
                    return (
                      <li key={dep.predecessorId} className="py-2 flex items-center justify-between gap-2">
                        <div>
                          <div className="font-medium text-slate-900">{pred?.title || dep.predecessorId}</div>
                          {pred && (
                            <div className="text-[11px] text-slate-500 tabular-nums">
                              {formatDisplayDate(pred.startsOn)} – {formatDisplayDate(pred.endsOn)} · FS
                            </div>
                          )}
                        </div>
                        {canManage && (
                          <Button
                            variant="ghost"
                            size="xs"
                            aria-label={`Remove predecessor ${pred?.title || dep.predecessorId}`}
                            onClick={() => handleRemoveDependency(dep.predecessorId, dep.successorId)}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-red-700" />
                          </Button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}

              {canManage && (
                <div className="flex items-center gap-2 pt-3 border-t border-slate-100">
                  <Select
                    value={predecessorId}
                    onChange={(e) => setPredecessorId(e.target.value)}
                    aria-label="Add predecessor task"
                  >
                    <option value="">Select predecessor task...</option>
                    {allTasks
                      .filter(
                        (t) =>
                          t.id !== task.id &&
                          !taskPredecessors.some((d) => d.predecessorId === t.id),
                      )
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.title} ({formatDisplayDate(t.endsOn)})
                        </option>
                      ))}
                  </Select>
                  <Button
                    variant="primary"
                    size="sm"
                    loading={addingDep}
                    disabled={!predecessorId}
                    onClick={handleAddDependency}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Link FS
                  </Button>
                </div>
              )}
            </div>

            <div className="rounded-md border border-slate-200 p-4 space-y-2">
              <div className="text-[12.5px] font-semibold text-slate-900">Successor Tasks</div>
              {taskSuccessors.length === 0 ? (
                <p className="text-[12px] text-slate-500">No tasks currently depend on this task.</p>
              ) : (
                <ul className="divide-y divide-slate-100 text-[12px]">
                  {taskSuccessors.map((dep) => {
                    const succ = allTasks.find((t) => t.id === dep.successorId);
                    return (
                      <li key={dep.successorId} className="py-2 flex items-center justify-between">
                        <span className="font-medium text-slate-800">{succ?.title || dep.successorId}</span>
                        <span className="text-[11px] text-slate-500">Finish-to-Start</span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        )}

        {/* ================= COMMUNICATIONS TAB ================= */}
        {activeTab === 'communications' && (
          <div className="space-y-4">
            {/* Attachments */}
            <div className="rounded-md border border-slate-200 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-slate-900">
                  <Paperclip className="h-3.5 w-3.5" />
                  Attachments ({(task.attachments ?? []).length})
                </div>
                <label className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11.5px] font-medium rounded border border-slate-300 bg-white hover:bg-slate-50 cursor-pointer">
                  <Upload className="h-3.5 w-3.5" />
                  {uploadingAttach ? 'Uploading...' : 'Upload File'}
                  <input
                    type="file"
                    className="sr-only"
                    onChange={(e) => void handleUploadAttachment(e.target.files?.[0] ?? null)}
                    disabled={uploadingAttach}
                  />
                </label>
              </div>
              {(task.attachments ?? []).length === 0 ? (
                <p className="text-[12px] text-slate-500">No attachments uploaded yet.</p>
              ) : (
                <ul className="divide-y divide-slate-100 text-[12px]">
                  {(task.attachments ?? []).map((att) => (
                    <li key={att.id} className="py-1.5 flex items-center justify-between gap-2">
                      <span className="truncate text-slate-800">{att.fileName || `Attachment ${att.id.slice(0, 8)}`}</span>
                      <Button
                        variant="ghost"
                        size="xs"
                        onClick={() =>
                          projectsApi.downloadAttachment(projectId, task.id, att.id, att.fileName || 'attachment')
                        }
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Comments */}
            <div className="rounded-md border border-slate-200 p-4 space-y-3">
              <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-slate-900">
                <MessageSquare className="h-3.5 w-3.5" />
                Comments
              </div>

              <form onSubmit={handlePostComment} className="space-y-2">
                <Textarea
                  value={commentBody}
                  onChange={(e) => setCommentBody(e.target.value)}
                  placeholder="Post an update, RFI response, or site observation..."
                  aria-label="New comment"
                />
                <div className="flex justify-end">
                  <Button type="submit" variant="primary" size="xs" loading={postingComment} disabled={!commentBody.trim()}>
                    <Send className="h-3 w-3" />
                    Post Comment
                  </Button>
                </div>
              </form>

              {loadingSub ? (
                <p className="text-[12px] text-slate-500">Loading comments...</p>
              ) : comments.length === 0 ? (
                <EmptyState title="No comments yet" description="Start a thread for this task above." />
              ) : (
                <div className="space-y-2.5 pt-2 border-t border-slate-100">
                  {comments.map((c) => (
                    <div key={c.id} className="rounded bg-slate-50 border border-slate-200/70 p-3 text-[12px]">
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 mb-1">
                        <span className="font-semibold text-slate-800">
                          {c.author?.email || c.authorId || 'Team Member'}
                        </span>
                        <span className="tabular-nums">{formatDateTime(c.createdAt)}</span>
                      </div>
                      <p className="text-slate-700 whitespace-pre-wrap">{c.body}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================= ACTIVITY TAB ================= */}
        {activeTab === 'activity' && (
          <div className="rounded-md border border-slate-200 p-4">
            <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-slate-900 mb-3">
              <History className="h-3.5 w-3.5" />
              Task Audit & Change History
            </div>
            {loadingSub ? (
              <p className="text-[12px] text-slate-500">Loading activity history...</p>
            ) : history.length === 0 ? (
              <EmptyState title="No recorded activity" description="Schedule changes, status transitions, and assignments will appear here." />
            ) : (
              <ol className="space-y-3 border-l border-slate-200 ml-2 pl-4 text-[12px]">
                {history.map((item) => (
                  <li key={item.id} className="relative">
                    <div className="font-medium text-slate-900">
                      {item.summary || item.action}
                    </div>
                    {item.details && <div className="text-slate-600 mt-0.5">{item.details}</div>}
                    <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                      {item.actor?.email ? `${item.actor.email} · ` : ''}
                      {formatDateTime(item.createdAt)}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}
      </div>
    </Drawer>
  );
}
