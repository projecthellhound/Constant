import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { addDays, addMonths, eachDayOfInterval, endOfMonth, endOfWeek, format, isSameDay, isSameMonth, parseISO, startOfMonth, startOfWeek } from 'date-fns';
import { Calendar as CalendarIcon, Check, ChevronDown, ChevronLeft, ChevronRight, Clock, Filter, Play, Plus, Pause, RotateCcw, Save, Square, Timer, Watch, X } from 'lucide-react';
import { db, Task } from '../db/schema';
import { DailyReviewPanel } from '../components/DailyReviewPanel';
import { itemsForDate, toggleDoItem } from '../dolist/doService';
import { useFocus, useStopwatch } from '../lib/focus';
import { playCreate } from '../lib/sound';

type View = 'day' | 'week' | 'month' | 'agenda';
type Kind = 'task' | 'event' | 'focus';
type Chip = 'all' | 'task' | 'event' | 'focus' | 'personal' | 'work';

interface CalItem {
  id: string;
  kind: Kind;
  scope: 'work' | 'personal' | null;
  title: string;
  desc: string;
  start: number | null;
  end: number | null;
  done: boolean;
  missed: boolean;
  toggle?: () => void;
}

interface DragSelection {
  dateStr: string;
  startMin: number;
  endMin: number;
}

const HOUR_H = 44, FIRST_H = 6, LAST_H = 22;
const ymd = (d: Date) => format(d, 'yyyy-MM-dd');
const mins = (t?: string | null) => { if (!t) return null; const [h, m] = t.split(':').map(Number); if (Number.isNaN(h)) return null; return h * 60 + (m || 0); };
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const t12 = (m: number) => { const h = Math.floor(m / 60); return `${((h + 11) % 12) + 1}:${String(m % 60).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`; };
const kindOf = (title: string): Kind => (/meeting|call|sync|lunch|dinner|family|movie|event/i.test(title) ? 'event' : /focus|deep|study|course|lab|project/i.test(title) ? 'focus' : 'task');

const KIND_COLOR: Record<Kind, string> = { task: 'var(--chart-1)', event: 'var(--chart-5)', focus: 'var(--chart-6)' };
const KIND_LABEL: Record<Kind, string> = { task: 'Task', event: 'Event', focus: 'Focus' };

const dotColorFor = (it: CalItem): string => {
  if (it.missed) return 'var(--danger)';
  if (it.scope === 'personal') return 'var(--chart-2)';
  if (it.scope === 'work') return 'var(--chart-3)';
  return KIND_COLOR[it.kind];
};

const snap15 = (m: number) => Math.max(FIRST_H * 60, Math.min((LAST_H + 1) * 60, Math.round(m / 15) * 15));

export const CalendarView: React.FC = () => {
  const tasks = useLiveQuery(() => db.tasks.toArray()) || [];
  const doItems = useLiveQuery(() => db.doItems.toArray()) || [];
  const focus = useFocus();

  const [swActivity, setSwActivity] = useState('');
  const [swSavedMsg, setSwSavedMsg] = useState('');
  const stopwatch = useStopwatch((act, minsLogged) => {
    focus.logDuration(act, minsLogged);
    setSwSavedMsg(`Logged ${minsLogged}m for "${act}"`);
    setTimeout(() => setSwSavedMsg(''), 3500);
  });

  const [selected, setSelected] = useState(new Date());
  const [view, setView] = useState<View>('week');
  const [chip, setChip] = useState<Chip>('all');
  const [focusName, setFocusName] = useState('');
  const [focusMins, setFocusMins] = useState(25);
  const [filterOpen, setFilterOpen] = useState(false);
  const [showDone, setShowDone] = useState(true);
  const [activeDot, setActiveDot] = useState<CalItem | null>(null);

  // Drag-select state
  const [drag, setDrag] = useState<DragSelection | null>(null);
  const dragRef = useRef<DragSelection | null>(null);
  dragRef.current = drag;

  // Compact To-Do List style creation modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [draftDate, setDraftDate] = useState(ymd(new Date()));
  const [draftTime, setDraftTime] = useState('09:00');
  const [draftDuration, setDraftDuration] = useState(60);
  const [draftKind, setDraftKind] = useState<Kind>('task');
  const [draftTitle, setDraftTitle] = useState('');
  const [draftCategory, setDraftCategory] = useState('');
  const [draftPriority, setDraftPriority] = useState<'low' | 'medium' | 'high' | 'critical'>('medium');
  const [draftSteps, setDraftSteps] = useState<string[]>([]);
  const [draftStepInput, setDraftStepInput] = useState('');

  const today = new Date();
  const taskById = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);

  const itemsOn = (d: Date): CalItem[] => {
    const ds = ymd(d);
    const out: CalItem[] = [];
    for (const it of itemsForDate(doItems, ds)) {
      const parent: Task | undefined = taskById.get(it.taskId);
      const s = mins(it.scheduledTime);
      const cat = (parent?.category || '').toLowerCase();
      out.push({
        id: `d-${it.id}`,
        kind: kindOf(`${it.title} ${parent?.title || ''}`),
        scope: /work/.test(cat) ? 'work' : /personal|family|health/.test(cat) ? 'personal' : null,
        title: it.title,
        desc: parent?.title || 'Scheduled item',
        start: s,
        end: s === null ? null : s + (it.durationMinutes || 60),
        done: it.completed,
        missed: !it.completed && it.status === 'missed',
        toggle: () => toggleDoItem(it),
      });
    }
    for (const t of tasks) {
      if (t.dueDate !== ds || t.status === 'cancelled') continue;
      const s = mins(t.dueTime);
      const cat = (t.category || '').toLowerCase();
      out.push({
        id: `t-${t.id}`,
        kind: 'task',
        scope: /work/.test(cat) ? 'work' : /personal|family|health/.test(cat) ? 'personal' : null,
        title: `Due: ${t.title}`,
        desc: t.category || 'Task deadline',
        start: s,
        end: s === null ? null : s + 30,
        done: t.status === 'completed',
        missed: t.status === 'missed',
        toggle: () => db.tasks.update(t.id, {
          status: t.status === 'completed' ? 'planned' : 'completed',
          completedAt: t.status === 'completed' ? null : new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        }),
      });
    }
    return out
      .filter((i) => (chip === 'all' || chip === i.kind || chip === i.scope) && (showDone || !i.done))
      .sort((a, b) => (a.start ?? 9999) - (b.start ?? 9999));
  };

  const dayScore = (day: Date) => {
    const d = ymd(day);
    const dayTasks = tasks.filter((t) => t.dueDate === d || t.endDate === d);
    const tDone = tasks.filter((t) => (t.dueDate === d || t.endDate === d || t.completedAt?.startsWith(d)) && t.status === 'completed');
    const daySteps = itemsForDate(doItems, d);
    const sDone = daySteps.filter((s) => s.completed).length;
    const total = dayTasks.length + daySteps.length;
    if (!total) return tDone.length ? 80 : 0;
    return Math.min(100, Math.round(((tDone.length + sDone) / total) * 100));
  };
  const heat = (s: number) => (s === 0 ? 'var(--heatmap-0)' : s <= 30 ? 'var(--heatmap-25)' : s <= 60 ? 'var(--heatmap-50)' : s <= 80 ? 'var(--heatmap-75)' : 'var(--heatmap-100)');

  const weekStart = startOfWeek(selected, { weekStartsOn: 1 });
  const weekDays = eachDayOfInterval({ start: weekStart, end: addDays(weekStart, 6) });
  const range = view === 'day' ? format(selected, 'MMM d, yyyy') : view === 'month' ? format(selected, 'MMMM yyyy') : `${format(weekStart, 'MMM d')} – ${format(addDays(weekStart, 6), 'MMM d, yyyy')}`;
  const step = (dir: 1 | -1) => setSelected(view === 'day' ? addDays(selected, dir) : view === 'month' ? addMonths(selected, dir) : addDays(selected, 7 * dir));

  const todays = itemsOn(selected);
  const focusItem = todays.find((i) => i.kind === 'focus' && !i.done && i.start !== null) || todays.find((i) => i.start !== null && !i.done);
  const nowMin = today.getHours() * 60 + today.getMinutes();

  const openCreatorAt = (dateStr: string, startMin: number, endMin: number) => {
    const lo = Math.min(startMin, endMin);
    const hi = Math.max(startMin, endMin);
    const dur = Math.max(15, hi - lo < 15 ? 60 : hi - lo);
    setDraftDate(dateStr);
    setDraftTime(hhmm(lo));
    setDraftDuration(dur);
    setDraftKind('task');
    setDraftTitle('');
    setDraftCategory('');
    setDraftPriority('medium');
    setDraftSteps([]);
    setDraftStepInput('');
    setCreateOpen(true);
  };

  useEffect(() => {
    const onUp = () => {
      const cur = dragRef.current;
      if (!cur) return;
      setDrag(null);
      openCreatorAt(cur.dateStr, cur.startMin, cur.endMin);
    };
    window.addEventListener('mouseup', onUp);
    return () => window.removeEventListener('mouseup', onUp);
  }, []);

  const handleSaveCreated = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftTitle.trim()) return;
    const nowIso = new Date().toISOString();
    const taskId = `task-${Date.now()}`;
    const cat = draftCategory.trim() || (draftKind === 'event' ? 'Personal' : draftKind === 'focus' ? 'Learning' : undefined);
    const cleanTitle = draftKind === 'event' && !/meeting|call|sync|event/i.test(draftTitle) ? `${draftTitle.trim()}` : draftTitle.trim();

    await db.tasks.add({
      id: taskId,
      title: cleanTitle,
      status: 'planned',
      priority: draftPriority,
      category: cat,
      dueDate: draftDate,
      dueTime: draftTime,
      frequency: 'once_a_week',
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    await db.doItems.add({
      id: `do-${Date.now()}-0`,
      taskId,
      title: cleanTitle,
      completed: false,
      completedAt: null,
      status: 'pending',
      scheduledDate: draftDate,
      scheduledTime: draftTime,
      durationMinutes: draftDuration,
      order: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    if (draftSteps.length > 0) {
      await db.doItems.bulkAdd(
        draftSteps.map((st, idx) => ({
          id: `do-${Date.now()}-${idx + 1}`,
          taskId,
          title: st,
          completed: false,
          completedAt: null,
          status: 'pending' as const,
          order: idx + 1,
          createdAt: nowIso,
          updatedAt: nowIso,
        }))
      );
    }

    playCreate();
    setCreateOpen(false);
  };

  const grid = (days: Date[]) => {
    const hours = Array.from({ length: LAST_H - FIRST_H + 1 }, (_, i) => FIRST_H + i);
    const minFromY = (el: HTMLDivElement, clientY: number) => {
      const rect = el.getBoundingClientRect();
      const rel = Math.max(0, Math.min(rect.height, clientY - rect.top));
      return snap15(FIRST_H * 60 + (rel / HOUR_H) * 60);
    };

    return (
      <div style={{ overflowX: 'auto' }}>
        {/* Compact color-dot legend */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, padding: '0.25rem 0.5rem 0.6rem', borderBottom: '1px solid var(--divider)', marginBottom: 4 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
            {([['Task', 'var(--chart-1)'], ['Event', 'var(--chart-5)'], ['Focus', 'var(--chart-6)'], ['Personal', 'var(--chart-2)'], ['Work', 'var(--chart-3)'], ['Missed (×)', 'var(--danger)']] as [string, string][]).map(([lbl, col]) => (
              <span key={lbl} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span aria-hidden="true" style={{ width: 9, height: 9, borderRadius: '50%', background: col, display: 'inline-block' }} />
                {lbl}
              </span>
            ))}
          </div>
          <span className="subtitle" style={{ fontSize: '0.7rem' }}>Drag on any time slot to schedule</span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: `56px repeat(${days.length}, minmax(110px, 1fr))`, minWidth: days.length === 1 ? 0 : 760 }}>
          <div />
          {days.map((d) => {
            const isT = isSameDay(d, today);
            return (
              <button key={d.toISOString()} type="button" onClick={() => setSelected(d)} style={{ textAlign: 'center', padding: '0.5rem 0.25rem', border: 0, borderBottom: '1px solid var(--border-color)', borderRadius: '8px 8px 0 0', background: isSameDay(d, selected) ? 'var(--accent-soft)' : 'transparent', cursor: 'pointer', color: isT ? 'var(--accent-primary)' : 'var(--text-primary)' }}>
                <div style={{ fontWeight: 700, fontSize: '0.82rem', letterSpacing: '0.03em' }}>{format(d, 'EEE')}</div>
                <div className="num subtitle" style={{ fontSize: '0.74rem' }}>{format(d, 'MMM d')}{isT ? ' · Today' : ''}</div>
              </button>
            );
          })}
          <div style={{ position: 'relative', height: hours.length * HOUR_H }}>
            {hours.map((h) => <div key={h} className="num subtitle" style={{ position: 'absolute', top: (h - FIRST_H) * HOUR_H - 7, right: 8, fontSize: '0.68rem', fontWeight: 600 }}>{t12(h * 60).replace(':00', '')}</div>)}
          </div>
          {days.map((d) => {
            const ds = ymd(d);
            const timed = itemsOn(d).filter((i) => i.start !== null);
            const isDraggingThisDay = drag?.dateStr === ds;
            const dragLo = isDraggingThisDay ? Math.min(drag.startMin, drag.endMin) : 0;
            const dragHi = isDraggingThisDay ? Math.max(drag.startMin, drag.endMin) : 0;

            // Group overlapping items starting within 30 min of each other into horizontal dot clusters
            const placed: { item: CalItem; top: number; offsetIdx: number }[] = [];
            for (const it of timed) {
              const top = (((it.start as number) - FIRST_H * 60) / 60) * HOUR_H;
              if (top < 0 || top > hours.length * HOUR_H) continue;
              const siblings = placed.filter((p) => Math.abs(p.top - top) < 16).length;
              placed.push({ item: it, top, offsetIdx: siblings });
            }

            return (
              <div
                key={d.toISOString()}
                className="cal-grid-surface"
                onMouseDown={(e) => {
                  if ((e.target as HTMLElement).closest('button')) return;
                  const m = minFromY(e.currentTarget, e.clientY);
                  setDrag({ dateStr: ds, startMin: m, endMin: m + 30 });
                }}
                onMouseMove={(e) => {
                  if (!dragRef.current || dragRef.current.dateStr !== ds) return;
                  const m = minFromY(e.currentTarget, e.clientY);
                  setDrag((prev) => (prev ? { ...prev, endMin: m } : null));
                }}
                style={{
                  position: 'relative',
                  height: hours.length * HOUR_H,
                  borderLeft: '1px solid var(--divider)',
                  backgroundColor: isSameDay(d, today) ? 'color-mix(in srgb, var(--accent-soft) 55%, transparent)' : 'transparent',
                  cursor: 'crosshair',
                  userSelect: 'none',
                }}
              >
                {hours.map((h) => <div key={h} aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: (h - FIRST_H) * HOUR_H, borderTop: '1px dashed color-mix(in srgb, var(--divider) 80%, transparent)' }} />)}
                {isSameDay(d, today) && nowMin >= FIRST_H * 60 && nowMin <= (LAST_H + 1) * 60 && (
                  <div aria-label={`Current time ${t12(nowMin)}`} style={{ position: 'absolute', left: 0, right: 0, top: ((nowMin - FIRST_H * 60) / 60) * HOUR_H, borderTop: '2px solid var(--danger)', zIndex: 3, pointerEvents: 'none' }}>
                    <span className="num" style={{ position: 'absolute', right: 2, top: -9, fontSize: '0.62rem', background: 'var(--danger)', color: 'var(--bg-primary)', padding: '0 4px', borderRadius: 3 }}>{t12(nowMin)}</span>
                  </div>
                )}

                {isDraggingThisDay && (
                  <div
                    style={{
                      position: 'absolute',
                      left: 4,
                      right: 4,
                      top: ((dragLo - FIRST_H * 60) / 60) * HOUR_H,
                      height: Math.max(20, ((dragHi - dragLo) / 60) * HOUR_H),
                      borderRadius: 8,
                      border: '1.5px dashed var(--accent-primary)',
                      background: 'var(--accent-soft)',
                      zIndex: 4,
                      padding: '2px 6px',
                      fontSize: '0.68rem',
                      fontWeight: 700,
                      color: 'var(--accent-primary)',
                      pointerEvents: 'none',
                    }}
                  >
                    {t12(dragLo)} – {t12(Math.max(dragLo + 15, dragHi))}
                  </div>
                )}

                {placed.map(({ item: it, top, offsetIdx }) => {
                  const col = dotColorFor(it);
                  const durH = Math.max((((it.end as number) - (it.start as number)) / 60) * HOUR_H, 16);
                  const leftPx = 10 + (offsetIdx % 5) * 20;
                  const topPx = top + Math.floor(offsetIdx / 5) * 18;
                  return (
                    <React.Fragment key={it.id}>
                      {/* Subtle duration stem line */}
                      <span
                        aria-hidden="true"
                        style={{
                          position: 'absolute',
                          left: leftPx + 6,
                          top: topPx + 7,
                          width: 2,
                          height: Math.max(8, durH - 10),
                          background: `color-mix(in srgb, ${col} 45%, transparent)`,
                          borderRadius: 2,
                          pointerEvents: 'none',
                          zIndex: 1,
                        }}
                      />
                      <button
                        type="button"
                        className="cal-dot-btn"
                        title={`${KIND_LABEL[it.kind]}: ${it.title} (${t12(it.start as number)} – ${t12(it.end as number)})${it.missed ? ' · Missed' : it.done ? ' · Done' : ''}`}
                        aria-label={`${KIND_LABEL[it.kind]}: ${it.title}, ${t12(it.start as number)} to ${t12(it.end as number)}${it.missed ? ', missed' : it.done ? ', completed' : ''}. View details`}
                        onClick={(e) => { e.stopPropagation(); setActiveDot(it); }}
                        style={{
                          position: 'absolute',
                          top: topPx,
                          left: leftPx,
                          zIndex: 5,
                          background: col,
                          opacity: it.done ? 0.55 : 1,
                          outline: it.done ? '2px solid var(--success)' : undefined,
                        }}
                      >
                        {it.missed && <X size={9} style={{ color: '#fff', strokeWidth: 3 }} aria-hidden="true" />}
                        {it.done && !it.missed && <Check size={8} style={{ color: '#fff', strokeWidth: 3 }} aria-hidden="true" />}
                      </button>
                    </React.Fragment>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const monthGrid = (() => {
    const start = startOfWeek(startOfMonth(selected), { weekStartsOn: 1 });
    const days = eachDayOfInterval({ start, end: endOfWeek(endOfMonth(selected), { weekStartsOn: 1 }) });
    return (
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 6 }}>
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d} className="subtitle" style={{ textAlign: 'center', fontSize: '0.75rem', fontWeight: 600 }}>{d}</div>)}
        {days.map((d) => {
          const sc = dayScore(d);
          const inM = isSameMonth(d, selected);
          const dayItems = itemsOn(d);
          return (
            <button key={d.toISOString()} type="button" onClick={() => { setSelected(d); setView('day'); }} title={`${format(d, 'MMM d')}: ${sc}% activity`} style={{ minHeight: 74, padding: 8, textAlign: 'left', borderRadius: 10, cursor: 'pointer', border: isSameDay(d, selected) ? '2px solid var(--accent-primary)' : '1px solid var(--border-color)', background: inM ? heat(sc) : 'var(--surface-sunken)', opacity: inM ? 1 : 0.5, color: sc > 60 && inM ? 'var(--text-on-accent)' : 'var(--text-primary)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
              <div className="num" style={{ fontWeight: isSameDay(d, today) ? 800 : 600 }}>{format(d, 'd')}{isSameDay(d, today) ? ' · Today' : ''}</div>
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center', marginTop: 4 }}>
                {dayItems.slice(0, 6).map((it) => (
                  <span key={it.id} aria-hidden="true" style={{ width: 8, height: 8, borderRadius: '50%', background: dotColorFor(it), display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }} />
                ))}
                {dayItems.length > 6 && <span className="num" style={{ fontSize: '0.65rem' }}>+{dayItems.length - 6}</span>}
              </div>
            </button>
          );
        })}
      </div>
    );
  })();

  const rowFor = (i: CalItem) => (
    <div key={i.id} style={{ display: 'grid', gridTemplateColumns: '70px 14px 1fr 24px', alignItems: 'center', gap: 10, padding: '0.5rem 0', borderTop: '1px solid var(--divider)' }}>
      <span className="num subtitle" style={{ fontSize: '0.76rem' }}>{i.start !== null ? t12(i.start) : 'Anytime'}</span>
      <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: '50%', background: dotColorFor(i), display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
        {i.missed && <X size={8} style={{ color: '#fff', strokeWidth: 3 }} />}
      </span>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontWeight: 600, fontSize: '0.88rem', textDecoration: i.done ? 'line-through' : 'none', color: i.missed ? 'var(--danger)' : i.done ? 'var(--text-muted)' : 'var(--text-primary)' }}>{i.title}</div>
        <div className="subtitle" style={{ fontSize: '0.74rem' }}>{KIND_LABEL[i.kind]} · {i.desc}{i.missed ? ' · Missed' : ''}</div>
      </div>
      <button type="button" role="checkbox" aria-checked={i.done} aria-label={`${i.done ? 'Mark incomplete' : 'Mark complete'}: ${i.title}`} className={`check-circle ${i.done ? 'is-done' : ''}`} style={{ width: 20, height: 20, ...(i.missed ? { borderColor: 'var(--danger)', color: 'var(--danger)' } : {}) }} onClick={i.toggle}>
        {i.done ? <Check size={12} /> : i.missed ? <X size={11} aria-label="Missed" /> : null}
      </button>
    </div>
  );

  const agendaList = (days: Date[]) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {days.map((d) => { const its = itemsOn(d); if (!its.length) return null; return (
        <section key={d.toISOString()} aria-label={format(d, 'EEEE, MMM d')}><h4 style={{ fontSize: '0.9rem', marginBottom: 6 }}>{format(d, 'EEEE, MMM d')}</h4>{its.map((i) => rowFor(i))}</section>); })}
    </div>
  );

  const CHIPS: [Chip, string][] = [['all', 'All'], ['task', 'Tasks'], ['event', 'Events'], ['focus', 'Focus'], ['personal', 'Personal'], ['work', 'Work']];
  const running = focus.active?.running;
  const elapsedSec = Math.floor(focus.elapsedMs / 1000);
  const remainingSec = focus.active ? Math.max(0, focus.active.targetMinutes * 60 - elapsedSec) : 0;
  const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  const swSec = Math.floor(stopwatch.elapsedMs / 1000);
  const hhmmss = (s: number) => `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  return (
    <div className="view-container cal-page" style={{ gap: '0.55rem' }}>
      <DailyReviewPanel dateStr={ymd(selected)} onDateChange={(d) => setSelected(parseISO(d))} />

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
        <button className="btn btn-secondary btn-xs" style={{ height: 34 }} onClick={() => setSelected(new Date())}>Today</button>
        <button className="btn btn-secondary btn-icon btn-xs" style={{ height: 34, width: 34 }} aria-label="Previous" onClick={() => step(-1)}><ChevronLeft size={15} /></button>
        <button className="btn btn-secondary btn-icon btn-xs" style={{ height: 34, width: 34 }} aria-label="Next" onClick={() => step(1)}><ChevronRight size={15} /></button>
        <span className="num" style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '0.35rem 0.75rem', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', background: 'var(--bg-surface)', fontWeight: 600, fontSize: '0.84rem', height: 34, boxSizing: 'border-box' }}><CalendarIcon size={14} />{range}<ChevronDown size={13} /></span>
        <div role="radiogroup" aria-label="Calendar view" style={{ display: 'inline-flex', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', overflow: 'hidden', marginLeft: 'auto' }}>
          {(['day', 'week', 'month', 'agenda'] as View[]).map((v) => <button key={v} type="button" role="radio" aria-checked={view === v} className="btn btn-xs" style={{ borderRadius: 0, height: 34, background: view === v ? 'var(--accent-primary)' : 'var(--bg-surface)', color: view === v ? 'var(--text-on-accent)' : 'var(--text-primary)' }} onClick={() => setView(v)}>{v[0].toUpperCase() + v.slice(1)}</button>)}
        </div>
        <div style={{ position: 'relative' }}>
          <button className="btn btn-secondary btn-xs" style={{ height: 34 }} aria-haspopup="menu" aria-expanded={filterOpen} onClick={() => setFilterOpen(!filterOpen)}><Filter size={14} /> Filter</button>
          {filterOpen && <div role="menu" style={{ position: 'absolute', right: 0, top: '100%', zIndex: 40, minWidth: 200, background: 'var(--bg-elevated)', border: '1px solid var(--border-hover)', borderRadius: 'var(--radius-md)', boxShadow: 'var(--shadow-elevated)', padding: '0.6rem 0.8rem' }}>
            <label style={{ display: 'flex', gap: 8, fontSize: '0.85rem', alignItems: 'center' }}><input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} /> Show completed items</label></div>}
        </div>
      </div>

      <div className="tabbar" role="group" aria-label="Calendar categories" style={{ margin: 0 }}>
        {CHIPS.map(([c, l]) => <button key={c} type="button" aria-pressed={chip === c} className={`tab ${chip === c ? 'is-active' : ''}`} onClick={() => setChip(c)}>{l}</button>)}
        <button type="button" className="tab" onClick={() => openCreatorAt(ymd(selected), 9 * 60, 10 * 60)}><Plus size={14} /> Schedule Task / Event</button>
      </div>

      <div className="cal-body-row" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 320px', gap: '0.75rem', alignItems: 'stretch' }}>
        <section className="liquid-panel cal-grid-panel" aria-label="Calendar" style={{ padding: '0.75rem' }}>
          {view === 'week' && grid(weekDays)}
          {view === 'day' && grid([selected])}
          {view === 'month' && monthGrid}
          {view === 'agenda' && agendaList(Array.from({ length: 14 }, (_, i) => addDays(today, i)))}
        </section>

        <aside className="cal-aside" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {/* Focus Block */}
          <section className="liquid-panel" aria-label="Focus block" style={{ background: 'var(--accent-primary)', borderColor: 'var(--accent-primary)', color: 'var(--text-on-accent)' }}>
            <div style={{ fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.06em', opacity: 0.85, display: 'flex', alignItems: 'center', gap: 6 }}><Timer size={13} /> FOCUS BLOCK</div>

            {!focus.active ? (
              <>
                <label className="visually-hidden" htmlFor="focus-activity">Activity name</label>
                <input id="focus-activity" className="form-input" placeholder={focusItem?.title || 'Deep Work'} value={focusName} onChange={(e) => setFocusName(e.target.value)}
                  style={{ marginTop: 10, background: 'var(--bg-surface)', color: 'var(--text-primary)', fontFamily: 'var(--font-heading)', fontSize: '1.05rem', fontWeight: 600 }} />
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, fontSize: '0.85rem' }}>
                  Duration
                  <input type="number" min={1} max={240} aria-label="Focus duration, minutes" className="form-input" value={focusMins} onChange={(e) => setFocusMins(Math.max(1, Math.min(240, Number(e.target.value) || 25)))} style={{ width: 70, background: 'var(--bg-surface)', color: 'var(--text-primary)' }} /> min
                </label>
                <button className="btn" style={{ marginTop: 12, background: 'var(--bg-surface)', color: 'var(--text-primary)', width: '100%' }} onClick={() => focus.start(focusName.trim() || focusItem?.title || 'Deep Work', focusMins)}><Play size={15} /> Start Focus</button>
              </>
            ) : (
              <>
                <div style={{ fontFamily: 'var(--font-heading)', fontSize: '1.1rem', fontWeight: 600, margin: '4px 0 2px' }}>{focus.active.category}</div>
                <div className="num" style={{ fontSize: '2rem', fontWeight: 800, letterSpacing: '0.02em' }}>{mmss(remainingSec)}</div>
                <div className="subtitle num" style={{ fontSize: '0.78rem', opacity: 0.85 }}>{remainingSec === 0 ? "Time's up — great work!" : `of ${focus.active.targetMinutes} min, ${running ? 'running' : 'paused'}`}</div>
                <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                  <button className="btn" style={{ flex: 1, background: 'var(--bg-surface)', color: 'var(--text-primary)' }} onClick={() => focus.toggle()}>{running ? <Pause size={15} /> : <Play size={15} />}{running ? 'Pause' : 'Resume'}</button>
                  <button className="btn" style={{ flex: 1, background: 'var(--bg-surface)', color: 'var(--text-primary)' }} onClick={() => focus.finish()}><Square size={14} /> Finish</button>
                </div>
              </>
            )}
          </section>

          {/* Stopwatch Feature */}
          <section className="liquid-panel" aria-label="Activity stopwatch" style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
            <div style={{ fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.06em', color: 'var(--accent-primary)', display: 'flex', alignItems: 'center', gap: 6 }}>
              <Watch size={14} /> STOPWATCH
            </div>
            {!stopwatch.active ? (
              <>
                <label className="visually-hidden" htmlFor="sw-activity">Stopwatch activity</label>
                <input
                  id="sw-activity"
                  className="form-input"
                  placeholder="Activity to track…"
                  value={swActivity}
                  onChange={(e) => setSwActivity(e.target.value)}
                  style={{ fontSize: '0.9rem' }}
                />
                <div className="num" style={{ fontSize: '1.85rem', fontWeight: 800, letterSpacing: '0.04em', color: 'var(--text-primary)' }}>00:00:00</div>
                <button type="button" className="btn btn-primary" style={{ width: '100%' }} onClick={() => stopwatch.start(swActivity || focusItem?.title || 'Focus Activity')}>
                  <Play size={15} /> Start Stopwatch
                </button>
              </>
            ) : (
              <>
                <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-primary)' }}>{stopwatch.active.activity}</div>
                <div className="num" style={{ fontSize: '1.85rem', fontWeight: 800, letterSpacing: '0.04em', color: 'var(--accent-primary)' }}>{hhmmss(swSec)}</div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button type="button" className="btn btn-secondary btn-xs" style={{ flex: 1 }} onClick={stopwatch.toggle}>
                    {stopwatch.running ? <Pause size={13} /> : <Play size={13} />} {stopwatch.running ? 'Pause' : 'Resume'}
                  </button>
                  <button type="button" className="btn btn-primary btn-xs" style={{ flex: 1 }} onClick={stopwatch.saveAndReset}>
                    <Save size={13} /> Log Time
                  </button>
                  <button type="button" className="btn btn-secondary btn-icon btn-xs" aria-label="Reset stopwatch" onClick={stopwatch.reset}>
                    <RotateCcw size={13} />
                  </button>
                </div>
              </>
            )}
            {swSavedMsg && <span className="chip chip-success" style={{ fontSize: '0.72rem' }}>{swSavedMsg}</span>}
          </section>
        </aside>
      </div>

      {/* Dot-point detail modal / popover */}
      {activeDot && (
        <div className="drawer-scrim" role="dialog" aria-modal="true" aria-label="Scheduled item details" onClick={() => setActiveDot(null)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div className="liquid-panel liquid-panel-elevated" onClick={(e) => e.stopPropagation()} style={{ width: 'min(360px, 92vw)', display: 'flex', flexDirection: 'column', gap: '0.75rem', padding: '1.1rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span aria-hidden="true" style={{ width: 12, height: 12, borderRadius: '50%', background: dotColorFor(activeDot) }} />
                <span className="chip chip-neutral">{KIND_LABEL[activeDot.kind]}</span>
                {activeDot.missed && <span className="chip chip-danger"><X size={11} /> Missed</span>}
                {activeDot.done && <span className="chip chip-success"><Check size={11} /> Completed</span>}
              </div>
              <button type="button" className="btn btn-secondary btn-icon btn-xs" aria-label="Close" onClick={() => setActiveDot(null)}><X size={14} /></button>
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.05rem' }}>{activeDot.title}</h3>
              <p className="subtitle" style={{ fontSize: '0.82rem', marginTop: 4 }}>{activeDot.desc}</p>
              {activeDot.start !== null && (
                <div className="num subtitle" style={{ fontSize: '0.8rem', marginTop: 4, display: 'flex', alignItems: 'center', gap: 5 }}>
                  <Clock size={13} /> {t12(activeDot.start)} – {t12(activeDot.end ?? activeDot.start + 30)}
                </div>
              )}
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-secondary btn-xs" onClick={() => setActiveDot(null)}>Close</button>
              {activeDot.toggle && (
                <button type="button" className="btn btn-primary btn-xs" onClick={async () => { await activeDot.toggle?.(); setActiveDot(null); }}>
                  <Check size={13} /> {activeDot.done ? 'Reopen' : 'Mark Complete'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Compact To-Do List style drag-select creation modal */}
      {createOpen && (
        <div className="drawer-scrim" role="dialog" aria-modal="true" aria-label="Create scheduled task or event" onClick={() => setCreateOpen(false)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <form onSubmit={handleSaveCreated} className="liquid-panel liquid-panel-elevated" onClick={(e) => e.stopPropagation()} style={{ width: 'min(440px, 94vw)', display: 'flex', flexDirection: 'column', gap: '0.85rem', padding: '1.2rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--divider)', paddingBottom: '0.6rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: 8 }}><CalendarIcon size={17} style={{ color: 'var(--accent-primary)' }} /> New Scheduled {KIND_LABEL[draftKind]}</h3>
              <button type="button" className="btn btn-secondary btn-icon btn-xs" aria-label="Close" onClick={() => setCreateOpen(false)}><X size={14} /></button>
            </div>

            <div role="radiogroup" aria-label="Item type" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
              {(['task', 'event', 'focus'] as Kind[]).map((k) => (
                <button key={k} type="button" role="radio" aria-checked={draftKind === k} className={`btn btn-xs ${draftKind === k ? 'btn-primary' : 'btn-secondary'}`} style={{ justifyContent: 'center' }} onClick={() => setDraftKind(k)}>
                  {KIND_LABEL[k]}
                </button>
              ))}
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="cal-create-title">Title *</label>
              <input id="cal-create-title" className="form-input" autoFocus required placeholder={draftKind === 'event' ? 'e.g. Team Sync' : 'e.g. Review Architecture'} value={draftTitle} onChange={(e) => setDraftTitle(e.target.value)} />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr 0.8fr', gap: '0.5rem' }}>
              <div className="form-group">
                <label className="form-label" htmlFor="cal-create-date">Date</label>
                <input id="cal-create-date" type="date" className="form-input" value={draftDate} onChange={(e) => setDraftDate(e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="cal-create-time">Start</label>
                <input id="cal-create-time" type="time" className="form-input" value={draftTime} onChange={(e) => setDraftTime(e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="cal-create-dur">Mins</label>
                <input id="cal-create-dur" type="number" min={15} max={480} step={15} className="form-input" value={draftDuration} onChange={(e) => setDraftDuration(Math.max(15, Number(e.target.value) || 30))} />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
              <div className="form-group">
                <label className="form-label" htmlFor="cal-create-cat">Category</label>
                <input id="cal-create-cat" className="form-input" list="cal-cat-opts" placeholder="Work, Personal, Learning" value={draftCategory} onChange={(e) => setDraftCategory(e.target.value)} />
                <datalist id="cal-cat-opts">{['Work', 'Personal', 'Learning', 'Health'].map((c) => <option key={c} value={c} />)}</datalist>
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="cal-create-pri">Priority</label>
                <select id="cal-create-pri" className="form-select" value={draftPriority} onChange={(e) => setDraftPriority(e.target.value as any)}>
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="critical">Critical</option>
                </select>
              </div>
            </div>

            {/* Compact To-Do List steps */}
            <div className="form-group">
              <label className="form-label">Do-List Steps ({draftSteps.length})</label>
              {draftSteps.length > 0 && (
                <ul style={{ listStyle: 'none', margin: '0 0 6px', padding: 0, display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 90, overflowY: 'auto' }}>
                  {draftSteps.map((s, idx) => (
                    <li key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8rem', padding: '3px 8px', background: 'var(--bg-primary)', borderRadius: 6, border: '1px solid var(--border-color)' }}>
                      <span>{s}</span>
                      <button type="button" className="link-action" aria-label={`Remove step ${s}`} onClick={() => setDraftSteps((p) => p.filter((_, i) => i !== idx))}><X size={12} /></button>
                    </li>
                  ))}
                </ul>
              )}
              <div style={{ display: 'flex', gap: 6 }}>
                <input
                  className="form-input"
                  placeholder="Add a step…"
                  value={draftStepInput}
                  onChange={(e) => setDraftStepInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && draftStepInput.trim()) {
                      e.preventDefault();
                      setDraftSteps((p) => [...p, draftStepInput.trim()]);
                      setDraftStepInput('');
                    }
                  }}
                />
                <button type="button" className="btn btn-secondary btn-xs" onClick={() => { if (draftStepInput.trim()) { setDraftSteps((p) => [...p, draftStepInput.trim()]); setDraftStepInput(''); } }}><Plus size={13} /> Step</button>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', borderTop: '1px solid var(--divider)', paddingTop: '0.6rem' }}>
              <button type="button" className="btn btn-secondary btn-xs" onClick={() => setCreateOpen(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary btn-xs"><Plus size={14} /> Save {KIND_LABEL[draftKind]}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
