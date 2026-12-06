import React, { useState } from 'react';
import { UserPlus, X } from 'lucide-react';
import { addUserProfile } from '../auth/account';
import { isValidEmail, validatePasswordStrength } from '../auth/crypto';
import { playCreate } from '../lib/sound';

interface Props { isOpen: boolean; onClose: () => void; onAdded?: () => void }

/** Registers a new local sign-in profile without affecting the currently signed-in session. */
export const AddUserModal: React.FC<Props> = ({ isOpen, onClose, onAdded }) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!isOpen) return null;
  const reset = () => { setName(''); setEmail(''); setPassword(''); setConfirm(''); setError(''); };
  const close = () => { reset(); onClose(); };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError('');
    if (!name.trim()) return setError('Enter a name for this user.');
    if (!isValidEmail(email)) return setError('Enter a valid email address.');
    const weak = validatePasswordStrength(password); if (weak) return setError(weak);
    if (password !== confirm) return setError('Passwords do not match.');
    setBusy(true);
    try {
      const res = await addUserProfile({ name, email, password });
      if (res === 'email_taken') { setError('That email is already used by another profile on this device.'); return; }
      playCreate();
      onAdded?.();
      close();
    } catch (err: any) {
      setError(err?.message || 'Could not add this user.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'var(--overlay)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1.25rem' }} onClick={close}>
      <form onSubmit={submit} noValidate aria-label="Add a new user" className="liquid-panel liquid-panel-elevated" style={{ width: '100%', maxWidth: 420, display: 'flex', flexDirection: 'column', gap: '1rem', padding: '1.5rem' }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}><UserPlus size={18} /> Add a user</h3>
          <button type="button" className="btn btn-secondary btn-icon btn-xs" aria-label="Close" onClick={close}><X size={16} /></button>
        </div>
        <p className="subtitle" style={{ fontSize: '0.85rem', margin: 0 }}>They'll get their own name, avatar and password. Habits, tasks and other data stay shared on this device.</p>
        <div className="form-group"><label className="form-label" htmlFor="add-user-name">Name</label><input id="add-user-name" className="form-input" autoFocus maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></div>
        <div className="form-group"><label className="form-label" htmlFor="add-user-email">Email</label><input id="add-user-email" className="form-input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div className="form-group"><label className="form-label" htmlFor="add-user-password">Password</label><input id="add-user-password" className="form-input" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
        <div className="form-group"><label className="form-label" htmlFor="add-user-confirm">Confirm password</label><input id="add-user-confirm" className="form-input" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} /></div>
        {error && <p role="alert" className="chip chip-danger" style={{ alignSelf: 'flex-start', whiteSpace: 'normal' }}>{error}</p>}
        <button type="submit" className="btn btn-primary" disabled={busy} style={{ height: 44 }}><UserPlus size={16} /> Add user</button>
      </form>
    </div>
  );
};
