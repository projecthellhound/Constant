import React, { useRef, useState } from 'react';
import { Eye, EyeOff, LogIn, MoreVertical, Plus, RotateCcw, UserPlus, Users } from 'lucide-react';
import { Brand } from './Brand';
import { createAccount, hasAccount, resetPasscodeWithEmail, signIn } from '../auth/account';
import { isValidEmail, validatePasscode } from '../auth/crypto';
import { SwitchUserModal } from './SwitchUserModal';
import { hasRecognizedTable, importTables } from '../db/backup';
import { db } from '../db/schema';

interface Props { mode: 'create' | 'login'; knownName?: string; knownEmail?: string; onAuthenticated: () => void }

/** First-launch sign-up or 4-digit passcode unlock screen. */
export const LoginPortal: React.FC<Props> = ({ mode, knownName, onAuthenticated }) => {
  const [name, setName] = useState(knownName || '');
  const [email, setEmail] = useState('');
  const [digits, setDigits] = useState<string[]>(['', '', '', '']);
  const [passcode, setPasscode] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [fails, setFails] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [switchOpen, setSwitchOpen] = useState(false);
  const [forgot, setForgot] = useState(false);
  const [restoreMsg, setRestoreMsg] = useState('');
  const restoreInputRef = useRef<HTMLInputElement | null>(null);
  const digitRefs = useRef<Array<HTMLInputElement | null>>([]);
  const creating = mode === 'create';

  const handleRestoreFile = (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    setError('');
    setRestoreMsg('');
    setBusy(true);
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const data = JSON.parse(String(e.target?.result || ''));
        if (!data || typeof data !== 'object' || !hasRecognizedTable(data)) {
          setError('Not a valid Constant backup file.');
          return;
        }
        await importTables(data);
        const restored = await db.settings.get('default');
        if (hasAccount(restored)) {
          setRestoreMsg('Backup restored. Enter your 4-digit passcode to unlock.');
        } else {
          setRestoreMsg('Backup data restored! Create an account to continue.');
        }
      } catch (err: any) {
        setError(`Restore failed: ${err?.message || 'invalid file'}`);
      } finally {
        ev.target.value = '';
        setBusy(false);
      }
    };
    reader.onerror = () => {
      ev.target.value = '';
      setBusy(false);
      setError('Could not read backup file.');
    };
    reader.readAsText(file);
  };

  const handleDigitChange = (idx: number, raw: string) => {
    const cleaned = raw.replace(/\D/g, '');
    if (cleaned.length > 1) {
      const next = [...digits];
      for (let i = 0; i < 4 - idx && i < cleaned.length; i++) {
        next[idx + i] = cleaned[i];
      }
      setDigits(next);
      const focusIdx = Math.min(3, idx + cleaned.length);
      digitRefs.current[focusIdx]?.focus();
      return;
    }
    const next = [...digits];
    next[idx] = cleaned;
    setDigits(next);
    if (cleaned && idx < 3) {
      digitRefs.current[idx + 1]?.focus();
    }
  };

  const handleDigitKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[idx] && idx > 0) {
      digitRefs.current[idx - 1]?.focus();
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError('');

    if (creating) {
      if (!name.trim()) return setError('Enter your name.');
      if (!isValidEmail(email)) return setError('Enter a valid email address.');
      const badPin = validatePasscode(passcode);
      if (badPin) return setError(badPin);
      if (passcode !== confirm) return setError('Passcodes do not match.');
      setBusy(true);
      try {
        await createAccount({ name, email, password: passcode });
        onAuthenticated();
      } catch (err: any) {
        setError(err?.message || 'Could not create the account.');
      } finally {
        setBusy(false);
      }
      return;
    }

    if (forgot) {
      if (!isValidEmail(email)) return setError('Enter your registered email address.');
      const badPin = validatePasscode(passcode);
      if (badPin) return setError(badPin);
      if (passcode !== confirm) return setError('Passcodes do not match.');
      setBusy(true);
      try {
        const res = await resetPasscodeWithEmail(email, passcode);
        if (res === 'ok') onAuthenticated();
        else setError('That email does not match this profile.');
      } catch (err: any) {
        setError(err?.message || 'Could not reset passcode.');
      } finally {
        setBusy(false);
      }
      return;
    }

    const pin = digits.join('');
    if (!/^\d{4}$/.test(pin)) return setError('Enter your 4-digit passcode.');
    setBusy(true);
    try {
      if (fails >= 3) await new Promise((r) => setTimeout(r, Math.min(fails, 6) * 700));
      const res = await signIn(pin);
      if (res === 'ok') {
        onAuthenticated();
      } else {
        setFails((n) => n + 1);
        setDigits(['', '', '', '']);
        digitRefs.current[0]?.focus();
        setError('Incorrect 4-digit passcode.');
      }
    } catch (err: any) {
      setError(err?.message || 'Unlock failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2rem', background: 'var(--bg-primary)', backgroundImage: 'var(--bg-image, none)', backgroundSize: 'cover', backgroundPosition: 'center', position: 'relative' }}>
      <div aria-hidden="true" style={{ position: 'absolute', inset: 0, background: 'var(--bg-scrim, transparent)' }} />

      {/* Top-right account options menu (Switch Account / Restore Backup) */}
      <div style={{ position: 'fixed', top: 20, right: 20, zIndex: 20 }}>
        <button type="button" className="btn btn-secondary btn-icon" aria-label="Account options" aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((o) => !o)}>
          <MoreVertical size={16} />
        </button>
        {menuOpen && (
          <div role="menu" style={{ position: 'absolute', right: 0, top: '100%', marginTop: 6, zIndex: 30, minWidth: 190, background: 'var(--bg-elevated)', border: '1px solid var(--border-hover)', borderRadius: 'var(--radius-md)', boxShadow: 'var(--shadow-elevated)', padding: 4, display: 'flex', flexDirection: 'column' }}>
            {!creating && (
              <button role="menuitem" className="row-hover" onClick={() => { setMenuOpen(false); setSwitchOpen(true); }} style={{ display: 'flex', alignItems: 'center', gap: 8, textAlign: 'left', padding: '0.5rem 0.7rem', background: 'none', border: 0, borderRadius: 6, cursor: 'pointer', fontSize: '0.85rem', color: 'var(--text-primary)' }}>
                <Users size={15} /> Switch user
              </button>
            )}
            <button role="menuitem" className="row-hover" onClick={() => { setMenuOpen(false); restoreInputRef.current?.click(); }} style={{ display: 'flex', alignItems: 'center', gap: 8, textAlign: 'left', padding: '0.5rem 0.7rem', background: 'none', border: 0, borderRadius: 6, cursor: 'pointer', fontSize: '0.85rem', color: 'var(--text-primary)' }}>
              <Plus size={15} /> Restore from backup
            </button>
          </div>
        )}
      </div>

      <input
        ref={restoreInputRef}
        type="file"
        accept="application/json,.json"
        hidden
        aria-label="Restore backup file"
        onChange={handleRestoreFile}
      />

      <main style={{ position: 'relative', width: '100%', maxWidth: 420, display: 'flex', flexDirection: 'column', gap: '1rem', alignItems: 'center' }}>
        <form onSubmit={submit} noValidate aria-label={creating ? 'Create account' : 'Sign in'} className="liquid-panel liquid-panel-elevated" style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '1.1rem', padding: '2rem 1.85rem', borderRadius: 20 }}>
          <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: '0.75rem' }}>
            {creating && (
              <button
                type="button"
                className="btn btn-secondary btn-icon btn-xs"
                aria-label="Restore from backup"
                title="Restore from backup file"
                disabled={busy}
                onClick={() => restoreInputRef.current?.click()}
                style={{ position: 'absolute', right: 0, top: 0 }}
              >
                <Plus size={15} />
              </button>
            )}
            <Brand size="lg" align="center" />
            <div>
              <h1 style={{ fontSize: '1.45rem', margin: 0 }}>
                {creating ? 'Create your account' : forgot ? 'Reset passcode' : knownName ? `Welcome back, ${knownName}` : 'Welcome back'}
              </h1>
              <p className="subtitle" style={{ fontSize: '0.85rem', marginTop: 4 }}>
                {creating
                  ? 'Set up your profile and a 4-digit passcode.'
                  : forgot
                    ? 'Verify your registered email to set a new 4-digit passcode.'
                    : 'Enter your 4-digit passcode'}
              </p>
            </div>
          </div>

          {creating ? (
            <>
              <div className="form-group">
                <label className="form-label" htmlFor="auth-name">Name</label>
                <input id="auth-name" className="form-input" autoComplete="name" autoFocus maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="auth-email">Email</label>
                <input id="auth-email" className="form-input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 10 }}>
                <div className="form-group" style={{ minWidth: 0 }}>
                  <label className="form-label" htmlFor="auth-pin">4-digit passcode</label>
                  <div style={{ position: 'relative' }}>
                    <input
                      id="auth-pin"
                      className="form-input num"
                      style={{ width: '100%', minWidth: 0, boxSizing: 'border-box', paddingRight: 36, letterSpacing: '0.35em', textAlign: 'center', fontWeight: 700 }}
                      type={show ? 'text' : 'password'}
                      inputMode="numeric"
                      maxLength={4}
                      placeholder="••••"
                      autoComplete="new-password"
                      value={passcode}
                      onChange={(e) => setPasscode(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    />
                    <button type="button" className="link-action" aria-label={show ? 'Hide passcode' : 'Show passcode'} onClick={() => setShow(!show)} style={{ position: 'absolute', right: 4, top: 8 }}>
                      {show ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>
                <div className="form-group" style={{ minWidth: 0 }}>
                  <label className="form-label" htmlFor="auth-pin-confirm">Confirm passcode</label>
                  <input
                    id="auth-pin-confirm"
                    className="form-input num"
                    style={{ width: '100%', minWidth: 0, boxSizing: 'border-box', letterSpacing: '0.35em', textAlign: 'center', fontWeight: 700 }}
                    type={show ? 'text' : 'password'}
                    inputMode="numeric"
                    maxLength={4}
                    placeholder="••••"
                    autoComplete="new-password"
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  />
                </div>
              </div>
            </>
          ) : forgot ? (
            <>
              <div className="form-group">
                <label className="form-label" htmlFor="forgot-email">Registered email</label>
                <input id="forgot-email" className="form-input" type="email" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 10 }}>
                <div className="form-group" style={{ minWidth: 0 }}>
                  <label className="form-label" htmlFor="forgot-pin">New passcode</label>
                  <div style={{ position: 'relative' }}>
                    <input
                      id="forgot-pin"
                      className="form-input num"
                      style={{ width: '100%', minWidth: 0, boxSizing: 'border-box', paddingRight: 32, letterSpacing: '0.35em', textAlign: 'center', fontWeight: 700 }}
                      type={show ? 'text' : 'password'}
                      inputMode="numeric"
                      maxLength={4}
                      placeholder="••••"
                      value={passcode}
                      onChange={(e) => setPasscode(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    />
                    <button type="button" className="link-action" aria-label={show ? 'Hide passcode' : 'Show passcode'} onClick={() => setShow(!show)} style={{ position: 'absolute', right: 4, top: 8 }}>
                      {show ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>
                <div className="form-group" style={{ minWidth: 0 }}>
                  <label className="form-label" htmlFor="forgot-confirm">Confirm</label>
                  <input
                    id="forgot-confirm"
                    className="form-input num"
                    style={{ width: '100%', minWidth: 0, boxSizing: 'border-box', letterSpacing: '0.35em', textAlign: 'center', fontWeight: 700 }}
                    type={show ? 'text' : 'password'}
                    inputMode="numeric"
                    maxLength={4}
                    placeholder="••••"
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  />
                </div>
              </div>
            </>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, margin: '0.25rem 0' }}>
              {[0, 1, 2, 3].map((idx) => (
                <input
                  key={idx}
                  ref={(el) => { digitRefs.current[idx] = el; }}
                  aria-label={`Passcode digit ${idx + 1}`}
                  className="form-input num"
                  type={show ? 'text' : 'password'}
                  inputMode="numeric"
                  maxLength={1}
                  autoFocus={idx === 0}
                  autoComplete="one-time-code"
                  value={digits[idx]}
                  onChange={(e) => handleDigitChange(idx, e.target.value)}
                  onKeyDown={(e) => handleDigitKeyDown(idx, e)}
                  style={{
                    width: 52,
                    height: 54,
                    textAlign: 'center',
                    fontSize: '1.35rem',
                    fontWeight: 700,
                    borderRadius: 12,
                    padding: 0,
                    border: digits[idx] ? '1.5px solid var(--accent-primary)' : '1px solid var(--border-color)',
                  }}
                />
              ))}
              <button type="button" className="link-action" aria-label={show ? 'Hide passcode' : 'Show passcode'} onClick={() => setShow((s) => !s)} style={{ padding: 6 }}>
                {show ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          )}

          {error && <p role="alert" className="chip chip-danger" style={{ alignSelf: 'center', whiteSpace: 'normal', textAlign: 'center' }}>{error}</p>}
          {restoreMsg && <p role="status" className="chip chip-success" style={{ alignSelf: 'center', whiteSpace: 'normal', textAlign: 'center' }}>{restoreMsg}</p>}

          <button type="submit" className="btn btn-primary" disabled={busy} style={{ height: 44, justifyContent: 'center', fontWeight: 700 }}>
            {creating ? <><UserPlus size={16} /> Create account</> : forgot ? <><RotateCcw size={16} /> Reset &amp; Unlock</> : <><LogIn size={16} /> Unlock</>}
          </button>

          {!creating && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.82rem', paddingTop: 2 }}>
              <button
                type="button"
                className="link-action"
                style={{ padding: 0, fontSize: '0.82rem' }}
                onClick={() => { setError(''); setPasscode(''); setConfirm(''); setForgot((f) => !f); }}
              >
                {forgot ? '← Back to Unlock' : 'Forgot passcode?'}
              </button>
              <button
                type="button"
                className="link-action"
                style={{ padding: 0, fontSize: '0.82rem' }}
                onClick={() => setSwitchOpen(true)}
              >
                Switch Account
              </button>
            </div>
          )}
        </form>

        {!creating && (
          <p className="subtitle" style={{ fontSize: '0.76rem', textAlign: 'center' }}>
            Press Enter to unlock • Protected by local PIN
          </p>
        )}
      </main>
      <SwitchUserModal isOpen={switchOpen} onClose={() => setSwitchOpen(false)} onSwitched={onAuthenticated} />
    </div>
  );
};
