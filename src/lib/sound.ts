import bellUrl from '../assets/sounds/bell-notification.wav';
import dryPopUrl from '../assets/sounds/dry-pop.wav';
import softwareBackUrl from '../assets/sounds/software-back.wav';
import focusBlockUrl from '../assets/sounds/focus-block.wav';
import upliftingFluteUrl from '../assets/sounds/uplifting-flute.wav';

/**
 * Unified reminder & focus-block tone playback.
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

const REMINDER_TONE_KEY = 'habitos.sound.reminderTone';

export type ReminderToneId = 'bell' | 'dry-pop' | 'software-back' | 'focus-block' | 'uplifting-flute' | 'none';

export interface ToneOption<T extends string = ReminderToneId> {
  id: T;
  label: string;
  description: string;
}

export const REMINDER_TONES: ToneOption[] = [
  { id: 'bell', label: 'Bell Notification', description: 'Crisp bell chime for reminders and focus alerts.' },
  { id: 'dry-pop', label: 'Dry Pop', description: 'Subtle, minimal pop for quick pings.' },
  { id: 'software-back', label: 'Software Back', description: 'Clean soft synth tone.' },
  { id: 'focus-block', label: 'Focus Block', description: 'Balanced chime for focus sessions and reminders.' },
  { id: 'uplifting-flute', label: 'Uplifting Flute', description: 'Gentle melodic flute tone.' },
  { id: 'none', label: 'Silent', description: 'Mute all reminder and focus alert sounds.' },
];

export const getReminderTone = (): ReminderToneId => {
  try {
    const v = localStorage.getItem(REMINDER_TONE_KEY);
    if (v && REMINDER_TONES.some((t) => t.id === v)) return v as ReminderToneId;
  } catch { /* ignore */ }
  return 'bell';
};

export const setReminderTone = (id: ReminderToneId) => {
  try { localStorage.setItem(REMINDER_TONE_KEY, id); } catch { /* ignore */ }
};

const tonePools: Record<Exclude<ReminderToneId, 'none'>, SoundPool> = {
  bell: new SoundPool(bellUrl, 0.75),
  'dry-pop': new SoundPool(dryPopUrl, 0.75),
  'software-back': new SoundPool(softwareBackUrl, 0.75),
  'focus-block': new SoundPool(focusBlockUrl, 0.8),
  'uplifting-flute': new SoundPool(upliftingFluteUrl, 0.8),
};

/** Plays the selected (or previewed) unified reminder & focus tone. */
export const playReminderTone = (overrideId?: ReminderToneId) => {
  const id = overrideId ?? getReminderTone();
  if (id === 'none') return;
  tonePools[id]?.play();
};

export const playNotificationTone = playReminderTone;
export const playFocusTone = playReminderTone;
