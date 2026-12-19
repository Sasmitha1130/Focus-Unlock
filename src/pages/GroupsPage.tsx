import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Plus, Sparkles, UserPlus, Users, X } from 'lucide-react';
import { apiFetch } from '../services/api';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, CardHeader } from '../components/ui/Card';

interface GroupItem {
  id: string;
  name: string;
  description: string;
  topic: string;
  inviteCode: string;
  isMember: boolean;
  memberCount: number;
  memberships: Array<{
    userId: string;
    role: string;
    user: {
      id: string;
      email?: string;
      profile: {
        name: string;
        rewardPoints: number;
        streakDays: number;
        reviewReliabilityScore: number;
      } | null;
    };
  }>;
  challenges: Array<{
    id: string;
    title: string;
    description: string;
    targetMinutes: number;
    rewardPoints: number;
  }>;
}

interface FriendsPayload {
  friends: Array<{
    friendshipId: string;
    user: { id: string; email: string; profile: { name: string; course: string; rewardPoints: number; streakDays: number } | null };
  }>;
  incomingRequests: Array<{
    id: string;
    requester: { email: string; profile: { name: string } | null };
  }>;
  outgoingRequests: Array<{
    id: string;
    addressee: { email: string; profile: { name: string } | null };
  }>;
}

export const GroupsPage: React.FC = () => {
  const [groups, setGroups] = useState<GroupItem[]>([]);
  const [friendsData, setFriendsData] = useState<FriendsPayload | null>(null);
  const [inviteCode, setInviteCode] = useState('');
  const [friendEmail, setFriendEmail] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [topic, setTopic] = useState('Algorithms');
  const [description, setDescription] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const loadAll = useCallback(async () => {
    try {
      const [gRes, fRes] = await Promise.all([
        apiFetch<{ groups: GroupItem[] }>('/api/groups'),
        apiFetch<FriendsPayload>('/api/groups/friends'),
      ]);
      setGroups(gRes.groups);
      setFriendsData(fRes);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to load groups and friends.');
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleJoin = async (payload: { groupId?: string; inviteCode?: string }) => {
    setErr('');
    setMsg('');
    try {
      await apiFetch('/api/groups/join', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setInviteCode('');
      setMsg('Joined study circle!');
      await loadAll();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to join group');
    }
  };

  const handleLeave = async (groupId: string) => {
    setErr('');
    setMsg('');
    try {
      await apiFetch(`/api/groups/${groupId}/leave`, { method: 'POST' });
      setMsg('Left study group.');
      await loadAll();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to leave group.');
    }
  };

  const handleFriendRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!friendEmail.trim()) return;
    setErr('');
    setMsg('');
    try {
      await apiFetch('/api/groups/friends/request', {
        method: 'POST',
        body: JSON.stringify({ email: friendEmail.trim() }),
      });
      setFriendEmail('');
      setMsg('Friend request sent!');
      await loadAll();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Could not send request.');
    }
  };

  const handleRespondFriend = async (id: string, action: 'ACCEPTED' | 'DECLINED') => {
    setErr('');
    try {
      await apiFetch(`/api/groups/friends/${id}/respond`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      await loadAll();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to respond to friend request.');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      await apiFetch('/api/groups', {
        method: 'POST',
        body: JSON.stringify({ name, topic, description }),
      });
      setName('');
      setDescription('');
      setShowCreate(false);
      setMsg('Study group created!');
      await loadAll();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Unable to create group.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#1E1633] tracking-tight">
            Groups, Friends &amp; Accountability
          </h1>
          <p className="text-sm text-[#6B6285]">
            Private study tasks/evidence are never exposed without an explicit review request.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link to="/evidence">
            <Button variant="outline" size="md">
              Peer Review Queue
            </Button>
          </Link>
          <Button
            variant="primary"
            size="md"
            leftIcon={<Plus className="w-4 h-4" />}
            onClick={() => setShowCreate(true)}
          >
            Create Group
          </Button>
        </div>
      </div>

      {msg && <div className="p-3 rounded-xl bg-[#E8F8F1] text-[#1A8F63] text-xs font-semibold">{msg}</div>}
      {err && <div className="p-3 rounded-xl bg-[#FEECEF] text-[#D13A54] text-xs font-semibold">{err}</div>}

      {/* Friends Accountability Panel */}
      <Card padding="md" className="space-y-4">
        <CardHeader
          title="Accountability Friends"
          subtitle="Connect with classmates by email (try diya@focusunlock.edu)"
          action={<UserPlus className="w-4.5 h-4.5 text-[#7139D8]" />}
        />

        <form onSubmit={handleFriendRequest} className="flex flex-col sm:flex-row gap-2">
          <input
            type="email"
            required
            value={friendEmail}
            onChange={(e) => setFriendEmail(e.target.value)}
            placeholder="classmate@focusunlock.edu"
            className="flex-1 h-9 px-3 rounded-xl border border-[#E5E1F2] text-xs"
          />
          <Button type="submit" size="sm" variant="secondary">
            Send Friend Request
          </Button>
        </form>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-[#FAF9FE] border border-[#ECEAF6] space-y-2">
            <p className="font-bold text-[#38205F]">Friends ({friendsData?.friends.length ?? 0})</p>
            {friendsData?.friends.length === 0 ? (
              <p className="text-[#7C7396]">No accepted friends yet.</p>
            ) : (
              friendsData?.friends.map((f) => (
                <div key={f.friendshipId} className="flex items-center justify-between">
                  <span className="font-semibold">{f.user.profile?.name || f.user.email}</span>
                  <Badge tone="gold">{f.user.profile?.rewardPoints ?? 0} pts</Badge>
                </div>
              ))
            )}
          </div>

          <div className="p-3 rounded-xl bg-[#FAF9FE] border border-[#ECEAF6] space-y-2">
            <p className="font-bold text-[#38205F]">
              Incoming ({friendsData?.incomingRequests.length ?? 0})
            </p>
            {friendsData?.incomingRequests.length === 0 ? (
              <p className="text-[#7C7396]">None pending.</p>
            ) : (
              friendsData?.incomingRequests.map((r) => (
                <div key={r.id} className="flex items-center justify-between gap-2">
                  <span className="truncate">{r.requester.profile?.name || r.requester.email}</span>
                  <div className="flex gap-1">
                    <Button size="sm" variant="success" onClick={() => void handleRespondFriend(r.id, 'ACCEPTED')}>
                      <Check className="w-3 h-3" />
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => void handleRespondFriend(r.id, 'DECLINED')}>
                      <X className="w-3 h-3" />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="p-3 rounded-xl bg-[#FAF9FE] border border-[#ECEAF6] space-y-2">
            <p className="font-bold text-[#38205F]">
              Sent ({friendsData?.outgoingRequests.length ?? 0})
            </p>
            {friendsData?.outgoingRequests.length === 0 ? (
              <p className="text-[#7C7396]">None pending.</p>
            ) : (
              friendsData?.outgoingRequests.map((r) => (
                <p key={r.id} className="text-[#6B6285]">
                  {r.addressee.profile?.name || r.addressee.email} (Pending)
                </p>
              ))
            )}
          </div>
        </div>
      </Card>

      {/* Join by Invite Code */}
      <Card padding="md" className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-xs">
          <Users className="w-4.5 h-4.5 text-[#7139D8]" />
          <span className="font-semibold text-[#38205F]">
            Join a group via invite code (Demo codes: <code className="font-bold">CSE505</code>,{' '}
            <code className="font-bold">ML2026</code>)
          </span>
        </div>
        <div className="flex items-center gap-2">
          <input
            value={inviteCode}
            onChange={(e) => setInviteCode(e.target.value)}
            placeholder="Enter invite code"
            className="h-9 px-3 rounded-xl border border-[#E5E1F2] text-xs uppercase"
          />
          <Button size="sm" variant="secondary" onClick={() => void handleJoin({ inviteCode })}>
            Join Code
          </Button>
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {groups.map((g) => (
          <Card key={g.id} padding="md" className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge tone="purple">{g.topic}</Badge>
                  <Badge tone="neutral">Code: {g.inviteCode}</Badge>
                </div>
                <h2 className="text-lg font-extrabold text-[#1E1633] mt-2">{g.name}</h2>
                <p className="text-xs text-[#6B6285] mt-0.5">{g.description}</p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {g.isMember ? (
                  <>
                    <Badge tone="green">Member ({g.memberCount})</Badge>
                    <Button size="sm" variant="ghost" onClick={() => void handleLeave(g.id)}>
                      Leave
                    </Button>
                  </>
                ) : (
                  <Button size="sm" variant="primary" onClick={() => void handleJoin({ groupId: g.id })}>
                    Join
                  </Button>
                )}
              </div>
            </div>

            {g.challenges.length > 0 && (
              <div className="p-3 rounded-xl bg-gradient-to-r from-[#38205F] to-[#7139D8] text-white space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-white/75 flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-[#F3B64A]" />
                  Group Challenge
                </p>
                <p className="text-sm font-bold">{g.challenges[0].title}</p>
                <p className="text-xs text-white/80">{g.challenges[0].description}</p>
              </div>
            )}

            <div className="space-y-2">
              <p className="text-xs font-bold text-[#38205F] flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-[#7139D8]" />
                Members &amp; Leaderboard
              </p>
              {g.memberships.map((m) => (
                <div
                  key={m.userId}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-[#FAF9FE] border border-[#ECEAF6] text-xs"
                >
                  <div>
                    <p className="font-bold text-[#1E1633]">
                      {m.user.profile?.name || 'Student'}
                    </p>
                    <p className="text-[11px] text-[#7C7396]">
                      {m.role} · {m.user.profile?.streakDays ?? 0}d streak
                    </p>
                  </div>
                  <Badge tone="gold">{m.user.profile?.rewardPoints ?? 0} pts</Badge>
                </div>
              ))}
            </div>
          </Card>
        ))}
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E1633]/40 backdrop-blur-xs p-4">
          <Card padding="lg" className="w-full max-w-md space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-[#1E1633]">Create Study Circle</h2>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="p-1.5 rounded-lg hover:bg-[#F7F6FC] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3">
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Group name (e.g., OS Study Hub)"
                className="w-full h-10 px-3 rounded-xl border border-[#E5E1F2] text-sm"
              />
              <input
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Topic / Subject"
                className="w-full h-10 px-3 rounded-xl border border-[#E5E1F2] text-sm"
              />
              <textarea
                required
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Shared study goals..."
                className="w-full p-3 rounded-xl border border-[#E5E1F2] text-sm"
              />
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setShowCreate(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary">
                  Create Group
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
};
