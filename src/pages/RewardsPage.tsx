import React, { useCallback, useEffect, useState } from 'react';
import { Award, Flame, Gift, LockOpen, Trophy } from 'lucide-react';
import { apiFetch } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, CardHeader } from '../components/ui/Card';
import { ProgressBar } from '../components/ui/ProgressBar';

interface RewardsPayload {
  profile: { rewardPoints: number; level: number; streakDays: number };
  challenges: Array<{
    id: string;
    title: string;
    description: string;
    period: string;
    targetSteps: number;
    completedSteps: number;
    rewardPoints: number;
    claimed: boolean;
  }>;
  achievements: Array<{
    id: string;
    title: string;
    description: string;
    targetValue: number;
    progress: number;
    rewardPoints: number;
    unlockedAt: string | null;
  }>;
  leaderboard: Array<{
    userId: string;
    name: string;
    course: string;
    rewardPoints: number;
    streakDays: number;
    level: number;
  }>;
  catalog: Array<{ id: string; title: string; cost: number; category: string }>;
  unlockHistory: Array<{
    id: string;
    dateKey: string;
    earnedMinutes: number;
    weightedCompletion: number;
    dailyTarget: number;
  }>;
}

export const RewardsPage: React.FC = () => {
  const { refreshUser } = useAuth();
  const [data, setData] = useState<RewardsPayload | null>(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    try {
      setErr('');
      const res = await apiFetch<RewardsPayload>('/api/rewards');
      setData(res);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to load rewards.');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const claimChallenge = async (id: string) => {
    setErr('');
    setMsg('');
    try {
      await apiFetch(`/api/rewards/challenges/${id}/claim`, { method: 'POST' });
      setMsg('Challenge XP claimed!');
      window.dispatchEvent(new CustomEvent('fu:data-updated'));
      await Promise.all([load(), refreshUser()]);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not claim challenge.');
    }
  };

  const redeem = async (rewardId: string) => {
    setErr('');
    setMsg('');
    try {
      const res = await apiFetch<{ redeemed: { title: string } }>('/api/rewards/redeem', {
        method: 'POST',
        body: JSON.stringify({ rewardId }),
      });
      setMsg(`Redeemed: ${res.redeemed.title}`);
      window.dispatchEvent(new CustomEvent('fu:data-updated'));
      await Promise.all([load(), refreshUser()]);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not redeem reward.');
    }
  };

  if (!data) {
    return err ? (
      <Card padding="lg" className="text-center space-y-3">
        <p className="text-sm font-bold text-[#D13A54]">{err}</p>
        <Button onClick={() => void load()}>Retry</Button>
      </Card>
    ) : (
      <div className="h-64 rounded-2xl bg-white animate-pulse" />
    );
  }

  const nextLevelTarget = data.profile.level * 300;
  const levelPct = Math.min(100, Math.round((data.profile.rewardPoints / nextLevelTarget) * 100));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#1E1633] tracking-tight">
          Rewards &amp; Achievements
        </h1>
        <p className="text-sm text-[#6B6285]">
          Earned exclusively from verified coursework, focus blocks, and streak consistency.
        </p>
      </div>

      {msg && (
        <div className="p-3 rounded-xl bg-[#E8F8F1] text-[#1A8F63] text-xs font-semibold">
          {msg}
        </div>
      )}
      {err && (
        <div className="p-3 rounded-xl bg-[#FEECEF] text-[#D13A54] text-xs font-semibold">
          {err}
        </div>
      )}

      {/* Hero */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card
          padding="lg"
          className="md:col-span-2 bg-gradient-to-r from-[#38205F] to-[#7139D8] text-white border-none space-y-4"
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs uppercase tracking-wider text-white/75 font-semibold">
                Verified Student XP
              </p>
              <p className="text-4xl font-extrabold flex items-center gap-2 mt-1">
                <Award className="w-8 h-8 text-[#F3B64A]" />
                {data.profile.rewardPoints.toLocaleString()} pts
              </p>
            </div>
            <Badge tone="gold">Level {data.profile.level}</Badge>
          </div>
          <ProgressBar value={levelPct} color="gold" height="md" />
          <p className="text-xs text-white/80">
            {Math.max(0, nextLevelTarget - data.profile.rewardPoints)} pts until Level{' '}
            {data.profile.level + 1}
          </p>
        </Card>

        <Card padding="lg" className="flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <Badge tone="gold">Streak</Badge>
            <Flame className="w-5 h-5 text-[#F3B64A]" />
          </div>
          <div>
            <p className="text-3xl font-extrabold text-[#1E1633]">
              {data.profile.streakDays} Days
            </p>
            <p className="text-xs text-[#6B6285] mt-1">
              Consistent verified daily study momentum
            </p>
          </div>
          <Badge tone="green">Active</Badge>
        </Card>
      </div>

      {/* Achievements & Challenges */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <Card padding="md" className="lg:col-span-7 space-y-3">
          <CardHeader
            title="Challenges"
            subtitle="Daily & weekly study goals"
            action={<Trophy className="w-4.5 h-4.5 text-[#F3B64A]" />}
          />
          {data.challenges.map((ch) => (
            <div
              key={ch.id}
              className="p-3.5 rounded-2xl bg-[#FAF9FE] border border-[#ECEAF6] space-y-2"
            >
              <div className="flex items-center justify-between">
                <div>
                  <Badge tone="purple">{ch.period}</Badge>
                  <p className="text-sm font-bold text-[#1E1633] mt-1">{ch.title}</p>
                  <p className="text-xs text-[#6B6285]">{ch.description}</p>
                </div>
                <Badge tone="gold">+{ch.rewardPoints} pts</Badge>
              </div>
              <ProgressBar
                value={Math.min(100, Math.round((ch.completedSteps / ch.targetSteps) * 100))}
                height="sm"
              />
              <div className="flex items-center justify-between text-xs">
                <span>
                  {ch.completedSteps}/{ch.targetSteps}
                </span>
                {ch.claimed ? (
                  <Badge tone="green">Claimed</Badge>
                ) : (
                  <Button
                    size="sm"
                    disabled={ch.completedSteps < ch.targetSteps}
                    onClick={() => void claimChallenge(ch.id)}
                  >
                    Claim Reward
                  </Button>
                )}
              </div>
            </div>
          ))}
        </Card>

        <Card padding="md" className="lg:col-span-5 space-y-3">
          <CardHeader title="Leaderboard" subtitle="Top campus contributors" />
          {data.leaderboard.map((row, idx) => (
            <div
              key={row.userId}
              className="flex items-center justify-between p-3 rounded-xl bg-[#FAF9FE] border border-[#ECEAF6] text-xs"
            >
              <div className="flex items-center gap-2.5">
                <span className="font-extrabold text-[#7139D8]">#{idx + 1}</span>
                <div>
                  <p className="font-bold text-[#1E1633]">{row.name}</p>
                  <p className="text-[11px] text-[#7C7396]">
                    Lv.{row.level} · {row.streakDays}d streak
                  </p>
                </div>
              </div>
              <Badge tone="gold">{row.rewardPoints} pts</Badge>
            </div>
          ))}
        </Card>
      </div>

      {/* Achievements & Redeemable Catalog */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card padding="md" className="space-y-3">
          <CardHeader title="Achievements" />
          {data.achievements.map((a) => (
            <div
              key={a.id}
              className="p-3.5 rounded-2xl bg-[#FAF9FE] border border-[#ECEAF6] space-y-2"
            >
              <div className="flex items-center justify-between">
                <p className="text-sm font-bold text-[#1E1633]">{a.title}</p>
                <Badge tone={a.unlockedAt ? 'green' : 'neutral'}>
                  {a.unlockedAt ? 'Unlocked' : 'In Progress'}
                </Badge>
              </div>
              <p className="text-xs text-[#6B6285]">{a.description}</p>
              <ProgressBar
                value={Math.min(100, Math.round((a.progress / a.targetValue) * 100))}
                color={a.unlockedAt ? 'green' : 'purple'}
                height="sm"
              />
            </div>
          ))}
        </Card>

        <Card padding="md" className="space-y-3">
          <CardHeader
            title="Redeemable Passes"
            action={<Gift className="w-4.5 h-4.5 text-[#7139D8]" />}
          />
          {data.catalog.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between p-3.5 rounded-2xl bg-[#FAF9FE] border border-[#ECEAF6]"
            >
              <div>
                <p className="text-sm font-bold text-[#1E1633]">{item.title}</p>
                <p className="text-xs text-[#B97B12] font-semibold">
                  {item.cost} pts · {item.category}
                </p>
              </div>
              <Button
                size="sm"
                variant="secondary"
                disabled={data.profile.rewardPoints < item.cost}
                onClick={() => void redeem(item.id)}
              >
                Redeem
              </Button>
            </div>
          ))}

          {data.unlockHistory.length > 0 && (
            <div className="pt-3 border-t border-[#ECEAF6] space-y-2">
              <p className="text-xs font-bold text-[#38205F]">
                Recent Entertainment Unlocks
              </p>
              {data.unlockHistory.map((h) => (
                <div
                  key={h.id}
                  className="flex items-center justify-between text-xs text-[#5C5377]"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <LockOpen className="w-3.5 h-3.5 text-[#24B47E]" />
                    {h.dateKey} ({h.weightedCompletion}% / {h.dailyTarget}%)
                  </span>
                  <span className="font-bold">{h.earnedMinutes}m</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};
