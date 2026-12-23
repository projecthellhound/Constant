import { describe, expect, it } from 'vitest';
import { buildTaskSummary, dueDoItemReminders, dueHabitReminders, dueMissedDoItems, dueMissedHabits, dueMissedTasks, dueNoteReminders, dueTaskSummaries, dueTaskTimeReminders } from '../notifications/schedule';
import type { NoteItem } from '../db/schema';
import type { DoItem, Habit, HabitLog, Task } from '../db/schema';

const at = (hhmm: string, day = '2026-11-20') => new Date(`${day}T${hhmm}:00`); // Friday
const habit = (o: Partial<Habit> = {}): Habit => ({ id: 'h1', name: 'Drink water', category: 'Health', color: '#000', archived: 0, createdAt: '', reminderTimes: ['08:00', '20:00'], ...o } as Habit);
const log = (o: Partial<HabitLog> = {}): HabitLog => ({ id: 'l1', habitId: 'h1', date: '2026-11-20', status: 'completed', value: 1, loggedAt: '', ...o });
const task = (o: Partial<Task> = {}): Task => ({ id: 't1', title: 'Write report', status: 'todo', priority: 'medium', dueDate: '2026-11-20', createdAt: '', updatedAt: '', ...o } as Task);
const step = (o: Partial<DoItem> = {}): DoItem => ({ id: 's1', taskId: 't1', title: 'Outline', completed: false, order: 0, createdAt: '', updatedAt: '', ...o });

describe('habit reminders', () => {
  it('fires morning and evening reminders at their times, once', () => {
    expect(dueHabitReminders(at('07:59'), [habit()], [], new Set())).toHaveLength(0);
    const morning = dueHabitReminders(at('08:00'), [habit()], [], new Set());
    expect(morning.map((n) => n.key)).toEqual(['habit:h1:2026-11-20:08:00']);
    expect(dueHabitReminders(at('08:05'), [habit()], [], new Set(morning.map((n) => n.key)))).toHaveLength(0);
    expect(dueHabitReminders(at('20:01'), [habit()], [], new Set(morning.map((n) => n.key))).map((n) => n.key)).toEqual(['habit:h1:2026-11-20:20:00']);
  });
  it('does not replay reminders older than the grace window', () => {
    expect(dueHabitReminders(at('09:31'), [habit({ reminderTimes: ['08:00'] })], [], new Set())).toHaveLength(0);
  });
  it('skips completed/skipped, paused, archived and off-day habits', () => {
    expect(dueHabitReminders(at('08:00'), [habit()], [log()], new Set())).toHaveLength(0);
    expect(dueHabitReminders(at('08:00'), [habit()], [log({ status: 'skipped' })], new Set())).toHaveLength(0);
    expect(dueHabitReminders(at('08:00'), [habit({ paused: true })], [], new Set())).toHaveLength(0);
    expect(dueHabitReminders(at('08:00'), [habit({ frequencyMode: 'custom', selectedDays: [1] })], [], new Set())).toHaveLength(0); // Friday=5
    expect(dueHabitReminders(at('08:00'), [habit()], [], new Set(), false)).toHaveLength(0);
  });
});

describe('auto-miss unresponsive habit prompts', () => {
  it('stays quiet before 5 minutes have passed', () => {
    expect(dueMissedHabits(at('08:00'), [habit()], [])).toHaveLength(0);
    expect(dueMissedHabits(at('08:04'), [habit()], [])).toHaveLength(0);
  });
  it('marks a habit missed once 5 minutes pass with no log at all', () => {
    expect(dueMissedHabits(at('08:05'), [habit()], [])).toEqual(['h1']);
    expect(dueMissedHabits(at('09:00'), [habit()], [])).toEqual(['h1']);
  });
  it('is resolved (and stops firing) by ANY log for the day — completed, skipped, or already-missed', () => {
    expect(dueMissedHabits(at('08:05'), [habit()], [log()])).toHaveLength(0);
    expect(dueMissedHabits(at('08:05'), [habit()], [log({ status: 'skipped' })])).toHaveLength(0);
    expect(dueMissedHabits(at('08:05'), [habit()], [log({ status: 'failed' })])).toHaveLength(0);
  });
  it('skips paused, archived and off-day habits, same as reminders do', () => {
    expect(dueMissedHabits(at('08:05'), [habit({ paused: true })], [])).toHaveLength(0);
    expect(dueMissedHabits(at('08:05'), [habit({ archived: 1 })], [])).toHaveLength(0);
    expect(dueMissedHabits(at('08:05'), [habit({ frequencyMode: 'custom', selectedDays: [1] })], [])).toHaveLength(0); // Friday=5
  });
});

describe('task due-time reminders', () => {
  it('fires once right at the due time, like a habit reminder', () => {
    const due = dueTaskTimeReminders(at('09:00'), [task({ dueTime: '09:00' })], new Set());
    expect(due.map((n) => n.key)).toEqual(['task:t1:2026-11-20:09:00']);
    expect(dueTaskTimeReminders(at('09:00'), [task({ dueTime: '09:00' })], new Set(due.map((n) => n.key)))).toHaveLength(0);
  });
  it('respects the enabled flag and resolved/no-due-time tasks', () => {
    expect(dueTaskTimeReminders(at('09:00'), [task({ dueTime: '09:00' })], new Set(), false)).toHaveLength(0);
    expect(dueTaskTimeReminders(at('09:00'), [task({ dueTime: undefined })], new Set())).toHaveLength(0);
    expect(dueTaskTimeReminders(at('09:00'), [task({ dueTime: '09:00', status: 'completed' })], new Set())).toHaveLength(0);
  });
});

describe('note reminders', () => {
  const note = (o: Partial<NoteItem> = {}): NoteItem => ({ id: 'n1', title: 'Pay rent', content: '', createdAt: '', updatedAt: '', ...o } as NoteItem);
  it('fires once at (or just after) the reminder time', () => {
    const due = dueNoteReminders(at('09:00'), [note({ reminderAt: '2026-11-20T09:00:00' })], new Set());
    expect(due).toHaveLength(1);
    expect(dueNoteReminders(at('09:00'), [note({ reminderAt: '2026-11-20T09:00:00' })], new Set(due.map((n) => n.key)))).toHaveLength(0);
  });
  it('ignores notes with no reminder set and reminders too far in the past', () => {
    expect(dueNoteReminders(at('09:00'), [note({ reminderAt: undefined })], new Set())).toHaveLength(0);
    expect(dueNoteReminders(at('12:00'), [note({ reminderAt: '2026-11-20T09:00:00' })], new Set())).toHaveLength(0);
  });
});

describe('auto-miss tasks with an unanswered due time', () => {
  it('stays quiet before 5 minutes have passed', () => {
    expect(dueMissedTasks(at('09:00'), [task({ dueTime: '09:00' })])).toHaveLength(0);
    expect(dueMissedTasks(at('09:04'), [task({ dueTime: '09:00' })])).toHaveLength(0);
  });
  it('marks a task missed once 5 minutes pass its due time', () => {
    expect(dueMissedTasks(at('09:05'), [task({ dueTime: '09:00' })])).toEqual(['t1']);
  });
  it('ignores tasks with no due time at all (those are day-level "Overdue", not minute-level)', () => {
    expect(dueMissedTasks(at('23:59'), [task({ dueTime: undefined })])).toHaveLength(0);
  });
  it('ignores tasks not due today, and tasks already resolved one way or another', () => {
    expect(dueMissedTasks(at('09:05'), [task({ dueTime: '09:00', dueDate: '2026-11-19' })])).toHaveLength(0);
    for (const status of ['completed', 'cancelled', 'deferred', 'missed'] as const) {
      expect(dueMissedTasks(at('09:05'), [task({ dueTime: '09:00', status })])).toHaveLength(0);
    }
  });
});

describe('scheduled event / Do-List step reminders and 5-minute auto-miss', () => {
  const scheduledStep = (o: Partial<DoItem> = {}): DoItem => ({
    id: 'd1', taskId: 't1', title: 'Team Sync', completed: false,
    scheduledDate: '2026-11-20', scheduledTime: '10:00', order: 0, createdAt: '', updatedAt: '', ...o,
  });

  it('reminds once at scheduled time and marks missed after 5 minutes', () => {
    const due = dueDoItemReminders(at('10:00'), [scheduledStep()], [task()], new Set());
    expect(due).toHaveLength(1);
    expect(due[0].doItemId).toBe('d1');
    expect(dueMissedDoItems(at('10:04'), [scheduledStep()])).toHaveLength(0);
    expect(dueMissedDoItems(at('10:05'), [scheduledStep()])).toEqual(['d1']);
    expect(dueMissedDoItems(at('10:05'), [scheduledStep({ completed: true })])).toHaveLength(0);
    expect(dueMissedDoItems(at('10:05'), [scheduledStep({ status: 'missed' })])).toHaveLength(0);
  });
});

describe('daily task summary', () => {
  it('lists unfinished tasks with open steps', () => {
    const s = buildTaskSummary(at('20:00'), [task(), task({ id: 't2', title: 'Gym plan', status: 'completed' })], [step(), step({ id: 's2', completed: true })]);
    expect(s).toMatchObject({ total: 2, done: 1, openSteps: 1 });
    expect(s.body).toContain('Write report (1 step left)');
  });
  it('supports once, twice and custom schedules', () => {
    const base = { enabled: true } as const;
    expect(dueTaskSummaries(at('20:00'), { ...base, mode: 'once', times: ['20:00'] }, [task()], [], new Set())).toHaveLength(1);
    const twice = { ...base, mode: 'twice' as const, times: ['12:00', '20:00'] };
    expect(dueTaskSummaries(at('12:00'), twice, [task()], [], new Set())).toHaveLength(1);
    expect(dueTaskSummaries(at('13:00'), twice, [task()], [], new Set(['tasks:2026-11-20:12:00']))).toHaveLength(0);
    expect(dueTaskSummaries(at('15:30'), { ...base, mode: 'custom', times: ['09:00', '15:30'] }, [task()], [], new Set())).toHaveLength(1);
    expect(dueTaskSummaries(at('20:00'), { enabled: false, mode: 'once', times: ['20:00'] }, [task()], [], new Set())).toHaveLength(0);
  });
});
