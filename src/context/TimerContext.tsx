import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { apiFetch } from '../services/api';

export type TimerMode = 'POMODORO' | 'SHORT_BREAK' | 'LONG_BREAK' | 'CUSTOM';

interface PersistedTimerState {
  mode: TimerMode;
  plannedMinutes: number;
  selectedTaskId: string;
  running: boolean;
  secondsRemaining: number;
  elapsedSeconds: number;
  targetEndMs: number | null; // wall-clock timestamp when running
}

interface TimerContextValue {
  mode: TimerMode;
  plannedMinutes: number;
  selectedTaskId: string;
  running: boolean;
  secondsLeft: number;
  elapsedSeconds: number;
  lastNotice: string | null;
  clearNotice: () => void;
  setSelectedTaskId: (id: string) => void;
  selectMode: (mode: TimerMode, mins: number) => void;
  start: () => void;
  pause: () => void;
  reset: () => void;
  stopAndAbandon: () => Promise<void>;
  completeIfElapsed: () => Promise<boolean>;
}

const STORAGE_KEY = 'fu_timer_state_v1';

const DEFAULT_STATE: PersistedTimerState = {
  mode: 'POMODORO',
  plannedMinutes: 25,
  selectedTaskId: '',
  running: false,
  secondsRemaining: 25 * 60,
  elapsedSeconds: 0,
  targetEndMs: null,
};

function readInitialState(): PersistedTimerState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as PersistedTimerState;
    if (parsed.running && parsed.targetEndMs) {
      const rem = Math.max(0, Math.round((parsed.targetEndMs - Date.now()) / 1000));
      const elapsedDelta = Math.max(0, parsed.secondsRemaining - rem);
      return {
        ...parsed,
        secondsRemaining: rem,
        elapsedSeconds: (parsed.elapsedSeconds || 0) + elapsedDelta,
        targetEndMs: rem > 0 ? parsed.targetEndMs : null,
      };
    }
    return { ...DEFAULT_STATE, ...parsed };
  } catch {
    return DEFAULT_STATE;
  }
}

const TimerContext = createContext<TimerContextValue | undefined>(undefined);

export const TimerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<PersistedTimerState>(readInitialState);
  const [lastNotice, setLastNotice] = useState<string | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  // Persist to localStorage on every state update so navigation/refresh preserves timer.
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage quota issues
    }
  }, [state]);

  const recordSession = useCallback(
    async (payload: {
      mode: TimerMode;
      plannedMinutes: number;
      actualMinutes: number;
      completed: boolean;
      taskId: string;
    }) => {
      try {
        await apiFetch('/api/focus/sessions', {
          method: 'POST',
          body: JSON.stringify({
            mode: payload.mode,
            plannedMinutes: payload.plannedMinutes,
            actualMinutes: payload.actualMinutes,
            completed: payload.completed,
            taskId: payload.taskId || null,
          }),
        });
        window.dispatchEvent(new CustomEvent('fu:data-updated'));
      } catch {
        // non-fatal if unauthenticated during logout
      }
    },
    []
  );

  useEffect(() => {
    if (!state.running) return;

    // Handle the case where a running timer finished while the tab was closed/reloading.
    if (!state.targetEndMs) {
      const snapshot = stateRef.current;
      setState({
        ...snapshot,
        running: false,
        secondsRemaining: 0,
        elapsedSeconds: snapshot.plannedMinutes * 60,
        targetEndMs: null,
      });
      setLastNotice(
        `Completed ${snapshot.plannedMinutes}m ${snapshot.mode.replace('_', ' ')} session!`
      );
      void recordSession({
        mode: snapshot.mode,
        plannedMinutes: snapshot.plannedMinutes,
        actualMinutes: snapshot.plannedMinutes,
        completed: true,
        taskId: snapshot.selectedTaskId,
      });
      return;
    }

    const endMs = state.targetEndMs;
    const id = window.setInterval(() => {
      const remaining = Math.max(0, Math.round((endMs - Date.now()) / 1000));
      if (remaining <= 0) {
        const snapshot = stateRef.current;
        window.clearInterval(id);
        setState({
          ...snapshot,
          running: false,
          secondsRemaining: 0,
          elapsedSeconds: snapshot.plannedMinutes * 60,
          targetEndMs: null,
        });
        setLastNotice(
          `Completed ${snapshot.plannedMinutes}m ${snapshot.mode.replace('_', ' ')} session!`
        );
        void recordSession({
          mode: snapshot.mode,
          plannedMinutes: snapshot.plannedMinutes,
          actualMinutes: snapshot.plannedMinutes,
          completed: true,
          taskId: snapshot.selectedTaskId,
        });
        return;
      }

      setState((prev) => {
        if (!prev.running || !prev.targetEndMs) return prev;
        const nextElapsed = Math.min(
          prev.plannedMinutes * 60,
          prev.plannedMinutes * 60 - remaining
        );
        return {
          ...prev,
          secondsRemaining: remaining,
          elapsedSeconds: Math.max(prev.elapsedSeconds, nextElapsed),
        };
      });
    }, 500);

    return () => window.clearInterval(id);
  }, [state.running, state.targetEndMs, recordSession]);

  const selectMode = useCallback((mode: TimerMode, mins: number) => {
    const safeMins = Math.max(1, Math.min(180, mins));
    setLastNotice(null);
    setState((prev) => ({
      ...prev,
      mode,
      plannedMinutes: safeMins,
      running: false,
      secondsRemaining: safeMins * 60,
      elapsedSeconds: 0,
      targetEndMs: null,
    }));
  }, []);

  const setSelectedTaskId = useCallback((id: string) => {
    setState((prev) => ({ ...prev, selectedTaskId: id }));
  }, []);

  const start = useCallback(() => {
    setLastNotice(null);
    setState((prev) => {
      const secs = prev.secondsRemaining > 0 ? prev.secondsRemaining : prev.plannedMinutes * 60;
      return {
        ...prev,
        running: true,
        secondsRemaining: secs,
        targetEndMs: Date.now() + secs * 1000,
      };
    });
  }, []);

  const pause = useCallback(() => {
    setState((prev) => {
      if (!prev.running) return prev;
      const rem = prev.targetEndMs
        ? Math.max(0, Math.round((prev.targetEndMs - Date.now()) / 1000))
        : prev.secondsRemaining;
      return {
        ...prev,
        running: false,
        secondsRemaining: rem,
        targetEndMs: null,
      };
    });
  }, []);

  const reset = useCallback(() => {
    setLastNotice(null);
    setState((prev) => ({
      ...prev,
      running: false,
      secondsRemaining: prev.plannedMinutes * 60,
      elapsedSeconds: 0,
      targetEndMs: null,
    }));
  }, []);

  const stopAndAbandon = useCallback(async () => {
    const snap = state;
    setState((prev) => ({
      ...prev,
      running: false,
      secondsRemaining: prev.plannedMinutes * 60,
      elapsedSeconds: 0,
      targetEndMs: null,
    }));
    // Record abandoned session with completed:false & actualMinutes:0 so it never inflates focus totals.
    await recordSession({
      mode: snap.mode,
      plannedMinutes: snap.plannedMinutes,
      actualMinutes: 0,
      completed: false,
      taskId: snap.selectedTaskId,
    });
    setLastNotice('Session stopped without counting toward completed focus time.');
  }, [state, recordSession]);

  const completeIfElapsed = useCallback(async (): Promise<boolean> => {
    const actualMins = Math.floor(state.elapsedSeconds / 60);
    if (actualMins < 1) {
      setLastNotice('At least 1 elapsed focus minute is required before logging a session.');
      return false;
    }
    const snap = state;
    setState((prev) => ({
      ...prev,
      running: false,
      secondsRemaining: prev.plannedMinutes * 60,
      elapsedSeconds: 0,
      targetEndMs: null,
    }));
    await recordSession({
      mode: snap.mode,
      plannedMinutes: snap.plannedMinutes,
      actualMinutes: actualMins,
      completed: true,
      taskId: snap.selectedTaskId,
    });
    setLastNotice(`Logged ${actualMins} elapsed minute(s) and updated focus stats.`);
    return true;
  }, [state, recordSession]);

  return (
    <TimerContext.Provider
      value={{
        mode: state.mode,
        plannedMinutes: state.plannedMinutes,
        selectedTaskId: state.selectedTaskId,
        running: state.running,
        secondsLeft: state.secondsRemaining,
        elapsedSeconds: state.elapsedSeconds,
        lastNotice,
        clearNotice: () => setLastNotice(null),
        setSelectedTaskId,
        selectMode,
        start,
        pause,
        reset,
        stopAndAbandon,
        completeIfElapsed,
      }}
    >
      {children}
    </TimerContext.Provider>
  );
};

export function useTimer(): TimerContextValue {
  const ctx = useContext(TimerContext);
  if (!ctx) throw new Error('useTimer must be used inside TimerProvider');
  return ctx;
}
