/** Dedicated "View All Maintenance Data" reference page with 15 expandable accordion sections. */
import { useState } from 'react';
import { LuArrowLeft, LuChevronDown, LuChevronRight, LuExternalLink, LuWrench } from 'react-icons/lu';
import { fmtDate } from '../core/dates';
import type { EvaluatedComponent, VehicleEvaluation } from '../core/maintenance';
import { sectionsForProfile, type MaintenanceSectionId } from '../core/vehicleDb';
import { useUI } from '../ui/context';
import { Badge, Button, Card } from '../ui/kit';

const statusTone = (status: EvaluatedComponent['status']) =>
  status === 'Overdue' ? 'bad'
    : status === 'Due' || status === 'Due soon' || status === 'Upcoming' || status === 'Inspection required' ? 'warn'
      : status === 'Good' ? 'good'
        : 'plain';

function intervalLabel(c: EvaluatedComponent) {
  const parts: string[] = [];
  if (c.intervalKm) parts.push(`${c.intervalKm.toLocaleString('en-IN')} km`);
  if (c.intervalMonths) parts.push(`${c.intervalMonths} month${c.intervalMonths === 1 ? '' : 's'}`);
  if (parts.length) return c.followsServiceSchedule ? `Every ${parts.join(' / ')} (scheduled service)` : `Every ${parts.join(' / ')}`;
  if (c.conditionBased) return 'Condition-based';
  if (c.followsServiceSchedule) return 'At scheduled services';
  return 'Manual interval (verify)';
}

export function VehicleReference({ ev, onBack }: { ev: VehicleEvaluation; onBack: () => void }) {
  const ui = useUI();
  const profile = ev.profile;
  const [openSections, setOpenSections] = useState<Set<MaintenanceSectionId>>(new Set());

  const toggle = (id: MaintenanceSectionId) => {
    setOpenSections(cur => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  if (!profile) {
    return <Card title="No manufacturer database linked" action={<Button onClick={onBack}><LuArrowLeft size={13} />Back</Button>}>
      <p className="text-sm text-muted">Assign a backend vehicle profile in Edit Profile to view the full manufacturer maintenance reference.</p>
    </Card>;
  }

  const sections = sectionsForProfile(profile);
  const expandAll = () => setOpenSections(new Set(sections.map(s => s.id)));
  const collapseAll = () => setOpenSections(new Set());

  return <div className="flex flex-col gap-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <Button onClick={onBack}><LuArrowLeft size={14} />Back to Maintenance</Button>
      <div className="flex items-center gap-2">
        <Button variant="quiet" onClick={expandAll}>Expand all</Button>
        <Button variant="quiet" onClick={collapseAll}>Collapse all</Button>
      </div>
    </div>

    <Card title={`Complete Maintenance Database · ${ev.vehicle.name}`}>
      <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">Manufacturer / Model</dt>
          <dd className="mt-0.5 font-mono text-xs text-fg">{profile.manufacturer} · {profile.model}</dd>
        </div>
        <div>
          <dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">Variant / Year</dt>
          <dd className="mt-0.5 font-mono text-xs text-fg">{ev.vehicle.variant || profile.variant} · {profile.modelYear}</dd>
        </div>
        <div>
          <dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">Engine &amp; Tracking</dt>
          <dd className="mt-0.5 font-mono text-xs text-fg">{profile.engineSpec} · {profile.fuelType} · km</dd>
        </div>
        <div>
          <dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">Manual Revision</dt>
          <dd className="mt-0.5 font-mono text-xs text-fg">{profile.manualRevision}</dd>
        </div>
        <div className="sm:col-span-2 lg:col-span-3">
          <dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">Engine Oil Specification</dt>
          <dd className="mt-0.5 font-mono text-xs text-accent-strong">{profile.engineOilSpec}</dd>
        </div>
        <div className="flex flex-col items-start gap-1">
          <dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">Official Sources</dt>
          <dd className="flex flex-wrap gap-3 font-mono text-[11px]">
            <a href={profile.manualUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-accent-strong hover:underline">
              Owner&apos;s manual <LuExternalLink size={11} />
            </a>
            <a href={profile.manualDirectoryUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-muted hover:text-fg hover:underline">
              TVS directory <LuExternalLink size={11} />
            </a>
          </dd>
        </div>
      </dl>
      {(ev.needsVariantConfirmation || ev.schedulePendingVerification) && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-warn/50 bg-bg p-3 text-xs text-warn">
          <span>{ev.verificationMessage}</span>
          <Button onClick={() => ui.open({ kind: 'variant-confirm', vehicleId: ev.vehicle.id })}>Confirm variant</Button>
        </div>
      )}
    </Card>

    <div className="flex flex-col gap-2">
      {sections.map(sec => {
        const isOpen = openSections.has(sec.id);
        const items = sec.id === 'general-schedule' || sec.id === 'manufacturer-recommendations'
          ? []
          : ev.components.filter(c => c.sectionIds.includes(sec.id));
        const count = sec.id === 'general-schedule'
          ? profile.milestones.length
          : sec.id === 'manufacturer-recommendations'
            ? profile.recommendations.length
            : items.length;

        return <section key={sec.id} className="overflow-hidden rounded-[2px] border border-line bg-surface">
          <button
            type="button"
            aria-expanded={isOpen}
            onClick={() => toggle(sec.id)}
            className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-raised/60 sm:px-5"
          >
            <div className="flex min-w-0 items-center gap-3">
              {isOpen ? <LuChevronDown size={15} className="shrink-0 text-accent-strong" /> : <LuChevronRight size={15} className="shrink-0 text-muted" />}
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">{String(sec.number).padStart(2, '0')}</span>
              <div className="min-w-0">
                <div className="truncate text-sm font-medium text-fg">{sec.title}</div>
                <div className="hidden truncate font-mono text-[11px] text-muted sm:block">{sec.description}</div>
              </div>
            </div>
            <Badge>{count}</Badge>
          </button>

          {isOpen && <div className="border-t border-line bg-bg/50 px-4 py-3 sm:px-5">
            {sec.id === 'general-schedule' && (
              profile.milestones.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[480px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-line font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
                        <th className="py-2 pr-4">Service</th>
                        <th className="py-2 pr-4">Odometer</th>
                        <th className="py-2 pr-4">Time</th>
                        <th className="py-2">Notes</th>
                      </tr>
                    </thead>
                    <tbody>
                      {profile.milestones.map(m => <tr key={m.id} className="border-b border-line/60 last:border-0">
                        <td className="py-2.5 pr-4 font-medium text-fg">{m.label}</td>
                        <td className="py-2.5 pr-4 font-mono tabular-nums text-fg">
                          {m.isRecurring ? `Every ${m.recurringKm?.toLocaleString('en-IN')} km` : `${m.minKm.toLocaleString('en-IN')}–${m.maxKm.toLocaleString('en-IN')} km`}
                        </td>
                        <td className="py-2.5 pr-4 font-mono text-fg">
                          {m.isRecurring ? `Every ${m.recurringMonths} months` : m.minDays && m.maxDays ? `${m.minDays}–${m.maxDays} days` : m.months ? `${m.months} month${m.months > 1 ? 's' : ''}` : '–'}
                        </td>
                        <td className="py-2.5 text-muted">{m.notes || 'Whichever occurs first.'}</td>
                      </tr>)}
                    </tbody>
                  </table>
                </div>
              ) : <p className="py-2 text-xs text-muted">No verified schedule active yet. Confirm the exact model-year manual first.</p>
            )}

            {sec.id === 'manufacturer-recommendations' && (
              <ul className="divide-y divide-line/60">
                {profile.recommendations.map(rec => <li key={rec.title} className="py-2.5 first:pt-1 last:pb-1">
                  <div className="text-sm font-medium text-fg">{rec.title}</div>
                  <p className="mt-0.5 text-xs text-muted">{rec.detail}</p>
                  <div className="mt-1 font-mono text-[10px] text-muted/80">Source: {rec.sourceRef}</div>
                </li>)}
              </ul>
            )}

            {sec.id !== 'general-schedule' && sec.id !== 'manufacturer-recommendations' && (
              items.length ? (
                <ul className="divide-y divide-line/60">
                  {items.map(c => <li key={c.componentId} className="py-3 first:pt-1 last:pb-1">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium text-fg">{c.componentName}</span>
                          <Badge tone={c.isReplacement ? 'warn' : 'plain'}>{c.actionLabel}</Badge>
                          <Badge tone={statusTone(c.status)}>{c.status}</Badge>
                        </div>
                        <p className="mt-1 text-xs text-fg/80">{c.recommendation}</p>
                        <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 font-mono text-[10px] text-muted sm:grid-cols-4">
                          <div><span className="text-muted/70">Interval: </span><span className="text-fg">{intervalLabel(c)}</span></div>
                          <div><span className="text-muted/70">Last done: </span><span className="text-fg">{c.lastServiceOdometer !== null ? `${c.lastServiceOdometer.toLocaleString('en-IN')} km${c.lastServiceDate ? ` (${fmtDate(c.lastServiceDate)})` : ''}` : 'Not recorded'}</span></div>
                          <div><span className="text-muted/70">Next due: </span><span className="text-fg">{c.nextDueOdometer !== null ? `${c.nextDueOdometer.toLocaleString('en-IN')} km` : ''}{c.nextDueOdometer !== null && c.nextDueDate ? ' / ' : ''}{c.nextDueDate ? fmtDate(c.nextDueDate) : (c.nextDueOdometer === null ? (c.conditionBased ? 'Condition-based' : 'Verify') : '')}</span></div>
                          <div className="truncate"><span className="text-muted/70">Source: </span><span className="text-fg/80">{c.source}</span></div>
                        </dl>
                      </div>
                      <Button className="!min-h-8 !px-2.5 !text-[10px]" onClick={() => ui.open({
                        kind: 'component-action',
                        vehicleId: ev.vehicle.id,
                        componentId: c.componentId,
                        name: c.componentName,
                        defaultAction: c.action,
                      })}><LuWrench size={12} />Record</Button>
                    </div>
                  </li>)}
                </ul>
              ) : <p className="py-2 text-xs text-muted">No items in this section for {profile.model}.</p>
            )}
          </div>}
        </section>;
      })}
    </div>
  </div>;
}
