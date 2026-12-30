import { useCallback, useEffect, useState } from 'react';
import { LuBell, LuCalculator, LuCalendarDays, LuCar, LuEllipsis, LuLayoutDashboard, LuListChecks, LuPlus, LuSearch, LuSettings, LuWallet } from 'react-icons/lu';
import { monthOf, today } from './core/dates';
import { isCloudConfigured, useCloudStatus } from './core/cloud';
import { monthStats } from './core/engine';
import { dueAlerts, notifyDue } from './core/platform';
import { useAuth } from './core/auth';
import { useProfiles } from './core/profiles';
import { initials, money, useSettings } from './core/settings';
import { useStore } from './core/store';
import { LoginScreen } from './ui/LoginScreen';
import { ProfileSwitcherModal } from './ui/profileSwitcher';
import { Calendar } from './pages/Calendar';
import { Dashboard } from './pages/Dashboard';
import { LogCalculator } from './pages/LogCalculator';
import { Money } from './pages/Money';
import { Search } from './pages/Search';
import { Settings } from './pages/Settings';
import { Tasks } from './pages/Tasks';
import { Vehicles } from './pages/Vehicles';
import { UIContext, type Confirm, type Dialog, type UI } from './ui/context';
import { DialogHost } from './ui/dialogs';
import { Button, cx, IconButton, Modal, MonthPicker } from './ui/kit';

/** To add a module: write its page and add one line here. */
const MODULES = [
  { id: 'home', label: 'Dashboard', short: 'Home', icon: LuLayoutDashboard, page: Dashboard, monthly: true },
  { id: 'tasks', label: 'Home & personal', short: 'Tasks', icon: LuListChecks, page: Tasks, monthly: true },
  { id: 'money', label: 'Finance', short: 'Finance', icon: LuWallet, page: Money, monthly: true },
  { id: 'vehicles', label: 'Vehicles', short: 'Vehicles', icon: LuCar, page: Vehicles, monthly: true },
  { id: 'logcalc', label: 'Log Calculator', short: 'Calc', icon: LuCalculator, page: LogCalculator, monthly: false },
  { id: 'calendar', label: 'Calendar', short: 'Cal', icon: LuCalendarDays, page: Calendar, monthly: true },
  { id: 'backup', label: 'Settings & backup', short: 'Settings', icon: LuSettings, page: Settings, monthly: false },
];
const ALIASES = new Set(['subs', 'debts', 'archive']);
const fromHash = () => { const h = location.hash.slice(1); return MODULES.some(m => m.id === h) || ALIASES.has(h) ? h : 'home'; };

function ConfirmDialog({ c, onClose }: { c: Confirm; onClose: () => void }) {
  const [typed, setTyped] = useState('');
  return <Modal title={c.title} onClose={onClose} footer={<><Button onClick={onClose}>Cancel</Button>
    {c.actions.map(a => <Button key={a.label} variant={a.danger ? 'danger' : 'primary'} disabled={!!c.typed && typed !== c.typed} onClick={() => { onClose(); a.run(); }}>{a.label}</Button>)}</>}>
    <p className="text-sm text-muted">{c.body}</p>
    {c.typed && <label className="mt-4 block font-mono text-xs uppercase tracking-wider">Type {c.typed} to confirm
      <input data-autofocus value={typed} onChange={(e: any) => setTyped(e.target.value)} autoCapitalize="characters" className="mt-1.5 min-h-10 w-full rounded-[2px] border border-line bg-bg px-3 text-[16px] outline-none focus:border-bad" /></label>}
  </Modal>;
}

export function App() {
  const { data, ready, persistent, error } = useStore();
  const settings = useSettings();
  const auth = useAuth();
  const { active: activeProfile } = useProfiles();
  const cloud = useCloudStatus();
  const [route, setRoute] = useState(fromHash());
  const [month, setMonth] = useState(monthOf(today()));
  const [dialog, setDialog] = useState(null as { d: Dialog; n: number } | null);
  const [confirm, setConfirm] = useState(null as Confirm | null);
  const [toast, setToast] = useState(null as { text: string; n: number } | null);
  const [panel, setPanel] = useState('' as '' | 'search' | 'bell' | 'more' | 'profiles');
  const [, tick] = useState(0);

  const go = useCallback((r: string) => {
    setRoute(r); setPanel('');
    try { history.replaceState(null, '', '#' + r); } catch { /* sandboxed frame */ }
    window.scrollTo(0, 0);
  }, []);
  const open = useCallback((d: Dialog) => { setPanel(''); setDialog({ d, n: Date.now() + Math.random() }); }, []);
  const ui: UI = { month, setMonth, go, open, confirm: setConfirm, toast: (text: string) => setToast({ text, n: Date.now() }) };

  useEffect(() => { const f = () => setRoute(fromHash()); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  useEffect(() => { if (!toast) return; const h = setTimeout(() => setToast(null), 2500); return () => clearTimeout(h); }, [toast]);
  useEffect(() => { if (!ready) return; notifyDue(); const h = setInterval(() => { notifyDue(); tick((n: number) => n + 1); }, 60_000); return () => clearInterval(h); }, [ready, data]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(el.tagName) || document.querySelector('[role=dialog]')) return;
      if (e.key === 'n') { e.preventDefault(); open({ kind: 'add' }); }
      if (e.key === '/') { e.preventDefault(); setPanel('search'); }
    };
    document.addEventListener('keydown', key); return () => document.removeEventListener('keydown', key);
  }, [open]);

  if (!auth.isAuthenticated || auth.mustChangePassword) return <LoginScreen />;
  if (!ready) return <div className="grid h-full place-items-center font-mono text-xs uppercase tracking-[0.14em] text-muted">Opening Daymark…</div>;
  const activeNav = route === 'subs' || route === 'debts' ? 'money' : route === 'archive' ? 'backup' : route;
  const mod = MODULES.find(m => m.id === activeNav)!;
  const Page = mod.page as any;
  const pageProps = route === 'subs' ? { initialTab: 'subs' } : route === 'debts' ? { initialTab: 'debts' } : route === 'archive' ? { initialTab: 'archive' } : {};
  const alerts = dueAlerts(data);
  const stats = monthStats(data, month);
  const net = stats.income - stats.expenses;

  const nav = (m: typeof MODULES[number]) => <button type="button" key={m.id} onClick={() => go(m.id)} aria-current={activeNav === m.id ? 'page' : undefined}
    className={cx(
      'flex min-h-9 items-center gap-3 rounded-[2px] border-l-2 px-3 text-left font-mono text-xs uppercase tracking-[0.08em] transition-colors',
      activeNav === m.id ? 'border-accent bg-raised text-fg' : 'border-transparent text-muted hover:bg-raised/60 hover:text-fg'
    )}>
    <m.icon size={15} className={activeNav === m.id ? 'text-accent-strong' : ''} />{m.label}</button>;

  const tab = (id: string) => { const m = MODULES.find(x => x.id === id)!; return <button type="button" onClick={() => go(id)} aria-current={activeNav === id ? 'page' : undefined}
    className={cx('flex min-h-14 flex-1 flex-col items-center justify-center gap-1 font-mono text-[10px] uppercase tracking-wider', activeNav === id ? 'text-accent-strong' : 'text-muted')}><m.icon size={18} />{m.short}</button>; };

  return <UIContext.Provider value={ui}>
    <aside className="fixed inset-y-0 left-0 hidden w-56 flex-col gap-1 border-r border-line bg-surface p-3 md:flex">
      <div className="mb-2 flex items-center gap-2 border-b border-line px-2 pb-3 pt-1">
        <span className="font-mono text-xs font-semibold uppercase tracking-[0.18em] text-fg">Daymark</span>
        <span
          title={
            !isCloudConfigured() ? 'Supabase sync off'
              : cloud.error ? `Sync error: ${cloud.error}`
                : cloud.syncing ? 'Syncing with Supabase…'
                  : 'Supabase synced'
          }
          aria-label={
            !isCloudConfigured() ? 'Sync off'
              : cloud.error ? 'Sync error'
                : cloud.syncing ? 'Syncing'
                  : 'Synced'
          }
          className={cx(
            'size-2 shrink-0 rounded-full',
            !isCloudConfigured() || cloud.error ? 'bg-bad'
              : cloud.syncing ? 'bg-warn animate-pulse'
                : 'bg-emerald-500',
          )}
        />
      </div>
      <Button variant="primary" className="mb-3 w-full" onClick={() => open({ kind: 'add' })}><LuPlus size={14} />Add anything</Button>
      <div className="mb-1 px-3 font-mono text-[10px] uppercase tracking-[0.14em] text-muted/70">Workspace</div>
      {MODULES.map(nav)}
      <p className="mt-auto border-t border-line px-2 pt-3 font-mono text-[10px] leading-relaxed text-muted">
        <span className="text-fg">N</span> ADD · <span className="text-fg">/</span> SEARCH<br />LOCAL INDEXEDDB
      </p>
    </aside>
    <div className="md:pl-56">
      <header className="safe-top sticky top-0 z-20 border-b border-line bg-bg/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5 md:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <IconButton label="Home" className={cx('md:hidden', activeNav === 'home' && '!bg-accent !text-ink')} onClick={() => go('home')}><LuLayoutDashboard size={16} /></IconButton>
            <h1 className="truncate font-mono text-xs font-semibold uppercase tracking-[0.16em] text-fg">{mod.label}</h1>
            <div className="hidden items-center gap-4 border-l border-line pl-4 xl:flex">
              <div className="flex flex-col">
                <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-muted">Tasks</span>
                <span className="font-mono text-[11px] tabular-nums text-fg">{stats.done}/{stats.total}</span>
              </div>
              <div className="flex flex-col border-l border-line pl-4">
                <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-muted">Net</span>
                <span className={cx('font-mono text-[11px] tabular-nums', net >= 0 ? 'text-fg' : 'text-bad')}>{money(net)}</span>
              </div>
              <div className="flex flex-col border-l border-line pl-4">
                <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-muted">Rate</span>
                <span className="font-mono text-[11px] tabular-nums text-fg">{stats.rate === null ? '—' : `${stats.rate}%`}</span>
              </div>
              {isCloudConfigured() && <div className="flex flex-col border-l border-line pl-4">
                <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-muted">Cloud</span>
                <span className={cx('font-mono text-[11px] uppercase', cloud.error ? 'text-bad' : cloud.syncing ? 'text-warn' : 'text-accent-strong')}>
                  {cloud.error ? 'Error' : cloud.syncing ? 'Syncing' : 'Synced'}
                </span>
              </div>}
            </div>
          </div>
          {mod.monthly && <div className="order-last flex w-full justify-center sm:order-none sm:w-auto"><MonthPicker month={month} onChange={setMonth} /></div>}
          <div className="flex items-center gap-1">
            <IconButton label="Search" onClick={() => setPanel('search')}><LuSearch size={16} /></IconButton>
            <IconButton label={`Reminders: ${alerts.length}`} className="relative" onClick={() => setPanel('bell')}><LuBell size={16} />
              {alerts.length > 0 && <span className="absolute right-1 top-1 grid min-w-4 place-items-center rounded-[2px] bg-accent px-1 font-mono text-[9px] font-bold text-ink">{alerts.length > 9 ? '9+' : alerts.length}</span>}</IconButton>
            <button type="button" onClick={() => setPanel('profiles')} title="Switch profile"
              className="ml-1 hidden items-center gap-2 border-l border-line pl-3 text-left transition-colors hover:opacity-80 sm:flex">
              <span className="grid size-7 place-items-center overflow-hidden rounded-full font-mono text-[10px] font-semibold uppercase text-ink" style={{ background: activeProfile.color }}>
                {activeProfile.avatarData ? <img src={activeProfile.avatarData} alt={activeProfile.displayName} className="size-full object-cover" /> : initials(activeProfile.displayName)}
              </span>
              <div className="flex flex-col leading-none">
                <span className="font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-fg">{activeProfile.displayName}</span>
                <span className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.1em] text-muted">Switch profile</span>
              </div>
            </button>
          </div>
        </div>
      </header>
      <main className="page mx-auto max-w-7xl px-4 py-4 md:px-6 md:py-5">
        {(!persistent || error) && <p role="alert" className="mb-4 rounded-[2px] border border-warn/40 bg-surface p-3 font-mono text-xs text-warn">
          {error || 'This view does not allow storage, so changes will be lost when you close it. Open Daymark in a normal browser window.'}</p>}
        <Page key={activeProfile.id} {...pageProps} />
      </main>
    </div>
    <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 flex items-stretch border-t border-line bg-surface md:hidden" aria-label="Main">
      {tab('tasks')}{tab('money')}
      <div className="flex flex-1 items-center justify-center"><button type="button" aria-label="Add anything" onClick={() => open({ kind: 'add' })}
        className="grid size-11 place-items-center rounded-[2px] bg-accent text-ink"><LuPlus size={20} /></button></div>
      {tab('vehicles')}
      <button type="button" onClick={() => setPanel('more')} className={cx('flex min-h-14 flex-1 flex-col items-center justify-center gap-1 font-mono text-[10px] uppercase tracking-wider', ['calendar', 'backup', 'archive'].includes(route) ? 'text-accent-strong' : 'text-muted')}><LuEllipsis size={18} />More</button>
    </nav>
    {panel === 'more' && <Modal title="More" onClose={() => setPanel('')}><div className="flex flex-col gap-1">{MODULES.slice(4).map(nav)}</div></Modal>}
    {panel === 'search' && <Search onClose={() => setPanel('')} />}
    {panel === 'profiles' && <ProfileSwitcherModal onClose={() => setPanel('')} />}
    {panel === 'bell' && <Modal title="Due now" onClose={() => setPanel('')}>
      {alerts.length ? <ul>{alerts.map(a => <li key={a.key} className="border-b border-line last:border-0"><button type="button" className="w-full py-2.5 text-left" onClick={() => go(a.route)}>
        <span className="block text-sm">{a.title}</span><span className="block font-mono text-[11px] text-muted">{a.detail}</span></button></li>)}</ul>
        : <p className="text-sm text-muted">Nothing needs attention. Items with “Remind me” turned on appear here when due.</p>}
    </Modal>}
    {dialog && <DialogHost key={dialog.n} dialog={dialog.d} onClose={() => setDialog((cur: any) => cur?.n === dialog.n ? null : cur)} />}
    {confirm && <ConfirmDialog c={confirm} onClose={() => setConfirm(null)} />}
    {toast && <div key={toast.n} role="status" className="fixed inset-x-4 bottom-24 z-50 mx-auto w-fit max-w-full rounded-[2px] border border-line bg-raised px-4 py-2 font-mono text-xs uppercase tracking-wider shadow-lg md:bottom-6">{toast.text}</div>}
  </UIContext.Provider>;
}
