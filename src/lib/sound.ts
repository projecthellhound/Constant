import clickUrl from '../assets/sounds/click.mp3';
import createUrl from '../assets/sounds/create.mp3';

/**
 * Lightweight UI sound effects: a short click for interactive elements, and a slightly richer
 * "creation" chime whenever the user successfully creates or saves something new.
 *
 * Audio elements are pooled per-sound and reused so rapid repeated clicks don't stutter —
 * Audio() playback is restarted from 0 rather than creating a new element each time, except
 * when a sound is still playing, in which case a short-lived extra element is used so the two
 * plays don't cut each other off.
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
export const soundEnabled = (): boolean => { try { return localStorage.getItem(SOUND_KEY) !== '0'; } catch { return true; } };
export const setSoundEnabled = (on: boolean) => { try { localStorage.setItem(SOUND_KEY, on ? '1' : '0'); } catch { /* ignore */ } };

const clickPool = new SoundPool(clickUrl, 0.5);
const createPool = new SoundPool(createUrl, 0.6);

/** Plays the short click sound. Used on any interactive panel/button press. */
export const playClick = () => { if (soundEnabled()) clickPool.play(); };
/** Plays the richer "something new was created/saved" chime. */
export const playCreate = () => { if (soundEnabled()) createPool.play(); };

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
