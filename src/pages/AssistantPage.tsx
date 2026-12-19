import React, { useEffect, useState } from 'react';
import { CalendarPlus, PlusCircle, Send, Sparkles, Trash2 } from 'lucide-react';
import { apiFetch } from '../services/api';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';

interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  mode?: 'AI' | 'DEMO';
  suggestedTask?: {
    title: string;
    subjectName: string;
    category: string;
    priority: 'high' | 'medium' | 'low';
    difficulty: 'easy' | 'medium' | 'hard';
    estimatedMinutes: number;
  };
  suggestedBlock?: {
    title: string;
    subjectName: string;
    startTime: string;
    endTime: string;
    plannedMinutes: number;
  };
}

export const AssistantPage: React.FC = () => {
  const [modeLabel, setModeLabel] = useState<'AI' | 'DEMO'>('DEMO');
  const [prompts, setPrompts] = useState<string[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [actionMsg, setActionMsg] = useState('');
  const [err, setErr] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    void Promise.all([
      apiFetch<{ mode: 'AI' | 'DEMO'; suggestedPrompts: string[] }>('/api/assistant/status'),
      apiFetch<{ messages: ChatMessage[] }>('/api/assistant/history'),
    ])
      .then(([statusRes, histRes]) => {
        setModeLabel(statusRes.mode);
        setPrompts(statusRes.suggestedPrompts);
        if (histRes.messages.length > 0) {
          setMessages(histRes.messages);
        } else {
          setMessages([
            {
              id: 'welcome',
              sender: 'assistant',
              text: 'Hi! Ask me to plan your study blocks, break down an assignment, check your unlock target progress, or suggest a revision strategy.',
              mode: statusRes.mode,
            },
          ]);
        }
      })
      .catch((e: unknown) => {
        setErr(e instanceof Error ? e.message : 'Failed to load assistant history.');
      });
  }, []);

  const sendMessage = async (text: string) => {
    if (!text.trim() || sending) return;
    setErr('');
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      sender: 'user',
      text: text.trim(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setSending(true);
    try {
      const res = await apiFetch<{
        id: string;
        mode: 'AI' | 'DEMO';
        reply: string;
        suggestedTask?: ChatMessage['suggestedTask'];
        suggestedBlock?: ChatMessage['suggestedBlock'];
      }>('/api/assistant/chat', {
        method: 'POST',
        body: JSON.stringify({ message: userMsg.text }),
      });

      setMessages((prev) => [
        ...prev,
        {
          id: res.id || `a-${Date.now()}`,
          sender: 'assistant',
          text: res.reply,
          mode: res.mode,
          suggestedTask: res.suggestedTask,
          suggestedBlock: res.suggestedBlock,
        },
      ]);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to send message.');
    } finally {
      setSending(false);
    }
  };

  const clearHistory = async () => {
    setErr('');
    try {
      await apiFetch('/api/assistant/history', { method: 'DELETE' });
      setMessages([
        {
          id: 'welcome',
          sender: 'assistant',
          text: 'Chat history cleared. Ask a new question to get started!',
          mode: modeLabel,
        },
      ]);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not clear chat history.');
    } finally {
      setConfirmClear(false);
    }
  };

  const addSuggestedTask = async (task: NonNullable<ChatMessage['suggestedTask']>) => {
    try {
      await apiFetch('/api/tasks', {
        method: 'POST',
        body: JSON.stringify({
          ...task,
          deadline: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
        }),
      });
      setActionMsg(`Added "${task.title}" to My Tasks!`);
      window.dispatchEvent(new CustomEvent('fu:data-updated'));
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not add task.');
    }
  };

  const addSuggestedBlock = async (block: NonNullable<ChatMessage['suggestedBlock']>) => {
    try {
      await apiFetch('/api/planner/blocks', {
        method: 'POST',
        body: JSON.stringify({
          ...block,
          dateKey: new Date().toISOString().slice(0, 10),
          blockType: 'study',
        }),
      });
      setActionMsg(`Added "${block.title}" to today's Smart Planner!`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not add block (may overlap an existing slot).');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#1E1633] tracking-tight">
            AI Study Assistant
          </h1>
          <p className="text-sm text-[#6B6285]">
            Persistent study chat linked to your live tasks and unlock progress.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone={modeLabel === 'AI' ? 'green' : 'gold'}>
            {modeLabel === 'AI' ? 'Live LLM Connected' : 'Demo Mode (Rule-Based Fallback)'}
          </Badge>
          <Button
            size="sm"
            variant="outline"
            leftIcon={<Trash2 className="w-3.5 h-3.5" />}
            onClick={() => setConfirmClear(true)}
          >
            Clear History
          </Button>
        </div>
      </div>

      {actionMsg && (
        <div className="p-3 rounded-xl bg-[#E8F8F1] text-[#1A8F63] text-xs font-semibold">
          {actionMsg}
        </div>
      )}
      {err && (
        <div className="p-3 rounded-xl bg-[#FEECEF] text-[#D13A54] text-xs font-semibold">
          {err}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <Card padding="md" className="lg:col-span-4 space-y-3">
          <p className="text-xs font-bold uppercase tracking-wider text-[#7C7396]">
            Suggested Prompts
          </p>
          <div className="space-y-2">
            {prompts.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => void sendMessage(p)}
                className="w-full text-left p-3 rounded-xl bg-[#FAF9FE] border border-[#ECEAF6] hover:border-[#7139D8] text-xs font-semibold text-[#38205F] cursor-pointer transition-colors"
              >
                {p}
              </button>
            ))}
          </div>
        </Card>

        <Card padding="lg" className="lg:col-span-8 flex flex-col min-h-[480px]">
          <div className="flex items-center gap-2 pb-3 border-b border-[#ECEAF6]">
            <div className="w-8 h-8 rounded-xl bg-[#F1EBFF] text-[#7139D8] flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <p className="text-sm font-bold text-[#1E1633]">
                Focus Unlock Study Copilot
              </p>
              <p className="text-[11px] text-[#7C7396]">
                Chat history saved to database
              </p>
            </div>
          </div>

          <div className="flex-1 py-4 space-y-4 overflow-y-auto max-h-[380px]">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${m.sender === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-lg px-4 py-3 rounded-2xl text-xs sm:text-sm leading-relaxed ${
                    m.sender === 'user'
                      ? 'bg-[#7139D8] text-white rounded-br-sm'
                      : 'bg-[#FAF9FE] border border-[#ECEAF6] text-[#1E1633] rounded-bl-sm'
                  }`}
                >
                  {m.text}
                </div>

                {m.suggestedTask && (
                  <Button
                    size="sm"
                    variant="secondary"
                    className="mt-2"
                    leftIcon={<PlusCircle className="w-3.5 h-3.5" />}
                    onClick={() => void addSuggestedTask(m.suggestedTask!)}
                  >
                    Create Task: {m.suggestedTask.title}
                  </Button>
                )}

                {m.suggestedBlock && (
                  <Button
                    size="sm"
                    variant="secondary"
                    className="mt-2"
                    leftIcon={<CalendarPlus className="w-3.5 h-3.5" />}
                    onClick={() => void addSuggestedBlock(m.suggestedBlock!)}
                  >
                    Add Block ({m.suggestedBlock.startTime}–{m.suggestedBlock.endTime})
                  </Button>
                )}
              </div>
            ))}
            {sending && <p className="text-xs text-[#7C7396] italic">Generating response...</p>}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(input);
            }}
            className="pt-3 border-t border-[#ECEAF6] flex items-center gap-2"
          >
            <input
              aria-label="Ask Study Assistant"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about your tasks, schedule, or study strategies..."
              className="flex-1 h-11 px-4 rounded-xl bg-[#F7F6FC] border border-[#ECEAF6] text-sm focus:outline-none focus:border-[#7139D8]"
            />
            <Button
              type="submit"
              variant="primary"
              disabled={sending || !input.trim()}
              rightIcon={<Send className="w-4 h-4" />}
            >
              Send
            </Button>
          </form>
        </Card>
      </div>

      <ConfirmDialog
        open={confirmClear}
        title="Clear chat history?"
        description="This permanently removes your saved Study Assistant messages."
        confirmLabel="Clear"
        onConfirm={() => void clearHistory()}
        onCancel={() => setConfirmClear(false)}
      />
    </div>
  );
};
