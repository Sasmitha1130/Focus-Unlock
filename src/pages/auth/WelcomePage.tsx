import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  LockOpen,
  ShieldCheck,
  Sparkles,
  CheckCircle2,
  Timer,
  Users,
  ArrowRight,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';

export const WelcomePage: React.FC = () => {
  const { demoLogin } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const handleDemo = async () => {
    setBusy(true);
    setErr('');
    try {
      await demoLogin();
      navigate('/');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to start demo session');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F6FC] text-[#1E1633] flex flex-col">
      <header className="max-w-6xl w-full mx-auto px-6 py-5 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#7139D8] to-[#38205F] flex items-center justify-center text-white shadow-md">
            <LockOpen className="w-5 h-5" />
          </div>
          <div>
            <span className="text-lg font-extrabold text-[#38205F] block leading-tight">
              Focus Unlock
            </span>
            <span className="text-[11px] font-semibold text-[#7C7396]">
              AI Student Accountability Platform
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <Link to="/login">
            <Button variant="outline" size="md">
              Log In
            </Button>
          </Link>
          <Link to="/signup">
            <Button variant="primary" size="md">
              Create Account
            </Button>
          </Link>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-10 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-7 space-y-6">
          <Badge tone="purple" dot>
            Built for College Students
          </Badge>

          <h1 className="text-4xl sm:text-5xl font-extrabold text-[#1E1633] tracking-tight leading-[1.12]">
            Complete your study goals to{' '}
            <span className="text-[#7139D8]">unlock your break time.</span>
          </h1>

          <p className="text-base text-[#5C5377] max-w-xl leading-relaxed">
            Focus Unlock pairs structured academic task management, evidence verification, AI study planning, focus timers, and peer accountability so entertainment stays earned—not impulsive.
          </p>

          {err && (
            <div className="p-3 rounded-xl bg-[#FEECEF] text-[#D13A54] text-xs font-semibold">
              {err}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button
              variant="primary"
              size="lg"
              disabled={busy}
              onClick={handleDemo}
              rightIcon={<ArrowRight className="w-4 h-4" />}
            >
              {busy ? 'Launching Demo...' : 'Explore Demo Student Workspace'}
            </Button>
            <Link to="/signup">
              <Button variant="secondary" size="lg">
                Sign Up Free
              </Button>
            </Link>
          </div>

          <p className="text-xs text-[#7C7396]">
            Demo credentials: <code className="font-semibold text-[#38205F]">aarav@focusunlock.edu</code> /{' '}
            <code className="font-semibold text-[#38205F]">FocusDemo123!</code> (or reviewer:{' '}
            <code className="font-semibold text-[#38205F]">diya@focusunlock.edu</code>)
          </p>
        </div>

        <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {[
            {
              icon: ShieldCheck,
              title: 'Verified Completion',
              desc: 'Only tasks with verified evidence advance your weighted entertainment unlock gate.',
              tone: 'bg-[#E8F8F1] text-[#24B47E]',
            },
            {
              icon: Sparkles,
              title: 'AI Smart Planner',
              desc: 'Break assignments down, balance study hours, and avoid overloaded deadlines.',
              tone: 'bg-[#F1EBFF] text-[#7139D8]',
            },
            {
              icon: Timer,
              title: 'Focus Mode Timer',
              desc: 'Circular Pomodoro & custom study sessions synced directly to your stats.',
              tone: 'bg-[#EAF3FF] text-[#2866C6]',
            },
            {
              icon: Users,
              title: 'Peer Accountability',
              desc: 'Study circles, group sprints, and peer/mentor evidence reviews.',
              tone: 'bg-[#FEF6E6] text-[#D98B14]',
            },
          ].map(({ icon: Icon, title, desc, tone }) => (
            <Card key={title} padding="md" className="space-y-2.5">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${tone}`}>
                <Icon className="w-5 h-5" />
              </div>
              <h3 className="text-sm font-bold text-[#1E1633]">{title}</h3>
              <p className="text-xs text-[#6B6285] leading-relaxed">{desc}</p>
            </Card>
          ))}
        </div>
      </main>

      <footer className="max-w-6xl w-full mx-auto px-6 py-5 border-t border-[#ECEAF6] flex flex-wrap items-center justify-between gap-2 text-xs text-[#7C7396]">
        <span className="inline-flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 text-[#24B47E]" />
          Includes SQLite/Prisma persistence, Demo AI evaluator, and Browser/Android integration architecture.
        </span>
        <span>Focus Unlock v1.0</span>
      </footer>
    </div>
  );
};
