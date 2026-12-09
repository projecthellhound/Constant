import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Lock, LogIn, Users, X } from 'lucide-react';
import { UserProfile } from '../db/schema';
import { listProfiles, switchProfile, currentProfileId } from '../auth/account';

interface Props { isOpen: boolean; onClose: () => void; onSwitched: () => void }

/**
 * Lists every local sign-in profile on this device. Choosing a profile asks for its password
 * ("choose them wisely" — switching is one tap away, so a password confirms it's really them)
 * before switching the active session over to it.
 */
export const SwitchUserModal: React.FC<Props> = ({ isOpen, onClose, onSwitched }) => {
  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [activeId, setActiveId] = useState<string | undefined>();
  const [target, setTarget] = useState<UserProfile | null>(null);
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setTarget(null); setPassword(''); setError('');
    void listProfiles().then(setProfiles);
    void currentProfileId().then(setActiveId);
  }, [isOpen]);

  if (!isOpen) return null;

  const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('') || '?';

  const confirmSwitch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target || busy) return;
    setBusy(true); setError('');
    try {
      const res = await switchProfile(target.id, password);
      if (res === 'ok') { onSwitched(); onClose(); } else setError('Incorrect password.');
    } finally { setBusy(false); }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'var(--overlay)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1.25rem' }} onClick={onClose}>
      <div className="liquid-panel liquid-panel-elevated" style={{ width: '100%', maxWidth: 420, display: 'flex', flexDirection: 'column', gap: '1rem', padding: '1.5rem' }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}><Users size={18} /> Switch user</h3>
          <button type="button" className="btn btn-secondary btn-icon btn-xs" aria-label="Close" onClick={onClose}><X size={16} /></button>
        </div>

        {!target ? (
          <div role="listbox" aria-label="Choose a profile" style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 320, overflowY: 'auto' }}>
            {profiles.map((p) => (
              <button
                key={p.id}
                type="button"
                role="option"
                aria-selected={p.id === activeId}
                className="row-hover"
                onClick={() => { if (p.id !== activeId) { setTarget(p); } }}
                disabled={p.id === activeId}
                style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '0.6rem 0.7rem', background: p.id === activeId ? 'var(--surface-sunken)' : 'none', border: 0, borderRadius: 'var(--radius-md)', cursor: p.id === activeId ? 'default' : 'pointer', textAlign: 'left' }}
              >
                <span aria-hidden="true" style={{ width: 36, height: 36, borderRadius: '50%', flex: 'none', overflow: 'hidden', background: p.avatarColor || 'var(--accent-primary)', color: 'var(--text-on-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '0.85rem' }}>
                  {p.avatar ? <img src={p.avatar} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : initials(p.name)}
                </span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', fontWeight: 600, fontSize: '0.9rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</span>
                  <span className="subtitle" style={{ fontSize: '0.75rem' }}>{p.id === activeId ? 'Currently signed in' : p.email || 'Local profile'}</span>
                </span>
              </button>
            ))}
            {profiles.length === 0 && <p className="subtitle" style={{ textAlign: 'center', padding: '1rem 0' }}>No profiles found yet.</p>}
          </div>
        ) : (
          <form onSubmit={confirmSwitch} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <p className="subtitle" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.88rem' }}><Lock size={14} /> Enter {target.name}'s password to switch.</p>
            <div style={{ position: 'relative' }}>
              <input autoFocus className="form-input" style={{ width: '100%', paddingRight: 44 }} type={show ? 'text' : 'password'} autoComplete="current-password" aria-label={`${target.name}'s password`} value={password} onChange={(e) => setPassword(e.target.value)} />
              <button type="button" className="link-action" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)} style={{ position: 'absolute', right: 6, top: 8 }}>{show ? <EyeOff size={16} /> : <Eye size={16} />}</button>
            </div>
            {error && <p role="alert" className="chip chip-danger" style={{ alignSelf: 'flex-start' }}>{error}</p>}
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn btn-secondary" style={{ flex: 1 }} onClick={() => { setTarget(null); setPassword(''); setError(''); }}>Back</button>
              <button type="submit" className="btn btn-primary" style={{ flex: 1 }} disabled={busy}><LogIn size={15} /> Switch</button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
