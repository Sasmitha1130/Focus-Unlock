import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Calendar as CalendarIcon,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Edit3,
  FileCheck2,
  GanttChartSquare,
  Kanban,
  List,
  Lock,
  Plus,
  Repeat,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../services/api';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { ProgressBar } from '../components/ui/ProgressBar';

export interface SubtaskItem {
  id: string;
  title: string;
  completed: boolean;
}

export interface TaskRecord {
  id: string;
  code: string;
  title: string;
  description: string;
  subjectName: string;
  category: string;
  priority: 'high' | 'medium' | 'low';
  difficulty: 'easy' | 'medium' | 'hard';
  estimatedMinutes: number;
  deadline: string;
  startDate: string | null;
  status: 'todo' | 'in_progress' | 'in_review' | 'completed';
  progress: number;
  requiredEvidence: string;
  evaluationCriteria: string;
  reminderEnabled: boolean;
  recurringRule: string;
  rewardPoints: number;
  subtasks: SubtaskItem[];
  evidences: Array<{
    id: string;
    status: string;
    fileName: string;
    verificationResult?: { status: string; score: number } | null;
  }>;
}

const CATEGORIES = [
  { value: 'written_assignment', label: 'Written Assignment' },
  { value: 'handwritten_notes', label: 'Handwritten Notes' },
  { value: 'programming', label: 'Coding Assignment' },
  { value: 'lab_record', label: 'Lab Record' },
  { value: 'project', label: 'Project' },
  { value: 'presentation', label: 'PowerPoint Presentation' },
  { value: 'reading', label: 'Reading / PDF / Textbook' },
  { value: 'exam_prep', label: 'Exam Preparation' },
  { value: 'personal_goal', label: 'Personal Study Goal' },
  { value: 'custom', label: 'Custom Academic Task' },
];

const COLUMNS: Array<{ id: TaskRecord['status']; label: string; dot: string }> = [
  { id: 'todo', label: 'To Do', dot: 'bg-[#8C82A8]' },
  { id: 'in_progress', label: 'In Progress', dot: 'bg-[#7139D8]' },
  { id: 'in_review', label: 'In Review', dot: 'bg-[#F3B64A]' },
  { id: 'completed', label: 'Completed', dot: 'bg-[#24B47E]' },
];

function isTaskVerified(task: TaskRecord): boolean {
  return task.evidences.some(
    (ev) => ev.status === 'VERIFIED' && ev.verificationResult?.status === 'VERIFIED'
  );
}

function toLocalDateTimeInput(isoOrDate: Date | string): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const EMPTY_FORM = {
  title: '',
  description: '',
  subjectName: 'Algorithms',
  category: 'written_assignment',
  priority: 'medium',
  difficulty: 'medium',
  estimatedMinutes: 45,
  deadline: toLocalDateTimeInput(new Date(Date.now() + 48 * 3600 * 1000)),
  requiredEvidence: '',
  evaluationCriteria: '',
  recurringRule: 'none',
  rewardPoints: 35,
};

export const TasksPage: React.FC = () => {
  const { searchQuery } = useAuth();
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'board' | 'list' | 'calendar' | 'timeline'>('board');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'deadline' | 'priority'>('deadline');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [activeTask, setActiveTask] = useState<TaskRecord | null>(null);
  const [newSubtaskText, setNewSubtaskText] = useState('');

  const [showFormModal, setShowFormModal] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{ mode: 'single' | 'bulk'; taskId?: string } | null>(null);

  const loadTasks = useCallback(async () => {
    try {
      const res = await apiFetch<{ tasks: TaskRecord[] }>('/api/tasks');
      setTasks(res.tasks);
      setActiveTask((cur) => (cur ? res.tasks.find((t) => t.id === cur.id) || null : null));
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to load tasks.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTasks();
  }, [loadTasks]);

  const notify = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    window.dispatchEvent(new CustomEvent('fu:data-updated'));
  };

  const openCreateModal = () => {
    setEditingTaskId(null);
    setForm(EMPTY_FORM);
    setShowFormModal(true);
  };

  const openEditModal = (task: TaskRecord) => {
    setEditingTaskId(task.id);
    setForm({
      title: task.title,
      description: task.description,
      subjectName: task.subjectName,
      category: task.category,
      priority: task.priority,
      difficulty: task.difficulty,
      estimatedMinutes: task.estimatedMinutes,
      deadline: toLocalDateTimeInput(task.deadline),
      requiredEvidence: task.requiredEvidence,
      evaluationCriteria: task.evaluationCriteria,
      recurringRule: task.recurringRule,
      rewardPoints: task.rewardPoints,
    });
    setShowFormModal(true);
  };

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const pRank = { high: 3, medium: 2, low: 1 };
    return tasks
      .filter((t) => {
        if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
        if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;
        if (
          q &&
          !t.title.toLowerCase().includes(q) &&
          !t.subjectName.toLowerCase().includes(q) &&
          !t.code.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) =>
        sortBy === 'priority'
          ? (pRank[b.priority] ?? 1) - (pRank[a.priority] ?? 1)
          : new Date(a.deadline).getTime() - new Date(b.deadline).getTime()
      );
  }, [tasks, priorityFilter, categoryFilter, searchQuery, sortBy]);

  const handleSaveTask = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        ...form,
        estimatedMinutes: Number(form.estimatedMinutes),
        rewardPoints: Number(form.rewardPoints),
        deadline: new Date(form.deadline).toISOString(),
      };
      if (editingTaskId) {
        await apiFetch(`/api/tasks/${editingTaskId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        notify('ok', 'Task updated.');
      } else {
        await apiFetch('/api/tasks', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        notify('ok', 'Task created.');
      }
      setShowFormModal(false);
      setEditingTaskId(null);
      await loadTasks();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Unable to save task.');
    }
  };

  const handleDuplicateTask = async (taskId: string) => {
    try {
      await apiFetch(`/api/tasks/${taskId}/duplicate`, { method: 'POST' });
      notify('ok', 'Task duplicated.');
      await loadTasks();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Duplicate failed.');
    }
  };

  const handleMoveStatus = async (task: TaskRecord, status: TaskRecord['status']) => {
    if (status === 'completed' && !isTaskVerified(task)) {
      notify(
        'err',
        'Upload and verify evidence in Evidence & Reviews before marking this task completed.'
      );
      return;
    }
    try {
      await apiFetch(`/api/tasks/${task.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      notify('ok', `Moved "${task.title}" to ${status.replace('_', ' ')}.`);
      await loadTasks();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not update status.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    try {
      if (confirmDelete.mode === 'single' && confirmDelete.taskId) {
        await apiFetch(`/api/tasks/${confirmDelete.taskId}`, { method: 'DELETE' });
        setActiveTask(null);
        notify('ok', 'Task deleted.');
      } else if (confirmDelete.mode === 'bulk' && selectedIds.length > 0) {
        await apiFetch('/api/tasks/bulk', {
          method: 'POST',
          body: JSON.stringify({ taskIds: selectedIds, action: 'delete' }),
        });
        setSelectedIds([]);
        notify('ok', 'Selected tasks deleted.');
      }
      await loadTasks();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setConfirmDelete(null);
    }
  };

  const handleBulkMove = async (status: TaskRecord['status']) => {
    if (selectedIds.length === 0) return;
    try {
      await apiFetch('/api/tasks/bulk', {
        method: 'POST',
        body: JSON.stringify({ taskIds: selectedIds, action: 'move', status }),
      });
      setSelectedIds([]);
      notify('ok', `Moved selected tasks to ${status.replace('_', ' ')}.`);
      await loadTasks();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Bulk update failed.');
    }
  };

  const handleToggleSubtask = async (subId: string, completed: boolean) => {
    try {
      await apiFetch(`/api/tasks/subtasks/${subId}`, {
        method: 'PATCH',
        body: JSON.stringify({ completed }),
      });
      await loadTasks();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Unable to update subtask.');
    }
  };

  const handleAddSubtask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTask || !newSubtaskText.trim()) return;
    try {
      await apiFetch(`/api/tasks/${activeTask.id}/subtasks`, {
        method: 'POST',
        body: JSON.stringify({ title: newSubtaskText.trim() }),
      });
      setNewSubtaskText('');
      await loadTasks();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Unable to add subtask.');
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const now = new Date();

  const renderCard = (task: TaskRecord) => {
    const overdue = task.status !== 'completed' && new Date(task.deadline) < now;
    const verified = isTaskVerified(task);
    const latestEv = task.evidences[0];
    const colIdx = COLUMNS.findIndex((c) => c.id === task.status);
    const nextCol = colIdx < COLUMNS.length - 1 ? COLUMNS[colIdx + 1] : null;
    const nextBlockedByEvidence = nextCol?.id === 'completed' && !verified;

    return (
      <div
        key={task.id}
        className="bg-white rounded-2xl p-4 border border-[#ECEAF6] shadow-xs hover:border-[#CFC5F2] transition-all space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <Badge tone={task.priority === 'high' ? 'red' : task.priority === 'medium' ? 'gold' : 'green'}>
              {task.priority}
            </Badge>
            <Badge tone="blue">{task.subjectName}</Badge>
          </div>
          <span className="text-[11px] font-bold text-[#8C82A8]">{task.code}</span>
        </div>

        <button
          type="button"
          onClick={() => setActiveTask(task)}
          className="text-left w-full cursor-pointer group"
        >
          <h3 className="text-sm font-bold text-[#1E1633] group-hover:text-[#7139D8] transition-colors">
            {task.title}
          </h3>
          <p className="text-xs text-[#6B6285] mt-1 line-clamp-2">
            {task.description || 'Click to view details or edit evaluation criteria.'}
          </p>
        </button>

        <ProgressBar
          value={task.progress}
          color={task.status === 'completed' ? 'green' : overdue ? 'red' : 'purple'}
          height="sm"
          showLabel
        />

        <div className="flex items-center justify-between gap-2 text-[11px] pt-2 border-t border-[#F2F0F9] flex-wrap">
          <span className={overdue ? 'text-[#D13A54] font-bold' : 'text-[#7C7396]'}>
            {overdue ? 'Overdue · ' : ''}
            {new Date(task.deadline).toLocaleDateString()}
          </span>
          <Badge
            tone={
              verified
                ? 'green'
                : latestEv?.status === 'REJECTED'
                  ? 'red'
                  : latestEv
                    ? 'purple'
                    : 'neutral'
            }
          >
            <FileCheck2 className="w-3 h-3" />
            {verified
              ? 'VERIFIED'
              : latestEv
                ? latestEv.status.replace(/_/g, ' ')
                : 'No Evidence'}
          </Badge>
        </div>

        <div className="flex items-center justify-between pt-1 gap-2">
          <span className="text-[11px] text-[#8C82A8] inline-flex items-center gap-1">
            <Clock className="w-3 h-3" />
            {task.estimatedMinutes}m · +{task.rewardPoints} XP
          </span>
          <div className="flex items-center gap-1">
            {colIdx > 0 && (
              <button
                type="button"
                aria-label={`Move ${task.title} back`}
                onClick={() => void handleMoveStatus(task, COLUMNS[colIdx - 1].id)}
                className="w-7 h-7 rounded-lg border border-[#ECEAF6] flex items-center justify-center text-[#5C5377] hover:bg-[#F1EBFF] cursor-pointer"
                title={`Move to ${COLUMNS[colIdx - 1].label}`}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
            )}
            {nextCol && nextBlockedByEvidence ? (
              <Link
                to={`/evidence?taskId=${task.id}`}
                title="Verify evidence first to complete this task"
                className="inline-flex items-center gap-1 px-2 h-7 rounded-lg bg-[#F1EBFF] text-[#7139D8] text-[10px] font-bold hover:bg-[#E4D8FF]"
              >
                <Lock className="w-3 h-3" /> Verify
              </Link>
            ) : nextCol ? (
              <button
                type="button"
                aria-label={`Move ${task.title} forward`}
                onClick={() => void handleMoveStatus(task, nextCol.id)}
                className="w-7 h-7 rounded-lg border border-[#ECEAF6] flex items-center justify-center text-[#5C5377] hover:bg-[#F1EBFF] cursor-pointer"
                title={`Move to ${nextCol.label}`}
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            ) : null}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#1E1633] tracking-tight">
            My Tasks
          </h1>
          <p className="text-sm text-[#6B6285] mt-0.5">
            Tasks move to Completed only after submitted evidence passes verification.
          </p>
        </div>

        <Button
          variant="primary"
          leftIcon={<Plus className="w-4 h-4" />}
          onClick={openCreateModal}
        >
          New Task
        </Button>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 ${
            feedback.type === 'ok'
              ? 'bg-[#E8F8F1] text-[#1A8F63]'
              : 'bg-[#FEECEF] text-[#D13A54]'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* View Switcher & Filters */}
      <Card padding="sm" className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1">
          {[
            { id: 'board', label: 'Board', icon: Kanban },
            { id: 'list', label: 'List', icon: List },
            { id: 'calendar', label: 'Calendar', icon: CalendarIcon },
            { id: 'timeline', label: 'Timeline', icon: GanttChartSquare },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setViewMode(id as typeof viewMode)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                viewMode === id
                  ? 'bg-[#F1EBFF] text-[#7139D8]'
                  : 'text-[#6B6285] hover:bg-[#F7F6FC]'
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="h-9 px-3 rounded-xl border border-[#E5E1F2] bg-white text-xs font-semibold text-[#38205F]"
          >
            <option value="all">All Categories</option>
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="h-9 px-3 rounded-xl border border-[#E5E1F2] bg-white text-xs font-semibold text-[#38205F]"
          >
            <option value="all">All Priorities</option>
            <option value="high">High Priority</option>
            <option value="medium">Medium Priority</option>
            <option value="low">Low Priority</option>
          </select>

          <select
            aria-label="Sort tasks"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'deadline' | 'priority')}
            className="h-9 px-3 rounded-xl border border-[#E5E1F2] bg-white text-xs font-semibold text-[#38205F]"
          >
            <option value="deadline">Sort: Deadline</option>
            <option value="priority">Sort: Priority</option>
          </select>
        </div>
      </Card>

      {/* Bulk Toolbar (no fake bulk-complete button) */}
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-2xl bg-[#38205F] text-white text-xs">
          <span className="font-semibold">
            {selectedIds.length} task(s) selected · Completion requires individual verified evidence
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="secondary" onClick={() => void handleBulkMove('in_progress')}>
              Move to In Progress
            </Button>
            <Button size="sm" variant="secondary" onClick={() => void handleBulkMove('in_review')}>
              Move to In Review
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setConfirmDelete({ mode: 'bulk' })}
            >
              Delete Selected
            </Button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="h-64 rounded-2xl bg-white animate-pulse" />
      ) : viewMode === 'board' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
          {COLUMNS.map((col) => {
            const colTasks = filteredTasks.filter((t) => t.status === col.id);
            return (
              <div
                key={col.id}
                className="bg-[#F2EFFA]/80 rounded-2xl p-3 border border-[#E7E2F4] space-y-3 min-h-[280px]"
              >
                <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-white border border-dashed border-[#D6CEEE]">
                  <div className="flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full ${col.dot}`} />
                    <span className="text-xs font-bold text-[#1E1633]">{col.label}</span>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#F3F0FA] text-[#7139D8]">
                      {colTasks.length}
                    </span>
                  </div>
                  {col.id !== 'completed' && (
                    <button
                      type="button"
                      aria-label={`Add task in ${col.label}`}
                      onClick={openCreateModal}
                      className="text-[#7C7396] hover:text-[#7139D8] cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <div className="space-y-3">
                  {colTasks.length === 0 ? (
                    <p className="text-xs text-center text-[#8C82A8] py-8">
                      No tasks in {col.label}
                    </p>
                  ) : (
                    colTasks.map(renderCard)
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : viewMode === 'list' ? (
        <Card padding="none" className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#ECEAF6] text-[11px] font-bold uppercase text-[#7C7396] bg-[#FAF9FE]">
                <th className="p-3.5 w-10">Sel</th>
                <th className="p-3.5">Task</th>
                <th className="p-3.5">Category</th>
                <th className="p-3.5">Stage</th>
                <th className="p-3.5">Priority</th>
                <th className="p-3.5">Evidence</th>
                <th className="p-3.5">Deadline</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F0F9] text-xs">
              {filteredTasks.map((t) => {
                const verified = isTaskVerified(t);
                return (
                  <tr key={t.id} className="hover:bg-[#FAF9FE]">
                    <td className="p-3.5">
                      <input
                        type="checkbox"
                        aria-label={`Select ${t.title}`}
                        checked={selectedIds.includes(t.id)}
                        onChange={() => toggleSelect(t.id)}
                      />
                    </td>
                    <td className="p-3.5">
                      <button
                        type="button"
                        onClick={() => setActiveTask(t)}
                        className="text-left font-bold text-[#1E1633] hover:text-[#7139D8] cursor-pointer"
                      >
                        {t.title}
                      </button>
                      <p className="text-[11px] text-[#8C82A8]">
                        {t.code} · {t.subjectName}
                      </p>
                    </td>
                    <td className="p-3.5 capitalize">{t.category.replace(/_/g, ' ')}</td>
                    <td className="p-3.5">
                      <select
                        aria-label={`Change stage for ${t.title}`}
                        value={t.status}
                        onChange={(e) =>
                          void handleMoveStatus(t, e.target.value as TaskRecord['status'])
                        }
                        className="rounded-lg border border-[#E5E1F2] px-2 py-1 text-xs font-semibold bg-white"
                      >
                        {COLUMNS.map((c) => (
                          <option
                            key={c.id}
                            value={c.id}
                            disabled={c.id === 'completed' && !verified}
                          >
                            {c.label}
                            {c.id === 'completed' && !verified ? ' (Requires Evidence)' : ''}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="p-3.5">
                      <Badge tone={t.priority === 'high' ? 'red' : t.priority === 'medium' ? 'gold' : 'green'}>
                        {t.priority}
                      </Badge>
                    </td>
                    <td className="p-3.5">
                      <Link
                        to={`/evidence?taskId=${t.id}`}
                        className="font-semibold text-[#7139D8] hover:underline"
                      >
                        {verified ? 'Verified' : 'Submit Evidence'}
                      </Link>
                    </td>
                    <td className="p-3.5">{new Date(t.deadline).toLocaleDateString()}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      ) : viewMode === 'calendar' ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {filteredTasks.length === 0 ? (
            <Card padding="md">
              <p className="text-xs text-[#7C7396]">No tasks match your current filters.</p>
            </Card>
          ) : (
            Array.from(
              filteredTasks.reduce((map, t) => {
                const key = new Date(t.deadline).toDateString();
                map.set(key, [...(map.get(key) || []), t]);
                return map;
              }, new Map<string, TaskRecord[]>())
            ).map(([dateStr, items]) => (
              <Card key={dateStr} padding="md" className="space-y-3">
                <p className="text-xs font-extrabold text-[#7139D8] uppercase">
                  {dateStr}
                </p>
                {items.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTask(t)}
                    className="w-full text-left p-3 rounded-xl bg-[#FAF9FE] border border-[#ECEAF6] hover:border-[#7139D8] cursor-pointer"
                  >
                    <p className="text-xs font-bold text-[#1E1633]">{t.title}</p>
                    <p className="text-[11px] text-[#7C7396]">
                      {t.subjectName} · {t.status.replace(/_/g, ' ')}
                    </p>
                  </button>
                ))}
              </Card>
            ))
          )}
        </div>
      ) : (
        <Card padding="md" className="space-y-3">
          {filteredTasks.length === 0 ? (
            <p className="text-xs text-[#7C7396]">No tasks to show on timeline.</p>
          ) : (
            filteredTasks.map((t) => (
              <div
                key={t.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#FAF9FE] border border-[#ECEAF6]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-2.5 h-10 rounded-full bg-[#7139D8] shrink-0" />
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => setActiveTask(t)}
                      className="text-sm font-bold text-[#1E1633] hover:text-[#7139D8] truncate block cursor-pointer"
                    >
                      {t.title}
                    </button>
                    <p className="text-xs text-[#7C7396]">
                      Due {new Date(t.deadline).toLocaleString()} · {t.estimatedMinutes}m est.
                    </p>
                  </div>
                </div>
                <div className="w-full sm:w-48">
                  <ProgressBar value={t.progress} height="sm" showLabel />
                </div>
              </div>
            ))
          )}
        </Card>
      )}

      {/* Task Detail Drawer */}
      {activeTask && (
        <div className="fixed inset-0 z-50 flex justify-end bg-[#1E1633]/40 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-white h-full overflow-y-auto p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <Badge tone="purple">{activeTask.code}</Badge>
                <h2 className="text-xl font-extrabold text-[#1E1633] mt-2">
                  {activeTask.title}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close task details"
                onClick={() => setActiveTask(null)}
                className="p-2 rounded-xl hover:bg-[#F7F6FC] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-sm text-[#5C5377]">{activeTask.description}</p>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-[#FAF9FE] border border-[#ECEAF6]">
                <p className="text-[#7C7396]">Difficulty / Priority</p>
                <p className="font-bold capitalize text-[#1E1633] mt-0.5">
                  {activeTask.difficulty} · {activeTask.priority}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-[#FAF9FE] border border-[#ECEAF6]">
                <p className="text-[#7C7396]">Recurring</p>
                <p className="font-bold capitalize text-[#1E1633] mt-0.5 inline-flex items-center gap-1">
                  <Repeat className="w-3.5 h-3.5" />
                  {activeTask.recurringRule}
                </p>
              </div>
              <div className="col-span-2 p-3 rounded-xl bg-[#FAF9FE] border border-[#ECEAF6] space-y-1.5">
                <p className="text-[#7C7396]">Required Evidence</p>
                <p className="font-semibold text-[#1E1633]">
                  {activeTask.requiredEvidence || 'Not configured yet (add criteria for stronger checks)'}
                </p>
                <p className="text-[#7C7396] pt-1">Evaluation Criteria</p>
                <p className="font-semibold text-[#1E1633]">
                  {activeTask.evaluationCriteria || 'Not configured yet (triggers manual review)'}
                </p>
              </div>
            </div>

            {/* Subtasks */}
            <div className="space-y-2.5">
              <p className="text-xs font-bold uppercase tracking-wider text-[#7C7396]">
                Subtasks ({activeTask.subtasks.filter((s) => s.completed).length}/
                {activeTask.subtasks.length})
              </p>
              {activeTask.subtasks.map((sub) => (
                <label
                  key={sub.id}
                  className="flex items-center gap-2.5 p-2.5 rounded-xl bg-[#FAF9FE] border border-[#ECEAF6] cursor-pointer text-xs"
                >
                  <input
                    type="checkbox"
                    checked={sub.completed}
                    onChange={(e) => void handleToggleSubtask(sub.id, e.target.checked)}
                    className="accent-[#7139D8]"
                  />
                  <span className={sub.completed ? 'line-through text-[#8C82A8]' : 'font-medium'}>
                    {sub.title}
                  </span>
                </label>
              ))}

              <form onSubmit={handleAddSubtask} className="flex gap-2">
                <input
                  value={newSubtaskText}
                  onChange={(e) => setNewSubtaskText(e.target.value)}
                  placeholder="Add a subtask step..."
                  className="flex-1 h-9 px-3 rounded-xl border border-[#E5E1F2] text-xs"
                />
                <Button type="submit" size="sm" variant="secondary">
                  Add
                </Button>
              </form>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-4 border-t border-[#ECEAF6]">
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  leftIcon={<Edit3 className="w-3.5 h-3.5" />}
                  onClick={() => openEditModal(activeTask)}
                >
                  Edit
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  leftIcon={<Copy className="w-3.5 h-3.5" />}
                  onClick={() => void handleDuplicateTask(activeTask.id)}
                >
                  Duplicate
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  leftIcon={<Trash2 className="w-3.5 h-3.5 text-[#D13A54]" />}
                  onClick={() => setConfirmDelete({ mode: 'single', taskId: activeTask.id })}
                >
                  Delete
                </Button>
              </div>

              {isTaskVerified(activeTask) ? (
                <Button
                  variant="success"
                  size="sm"
                  leftIcon={<CheckSquare className="w-3.5 h-3.5" />}
                  onClick={() => void handleMoveStatus(activeTask, 'completed')}
                >
                  Mark Completed
                </Button>
              ) : (
                <Link to={`/evidence?taskId=${activeTask.id}`}>
                  <Button
                    variant="primary"
                    size="sm"
                    leftIcon={<FileCheck2 className="w-3.5 h-3.5" />}
                  >
                    Upload Evidence to Complete
                  </Button>
                </Link>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Task Modal */}
      {showFormModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E1633]/40 backdrop-blur-xs p-4">
          <Card padding="lg" className="w-full max-w-lg max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-[#1E1633]">
                {editingTaskId ? 'Edit Academic Task' : 'Create Academic Task'}
              </h2>
              <button
                type="button"
                aria-label="Close task form"
                onClick={() => setShowFormModal(false)}
                className="p-1.5 rounded-lg hover:bg-[#F7F6FC] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveTask} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold mb-1">Title</label>
                <input
                  required
                  minLength={2}
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g., Implement Red-Black Tree Insertion"
                  className="w-full h-10 px-3 rounded-xl border border-[#E5E1F2] text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Subject</label>
                  <input
                    required
                    value={form.subjectName}
                    onChange={(e) => setForm({ ...form, subjectName: e.target.value })}
                    className="w-full h-10 px-3 rounded-xl border border-[#E5E1F2] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Category</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full h-10 px-3 rounded-xl border border-[#E5E1F2] text-sm bg-white"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Priority</label>
                  <select
                    value={form.priority}
                    onChange={(e) => setForm({ ...form, priority: e.target.value })}
                    className="w-full h-10 px-3 rounded-xl border border-[#E5E1F2] text-sm bg-white"
                  >
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Difficulty</label>
                  <select
                    value={form.difficulty}
                    onChange={(e) => setForm({ ...form, difficulty: e.target.value })}
                    className="w-full h-10 px-3 rounded-xl border border-[#E5E1F2] text-sm bg-white"
                  >
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="hard">Hard</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Est. Minutes</label>
                  <input
                    type="number"
                    min={5}
                    max={480}
                    value={form.estimatedMinutes}
                    onChange={(e) => setForm({ ...form, estimatedMinutes: Number(e.target.value) })}
                    className="w-full h-10 px-3 rounded-xl border border-[#E5E1F2] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Recurring</label>
                  <select
                    value={form.recurringRule}
                    onChange={(e) => setForm({ ...form, recurringRule: e.target.value })}
                    className="w-full h-10 px-3 rounded-xl border border-[#E5E1F2] text-sm bg-white"
                  >
                    <option value="none">One-time</option>
                    <option value="daily">Daily</option>
                    <option value="weekly">Weekly</option>
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-semibold mb-1">Deadline</label>
                  <input
                    type="datetime-local"
                    required
                    value={form.deadline}
                    onChange={(e) => setForm({ ...form, deadline: e.target.value })}
                    className="w-full h-10 px-3 rounded-xl border border-[#E5E1F2] text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Required Evidence (what must be submitted)
                </label>
                <input
                  value={form.requiredEvidence}
                  onChange={(e) => setForm({ ...form, requiredEvidence: e.target.value })}
                  placeholder="e.g., Dijkstra benchmark output and graph comparison"
                  className="w-full h-10 px-3 rounded-xl border border-[#E5E1F2] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Evaluation Criteria (key concepts/keywords to verify)
                </label>
                <input
                  value={form.evaluationCriteria}
                  onChange={(e) => setForm({ ...form, evaluationCriteria: e.target.value })}
                  placeholder="e.g., priority queue, negative cycle, runtime table"
                  className="w-full h-10 px-3 rounded-xl border border-[#E5E1F2] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Description</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full p-3 rounded-xl border border-[#E5E1F2] text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setShowFormModal(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary">
                  {editingTaskId ? 'Save Changes' : 'Create Task'}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title={confirmDelete?.mode === 'bulk' ? 'Delete selected tasks?' : 'Delete this task?'}
        description="This action removes the task and its linked subtasks/evidence permanently."
        confirmLabel="Delete"
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  );
};
