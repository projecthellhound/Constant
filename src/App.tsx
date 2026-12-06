import React, { useState, useEffect, Suspense, lazy } from 'react';
import { initializeDatabase } from './db/seed';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { NotificationHost } from './notifications/NotificationHost';
import { DashboardView } from './views/DashboardView';
import { HabitsView } from './views/HabitsView';
import { DoListView } from './views/DoListView';
import { SettingsView } from './views/SettingsView';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db/schema';
import { LoginPortal } from './components/LoginPortal';
import { hasAccount, isSessionActive, endSession, recordLogin } from './auth/account';
import { RESET_EVENT } from './views/SettingsView';
import { installGlobalClickSound } from './lib/sound';
import { SplashScreen } from './components/SplashScreen';

// Heavy views are split into their own chunks so the main bundle stays small.
const AnalyticsView = lazy(() => import('./views/AnalyticsView').then((m) => ({ default: m.AnalyticsView })));
const InsightsView = lazy(() => import('./views/InsightsView').then((m) => ({ default: m.InsightsView })));
const NotepadView = lazy(() => import('./views/NotepadView').then((m) => ({ default: m.NotepadView })));
const FinanceView = lazy(() => import('./views/FinanceView').then((m) => ({ default: m.FinanceView })));
const CalendarView = lazy(() => import('./views/CalendarView').then((m) => ({ default: m.CalendarView })));

export type ActiveTab =
  | 'dashboard'
  | 'habits'
  | 'dolist'
  | 'analytics'
  | 'calendar'
  | 'finance'
  | 'workspace'
  | 'insights'
  | 'settings';

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [isInitialized, setIsInitialized] = useState(false);
  const [showSplash, setShowSplash] = useState(true);
  const [sessionOn, setSessionOn] = useState(isSessionActive());
  const settings = useLiveQuery(() => db.settings.get('default'));
  const loginRecorded = React.useRef(false);

  useEffect(() => {
    const onReset = () => { endSession(); setSessionOn(false); setActiveTab('dashboard'); loginRecorded.current = false; };
    window.addEventListener(RESET_EVENT, onReset);
    return () => window.removeEventListener(RESET_EVENT, onReset);
  }, []);

  useEffect(() => {
    initializeDatabase().then(() => {
      setIsInitialized(true);
      const timer = setTimeout(() => {
        setShowSplash(false);
      }, 1700);
      return () => clearTimeout(timer);
    });
  }, []);

  // A single global, capture-phase click listener drives the app-wide click sound effect.
  useEffect(() => installGlobalClickSound(), []);

  // Advances the 24h streak-freeze protection window once per authenticated session (covers both
  // a resumed session at launch and a fresh sign-in/switch-user — see auth/account.ts).
  useEffect(() => {
    if (sessionOn && settings && !loginRecorded.current) {
      loginRecorded.current = true;
      void recordLogin();
    }
  }, [sessionOn, settings]);

  if (!isInitialized || showSplash || settings === undefined) {
    return <SplashScreen showGreeting={sessionOn && hasAccount(settings)} userName={settings?.userName} />;
  }

  // Authentication gate: first launch (or after a reset) creates an account; otherwise sign in.
  const account = hasAccount(settings);
  if (!account || !sessionOn) {
    return <LoginPortal key={account ? 'login' : 'create'} mode={account ? 'login' : 'create'} knownName={settings?.userName} knownEmail={settings?.email} onAuthenticated={() => setSessionOn(true)} />;
  }

  return (
    <div
      id="app-root-canvas"
      style={{ display: 'flex', height: '100vh', width: '100vw', overflow: 'hidden', backgroundColor: 'var(--bg-primary)', backgroundImage: 'var(--bg-image, none)', backgroundSize: 'cover', backgroundPosition: 'center', backgroundRepeat: 'no-repeat', position: 'relative' }}
    >
      {/* Application UI */}
      <Sidebar activeTab={activeTab} setActiveTab={setActiveTab} onSignOut={() => setSessionOn(false)} />
      
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', height: '100vh', minWidth: 0, overflow: 'hidden', zIndex: 1 }}>
        <Header
          activeTab={activeTab}
          setActiveTab={setActiveTab}
        />
        
        <main id="app-main-content" key={activeTab} className="nav-page-transition" style={{ flex: 1, overflowY: 'auto', scrollbarGutter: 'stable' }}>
          <Suspense fallback={<div role="status" className="subtitle" style={{ padding: '2rem' }}>Loading…</div>}>
          {activeTab === 'dashboard' && <DashboardView setActiveTab={setActiveTab} />}
          {activeTab === 'habits' && <HabitsView setActiveTab={setActiveTab} />}
          {activeTab === 'dolist' && <DoListView />}
          {activeTab === 'analytics' && <AnalyticsView />}
          {activeTab === 'calendar' && <CalendarView />}
          {activeTab === 'finance' && <FinanceView />}
          {activeTab === 'workspace' && <NotepadView />}
          {activeTab === 'insights' && <InsightsView setActiveTab={setActiveTab} />}
          {activeTab === 'settings' && <SettingsView />}
          </Suspense>
        </main>
      </div>

      <NotificationHost />
    </div>
  );
};

export default App;




