import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, LockOpen } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../services/api';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';

const AuthShell: React.FC<{
  title: string;
  subtitle: string;
  children: React.ReactNode;
}> = ({ title, subtitle, children }) => (
  <div className="min-h-screen bg-[#F7F6FC] flex flex-col items-center justify-center p-4">
    <Link to="/welcome" className="flex items-center gap-2.5 mb-6">
      <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#7139D8] to-[#38205F] flex items-center justify-center text-white shadow-md">
        <LockOpen className="w-5 h-5" />
      </div>
      <span className="text-xl font-extrabold text-[#38205F]">Focus Unlock</span>
    </Link>
    <Card padding="lg" className="w-full max-w-md space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold text-[#1E1633]">{title}</h1>
        <p className="text-xs text-[#6B6285] mt-1">{subtitle}</p>
      </div>
      {children}
    </Card>
  </div>
);

export const LoginPage: React.FC = () => {
  const { login, demoLogin } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const u = await login(email, password);
      navigate(u.profile?.onboardingCompleted ? '/' : '/onboarding');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setBusy(false);
    }
  };

  const handleDemo = async () => {
    setBusy(true);
    setError('');
    try {
      await demoLogin();
      navigate('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo login failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title="Sign in to Focus Unlock"
      subtitle="Continue your study streak and unlock progress."
    >
      {error && (
        <div className="p-3 rounded-xl bg-[#FEECEF] text-[#D13A54] text-xs font-semibold">
          {error}
        </div>
      )}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-semibold text-[#4B4168] mb-1">
            Email
          </label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@university.edu"
            className="w-full h-10 px-3.5 rounded-xl border border-[#E5E1F2] text-sm focus:outline-none focus:border-[#7139D8]"
          />
        </div>
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-xs font-semibold text-[#4B4168]">
              Password
            </label>
            <Link
              to="/forgot-password"
              className="text-xs font-semibold text-[#7139D8] hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <input
              type={showPw ? 'text' : 'password'}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="w-full h-10 pl-3.5 pr-10 rounded-xl border border-[#E5E1F2] text-sm focus:outline-none focus:border-[#7139D8]"
            />
            <button
              type="button"
              onClick={() => setShowPw((s) => !s)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#7C7396] cursor-pointer"
            >
              {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <Button type="submit" variant="primary" className="w-full" disabled={busy}>
          {busy ? 'Signing in...' : 'Sign In'}
        </Button>
      </form>

      <div className="relative py-1">
        <div className="border-t border-[#ECEAF6]" />
        <span className="bg-white px-2 text-[11px] text-[#8C82A8] absolute left-1/2 -translate-x-1/2 -top-1.5">
          or
        </span>
      </div>

      <Button
        type="button"
        variant="secondary"
        className="w-full"
        disabled={busy}
        onClick={handleDemo}
      >
        One-Click Demo Student Login
      </Button>

      <p className="text-center text-xs text-[#6B6285]">
        New to Focus Unlock?{' '}
        <Link to="/signup" className="font-bold text-[#7139D8] hover:underline">
          Create an account
        </Link>
      </p>
    </AuthShell>
  );
};

export const SignupPage: React.FC = () => {
  const { signup } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'STUDENT' | 'TEACHER'>('STUDENT');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await signup(email, password, name, role);
      navigate('/onboarding');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Signup failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title="Create your Focus Unlock account"
      subtitle="Build consistent study habits and earn guilt-free entertainment time."
    >
      {error && (
        <div className="p-3 rounded-xl bg-[#FEECEF] text-[#D13A54] text-xs font-semibold">
          {error}
        </div>
      )}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-semibold text-[#4B4168] mb-1">
            Full Name
          </label>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., Priya Menon"
            className="w-full h-10 px-3.5 rounded-xl border border-[#E5E1F2] text-sm focus:outline-none focus:border-[#7139D8]"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-[#4B4168] mb-1">
            College / Personal Email
          </label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="priya@college.edu"
            className="w-full h-10 px-3.5 rounded-xl border border-[#E5E1F2] text-sm focus:outline-none focus:border-[#7139D8]"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-[#4B4168] mb-1">
            Password (6+ characters)
          </label>
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Create a secure password"
            className="w-full h-10 px-3.5 rounded-xl border border-[#E5E1F2] text-sm focus:outline-none focus:border-[#7139D8]"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-[#4B4168] mb-1">
            Account Role
          </label>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as 'STUDENT' | 'TEACHER')}
            className="w-full h-10 px-3 rounded-xl border border-[#E5E1F2] text-sm bg-white focus:outline-none focus:border-[#7139D8]"
          >
            <option value="STUDENT">Student</option>
            <option value="TEACHER">Teacher / Mentor Reviewer</option>
          </select>
        </div>

        <Button type="submit" variant="primary" className="w-full" disabled={busy}>
          {busy ? 'Creating account...' : 'Continue to Onboarding'}
        </Button>
      </form>

      <p className="text-center text-xs text-[#6B6285]">
        Already have an account?{' '}
        <Link to="/login" className="font-bold text-[#7139D8] hover:underline">
          Log in
        </Link>
      </p>
    </AuthShell>
  );
};

export const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const res = await apiFetch<{ message: string; demoResetToken: string | null }>(
        '/api/auth/forgot-password',
        { method: 'POST', body: JSON.stringify({ email }) }
      );
      setMessage(res.message);
      setToken(res.demoResetToken);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed');
    }
  };

  return (
    <AuthShell
      title="Forgot password"
      subtitle="Generate a password reset token for your account."
    >
      {error && (
        <div className="p-3 rounded-xl bg-[#FEECEF] text-[#D13A54] text-xs font-semibold">
          {error}
        </div>
      )}
      {message && (
        <div className="p-3 rounded-xl bg-[#E8F8F1] text-[#1A8F63] text-xs space-y-1">
          <p className="font-semibold">{message}</p>
          {token && (
            <p>
              Demo Reset Token:{' '}
              <code className="font-bold select-all">{token}</code> —{' '}
              <Link
                to={`/reset-password?token=${token}`}
                className="underline font-bold"
              >
                Reset now
              </Link>
            </p>
          )}
        </div>
      )}
      <form onSubmit={handleSubmit} className="space-y-4">
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Enter your account email"
          className="w-full h-10 px-3.5 rounded-xl border border-[#E5E1F2] text-sm focus:outline-none focus:border-[#7139D8]"
        />
        <Button type="submit" variant="primary" className="w-full">
          Send Reset Link / Token
        </Button>
      </form>
      <p className="text-center text-xs text-[#6B6285]">
        <Link to="/login" className="font-bold text-[#7139D8] hover:underline">
          Back to login
        </Link>
      </p>
    </AuthShell>
  );
};

export const ResetPasswordPage: React.FC = () => {
  const navigate = useNavigate();
  const params = new URLSearchParams(window.location.search);
  const [token, setToken] = useState(params.get('token') || '');
  const [newPassword, setNewPassword] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, newPassword }),
      });
      setStatus('Password updated! Redirecting to login...');
      setTimeout(() => navigate('/login'), 1200);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reset failed');
    }
  };

  return (
    <AuthShell title="Reset password" subtitle="Enter your reset token and new password.">
      {error && (
        <div className="p-3 rounded-xl bg-[#FEECEF] text-[#D13A54] text-xs font-semibold">
          {error}
        </div>
      )}
      {status && (
        <div className="p-3 rounded-xl bg-[#E8F8F1] text-[#1A8F63] text-xs font-semibold">
          {status}
        </div>
      )}
      <form onSubmit={handleSubmit} className="space-y-4">
        <input
          required
          value={token}
          onChange={(e) => setToken(e.target.value)}
          placeholder="Reset token"
          className="w-full h-10 px-3.5 rounded-xl border border-[#E5E1F2] text-sm focus:outline-none focus:border-[#7139D8]"
        />
        <input
          type="password"
          required
          minLength={6}
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          placeholder="New password (6+ chars)"
          className="w-full h-10 px-3.5 rounded-xl border border-[#E5E1F2] text-sm focus:outline-none focus:border-[#7139D8]"
        />
        <Button type="submit" variant="primary" className="w-full">
          Update Password
        </Button>
      </form>
    </AuthShell>
  );
};
