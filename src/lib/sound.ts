import clickUrl from '../assets/sounds/click.mp3';
import createUrl from '../assets/sounds/create.mp3';
import bellUrl from '../assets/sounds/bell-notification.wav';
import dryPopUrl from '../assets/sounds/dry-pop.wav';
import softwareBackUrl from '../assets/sounds/software-back.wav';
import focusBlockUrl from '../assets/sounds/focus-block.wav';
import upliftingFluteUrl from '../assets/sounds/uplifting-flute.wav';
import weirdAlarmUrl from '../assets/sounds/weird-alarm.wav';

/**
 * Lightweight UI sound effects + configurable notification and focus-block tones.
 */
class SoundPool {
  private url: string;
  private pool: HTMLAudioElement[] = [];
  private volume: number;

  constructor(url: string, volume = 1) { this.url = url; this.volume = volume; }

  play() {
    try {
      let el = this.pool.find((a) => a.paused || a.ended);
      if (!el) {
        el = new Audio(this.url);
        el.volume = this.volume;
        if (this.pool.length < 4) this.pool.push(el);
      }
      el.currentTime = 0;
      void el.play().catch(() => { /* blocked until a user gesture elsewhere on the page; harmless */ });
    } catch { /* ignore — sound is a nice-to-have, never block the action it's attached to */ }
  }
}

const SOUND_KEY = 'habitos.sound.enabled';
const NOTIFY_TONE_KEY = 'habitos.sound.notifyTone';
const FOCUS_TONE_KEY = 'habitos.sound.focusTone';

export type NotificationToneId = 'bell' | 'dry-pop' | 'software-back' | 'none';
export type FocusToneId = 'focus-block' | 'uplifting-flute' | 'weird-alarm' | 'none';

export interface ToneOption<T extends string> {
  id: T;
  label: string;
  description: string;
}

export const NOTIFICATION_TONES: ToneOption<NotificationToneId>[] = [
  { id: 'bell', label: 'Bell Notification', description: 'Crisp bell chime for reminders and due alerts.' },
  { id: 'dry-pop', label: 'Dry Pop', description: 'Subtle, minimal pop for quick pings.' },
  { id: 'software-back', label: 'Software Back', description: 'Clean soft synth tone.' },
  { id: 'none', label: 'Silent', description: 'Mute notification alert sounds.' },
];

export const FOCUS_TONES: ToneOption<FocusToneId>[] = [
  { id: 'focus-block', label: 'Focus Block', description: 'Balanced chime when a focus session ends.' },
  { id: 'uplifting-flute', label: 'Uplifting Flute', description: 'Gentle melodic flute alarm.' },
  { id: 'weird-alarm', label: 'Classic Alarm', description: 'Distinctive alarm for deep work timers.' },
  { id: 'none', label: 'Silent', description: 'Mute timer & focus block alarms.' },
];

export const soundEnabled = (): boolean => { try { return localStorage.getItem(SOUND_KEY) !== '0'; } catch { return true; } };
export const setSoundEnabled = (on: boolean) => { try { localStorage.setItem(SOUND_KEY, on ? '1' : '0'); } catch { /* ignore */ } };

export const getNotificationTone = (): NotificationToneId => {
  try {
    const v = localStorage.getItem(NOTIFY_TONE_KEY);
    if (v === 'bell' || v === 'dry-pop' || v === 'software-back' || v === 'none') return v;
  } catch { /* ignore */ }
  return 'bell';
};
export const setNotificationTone = (id: NotificationToneId) => { try { localStorage.setItem(NOTIFY_TONE_KEY, id); } catch { /* ignore */ } };

export const getFocusTone = (): FocusToneId => {
  try {
    const v = localStorage.getItem(FOCUS_TONE_KEY);
    if (v === 'focus-block' || v === 'uplifting-flute' || v === 'weird-alarm' || v === 'none') return v;
  } catch { /* ignore */ }
  return 'focus-block';
};
export const setFocusTone = (id: FocusToneId) => { try { localStorage.setItem(FOCUS_TONE_KEY, id); } catch { /* ignore */ } };

const clickPool = new SoundPool(clickUrl, 0.5);
const createPool = new SoundPool(createUrl, 0.6);

const notifyPools: Record<Exclude<NotificationToneId, 'none'>, SoundPool> = {
  bell: new SoundPool(bellUrl, 0.75),
  'dry-pop': new SoundPool(dryPopUrl, 0.75),
  'software-back': new SoundPool(softwareBackUrl, 0.75),
};

const focusPools: Record<Exclude<FocusToneId, 'none'>, SoundPool> = {
  'focus-block': new SoundPool(focusBlockUrl, 0.8),
  'uplifting-flute': new SoundPool(upliftingFluteUrl, 0.8),
  'weird-alarm': new SoundPool(weirdAlarmUrl, 0.8),
};

/** Plays the short click sound. Used on any interactive panel/button press. */
export const playClick = () => { if (soundEnabled()) clickPool.play(); };
/** Plays the richer "something new was created/saved" chime. */
export const playCreate = () => { if (soundEnabled()) createPool.play(); };
/** Plays the selected (or previewed) notification tone. */
export const playNotificationTone = (overrideId?: NotificationToneId) => {
  const id = overrideId ?? getNotificationTone();
  if (id === 'none') return;
  notifyPools[id]?.play();
};
/** Plays the selected (or previewed) focus-block/timer alarm tone. */
export const playFocusTone = (overrideId?: FocusToneId) => {
  const id = overrideId ?? getFocusTone();
  if (id === 'none') return;
  focusPools[id]?.play();
};

/**
 * Installs a single document-level, capture-phase click listener that plays the click sound for
 * any press on an interactive element (buttons, links, checkboxes, role="button"/"tab"/"radio"
 * controls, and the app's own nav items). Call once, at the app root.
 */
export function installGlobalClickSound(): () => void {
  const isInteractive = (el: Element | null): boolean => {
    let node: Element | null = el;
    for (let i = 0; i < 6 && node; i++) {
      const tag = node.tagName;
      if (tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY') return true;
      const role = node.getAttribute?.('role');
      if (role && ['button', 'tab', 'radio', 'menuitem', 'menuitemradio', 'switch', 'option', 'checkbox'].includes(role)) return true;
      if (node.classList?.contains('sidebar-nav-item') || node.classList?.contains('tab') || node.classList?.contains('np-item') || node.classList?.contains('check-square')) return true;
      if ((node as HTMLInputElement).tagName === 'INPUT' && (node as HTMLInputElement).type === 'checkbox') return true;
      node = node.parentElement;
    }
    return false;
  };
  const handler = (e: MouseEvent) => {
    const target = e.target as Element | null;
    if (target && isInteractive(target)) playClick();
  };
  document.addEventListener('click', handler, { capture: true });
  return () => document.removeEventListener('click', handler, { capture: true });
}
