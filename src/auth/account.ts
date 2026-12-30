import { db, AppSettings, UserProfile } from '../db/schema';
import { hashPassword, verifyPassword } from './crypto';
import { applyLoginStreakFreeze } from '../engine/streakEngine';

// Deliberately in-memory, not persisted to localStorage/sessionStorage: the person asked to be
// asked for their password every time the app starts, so a session must NOT survive a reload or
// relaunch. An in-memory flag does exactly that — it's "on" for the rest of this running
// instance once signed in, and naturally resets the moment the app restarts in a fresh JS
// environment, with no stale storage left behind to clean up either.
let sessionActive = false;
export const isSessionActive = () => sessionActive;
export const startSession = () => { sessionActive = true; };
export const endSession = () => {
  sessionActive = false;
  try { localStorage.removeItem('habitos.session.v2'); sessionStorage.removeItem('habitos.session.v1'); } catch { /* ignore: clears any session key a previous version of the app may have left behind */ }
};

/** Time-of-day greeting used on launch. */
export const greetingFor = (name?: string, now: Date = new Date()) => {
  const h = now.getHours();
  const part = h < 5 ? 'Good evening' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  const n = name?.trim();
  return n ? `${part}, ${n}` : part;
};

/** An account exists once a password hash (or a legacy plain password from an older version) is stored. */
export const hasAccount = (s?: AppSettings | null) => !!(s && ((s.passwordHash && s.passwordSalt) || s.appPassword));

const newProfileId = () => `profile-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

/** Deterministic, pleasant avatar color derived from the name so repeat initials don't collide visually. */
const AVATAR_PALETTE = ['#355844', '#4F7560', '#2B6584', '#85600A', '#AE352C', '#3E7A5A'];
const colorFor = (seed: string) => AVATAR_PALETTE[Math.abs([...seed].reduce((a, c) => a + c.charCodeAt(0), 0)) % AVATAR_PALETTE.length];

/** Mirrors a profile's identity fields onto the shared settings row so every existing reader
 *  (Sidebar, Header, greetings…) keeps working without knowing about multi-user at all. */
async function mirrorActiveProfile(p: UserProfile): Promise<void> {
  const row = (await db.settings.get('default')) as AppSettings;
  await db.settings.put({
    ...row,
    id: 'default',
    userName: p.name,
    email: p.email || '',
    avatar: p.avatar,
    passwordHash: p.passwordHash,
    passwordSalt: p.passwordSalt,
    appPassword: undefined,
    activeProfileId: p.id,
  });
}

/** First-launch account creation. Also becomes the first entry in the multi-user profile list. */
export async function createAccount(input: { name: string; email: string; password: string }): Promise<void> {
  const { hash, salt } = await hashPassword(input.password);
  const now = new Date().toISOString();
  const id = newProfileId();
  const profile: UserProfile = { id, name: input.name.trim(), email: input.email.trim(), passwordHash: hash, passwordSalt: salt, avatarColor: colorFor(input.name.trim() || 'U'), createdAt: now, lastLoginAt: now };
  await db.profiles.put(profile);
  const row = (await db.settings.get('default')) as AppSettings;
  await db.settings.put({ ...row, id: 'default', userName: profile.name, email: profile.email, passwordHash: hash, passwordSalt: salt, appPassword: undefined, accountCreatedAt: now, activeProfileId: id, lastLoginAt: now });
  startSession();
}

/** Verifies a password against the CURRENTLY ACTIVE profile's credentials (mirrored onto settings).
 *  Legacy plain-text passwords are upgraded to a hash. */
export async function checkPassword(password: string): Promise<boolean> {
  const s = await db.settings.get('default');
  if (!s) return false;
  if (s.passwordHash && s.passwordSalt) return verifyPassword(password, s.passwordHash, s.passwordSalt);
  if (s.appPassword) {
    if (password !== s.appPassword) return false;
    const { hash, salt } = await hashPassword(password);
    await db.settings.update('default', { passwordHash: hash, passwordSalt: salt, appPassword: undefined });
    if (s.activeProfileId) await db.profiles.update(s.activeProfileId, { passwordHash: hash, passwordSalt: salt });
    return true;
  }
  return false;
}

/** Signs in using a 4-digit passcode (or email + passcode/password). On success, activates that profile. */
export async function signIn(emailOrPasscode: string, maybePasscode?: string): Promise<'ok' | 'bad_credentials'> {
  const s = await db.settings.get('default');
  if (!s) return 'bad_credentials';
  const password = maybePasscode !== undefined ? maybePasscode : emailOrPasscode;
  const wantEmail = maybePasscode !== undefined ? emailOrPasscode.trim().toLowerCase() : '';
  if (!wantEmail) {
    const pwOk = await checkPassword(password);
    if (pwOk) { await recordLogin(); startSession(); return 'ok'; }
    return 'bad_credentials';
  }
  const profiles = await db.profiles.toArray();
  const byEmail = profiles.find((p) => (p.email || '').trim().toLowerCase() === wantEmail);

  if (byEmail && byEmail.passwordHash && byEmail.passwordSalt) {
    const ok = await verifyPassword(password, byEmail.passwordHash, byEmail.passwordSalt);
    if (!ok) return 'bad_credentials';
    await mirrorActiveProfile(byEmail);
    await recordLogin();
    startSession();
    return 'ok';
  }

  // No matching profile by email (or no email set yet) — fall back to the active/mirrored credentials.
  const emailOk = !s.email || s.email.trim().toLowerCase() === wantEmail;
  const pwOk = await checkPassword(password);
  if (emailOk && pwOk) { await recordLogin(); startSession(); return 'ok'; }
  return 'bad_credentials';
}

export async function resetPasscodeWithEmail(email: string, nextPasscode: string): Promise<'ok' | 'email_mismatch'> {
  const s = await db.settings.get('default');
  if (!s) return 'email_mismatch';
  const registered = (s.email || '').trim().toLowerCase();
  if (!registered || registered !== email.trim().toLowerCase()) return 'email_mismatch';
  const { hash, salt } = await hashPassword(nextPasscode);
  await db.settings.update('default', { passwordHash: hash, passwordSalt: salt, appPassword: undefined });
  if (s.activeProfileId) await db.profiles.update(s.activeProfileId, { passwordHash: hash, passwordSalt: salt });
  await recordLogin();
  startSession();
  return 'ok';
}

export async function changePassword(current: string, next: string): Promise<boolean> {
  if (!(await checkPassword(current))) return false;
  const { hash, salt } = await hashPassword(next);
  const s = await db.settings.get('default');
  await db.settings.update('default', { passwordHash: hash, passwordSalt: salt, appPassword: undefined });
  if (s?.activeProfileId) await db.profiles.update(s.activeProfileId, { passwordHash: hash, passwordSalt: salt });
  return true;
}

// ---------------------------------------------------------------------------
// Multi-user profiles
// ---------------------------------------------------------------------------

/** All local sign-in profiles, newest first. */
export async function listProfiles(): Promise<UserProfile[]> {
  const all = await db.profiles.toArray();
  return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export const currentProfileId = async (): Promise<string | undefined> => (await db.settings.get('default'))?.activeProfileId;

/** Registers a brand-new local profile. Does NOT switch the active session — the person adding
 *  a teammate/family member stays signed in as themself until they explicitly switch. */
export async function addUserProfile(input: { name: string; email: string; password: string }): Promise<'ok' | 'email_taken'> {
  const email = input.email.trim().toLowerCase();
  if (email) {
    const existing = await db.profiles.toArray();
    if (existing.some((p) => (p.email || '').trim().toLowerCase() === email)) return 'email_taken';
  }
  const { hash, salt } = await hashPassword(input.password);
  const now = new Date().toISOString();
  const profile: UserProfile = { id: newProfileId(), name: input.name.trim(), email: input.email.trim(), passwordHash: hash, passwordSalt: salt, avatarColor: colorFor(input.name.trim() || 'U'), createdAt: now };
  await db.profiles.put(profile);
  return 'ok';
}

/** Switches the active session to another local profile after verifying its password. */
export async function switchProfile(profileId: string, password: string): Promise<'ok' | 'bad_credentials'> {
  const p = await db.profiles.get(profileId);
  if (!p || !p.passwordHash || !p.passwordSalt) return 'bad_credentials';
  const ok = await verifyPassword(password, p.passwordHash, p.passwordSalt);
  if (!ok) return 'bad_credentials';
  await mirrorActiveProfile(p);
  await recordLogin();
  startSession();
  return 'ok';
}

/**
 * Call once per successful login (fresh sign-in, switch-user, or an app launch that resumes an
 * existing session). Advances the 24-hour streak-freeze protection window and — if the previous
 * login was more than 24h ago — consumes earned freezes for every fully-elapsed day the person
 * was away, exactly as described in the Streak Freeze panel.
 */
export async function recordLogin(now: Date = new Date()): Promise<void> {
  const s = await db.settings.get('default');
  if (!s) return;
  const { remainingFreezes, protectedUntil } = applyLoginStreakFreeze(s.lastLoginAt, now, s.streakFreezeEarned || 0);
  await db.settings.update('default', { lastLoginAt: now.toISOString(), lastLoginDate: now.toISOString().slice(0, 10), streakFreezeEarned: remainingFreezes, streakFreezeActiveUntil: protectedUntil });
  if (s.activeProfileId) await db.profiles.update(s.activeProfileId, { lastLoginAt: now.toISOString() }).catch(() => {});
}
