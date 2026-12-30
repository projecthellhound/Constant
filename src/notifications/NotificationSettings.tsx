import React, { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { AlarmClock, Bell, BellRing, CheckSquare, StickyNote } from 'lucide-react';
import { db } from '../db/schema';
import { notificationPermission, requestNotificationPermission, sendSystemNotification } from './platform';
import { playReminderTone } from '../lib/sound';

export const NotificationSettings: React.FC = () => {
  const settings = useLiveQuery(() => db.settings.get('default'));
  const [perm, setPerm] = useState(notificationPermission());
  const [msg, setMsg] = useState('');

  useEffect(() => {
    const sync = () => setPerm(notificationPermission());
    sync();
    window.addEventListener('focus', sync);
    return () => window.removeEventListener('focus', sync);
  }, []);

  if (!settings) return null;
  const habitsOn = settings.habitRemindersEnabled !== false;
  const taskDueOn = settings.taskDueRemindersEnabled !== false;
  const enable = async () => { setPerm(await requestNotificationPermission()); };
  const test = async () => {
    playReminderTone();
    const ok = await sendSystemNotification('CONSTANT', 'Notifications are working.', 'test');
    setMsg(ok ? 'Test notification sent with your active reminder tone.' : 'System notifications are not allowed here — in-app pop-ups and tones will still play while the app is open.');
  };

  return (
    <>
      <section className="liquid-panel" aria-label="Notification permission">
        <h3 className="panel-title" style={{ marginBottom: 4 }}><Bell size={18} /> Notifications</h3>
        <p className="subtitle" style={{ fontSize: '0.85rem', marginBottom: '1rem' }}>Pop-ups and alert tones appear inside the app whenever it is open. Allow system notifications to also get them as native alerts.</p>
        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <span className={`chip ${perm === 'granted' ? 'chip-success' : 'chip-neutral'}`}>System notifications: {perm === 'granted' ? 'allowed' : perm === 'denied' ? 'blocked' : perm === 'unsupported' ? 'unsupported' : 'not yet allowed'}</span>
          {perm !== 'granted' && perm !== 'unsupported' && <button type="button" className="btn btn-primary btn-xs" onClick={enable}>Allow notifications</button>}
          <button type="button" className="btn btn-secondary btn-xs" onClick={test}><BellRing size={13} /> Send test</button>
        </div>
        {msg && <p role="status" className="subtitle" style={{ fontSize: '0.8rem', marginTop: '0.6rem' }}>{msg}</p>}
      </section>

      <section className="liquid-panel" aria-label="Reminders">
        <h3 className="panel-title" style={{ marginBottom: 4 }}><AlarmClock size={18} /> Reminders</h3>
        <p className="subtitle" style={{ fontSize: '0.85rem', marginBottom: '1rem' }}>One place for every scheduled reminder — routines, tasks, scheduled events, and notes. If something isn&apos;t completed or skipped within 5 minutes of its time, it&apos;s automatically marked missed with an X.</p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.9rem' }}>
            <input type="checkbox" checked={habitsOn} onChange={(e) => db.settings.update('default', { habitRemindersEnabled: e.target.checked })} />
            <CheckSquare size={15} aria-hidden="true" /> Habit reminders <span className="subtitle" style={{ fontSize: '0.78rem' }}>— times are set per routine, in Routine → edit.</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.9rem' }}>
            <input type="checkbox" checked={taskDueOn} onChange={(e) => db.settings.update('default', { taskDueRemindersEnabled: e.target.checked })} />
            <CheckSquare size={15} aria-hidden="true" /> Task due-time reminders <span className="subtitle" style={{ fontSize: '0.78rem' }}>— pings at task or scheduled event time and alerts if uncompleted.</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.9rem' }}>
            <input type="checkbox" checked disabled readOnly />
            <StickyNote size={15} aria-hidden="true" /> Note reminders <span className="subtitle" style={{ fontSize: '0.78rem' }}>— set one from a note&apos;s details panel (Reminder field); always on.</span>
          </label>
        </div>
      </section>
    </>
  );
};
