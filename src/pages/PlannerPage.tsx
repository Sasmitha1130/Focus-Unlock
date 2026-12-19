import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  Check,
  Clock,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { apiFetch } from '../services/api';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, CardHeader } from '../components/ui/Card';

interface ScheduleBlock {
  id: string;
  title: string;
  subjectName: string;
  dateKey: string;
  startTime: string;
  endTime: string;
  blockType: 'study' | 'break' | 'unlock_window';
  plannedMinutes: number;
  actualMinutes: number;
  completed: boolean;
  isAiGenerated: boolean;
}

export const PlannerPage: React.FC = () => {
  const todayKey = new Date().toISOString().slice(0, 10);
  const [dateKey, setDateKey] = useState(todayKey);
  const [availableHours, setAvailableHours] = useState(4);
  const [startTime, setStartTime] = useState('09:00');
  const [blocks, setBlocks] = useState<ScheduleBlock[]>([]);
  const [overloadWarning, setOverloadWarning] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [generating, setGenerating] = useState(false);

  const [newTitle, setNewTitle] = useState('');
  const [newStart, setNewStart] = useState('17:00');
  const [newEnd, setNewEnd] = useState('17:45');

  const loadSchedule = useCallback(async () => {
    try {
      const res = await apiFetch<{ schedules: ScheduleBlock[] }>(
        `/api/planner?dateKey=${dateKey}`
      );
      setBlocks(res.schedules);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to load schedule.');
    }
  }, [dateKey]);

  useEffect(() => {
    void loadSchedule();
  }, [loadSchedule]);

  const handleGenerate = async () => {
    setGenerating(true);
    setErr('');
    setMsg('');
    try {
      const res = await apiFetch<{
        schedules: ScheduleBlock[];
        overloadWarning: string | null;
      }>('/api/planner/generate', {
        method: 'POST',
        body: JSON.stringify({ dateKey, availableHours, startTime }),
      });
      setOverloadWarning(res.overloadWarning);
      setMsg('Schedule generated with rule-based priority & deadline algorithm (not live LLM).');
      await loadSchedule();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to generate schedule.');
    } finally {
      setGenerating(false);
    }
  };

  const handleRescheduleUnfinished = async () => {
    setErr('');
    setMsg('');
    try {
      const res = await apiFetch<{ movedCount: number; toDateKey: string }>(
        '/api/planner/reschedule-unfinished',
        { method: 'POST', body: JSON.stringify({ fromDateKey: dateKey }) }
      );
      setMsg(`Moved ${res.movedCount} unfinished study block(s) to ${res.toDateKey}.`);
      await loadSchedule();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to reschedule blocks.');
    }
  };

  const handleAddManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setErr('');
    setMsg('');
    try {
      await apiFetch('/api/planner/blocks', {
        method: 'POST',
        body: JSON.stringify({
          title: newTitle.trim(),
          subjectName: 'Custom Study',
          dateKey,
          startTime: newStart,
          endTime: newEnd,
          plannedMinutes: 45,
          blockType: 'study',
        }),
      });
      setNewTitle('');
      setMsg('Custom block added.');
      await loadSchedule();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Could not add block (check overlap).');
    }
  };

  const handleToggleBlock = async (block: ScheduleBlock) => {
    setErr('');
    try {
      await apiFetch(`/api/planner/blocks/${block.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          completed: !block.completed,
          actualMinutes: !block.completed ? block.plannedMinutes : 0,
        }),
      });
      await loadSchedule();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to update schedule block.');
    }
  };

  const handleDeleteBlock = async (id: string) => {
    setErr('');
    try {
      await apiFetch(`/api/planner/blocks/${id}`, { method: 'DELETE' });
      await loadSchedule();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to delete schedule block.');
    }
  };

  const plannedTotal = blocks
    .filter((b) => b.blockType === 'study')
    .reduce((s, b) => s + b.plannedMinutes, 0);
  const actualTotal = blocks
    .filter((b) => b.blockType === 'study')
    .reduce((s, b) => s + b.actualMinutes, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#1E1633] tracking-tight">
            Smart Planner
          </h1>
          <p className="text-sm text-[#6B6285] mt-0.5">
            Priority &amp; deadline-aware scheduler with overlap protection, breaks, and rescheduling.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="purple">
            Planned: {plannedTotal}m · Actual: {actualTotal}m
          </Badge>
          <Button
            size="sm"
            variant="outline"
            rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
            onClick={() => void handleRescheduleUnfinished()}
          >
            Move Unfinished to Tomorrow
          </Button>
        </div>
      </div>

      {msg && <div className="p-3 rounded-xl bg-[#E8F8F1] text-[#1A8F63] text-xs font-semibold">{msg}</div>}
      {err && <div className="p-3 rounded-xl bg-[#FEECEF] text-[#D13A54] text-xs font-semibold">{err}</div>}

      <Card padding="md" className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
        <div>
          <label className="block text-xs font-semibold text-[#4B4168] mb-1">Date</label>
          <input
            type="date"
            value={dateKey}
            onChange={(e) => setDateKey(e.target.value)}
            className="w-full h-10 px-3 rounded-xl border border-[#E5E1F2] text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-[#4B4168] mb-1">Available Study Hours</label>
          <input
            type="number"
            min={1}
            max={12}
            value={availableHours}
            onChange={(e) => setAvailableHours(Number(e.target.value))}
            className="w-full h-10 px-3 rounded-xl border border-[#E5E1F2] text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-[#4B4168] mb-1">Start Time</label>
          <input
            type="time"
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
            className="w-full h-10 px-3 rounded-xl border border-[#E5E1F2] text-sm"
          />
        </div>
        <Button
          variant="primary"
          disabled={generating}
          onClick={() => void handleGenerate()}
          leftIcon={<Sparkles className="w-4 h-4" />}
        >
          {generating ? 'Generating...' : 'Auto-Generate Plan'}
        </Button>
      </Card>

      {overloadWarning && (
        <div className="flex items-center gap-2.5 p-3.5 rounded-2xl bg-[#FEF6E6] border border-[#FCE4B4] text-xs font-semibold text-[#B97B12]">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          {overloadWarning}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <Card padding="md" className="lg:col-span-8 space-y-3">
          <CardHeader
            title={`Daily Timeline (${dateKey})`}
            subtitle="Rule-based algorithm schedule (prevents overlapping manual blocks)"
            action={<CalendarClock className="w-4.5 h-4.5 text-[#7139D8]" />}
          />

          {blocks.length === 0 ? (
            <p className="text-xs text-[#7C7396] py-8 text-center">
              No blocks for {dateKey}. Click Auto-Generate Plan or add a block manually.
            </p>
          ) : (
            <div className="space-y-2.5">
              {blocks.map((block) => (
                <div
                  key={block.id}
                  className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl border ${
                    block.blockType === 'break'
                      ? 'bg-[#F7F6FC] border-[#ECEAF6]'
                      : block.blockType === 'unlock_window'
                        ? 'bg-[#E8F8F1]/60 border-[#C9EEDF]'
                        : 'bg-white border-[#ECEAF6]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      aria-label={`Toggle ${block.title}`}
                      onClick={() => void handleToggleBlock(block)}
                      className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 cursor-pointer ${
                        block.completed
                          ? 'bg-[#24B47E] border-[#24B47E] text-white'
                          : 'border-[#CFC8E6] bg-white'
                      }`}
                    >
                      {block.completed && <Check className="w-3.5 h-3.5" />}
                    </button>
                    <div className="min-w-0">
                      <p
                        className={`text-sm font-bold truncate ${
                          block.completed ? 'line-through text-[#8C82A8]' : 'text-[#1E1633]'
                        }`}
                      >
                        {block.title}
                      </p>
                      <p className="text-xs text-[#7C7396] flex items-center gap-1.5">
                        <Clock className="w-3 h-3" />
                        {block.startTime} – {block.endTime} · {block.plannedMinutes}m
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {block.isAiGenerated && <Badge tone="purple">Rule-Based Plan</Badge>}
                    <button
                      type="button"
                      aria-label={`Delete ${block.title}`}
                      onClick={() => void handleDeleteBlock(block.id)}
                      className="p-1.5 rounded-lg text-[#8C82A8] hover:text-[#D13A54] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card padding="md" className="lg:col-span-4 space-y-4">
          <CardHeader title="Add Custom Block" subtitle="Checks for time conflicts automatically" />
          <form onSubmit={handleAddManual} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Block Title</label>
              <input
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g., Revise Graph Algorithms"
                className="w-full h-10 px-3 rounded-xl border border-[#E5E1F2] text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold mb-1">Start</label>
                <input
                  type="time"
                  value={newStart}
                  onChange={(e) => setNewStart(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#E5E1F2] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">End</label>
                <input
                  type="time"
                  value={newEnd}
                  onChange={(e) => setNewEnd(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#E5E1F2] text-sm"
                />
              </div>
            </div>
            <Button type="submit" variant="secondary" className="w-full" leftIcon={<Plus className="w-4 h-4" />}>
              Add to Timeline
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
};
