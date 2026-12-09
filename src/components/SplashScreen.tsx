import React from 'react';
import { greetingFor } from '../auth/account';

const NAME = 'CONSTANT';

/**
 * App-launch splash: an animated ring draws itself in around the logo mark, the mark pops in on
 * its heels, and "CONSTANT" letters cascade in one at a time — a small, unique signature moment
 * rather than a generic fade-in. Purely CSS-driven (no JS timers) so it never jank on a slow
 * first paint; App.tsx controls how long it stays mounted.
 */
export const SplashScreen: React.FC<{ showGreeting?: boolean; userName?: string }> = ({ showGreeting, userName }) => (
  <div
    role="status"
    aria-label="CONSTANT, Personalized Routine Tracker, loading"
    style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100vh',
      backgroundColor: 'var(--bg-primary)', backgroundImage: 'var(--bg-image, none)', backgroundSize: 'cover', backgroundPosition: 'center',
      color: 'var(--text-primary)', position: 'relative', overflow: 'hidden',
    }}
  >
    <div aria-hidden="true" style={{ position: 'absolute', inset: 0, background: 'var(--bg-scrim, transparent)' }} />

    <div className="splash-stage" style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1.4rem' }}>
      <div className="splash-mark" aria-hidden="true">
        <svg width={118} height={118} viewBox="0 0 118 118" style={{ position: 'absolute', inset: 0 }}>
          <circle className="splash-ring" cx={59} cy={59} r={52} fill="none" stroke="var(--accent-primary)" strokeWidth={2.5} strokeLinecap="round" />
        </svg>
        <img src={`${import.meta.env.BASE_URL}icon.png`} alt="" width={96} height={96} draggable={false} className="splash-icon" />
      </div>

      <div className="splash-wordmark" aria-hidden="true">
        {NAME.split('').map((ch, i) => (
          <span key={i} className="splash-letter" style={{ animationDelay: `${520 + i * 55}ms` }}>{ch}</span>
        ))}
      </div>
      {/* Visually-hidden plain-text duplicate: the animated wordmark above splits "CONSTANT" across
          one <span> per letter for the stagger effect, so this is here for text search, translation
          tools, and anything (including tests) that looks up the literal word in the DOM. */}
      <span className="visually-hidden">{NAME}</span>
      <p className="splash-tagline" style={{ fontSize: '0.92rem', color: 'var(--text-secondary)', letterSpacing: '0.04em' }}>Personalized Routine Tracker</p>

      {showGreeting && (
        <p aria-live="polite" className="splash-greeting" style={{ fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-primary)' }}>{greetingFor(userName)}</p>
      )}
    </div>

    <style>{`
      @keyframes splashRingDraw { from { stroke-dasharray: 0 327; opacity: 0; } 55% { opacity: 1; } to { stroke-dasharray: 327 327; opacity: 1; } }
      @keyframes splashIconPop { 0% { opacity: 0; transform: scale(0.55) rotate(-8deg); } 60% { opacity: 1; transform: scale(1.08) rotate(2deg); } 100% { opacity: 1; transform: scale(1) rotate(0deg); } }
      @keyframes splashLetterIn { from { opacity: 0; transform: translateY(10px); filter: blur(2px); } to { opacity: 1; transform: translateY(0); filter: blur(0); } }
      @keyframes splashFadeUp { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }
      @keyframes splashGlow { 0%, 100% { filter: drop-shadow(0 0 0 transparent); } 50% { filter: drop-shadow(0 0 14px var(--accent-glow)); } }

      .splash-mark { position: relative; width: 118px; height: 118px; display: flex; align-items: center; justify-content: center; animation: splashGlow 2.6s ease-in-out 900ms infinite; }
      .splash-ring { animation: splashRingDraw 900ms var(--ease-fluid) forwards; transform-origin: center; }
      .splash-icon { position: relative; object-fit: contain; opacity: 0; animation: splashIconPop 620ms var(--ease-fluid) 260ms forwards; }
      .splash-wordmark { display: flex; }
      .splash-letter { display: inline-block; opacity: 0; font-family: var(--font-heading); font-weight: 800; font-size: 2rem; letter-spacing: 0.22em; line-height: 1.1; animation: splashLetterIn 420ms var(--ease-fluid) forwards; }
      .splash-letter:first-child { margin-left: 0.22em; }
      .splash-tagline, .splash-greeting { opacity: 0; animation: splashFadeUp 500ms var(--ease-fluid) 1150ms forwards; }
      .splash-greeting { animation-delay: 1300ms; }
    `}</style>
  </div>
);
