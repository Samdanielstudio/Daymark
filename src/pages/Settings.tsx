import { useEffect, useRef, useState } from 'react';
import { LuCloud, LuDownload, LuRefreshCw, LuShieldCheck, LuUpload } from 'react-icons/lu';
import { signOut, useAuth } from '../core/auth';
import { makeBackup, parseBackup, restore, snapshot, type Parsed } from '../core/backup';
import { isCloudConfigured, pullFromCloud, pushToCloud, useCloudStatus } from '../core/cloud';
import { listSnapshots, type Snapshot } from '../core/db';
import { seedData } from '../core/defaults';
import { canNotify, enableNotifications, hosted, makeIcs, saveFile } from '../core/platform';
import { setSettings, useSettings } from '../core/settings';
import { today, fmtDate } from '../core/dates';
import { getData, update, useStore } from '../core/store';
import { AuthModal } from '../ui/authModal';
import { useUI } from '../ui/context';
import { Button, Card, Modal, Tabs } from '../ui/kit';
import { Archive } from './Archive';

const when = (iso: string) => iso ? new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : 'never';
const count = (d: Parsed['data']) => `${d.items.filter(i => i.kind === 'task' && i.status !== 'deleted').length} task entries, ${d.series.filter(s => s.kind !== 'task').length} bills and subscriptions, ${d.tx.length} transactions, ${d.vehicles.length} vehicles, ${d.logs.length} vehicle records`;

export function Settings({ initialTab = 'settings' }: { initialTab?: string }) {
  const { data, persistent } = useStore();
  const settings = useSettings();
  const auth = useAuth();
  const cloud = useCloudStatus();
  const ui = useUI();
  const [tab, setTab] = useState(initialTab);
  const [authMode, setAuthMode] = useState<'' | 'signin' | 'signup' | 'change'>('');
  useEffect(() => { setTab(initialTab); }, [initialTab]);
  const file = useRef(null as any);
  const [pending, setPending] = useState(null as Parsed | null);
  const [error, setError] = useState('');
  const [manual, setManual] = useState('');
  const [snaps, setSnaps] = useState([] as Snapshot[]);
  const [sbUrl, setSbUrl] = useState(settings.supabaseUrl || '');
  const [sbKey, setSbKey] = useState(settings.supabaseKey || '');
  const [syncKey, setSyncKey] = useState(settings.syncKey || '');
  const refresh = () => { listSnapshots().then(setSnaps).catch(() => {}); };
  useEffect(refresh, [data]);

  const saveCloud = async () => {
    setSettings({ supabaseUrl: sbUrl.trim(), supabaseKey: sbKey.trim(), syncKey: syncKey.trim() });
    if (!sbUrl.trim() || !sbKey.trim() || !syncKey.trim()) return ui.toast('Enter URL, Anon Key, and Sync Key');
    const pulled = await pullFromCloud(true);
    if (pulled === 'empty') {
      const ok = await pushToCloud(getData());
      if (ok) ui.toast('Connected and saved to Supabase');
    } else if (pulled === 'pulled') {
      refresh();
      ui.toast('Connected and synced from Supabase');
    }
  };
  const syncNow = async () => {
    const ok = await pushToCloud(getData());
    if (ok) ui.toast('Synced to Supabase');
  };
  const pullNow = async () => {
    const r = await pullFromCloud(true);
    if (r === 'pulled') { refresh(); ui.toast('Restored latest from Supabase'); }
    else if (r === 'empty') ui.toast('No cloud backup found for this Sync Key');
  };
  const disconnectCloud = () => {
    setSbUrl(''); setSbKey(''); setSyncKey('');
    setSettings({ supabaseUrl: '', supabaseKey: '', syncKey: '', lastCloudSync: '' });
    ui.toast('Supabase sync disconnected');
  };

  const exportJson = async () => {
    const text = makeBackup({ currency: settings.currency });
    const r = await saveFile(`daymark-backup-${today()}.json`, text, 'application/json');
    if (r === 'saved') { setSettings({ lastBackup: new Date().toISOString() }); ui.toast('Backup saved'); }
    else if (r === 'unavailable') setManual(text);
  };
  const exportIcs = async () => {
    const { text, count } = makeIcs(getData());
    if (!count) return ui.toast('Nothing upcoming to export yet');
    const r = await saveFile(`daymark-calendar-${today()}.ics`, text, 'text/calendar');
    if (r === 'saved') ui.toast(`${count} events exported`);
    else if (r === 'unavailable') ui.toast('Saving files is not available in this view');
  };
  const read = async (e: any) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setError('');
    try { setPending(parseBackup(await f.text())); } catch (x: any) { setError(x.message); }
  };
  const apply = async (mode: 'replace' | 'merge') => {
    const p = pending!;
    setPending(null);
    await restore(p.data, mode);
    if (mode === 'replace' && typeof p.settings.currency === 'string' && /^[A-Z]{3}$/.test(p.settings.currency)) setSettings({ currency: p.settings.currency });
    refresh();
    ui.toast(mode === 'replace' ? 'Backup restored' : 'Backup merged');
  };
  const notify = async () => {
    if (settings.notify) return setSettings({ notify: false });
    if (await enableNotifications()) { setSettings({ notify: true }); ui.toast('Notifications on'); }
    else ui.toast('Notifications were blocked by the browser');
  };

  return <div className="flex flex-col gap-4">
    <Tabs value={tab} onChange={setTab} options={[['settings', 'Settings & backup'], ['archive', 'Monthly archive']]} />
    {tab === 'archive' ? <Archive /> : <div className="flex max-w-2xl flex-col gap-4">
    <Card title="Account Security (Supabase Auth)">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-sm">
          <LuShieldCheck size={16} className={auth.isAuthenticated ? 'text-accent-strong' : 'text-muted'} />
          <span>{auth.isAuthenticated ? `Signed in as ${auth.session?.email}` : 'Not signed in — sign in with your Supabase Auth account.'}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {auth.isAuthenticated ? <>
            <Button onClick={() => setAuthMode('change')}>Change password</Button>
            <Button variant="danger" onClick={async () => { await signOut(); ui.toast('Signed out'); }}>Sign out</Button>
          </> : <>
            <Button variant="primary" onClick={() => setAuthMode('signin')}>Sign in</Button>
            <Button onClick={() => setAuthMode('signup')}>Create account</Button>
          </>}
        </div>
      </div>
      <p className="mt-2 font-mono text-[10px] text-muted">
        Run <code>supabase-schema-security.sql</code> in your Supabase SQL Editor to enable full RLS policies, private Storage bucket, and audit logging.
      </p>
    </Card>
    <Card title="Supabase cloud auto-save">
      <p className="text-sm text-muted">
        Automatically syncs your data across iPhone, Windows, and Android. Last cloud sync: {when(settings.lastCloudSync)}.
      </p>
      <div className="mt-3 grid gap-3">
        <label className="block">
          <span className="mb-1 block font-mono text-[10px] uppercase tracking-[0.12em] text-muted">Supabase Project URL</span>
          <input value={sbUrl} onChange={(e: any) => setSbUrl(e.target.value)} placeholder="https://xxxx.supabase.co"
            className="min-h-10 w-full rounded-[2px] border border-line bg-bg px-3 font-mono text-xs text-fg outline-none focus:border-accent" />
        </label>
        <label className="block">
          <span className="mb-1 block font-mono text-[10px] uppercase tracking-[0.12em] text-muted">Supabase Anon Key</span>
          <input type="password" value={sbKey} onChange={(e: any) => setSbKey(e.target.value)} placeholder="eyJhbGciOi..."
            className="min-h-10 w-full rounded-[2px] border border-line bg-bg px-3 font-mono text-xs text-fg outline-none focus:border-accent" />
        </label>
        <label className="block">
          <span className="mb-1 block font-mono text-[10px] uppercase tracking-[0.12em] text-muted">Personal Sync Key (use the same on all devices)</span>
          <input value={syncKey} onChange={(e: any) => setSyncKey(e.target.value)} placeholder="e.g. samdaniel-private-2026"
            className="min-h-10 w-full rounded-[2px] border border-line bg-bg px-3 font-mono text-xs text-fg outline-none focus:border-accent" />
        </label>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="primary" onClick={saveCloud} disabled={cloud.syncing}><LuCloud size={14} />{isCloudConfigured() ? 'Reconnect' : 'Save & Connect'}</Button>
        {isCloudConfigured() && <>
          <Button onClick={syncNow} disabled={cloud.syncing}><LuRefreshCw size={13} />Push now</Button>
          <Button onClick={pullNow} disabled={cloud.syncing}>Pull from cloud</Button>
          <Button variant="danger" onClick={disconnectCloud} disabled={cloud.syncing}>Disconnect</Button>
        </>}
      </div>
      {cloud.error && <p className="mt-2 font-mono text-xs text-bad" role="alert">{cloud.error}</p>}
    </Card>
    <Card title="Backup and restore">
      <p className="text-sm text-muted">Your data is stored only in this browser. Keep a backup file somewhere safe. Last backup: {when(settings.lastBackup)}.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="primary" onClick={exportJson}><LuDownload />Export all data (JSON)</Button>
        <Button onClick={() => file.current.click()}><LuUpload />Import a backup</Button>
        <input ref={file} data-testid="import-file" type="file" accept=".json,application/json" className="hidden" onChange={read} />
      </div>
      {error && <p className="mt-3 text-sm text-bad" role="alert">{error}</p>}
      {manual && <div className="mt-3"><p className="mb-2 text-sm text-warn">This view cannot save files. Copy the text below into a file named daymark-backup.json.</p>
        <textarea readOnly aria-label="Backup text" rows={5} value={manual} onFocus={(e: any) => e.target.select()} className="w-full rounded-lg border border-line bg-bg p-2 font-mono text-xs" /></div>}
    </Card>
    {snaps.length > 0 && <Card title="Restore points">
      <p className="mb-2 text-xs text-muted">Saved automatically before an import, restore or erase. The five latest are kept in this browser.</p>
      <ul>{snaps.map(s => <li key={s.id} className="flex items-center gap-3 border-b border-line py-2 last:border-0">
        <div className="min-w-0 flex-1 text-sm"><div>{s.label}</div><div className="text-xs text-muted">{when(s.at)}</div></div>
        <Button className="!min-h-9 !text-xs" onClick={() => ui.confirm({ title: 'Restore this point?', body: `Your current data will be replaced by the copy from ${when(s.at)}. The current data is saved as a new restore point first.`,
          actions: [{ label: 'Restore', run: async () => { await restore(s.data, 'replace'); refresh(); ui.toast('Restored'); } }] })}>Restore</Button></li>)}</ul>
    </Card>}
    <Card title="Reminders">
      <p className="text-sm text-muted">The bell at the top always lists what is due. {canNotify() ? 'Browser notifications arrive while Daymark is open or running in the background. They cannot arrive once it is fully closed.' : hosted() ? 'Browser notifications are not available in this hosted view.' : 'This browser does not support notifications here. On iPhone, add Daymark to the Home Screen first.'}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {canNotify() && <Button onClick={notify}>{settings.notify ? 'Turn notifications off' : 'Turn notifications on'}</Button>}
        <Button onClick={exportIcs}><LuDownload />Export to phone calendar (.ics)</Button>
      </div>
      <p className="mt-2 text-xs text-muted">For alerts while the app is closed, import the .ics file into your calendar app.</p>
    </Card>
    <Card title="Preferences">
      <label className="flex items-center justify-between gap-3 text-sm">Currency
        <select value={settings.currency} onChange={(e: any) => setSettings({ currency: e.target.value })} className="min-h-10 rounded-lg border border-line bg-bg px-2">
          {['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'AUD', 'CAD', 'JPY'].map(c => <option key={c}>{c}</option>)}</select></label>
      <p className="mt-2 text-xs text-muted">This changes the symbol only. Amounts are not converted.</p>
    </Card>
    <Card title="Erase everything">
      <p className="text-sm text-muted">{persistent ? 'Removes every record from this browser and restores the default categories.' : 'Storage is unavailable in this view.'}</p>
      <Button variant="danger" className="mt-3" onClick={() => ui.confirm({ title: 'Erase all data?', body: `This removes ${count(data)}. A restore point is saved first, but export a backup if the data matters.`, typed: 'ERASE',
        actions: [{ label: 'Erase all data', danger: true, run: async () => { await snapshot('Before erasing everything'); update(() => seedData()); refresh(); ui.toast('All data erased'); } }] })}>Erase all data</Button>
    </Card>
    {authMode && <AuthModal initialMode={authMode} onClose={() => setAuthMode('')} />}
    {pending && <Modal title="Import backup" onClose={() => setPending(null)} footer={<>
      <Button onClick={() => setPending(null)}>Cancel</Button><Button onClick={() => apply('merge')}>Merge</Button><Button variant="danger" onClick={() => apply('replace')}>Replace my data</Button></>}>
      <p className="text-sm">The file is valid. Exported {pending.exportedAt ? fmtDate(pending.exportedAt.slice(0, 10)) : 'on an unknown date'}.</p>
      <p className="mt-2 text-sm text-muted">It contains {count(pending.data)}.</p>
      <p className="mt-3 text-sm text-muted"><b className="text-fg">Merge</b> adds records you do not have and keeps yours where both exist. <b className="text-fg">Replace</b> swaps everything for the file. Either way a restore point is saved first.</p>
    </Modal>}
  </div>}
  </div>;
}
