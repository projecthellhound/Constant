// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import React from 'react';
import { webcrypto } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from '../App';
import { ThemeProvider } from '../theme/ThemeProvider';
import { db } from '../db/schema';
import { RESET_EVENT } from '../views/SettingsView';
import { resetAllDataToInitialState } from '../db/seed';
import { endSession } from '../auth/account';

if (!globalThis.crypto?.subtle) Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
beforeEach(async () => { localStorage.clear(); sessionStorage.clear(); await Promise.all(db.tables.map((t) => t.clear())); endSession(); });
afterEach(cleanup);

const mount = () => render(<ThemeProvider><App /></ThemeProvider>);

describe('App launch', () => {
  it('shows CONSTANT / Personalized Routine Tracker, then the sign-up portal on first launch', async () => {
    mount();
    expect(await screen.findByLabelText(/CONSTANT, Personalized Routine Tracker, loading/)).toBeTruthy();
    expect(screen.getByText('CONSTANT')).toBeTruthy();
    expect(screen.getByText('Personalized Routine Tracker')).toBeTruthy();
    expect(await screen.findByRole('form', { name: 'Create account' }, { timeout: 5000 })).toBeTruthy();
  }, 10000);

  it('create account -> dashboard -> reset returns to a blank sign-up', async () => {
    mount();
    await screen.findByRole('form', { name: 'Create account' }, { timeout: 5000 });
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Rithish' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'r@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'correct-horse' } });
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'correct-horse' } });
    fireEvent.click(screen.getByRole('button', { name: /Create account/ }));
    expect(await screen.findByText(/Rithish!/, {}, { timeout: 5000 })).toBeTruthy();   // dashboard greeting
    expect(screen.getByRole('navigation', { name: 'Modules' })).toBeTruthy();

    await act(async () => { await resetAllDataToInitialState(); window.dispatchEvent(new Event(RESET_EVENT)); });
    const form = await screen.findByRole('form', { name: 'Create account' }, { timeout: 5000 });
    expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('');
    expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe('');
    expect(form).toBeTruthy();
    expect(await db.habits.count()).toBe(0);
    expect(screen.queryByRole('navigation', { name: 'Modules' })).toBeNull();
  }, 15000);

  it('a returning user is greeted by name on launch, and their data is right there — but still has to enter their password', async () => {
    mount();
    await screen.findByRole('form', { name: 'Create account' }, { timeout: 5000 });
    cleanup();
    const { createAccount } = await import('../auth/account');
    await createAccount({ name: 'Rithish', email: 'r@example.com', password: 'correct-horse' }); // starts this run's session
    mount();
    expect(await screen.findByText(/Good (morning|afternoon|evening), Rithish/, {}, { timeout: 5000 })).toBeTruthy(); // launch greeting
    expect(await screen.findByRole('navigation', { name: 'Modules' }, { timeout: 5000 })).toBeTruthy();
    expect(screen.queryByRole('form', { name: 'Sign in' })).toBeNull();
  }, 15000);

  it('requires the password again every time the app actually restarts — a session never survives a relaunch', async () => {
    mount();
    await screen.findByRole('form', { name: 'Create account' }, { timeout: 5000 });
    cleanup();
    const { createAccount } = await import('../auth/account');
    await createAccount({ name: 'Rithish', email: 'r@example.com', password: 'correct-horse' });
    mount();
    expect(await screen.findByRole('navigation', { name: 'Modules' }, { timeout: 5000 })).toBeTruthy(); // signed in for this run
    cleanup();

    // Simulate an actual app restart — a fresh JS environment — rather than just remounting
    // inside the same one: the session lives in memory (see auth/account.ts) specifically so it
    // can't survive this, while the account and its data (in IndexedDB) do.
    vi.resetModules();
    const { default: RestartedApp } = await import('../App');
    render(<ThemeProvider><RestartedApp /></ThemeProvider>);
    const form = await screen.findByRole('form', { name: 'Sign in' }, { timeout: 5000 });
    expect(within(form).getByText(/Welcome back, Rithish/)).toBeTruthy(); // knows who you are…
    expect(screen.queryByRole('navigation', { name: 'Modules' })).toBeNull(); // …but still asks for the password
  }, 15000);

  it('after signing out the sign-in form is shown', async () => {
    const { createAccount, endSession } = await import('../auth/account');
    await createAccount({ name: 'Rithish', email: 'r@example.com', password: 'correct-horse' });
    endSession();
    mount();
    expect(await screen.findByRole('form', { name: 'Sign in' }, { timeout: 5000 })).toBeTruthy();
    expect(screen.queryByRole('navigation', { name: 'Modules' })).toBeNull();
  }, 15000);

  it('switching users from the login screen (three-dot menu) signs straight in as the chosen profile', async () => {
    const { createAccount, endSession, addUserProfile } = await import('../auth/account');
    await createAccount({ name: 'Rithish', email: 'r@example.com', password: 'correct-horse' });
    await addUserProfile({ name: 'Priya', email: 'priya@example.com', password: 'priya-pass-1' });
    endSession();
    mount();
    await screen.findByRole('form', { name: 'Sign in' }, { timeout: 5000 });
    fireEvent.click(screen.getByRole('button', { name: 'Account options' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Switch user/ }));
    fireEvent.click(await screen.findByRole('option', { name: /Priya/ }));
    fireEvent.change(await screen.findByLabelText(/Priya's password/), { target: { value: 'priya-pass-1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Switch' }));
    expect(await screen.findByText(/Good (morning|afternoon|evening), Priya/, {}, { timeout: 5000 })).toBeTruthy();
    expect(await screen.findByRole('navigation', { name: 'Modules' }, { timeout: 5000 })).toBeTruthy();
  }, 15000);
});
