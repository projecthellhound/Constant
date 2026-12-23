import { format, getDay } from 'date-fns';
import type { Habit, HabitLog, Task, DoItem, AppSettings, NoteItem } from '../db/schema';

export type TaskSummaryConfig = NonNullable<AppSettings['taskSummary']>;
export const DEFAULT_TASK_SUMMARY: TaskSummaryConfig = { enabled: false, mode: 'once', times: ['20:00'] };
/** Presets for the three schedule modes. Custom keeps whatever the user entered. */
export const MODE_DEFAULT_TIMES: Record<TaskSummaryConfig['mode'], string[]> = { once: ['20:00'], twice: ['12:00', '20:00'], custom: ['09:00', '14:00', '20:00'] };
/** A reminder is only delivered if it is at most this late (e.g. app was closed); older ones are skipped, not replayed. */
export const GRACE_MINUTES = 90;
/** If a habit prompt gets no response (not completed, not skipped) within this many minutes of its
 *  scheduled time, it is automatically marked as missed. */
export const AUTO_MISS_MINUTES = 5;

export const isValidTime = (t: unknown): t is string => typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
export const minutesOf = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
export const nowMinutes = (d: Date) => d.getHours() * 60 + d.getMinutes();
export const sortTimes = (times: string[]) => Array.from(new Set(times.filter(isValidTime))).sort();

export const habitScheduledOn = (h: Habit, d: Date) => (h.frequencyMode === 'custom' && h.selectedDays?.length ? h.selectedDays.includes(getDay(d)) : true);

export interface DueNotification { key: string; kind: 'habit' | 'tasks' | 'note'; title: string; body: string; habitId?: string; taskId?: string; doItemId?: string; actionable?: boolean }

const withinWindow = (nowMin: number, t: string) => { const diff = nowMin - minutesOf(t); return diff >= 0 && diff <= GRACE_MINUTES; };

/** A one-time ping right at a task's due time (distinct from the day-level "Daily task summary"
 *  and from dueMissedTasks, which fires 5 minutes later if nothing happened). */
export function dueTaskTimeReminders(now: Date, tasks: Task[], fired: Set<string>, enabled = true): DueNotification[] {
  if (!enabled) return [];
  const today = format(now, 'yyyy-MM-dd');
  const nm = nowMinutes(now);
  const out: DueNotification[] = [];
  for (const t of tasks) {
    if (t.dueDate !== today || !isValidTime(t.dueTime || '')) continue;
    if (['completed', 'cancelled', 'deferred', 'missed'].includes(t.status)) continue;
    const time = t.dueTime as string;
    const key = `task:${t.id}:${today}:${time}`;
    if (fired.has(key) || !withinWindow(nm, time)) continue;
    out.push({ key, kind: 'tasks', taskId: t.id, title: t.title, body: `“${t.title}” is due now.` });
  }
  return out;
}

/** Scheduled calendar events / Do-List steps due at a specific time today. */
export function dueDoItemReminders(now: Date, doItems: DoItem[], tasks: Task[], fired: Set<string>, enabled = true): DueNotification[] {
  if (!enabled) return [];
  const today = format(now, 'yyyy-MM-dd');
  const nm = nowMinutes(now);
  const taskMap = new Map(tasks.map((t) => [t.id, t]));
  const out: DueNotification[] = [];
  for (const it of doItems) {
    if (it.completed || it.status === 'skipped' || it.status === 'missed') continue;
    if (it.scheduledDate !== today || !isValidTime(it.scheduledTime || '')) continue;
    const time = it.scheduledTime as string;
    const key = `do:${it.id}:${today}:${time}`;
    if (fired.has(key) || !withinWindow(nm, time)) continue;
    const parent = taskMap.get(it.taskId);
    out.push({
      key,
      kind: 'tasks',
      doItemId: it.id,
      taskId: it.taskId,
      title: it.title,
      body: parent ? `Scheduled event (${parent.title}) starts now.` : 'Scheduled event starts now.',
    });
  }
  return out;
}

export function dueHabitReminders(now: Date, habits: Habit[], logs: HabitLog[], fired: Set<string>, enabled = true): DueNotification[] {
  if (!enabled) return [];
  const date = format(now, 'yyyy-MM-dd');
  const nm = nowMinutes(now);
  const out: DueNotification[] = [];
  for (const h of habits) {
    if (h.archived || h.paused || !h.reminderTimes?.length || !habitScheduledOn(h, now)) continue;
    const resolved = logs.some((l) => l.habitId === h.id && l.date === date && (l.status === 'completed' || l.status === 'skipped'));
    if (resolved) continue;
    for (const t of sortTimes(h.reminderTimes)) {
      const key = `habit:${h.id}:${date}:${t}`;
      if (fired.has(key) || !withinWindow(nm, t)) continue;
      out.push({ key, kind: 'habit', habitId: h.id, actionable: true, title: h.name, body: `Time for “${h.name}”${h.targetValue ? ` (${h.targetValue}${h.unit ? ' ' + h.unit : ''})` : ''}.` });
    }
  }
  return out;
}

/**
 * Habits whose earliest scheduled reminder today has gone AUTO_MISS_MINUTES past due with no
 * response at all (no habit log yet for today — completed, skipped, or already auto-missed all
 * count as "resolved" and are excluded). The caller is expected to write a `failed` HabitLog for
 * each id returned; once that log exists this function naturally stops returning that habit,
 * so it only fires once per day per habit.
 */
export function dueMissedHabits(now: Date, habits: Habit[], logs: HabitLog[]): string[] {
  const date = format(now, 'yyyy-MM-dd');
  const nm = nowMinutes(now);
  const out: string[] = [];
  for (const h of habits) {
    if (h.archived || h.paused || !habitScheduledOn(h, now)) continue;
    const resolved = logs.some((l) => l.habitId === h.id && l.date === date);
    if (resolved) continue;
    let earliest: string | undefined;
    if (h.reminderTimes?.length) {
      earliest = sortTimes(h.reminderTimes)[0];
    } else if (isValidTime(h.startTime || '')) {
      const [hh, mm] = (h.startTime as string).split(':').map(Number);
      const h24 = h.amPm ? (hh % 12) + (h.amPm === 'PM' ? 12 : 0) : hh;
      earliest = `${String(h24).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    }
    if (!earliest) continue;
    const elapsed = nm - minutesOf(earliest);
    if (elapsed >= AUTO_MISS_MINUTES) out.push(h.id);
  }
  return out;
}

/**
 * One-time reminders set on a note (NoteInspector's "Reminder" field). Fires once within the
 * usual grace window after the chosen time — notes have no completed/skipped state, so unlike
 * habits and tasks there is nothing to "auto-miss", just a single ping.
 */
export function dueNoteReminders(now: Date, notes: NoteItem[], fired: Set<string>): DueNotification[] {
  const out: DueNotification[] = [];
  const nowMs = now.getTime();
  for (const n of notes) {
    if (!n.reminderAt) continue;
    const dueMs = new Date(n.reminderAt).getTime();
    if (Number.isNaN(dueMs)) continue;
    const diffMin = (nowMs - dueMs) / 60000;
    if (diffMin < 0 || diffMin > GRACE_MINUTES) continue;
    const key = `note:${n.id}:${n.reminderAt}`;
    if (fired.has(key)) continue;
    out.push({ key, kind: 'note', title: n.title || 'Note reminder', body: 'Your scheduled reminder for this note is due.' });
  }
  return out;
}

/**
 * Tasks with a due DATE *and* a due TIME that has gone AUTO_MISS_MINUTES past due, still
 * unresolved (not completed, cancelled, deferred, or already missed). Tasks with no due time —
 * only a due date — are day-level ("Overdue" badge elsewhere), not minute-level, so they're left
 * alone here; only a task the person scheduled to a specific time can be "missed" by the clock.
 */
export function dueMissedTasks(now: Date, tasks: Task[]): string[] {
  const today = format(now, 'yyyy-MM-dd');
  const nm = nowMinutes(now);
  const out: string[] = [];
  for (const t of tasks) {
    if (t.dueDate !== today || !isValidTime(t.dueTime || '')) continue;
    if (['completed', 'cancelled', 'deferred', 'missed'].includes(t.status)) continue;
    if (nm - minutesOf(t.dueTime as string) >= AUTO_MISS_MINUTES) out.push(t.id);
  }
  return out;
}

/**
 * Scheduled Do-List steps / calendar events that have gone AUTO_MISS_MINUTES (5 min) past their
 * scheduled time without being completed or skipped.
 */
export function dueMissedDoItems(now: Date, doItems: DoItem[]): string[] {
  const today = format(now, 'yyyy-MM-dd');
  const nm = nowMinutes(now);
  const out: string[] = [];
  for (const it of doItems) {
    if (it.completed || it.status === 'skipped' || it.status === 'missed') continue;
    if (it.scheduledDate !== today || !isValidTime(it.scheduledTime || '')) continue;
    if (nm - minutesOf(it.scheduledTime as string) >= AUTO_MISS_MINUTES) out.push(it.id);
  }
  return out;
}

export interface TaskSummary { total: number; done: number; unfinished: { title: string; openSteps: number }[]; openSteps: number; body: string }

/** Tasks that count for today: due today, overdue and open, or having a Do-List step scheduled for today. */
export function buildTaskSummary(now: Date, tasks: Task[], steps: DoItem[]): TaskSummary {
  const date = format(now, 'yyyy-MM-dd');
  const stepsByTask = new Map<string, DoItem[]>();
  for (const s of steps) stepsByTask.set(s.taskId, [...(stepsByTask.get(s.taskId) || []), s]);
  const isDone = (t: Task) => t.status === 'completed';
  const relevant = tasks.filter((t) => {
    if (t.status === 'cancelled' || t.status === 'deferred' || t.status === 'backlog') return false;
    const sts = stepsByTask.get(t.id) || [];
    const scheduledToday = sts.some((s) => s.scheduledDate === date);
    const dueToday = t.dueDate === date;
    const overdue = !!t.dueDate && t.dueDate < date && !isDone(t);
    return dueToday || scheduledToday || overdue;
  });
  const unfinished = relevant.filter((t) => !isDone(t)).map((t) => ({ title: t.title, openSteps: (stepsByTask.get(t.id) || []).filter((s) => !s.completed).length }));
  const done = relevant.length - unfinished.length;
  const openSteps = unfinished.reduce((n, t) => n + t.openSteps, 0);
  let body: string;
  if (relevant.length === 0) body = 'No tasks are scheduled for today.';
  else if (unfinished.length === 0) body = `All ${relevant.length} task${relevant.length === 1 ? '' : 's'} done today. Nice work!`;
  else {
    const names = unfinished.slice(0, 3).map((t) => t.title + (t.openSteps ? ` (${t.openSteps} step${t.openSteps === 1 ? '' : 's'} left)` : '')).join('; ');
    body = `${done}/${relevant.length} tasks done. Unfinished: ${names}${unfinished.length > 3 ? ` +${unfinished.length - 3} more` : ''}.`;
  }
  return { total: relevant.length, done, unfinished, openSteps, body };
}

export function dueTaskSummaries(now: Date, cfg: TaskSummaryConfig | undefined, tasks: Task[], steps: DoItem[], fired: Set<string>): DueNotification[] {
  if (!cfg?.enabled) return [];
  const date = format(now, 'yyyy-MM-dd');
  const nm = nowMinutes(now);
  const out: DueNotification[] = [];
  for (const t of sortTimes(cfg.times || [])) {
    const key = `tasks:${date}:${t}`;
    if (fired.has(key) || !withinWindow(nm, t)) continue;
    const sum = buildTaskSummary(now, tasks, steps);
    out.push({ key, kind: 'tasks', title: sum.unfinished.length ? `Daily progress · ${sum.unfinished.length} unfinished` : 'Daily progress', body: sum.body });
  }
  return out;
}

// ---- once-per-day "already delivered" ledger (localStorage) ----
const FIRED_KEY = 'habitos.notify.fired.v1';
export function loadFired(date: string): Set<string> {
  try { const v = JSON.parse(localStorage.getItem(FIRED_KEY) || 'null'); if (v && v.date === date && Array.isArray(v.keys)) return new Set<string>(v.keys); } catch { /* ignore */ }
  return new Set();
}
export function saveFired(date: string, keys: Set<string>) { try { localStorage.setItem(FIRED_KEY, JSON.stringify({ date, keys: Array.from(keys) })); } catch { /* ignore */ } }
