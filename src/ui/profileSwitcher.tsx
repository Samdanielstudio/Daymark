/** Profile Switcher & Management modal for Sam, Vino, and additional profiles. */
import { useState } from 'react';
import { LuArchive, LuCheck, LuPlus, LuRotateCcw, LuUser } from 'react-icons/lu';
import { useAuth } from '../core/auth';
import { createProfile, updateProfile, useProfiles } from '../core/profiles';
import { initials } from '../core/settings';
import { switchProfile } from '../core/store';
import { useUI } from './context';
import { Badge, Button, cx, Modal, Tabs } from './kit';

const COLORS = ['#5D7296', '#B57B8C', '#5E8C74', '#B89356', '#7B6D96', '#5F8F99'];

export function ProfileSwitcherModal({ onClose }: { onClose: () => void }) {
  const ui = useUI();
  const auth = useAuth();
  const { profiles, activeId } = useProfiles();
  const [tab, setTab] = useState<'switch' | 'manage' | 'add'>('switch');
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState(COLORS[2]);
  const [editingId, setEditingId] = useState('');
  const [editName, setEditName] = useState('');

  const activeProfiles = profiles.filter(p => !p.archived);
  const archivedProfiles = profiles.filter(p => p.archived);

  const handleSwitch = async (id: string) => {
    if (id === activeId) { onClose(); return; }
    onClose();
    await switchProfile(id);
    const target = profiles.find(p => p.id === id);
    ui.toast(`Switched to ${target?.displayName ?? 'profile'}`);
  };

  const handleAdd = async () => {
    if (!newName.trim()) return;
    const p = createProfile(newName.trim(), newColor);
    setNewName('');
    onClose();
    await switchProfile(p.id);
    ui.toast(`Created and switched to ${p.displayName}`);
  };

  const inputCls = 'min-h-10 w-full rounded-[2px] border border-line bg-bg px-3 text-sm text-fg outline-none focus:border-accent';

  return <Modal title="Profiles" onClose={onClose} footer={<Button onClick={onClose}>Close</Button>}>
    <div className="flex flex-col gap-3">
      <Tabs value={tab} onChange={setTab} options={[
        ['switch', `Switch (${activeProfiles.length})`],
        ...(auth.isAdmin ? [['add', 'Add New Profile'] as [string, string]] : []),
        ['manage', 'Manage Profiles'],
      ]} />

      {tab === 'switch' && (
        <ul className="flex flex-col gap-2">
          {activeProfiles.map(p => {
            const isActive = p.id === activeId;
            return <li key={p.id}>
              <button
                type="button"
                onClick={() => handleSwitch(p.id)}
                className={cx(
                  'flex w-full items-center justify-between gap-3 rounded-[2px] border p-3 text-left transition-colors',
                  isActive ? 'border-accent bg-accent/15' : 'border-line bg-bg/60 hover:border-muted/60 hover:bg-raised/60',
                )}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-full font-mono text-xs font-semibold uppercase text-ink" style={{ background: p.color }}>
                    {p.avatarData ? <img src={p.avatarData} alt={p.displayName} className="size-full object-cover" /> : initials(p.displayName)}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-fg">{p.displayName}</div>
                    <div className="truncate font-mono text-[10px] text-muted">Sync: {p.syncKey}</div>
                  </div>
                </div>
                {isActive && <Badge tone="good"><LuCheck className="mr-1 inline" size={11} />Active</Badge>}
              </button>
            </li>;
          })}
        </ul>
      )}

      {tab === 'add' && (
        <div className="flex flex-col gap-3">
          <div>
            <label className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.12em] text-muted">Display name</label>
            <input
              data-autofocus
              className={inputCls}
              placeholder="e.g. Alex"
              value={newName}
              onChange={(e: any) => setNewName(e.target.value)}
              onKeyDown={(e: any) => { if (e.key === 'Enter') handleAdd(); }}
            />
          </div>
          <div>
            <label className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.12em] text-muted">Profile colour</label>
            <div className="flex gap-2">
              {COLORS.map(c => (
                <button key={c} type="button" aria-label={`Colour ${c}`} onClick={() => setNewColor(c)}
                  className={cx('size-7 rounded-full border-2 transition-transform', newColor === c ? 'scale-110 border-fg' : 'border-transparent')}
                  style={{ background: c }} />
              ))}
            </div>
          </div>
          <Button variant="primary" disabled={!newName.trim()} onClick={handleAdd}><LuPlus size={14} />Create &amp; Switch</Button>
        </div>
      )}

      {tab === 'manage' && (
        <div className="flex flex-col gap-2">
          <ul className="divide-y divide-line">
            {activeProfiles.map(p => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                {editingId === p.id ? (
                  <div className="flex flex-1 gap-2">
                    <input className={inputCls} value={editName} onChange={(e: any) => setEditName(e.target.value)} />
                    <Button variant="primary" className="!min-h-10 !px-3" onClick={() => {
                      if (editName.trim()) updateProfile(p.id, { displayName: editName.trim() });
                      setEditingId('');
                    }}>Save</Button>
                  </div>
                ) : (
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <label className="relative grid size-8 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-full font-mono text-[10px] font-semibold uppercase text-ink" style={{ background: p.color }} title="Upload profile photo">
                      {p.avatarData ? <img src={p.avatarData} alt={p.displayName} className="size-full object-cover" /> : initials(p.displayName)}
                      <input type="file" accept="image/*" className="hidden" onChange={(e: any) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (!f) return;
                        if (f.size > 1_000_000) return ui.toast('Image too large (max 1 MB)');
                        const r = new FileReader();
                        r.onload = () => { updateProfile(p.id, { avatarData: String(r.result || '') }); ui.toast('Profile photo updated'); };
                        r.readAsDataURL(f);
                      }} />
                    </label>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-fg">{p.displayName}</div>
                      <div className="truncate font-mono text-[10px] text-muted">Tap avatar to upload photo</div>
                    </div>
                  </div>
                )}
                {editingId !== p.id && (
                  <div className="flex gap-1.5">
                    <Button variant="quiet" className="!min-h-8 !px-2 !text-[10px]" onClick={() => { setEditingId(p.id); setEditName(p.displayName); }}>Rename</Button>
                    {p.id !== activeId && activeProfiles.length > 1 && (
                      <Button variant="danger" className="!min-h-8 !px-2 !text-[10px]" onClick={() => updateProfile(p.id, { archived: true })}>
                        <LuArchive size={12} />Archive
                      </Button>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
          {archivedProfiles.length > 0 && (
            <div className="border-t border-line pt-2.5">
              <div className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-muted">Archived</div>
              <ul className="divide-y divide-line">
                {archivedProfiles.map(p => (
                  <li key={p.id} className="flex items-center justify-between gap-2 py-2">
                    <span className="flex items-center gap-2 text-sm text-muted"><LuUser size={13} />{p.displayName}</span>
                    <Button variant="quiet" className="!min-h-8 !px-2 !text-[10px]" onClick={() => updateProfile(p.id, { archived: false })}>
                      <LuRotateCcw size={12} />Restore
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  </Modal>;
}
