import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LockOpen, Sparkles } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../services/api';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ProgressBar } from '../../components/ui/ProgressBar';

const DISTRACTION_OPTIONS = [
  'Social Media',
  'Short Videos',
  'Gaming',
  'Streaming',
  'News & Forums',
];

export const OnboardingPage: React.FC = () => {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [name, setName] = useState(user?.profile?.name || '');
  const [college, setCollege] = useState('');
  const [course, setCourse] = useState('');
  const [academicGoals, setAcademicGoals] = useState('');
  const [subjectsText, setSubjectsText] = useState('Algorithms, DBMS, Operating Systems');
  const [typicalStudyHours, setTypicalStudyHours] = useState(4);
  const [preferredSchedule, setPreferredSchedule] = useState('Morning & Evening');
  const [dailyTarget, setDailyTarget] = useState(75);
  const [focusDuration, setFocusDuration] = useState(25);
  const [dailyEntertainmentAllowance, setDailyEntertainmentAllowance] = useState(60);
  const [distractionCategories, setDistractionCategories] = useState<string[]>([
    'Social Media',
    'Short Videos',
  ]);
  const [accountabilityPartner, setAccountabilityPartner] = useState('');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  const toggleDistraction = (cat: string) => {
    setDistractionCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const submitOnboarding = async (skip = false) => {
    setSaving(true);
    setErr('');
    try {
      await apiFetch('/api/auth/onboarding', {
        method: 'PUT',
        body: JSON.stringify(
          skip
            ? { skip: true }
            : {
                name: name || user?.profile?.name,
                college,
                course,
                academicGoals,
                subjects: subjectsText
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean),
                typicalStudyHours,
                preferredSchedule,
                dailyTarget,
                focusDuration,
                dailyEntertainmentAllowance,
                distractionCategories,
                accountabilityPartner,
              }
        ),
      });
      await refreshUser();
      navigate('/');
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Could not save onboarding settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F6FC] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-2xl space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#7139D8] to-[#38205F] flex items-center justify-center text-white">
              <LockOpen className="w-4.5 h-4.5" />
            </div>
            <span className="text-lg font-extrabold text-[#38205F]">
              Personalize Focus Unlock
            </span>
          </div>
          <Button
            variant="ghost"
            size="sm"
            disabled={saving}
            onClick={() => submitOnboarding(true)}
          >
            Skip for now
          </Button>
        </div>

        <ProgressBar
          value={Math.round((step / 3) * 100)}
          color="purple"
          height="sm"
          showLabel
          label={`Step ${step} of 3`}
        />

        <Card padding="lg" className="space-y-5">
          {err && (
            <div className="p-3 rounded-xl bg-[#FEECEF] text-[#D13A54] text-xs font-semibold">
              {err}
            </div>
          )}
          {step === 1 && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-xs font-bold text-[#7139D8]">
                <Sparkles className="w-4 h-4" />
                Academic Profile
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#4B4168] mb-1">
                    Student Name
                  </label>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your name"
                    className="w-full h-10 px-3 rounded-xl border border-[#E5E1F2] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4B4168] mb-1">
                    College / University
                  </label>
                  <input
                    value={college}
                    onChange={(e) => setCollege(e.target.value)}
                    placeholder="Optional"
                    className="w-full h-10 px-3 rounded-xl border border-[#E5E1F2] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4B4168] mb-1">
                    Degree / Course
                  </label>
                  <input
                    value={course}
                    onChange={(e) => setCourse(e.target.value)}
                    placeholder="e.g., B.Tech CSE"
                    className="w-full h-10 px-3 rounded-xl border border-[#E5E1F2] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4B4168] mb-1">
                    Subjects (comma separated)
                  </label>
                  <input
                    value={subjectsText}
                    onChange={(e) => setSubjectsText(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[#E5E1F2] text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4B4168] mb-1">
                  Academic Goals (Optional)
                </label>
                <textarea
                  rows={2}
                  value={academicGoals}
                  onChange={(e) => setAcademicGoals(e.target.value)}
                  placeholder="e.g., Finish assignments 2 days before deadlines..."
                  className="w-full p-3 rounded-xl border border-[#E5E1F2] text-sm"
                />
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <p className="text-xs font-bold text-[#7139D8]">
                Study Rhythm &amp; Entertainment Gate
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#4B4168] mb-1">
                    Typical Daily Study Hours
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={16}
                    value={typicalStudyHours}
                    onChange={(e) => setTypicalStudyHours(Number(e.target.value))}
                    className="w-full h-10 px-3 rounded-xl border border-[#E5E1F2] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4B4168] mb-1">
                    Preferred Schedule
                  </label>
                  <select
                    value={preferredSchedule}
                    onChange={(e) => setPreferredSchedule(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[#E5E1F2] text-sm bg-white"
                  >
                    <option>Morning Focus</option>
                    <option>Afternoon Sprint</option>
                    <option>Evening Deep Work</option>
                    <option>Morning &amp; Evening</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4B4168] mb-1">
                    Daily Unlock Target ({dailyTarget}%)
                  </label>
                  <input
                    type="range"
                    min={50}
                    max={100}
                    step={5}
                    value={dailyTarget}
                    onChange={(e) => setDailyTarget(Number(e.target.value))}
                    className="w-full accent-[#7139D8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4B4168] mb-1">
                    Focus Duration (minutes)
                  </label>
                  <input
                    type="number"
                    min={15}
                    max={90}
                    value={focusDuration}
                    onChange={(e) => setFocusDuration(Number(e.target.value))}
                    className="w-full h-10 px-3 rounded-xl border border-[#E5E1F2] text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4B4168] mb-1">
                  Daily Entertainment Allowance (minutes earned when unlocked)
                </label>
                <input
                  type="number"
                  min={15}
                  max={240}
                  value={dailyEntertainmentAllowance}
                  onChange={(e) => setDailyEntertainmentAllowance(Number(e.target.value))}
                  className="w-full h-10 px-3 rounded-xl border border-[#E5E1F2] text-sm"
                />
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <p className="text-xs font-bold text-[#7139D8]">
                Distraction Categories &amp; Accountability
              </p>
              <div>
                <label className="block text-xs font-semibold text-[#4B4168] mb-2">
                  Which distractions slow you down most?
                </label>
                <div className="flex flex-wrap gap-2">
                  {DISTRACTION_OPTIONS.map((cat) => {
                    const active = distractionCategories.includes(cat);
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => toggleDistraction(cat)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                          active
                            ? 'bg-[#7139D8] text-white border-[#7139D8]'
                            : 'bg-white text-[#5C5377] border-[#E5E1F2]'
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4B4168] mb-1">
                  Optional Accountability Partner Email
                </label>
                <input
                  type="email"
                  value={accountabilityPartner}
                  onChange={(e) => setAccountabilityPartner(e.target.value)}
                  placeholder="friend@college.edu (optional)"
                  className="w-full h-10 px-3 rounded-xl border border-[#E5E1F2] text-sm"
                />
              </div>
            </div>
          )}

          <div className="flex items-center justify-between pt-3 border-t border-[#ECEAF6]">
            <Button
              variant="outline"
              disabled={step === 1}
              onClick={() => setStep((s) => Math.max(1, s - 1))}
            >
              Back
            </Button>
            {step < 3 ? (
              <Button variant="primary" onClick={() => setStep((s) => s + 1)}>
                Continue
              </Button>
            ) : (
              <Button
                variant="success"
                disabled={saving}
                onClick={() => submitOnboarding(false)}
              >
                {saving ? 'Saving...' : 'Finish & Launch Dashboard'}
              </Button>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
};
