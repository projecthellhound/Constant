import { useCallback, useEffect, useRef, useState } from 'react';
import { format } from 'date-fns';
import { playFocusTone } from './sound';

/** Lightweight focus-session tracker (device-local). Sessions are summed for "Focus Time". */
const KEY = 'habitos.focus.v1';
const STOPWATCH_KEY = 'habitos.stopwatch.v1';

export interface FocusSession { date: string; minutes: number; category: string }
interface FocusState { sessions: FocusSession[]; active: { startedAt: number; category: string; targetMinutes: number; accumulatedMs: number; running: boolean } | null }
interface StopwatchState { startedAt: number; activity: string; accumulatedMs: number; running: boolean }

const read = (): FocusState => {
  try { const r = JSON.parse(localStorage.getItem(KEY) || ''); if (r && Array.isArray(r.sessions)) return r; } catch { /* fresh state */ }
  return { sessions: [], active: null };
};
const write = (s: FocusState) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ } };

const readSw = (): StopwatchState | null => {
  try { const r = JSON.parse(localStorage.getItem(STOPWATCH_KEY) || 'null'); if (r && typeof r.accumulatedMs === 'number') return r; } catch { /* ignore */ }
  return null;
};
const writeSw = (s: StopwatchState | null) => {
  try { if (s) localStorage.setItem(STOPWATCH_KEY, JSON.stringify(s)); else localStorage.removeItem(STOPWATCH_KEY); } catch { /* ignore */ }
};

export const minutesOn = (sessions: FocusSession[], date: string) => sessions.filter((s) => s.date === date).reduce((a, s) => a + s.minutes, 0);
export const formatMinutes = (m: number) => `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`.replace(/^0h /, '0h ');

export function useFocus() {
  const [state, setState] = useState<FocusState>(read);
  const [, tick] = useState(0);
  const alarmFiredFor = useRef<number | null>(null);
  useEffect(() => { const id = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(id); }, []);
  const commit = useCallback((next: FocusState) => { write(next); setState(next); }, []);

  const elapsedMs = state.active ? state.active.accumulatedMs + (state.active.running ? Date.now() - state.active.startedAt : 0) : 0;

  useEffect(() => {
    if (!state.active || !state.active.running) return;
    const targetMs = state.active.targetMinutes * 60 * 1000;
    if (elapsedMs >= targetMs && alarmFiredFor.current !== state.active.startedAt) {
      alarmFiredFor.current = state.active.startedAt;
      playFocusTone();
    }
  }, [elapsedMs, state.active]);

  const start = (category = 'Deep Work', targetMinutes = 25) => {
    alarmFiredFor.current = null;
    commit({ ...state, active: { startedAt: Date.now(), category, targetMinutes, accumulatedMs: 0, running: true } });
  };
  const toggle = () => {
    if (!state.active) return start();
    const a = state.active;
    commit({ ...state, active: a.running ? { ...a, running: false, accumulatedMs: a.accumulatedMs + Date.now() - a.startedAt } : { ...a, running: true, startedAt: Date.now() } });
  };
  const finish = () => {
    if (!state.active) return;
    const minutes = Math.max(1, Math.round(elapsedMs / 60000));
    alarmFiredFor.current = null;
    commit({ sessions: [...state.sessions, { date: format(new Date(), 'yyyy-MM-dd'), minutes, category: state.active.category }], active: null });
  };

  const logDuration = useCallback((category: string, minutes: number) => {
    if (minutes <= 0) return;
    const cur = read();
    commit({ ...cur, sessions: [...cur.sessions, { date: format(new Date(), 'yyyy-MM-dd'), minutes, category }] });
  }, [commit]);

  return { sessions: state.sessions, active: state.active, elapsedMs, start, toggle, finish, logDuration };
}

export function useStopwatch(onSaveSession?: (activity: string, minutes: number) => void) {
  const [sw, setSw] = useState<StopwatchState | null>(readSw);
  const [, tick] = useState(0);
  useEffect(() => {
    if (!sw?.running) return;
    const id = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [sw?.running]);

  const commit = useCallback((next: StopwatchState | null) => {
    writeSw(next);
    setSw(next);
  }, []);

  const elapsedMs = sw ? sw.accumulatedMs + (sw.running ? Date.now() - sw.startedAt : 0) : 0;

  const start = (activity = 'Focus Activity') => {
    commit({ startedAt: Date.now(), activity: activity.trim() || 'Focus Activity', accumulatedMs: 0, running: true });
  };

  const toggle = () => {
    if (!sw) return;
    commit(sw.running ? { ...sw, running: false, accumulatedMs: sw.accumulatedMs + Date.now() - sw.startedAt } : { ...sw, running: true, startedAt: Date.now() });
  };

  const reset = () => commit(null);

  const saveAndReset = () => {
    if (!sw) return 0;
    const minutes = Math.max(1, Math.round(elapsedMs / 60000));
    onSaveSession?.(sw.activity, minutes);
    commit(null);
    return minutes;
  };

  return { active: sw, elapsedMs, running: !!sw?.running, start, toggle, reset, saveAndReset };
}
