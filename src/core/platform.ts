/** Browser features: saving files, notifications, calendar export. */
import { addDays, diffDays, today } from './dates';
import { itemsBetween } from './engine';
import { evaluateAllVehicles } from './maintenance';
import { getSettings, readLocal, writeLocal } from './settings';
import { getData } from './store';
import type { Data } from './types';

const claude = () => (window as any).claude;
export const hosted = () => typeof claude()?.use === 'function';

export type SaveResult = 'saved' | 'declined' | 'unavailable';
export async function saveFile(filename: string, content: string | Uint8Array, type: string): Promise<SaveResult> {
  if (hosted()) {
    try {
      const downloads = await claude().use('downloads');
      if (!downloads) return 'unavailable';
      await downloads.save({ filename, data: content });
      return 'saved';
    } catch (e: any) { return e?.code === 'declined' ? 'declined' : 'unavailable'; }
  }
  const url = URL.createObjectURL(new Blob([content as BlobPart], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'saved';
}

export interface Alert { key: string; title: string; detail: string; date: string; route: string }

/** Everything whose reminder time has arrived. Drives the bell and browser notifications. */
export function dueAlerts(data: Data, now = new Date()): Alert[] {
  const t = today();
  const hm = now.toTimeString().slice(0, 5);
  const out: Alert[] = [];
  for (const i of itemsBetween(data, addDays(t, -60), addDays(t, 60))) {
    if (i.status !== 'pending' || !i.remind) continue;
    const from = addDays(i.date, -i.remindDays);
    if (from > t || (from === t && hm < (i.remindTime || '00:00'))) continue;
    const n = diffDays(t, i.date);
    const what = i.kind === 'task' ? 'Task' : i.kind === 'bill' ? 'Bill' : 'Renewal';
    out.push({
      key: i.id, title: i.title, date: i.date, route: i.kind === 'task' ? 'tasks' : i.kind === 'bill' ? 'money' : 'subs',
      detail: `${what} ${n < 0 ? `overdue by ${-n} day${n < -1 ? 's' : ''}` : n === 0 ? 'due today' : `due in ${n} day${n > 1 ? 's' : ''}`}`,
    });
  }
  // Smart deduplicated alerts from the vehicle maintenance engine
  const seenVehAlerts = new Set<string>();
  const activeEngineTopics = new Set<string>();
  for (const ev of evaluateAllVehicles(data, getSettings().maintThresholds)) {
    if (ev.needsVariantConfirmation || ev.schedulePendingVerification) {
      out.push({
        key: `veh-verify-${ev.vehicle.id}`,
        title: `${ev.vehicle.name}: Confirm variant`,
        date: t,
        route: 'vehicles',
        detail: 'Verify exact model variant before activating maintenance schedule',
      });
      continue;
    }
    if (ev.nextService && ev.nextService.urgency !== 'good') {
      const k = `svc-${ev.vehicle.id}-${ev.nextService.milestoneId}-${ev.nextService.dueKm ?? 'nk'}-${ev.nextService.dueDate || 'nd'}`;
      if (!seenVehAlerts.has(k)) {
        seenVehAlerts.add(k);
        activeEngineTopics.add(`${ev.vehicle.id}|general`);
        out.push({
          key: k,
          title: `${ev.vehicle.name}: ${ev.nextService.label}`,
          date: ev.nextService.dueDate || t,
          route: 'vehicles',
          detail: ev.nextService.statusLabel + (ev.nextService.remainingKm !== null ? ` · ${ev.nextService.remainingKm < 0 ? `${Math.abs(ev.nextService.remainingKm).toLocaleString('en-IN')} km overdue` : `${ev.nextService.remainingKm.toLocaleString('en-IN')} km left`}` : ''),
        });
      }
    }
    for (const a of ev.alerts) {
      if (seenVehAlerts.has(a.alertKey)) continue;
      seenVehAlerts.add(a.alertKey);
      activeEngineTopics.add(`${ev.vehicle.id}|${a.componentName.toLowerCase()}`);
      out.push({
        key: a.alertKey,
        title: `${ev.vehicle.name}: ${a.componentName}`,
        date: a.nextDueDate || t,
        route: 'vehicles',
        detail: `${a.actionLabel} · ${a.summaryText}`,
      });
    }
  }
  for (const r of data.reminders) {
    if (r.status !== 'open') continue;
    const v = data.vehicles.find(x => x.id === r.vehicleId);
    const days = r.dueDate ? diffDays(t, r.dueDate) : Infinity;
    const km = r.dueKm && v ? r.dueKm - v.odometer : Infinity;
    if (days > 14 && km > 500) continue;
    const name = data.categories.find(c => c.id === r.typeId)?.name ?? 'Maintenance';
    const low = name.toLowerCase();
    // Suppress duplicate manual/legacy reminder if the consolidated engine already alerts on this exact component/service
    if (v && (
      (low.includes('general') && activeEngineTopics.has(`${v.id}|general`)) ||
      [...activeEngineTopics].some(topic => topic.startsWith(`${v.id}|`) && low.includes(topic.split('|')[1]))
    )) continue;
    out.push({
      key: r.id, title: `${v?.name ?? 'Vehicle'}: ${name}`, date: r.dueDate || t, route: 'vehicles',
      detail: km <= 500 ? (km <= 0 ? `Overdue by ${-km} km` : `Due in ${km} km`) : days < 0 ? `Overdue by ${-days} days` : days === 0 ? 'Due today' : `Due in ${days} days`,
    });
  }
  for (const p of data.pucCerts) {
    const days = diffDays(t, p.expiryDate);
    if (days > 30) continue;
    const v = data.vehicles.find(x => x.id === p.vehicleId);
    out.push({
      key: `puc-${p.id}`, title: `${v?.name ?? 'Vehicle'}: PUC Certificate`, date: p.expiryDate, route: 'vehicles',
      detail: days < 0 ? `Expired ${-days} day${-days === 1 ? '' : 's'} ago` : days === 0 ? 'Expires today' : `Expires in ${days} day${days === 1 ? '' : 's'}`,
    });
  }
  for (const d of data.debts) {
    if (d.status !== 'active' || !d.nextDueDate) continue;
    const days = diffDays(t, d.nextDueDate);
    if (days > 7) continue;
    out.push({
      key: `debt-${d.id}`, title: `Debt: ${d.name}`, date: d.nextDueDate, route: 'debts',
      detail: days < 0 ? `Overdue by ${-days} day${-days === 1 ? '' : 's'}` : days === 0 ? 'Repayment due today' : `Repayment due in ${days} day${days === 1 ? '' : 's'}`,
    });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

export const canNotify = () => 'Notification' in window && !hosted();
export async function enableNotifications() {
  if (!canNotify()) return false;
  try { return (await Notification.requestPermission()) === 'granted'; } catch { return false; }
}
/** One notification per item per day, while the app is open or in the background. */
export async function notifyDue() {
  if (!getSettings().notify || !canNotify() || Notification.permission !== 'granted') return;
  const t = today();
  const seen = readLocal<{ day: string; keys: string[] }>('life-os:notified', { day: t, keys: [] });
  const keys = new Set(seen.day === t ? seen.keys : []);
  const fresh = dueAlerts(getData()).filter(a => !keys.has(a.key));
  for (const a of fresh.slice(0, 5)) {
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      if (reg) await reg.showNotification(a.title, { body: a.detail, icon: 'icon-192.png', tag: a.key });
      else new Notification(a.title, { body: a.detail, tag: a.key });
    } catch { return; }
  }
  fresh.forEach(a => keys.add(a.key));
  writeLocal('life-os:notified', { day: t, keys: [...keys] });
}

/** Calendar file for the next 12 months, so a phone calendar can ring even when this app is closed. */
export function makeIcs(data: Data) {
  const t = today();
  const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/[,;]/g, m => '\\' + m).replace(/\r?\n/g, '\\n');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const events: string[] = [];
  const add = (uid: string, date: string, summary: string, remind: boolean, days: number, time: string) => {
    const d = date.replace(/-/g, '');
    const [h, m] = (time || '09:00').split(':').map(Number);
    const offset = -days * 1440 + h * 60 + m; // minutes from the start of the due date
    events.push(['BEGIN:VEVENT', `UID:${uid}@life-os`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${d}`,
      `DTEND;VALUE=DATE:${addDays(date, 1).replace(/-/g, '')}`, `SUMMARY:${esc(summary)}`,
      ...(remind ? ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(summary)}`, `TRIGGER:${offset < 0 ? '-' : ''}PT${Math.abs(offset)}M`, 'END:VALARM'] : []),
      'END:VEVENT'].join('\r\n'));
  };
  // daily routines would flood a calendar unless a reminder was asked for
  for (const i of itemsBetween(data, t, addDays(t, 365))) {
    if (i.status !== 'pending' || (i.kind === 'task' && i.rec === 'daily' && !i.remind)) continue;
    add(i.id, i.date, i.kind === 'task' ? i.title : `${i.kind === 'bill' ? 'Bill' : 'Renewal'}: ${i.title}`, i.remind, i.remindDays, i.remindTime);
  }
  for (const r of data.reminders) {
    if (r.status !== 'open' || !r.dueDate) continue;
    const v = data.vehicles.find(x => x.id === r.vehicleId);
    add(r.id, r.dueDate, `${v?.name}: ${data.categories.find(c => c.id === r.typeId)?.name}`, true, 7, '09:00');
  }
  return { count: events.length, text: ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Daymark//EN', ...events, 'END:VCALENDAR', ''].join('\r\n') };
}
