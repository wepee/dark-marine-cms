import { useMissionStore, type WizardStep, type DraftEvent } from '../../core/store/missionStore';
import { useUIStore } from '../../core/store/uiStore';
import { simulationEngine } from '../../core/simulation/SimulationEngine';
import { RouteElevationProfile } from './RouteElevationProfile';
import type { FormationType } from '../../core/types';

const STEPS: WizardStep[] = ['identity', 'vessels', 'phases', 'events', 'review'];
const STEP_LABELS: Record<WizardStep, string> = {
  identity: 'MISSION', vessels: 'FLEET', phases: 'PHASES', events: 'SIMULATION', review: 'LAUNCH',
};

const FORMATIONS: { value: FormationType; label: string }[] = [
  { value: 'duck', label: 'Duck (Chevron)' },
  { value: 'echelon', label: 'Echelon' },
  { value: 'diamond', label: 'Diamond' },
  { value: 'circle-patrol', label: 'Circle Patrol' },
];

const VESSELS = [
  { id: 'mothership', label: 'HMS Sentinel', type: 'MANNED' },
  { id: 'dm-01', label: 'DM-01 Alpha', type: 'USV' },
  { id: 'dm-02', label: 'DM-02 Bravo', type: 'USV' },
  { id: 'dm-03', label: 'DM-03 Charlie', type: 'USV' },
  { id: 'dm-04', label: 'DM-04 Delta', type: 'USV' },
];

const EVENT_TYPES = [
  { value: 'fault', label: 'System Fault', desc: 'Engine, sensor or hull failure' },
  { value: 'comms-degraded', label: 'Comm Degraded', desc: 'Switch to backup channel' },
  { value: 'comms-lost', label: 'Comm Lost', desc: 'Total loss of communication' },
  { value: 'comms-restored', label: 'Comm Restored', desc: 'Link re-established' },
];

function coord(lat: number, lon: number) {
  return `${Math.abs(lat).toFixed(4)}°${lat >= 0 ? 'N' : 'S'} ${Math.abs(lon).toFixed(4)}°${lon >= 0 ? 'E' : 'W'}`;
}

function fmtTime(s: number) {
  return `T+${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
}

/** Estimate phase duration from waypoint distances and speed */
function estimatePhaseDuration(waypoints: { lat: number; lon: number }[], speedKnots: number): string {
  let totalNm = 0;
  for (let i = 1; i < waypoints.length; i++) {
    const dLat = waypoints[i].lat - waypoints[i - 1].lat;
    const dLon = waypoints[i].lon - waypoints[i - 1].lon;
    const distDeg = Math.sqrt(dLat * dLat + dLon * dLon);
    totalNm += distDeg * 60; // 1° lat ≈ 60 nm
  }
  if (speedKnots <= 0) return '—';
  const hours = totalNm / speedKnots;
  const minutes = Math.round(hours * 60);
  if (minutes < 1) return '< 1 min';
  if (minutes < 60) return `~${minutes} min`;
  return `~${Math.floor(hours)}h${String(minutes % 60).padStart(2, '0')}`;
}

const inputCls = "w-full bg-[var(--bg-card)] border border-[var(--border)] rounded-lg px-4 py-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-bright)] focus:outline-none";
const labelCls = "text-[10px] tracking-widest text-[var(--text-dim)] uppercase";
const btnSec = "px-5 py-2.5 text-xs tracking-wider text-[var(--text-dim)] hover:text-[var(--text-primary)] border border-[var(--border)] rounded-lg cursor-pointer transition-colors";

export function MissionWizard() {
  const wizardOpen = useMissionStore((s) => s.wizardOpen);
  const wizardStep = useMissionStore((s) => s.wizardStep);
  const draft = useMissionStore((s) => s.wizardDraft);
  const closeWizardStore = useMissionStore((s) => s.closeWizard);
  const setAppMode = useUIStore((s) => s.setAppMode);
  const closeWizard = () => { closeWizardStore(); setAppMode('selector'); };
  const nextStep = useMissionStore((s) => s.nextStep);
  const prevStep = useMissionStore((s) => s.prevStep);
  const finalizeMission = useMissionStore((s) => s.finalizeMission);

  if (!wizardOpen) return null;

  const idx = STEPS.indexOf(wizardStep);
  const isFirst = idx === 0;
  const isLast = idx === STEPS.length - 1;
  const canLaunch = draft.phases.length > 0 && draft.phases.some((p) => p.waypoints.length >= 2) && draft.assignedVessels.length > 0;

  const handleLaunch = async () => {
    const plan = finalizeMission();
    await simulationEngine.init(plan);
    simulationEngine.start();
    useMissionStore.getState().setPlaybackState('playing');
    useUIStore.getState().setAppMode('simulation');
  };

  const handleExport = () => {
    // Build the JSON from draft without touching wizard state
    const d = useMissionStore.getState().wizardDraft;
    let time = 0;
    const phases = d.phases.map((dp) => {
      const startTime = time;
      let totalNm = 0;
      for (let i = 1; i < dp.waypoints.length; i++) {
        const dLat = dp.waypoints[i].lat - dp.waypoints[i - 1].lat;
        const dLon = dp.waypoints[i].lon - dp.waypoints[i - 1].lon;
        totalNm += Math.sqrt(dLat * dLat + dLon * dLon) * 60;
      }
      const dur = Math.max(60, Math.round((totalNm / (dp.defaultSpeed || 10)) * 3600));
      time += dur;
      return { id: dp.id, name: dp.name, startTime, endTime: time, formation: dp.formation, defaultSpeed: dp.defaultSpeed, waypoints: dp.waypoints };
    });
    const allWps = d.phases.flatMap((p) => p.waypoints);
    let area = d.area;
    if (allWps.length > 0) {
      let minLat = Infinity, maxLat = -Infinity, minLon = Infinity, maxLon = -Infinity;
      for (const wp of allWps) { if (wp.lat < minLat) minLat = wp.lat; if (wp.lat > maxLat) maxLat = wp.lat; if (wp.lon < minLon) minLon = wp.lon; if (wp.lon > maxLon) maxLon = wp.lon; }
      const r = Math.max(Math.round(Math.max(maxLat - minLat, maxLon - minLon) * 111 * 0.7), 5);
      area = { center: [(minLat + maxLat) / 2, (minLon + maxLon) / 2] as [number, number], radiusKm: r };
    }
    const plan = { id: `mission-${Date.now()}`, name: d.name || 'Unnamed Mission', description: d.description, area, assignedVessels: d.assignedVessels, leaderId: d.leaderId, phases, events: d.events.map((e) => ({ time: e.time, type: e.type, vesselId: e.vesselId, payload: e.payload })) };
    const json = JSON.stringify(plan, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(plan.name || 'mission').replace(/\s+/g, '-').toLowerCase()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="w-[360px] h-full bg-[var(--bg-panel)] border-l border-[var(--border-bright)] flex flex-col z-50 shadow-[-4px_0_24px_rgba(0,0,0,0.4)]">
      <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border)]">
        <span className="text-sm tracking-widest uppercase text-[var(--text-primary)] font-bold">New Mission</span>
        <button onClick={closeWizard} className="text-[var(--text-dim)] hover:text-[var(--critical)] cursor-pointer text-lg">✕</button>
      </div>

      <div className="flex px-4 pt-4 pb-1 gap-1">
        {STEPS.map((_, i) => (
          <div key={i} className={`flex-1 h-1 rounded-full ${i <= idx ? 'bg-[var(--accent)]' : 'bg-[var(--border)]'}`} />
        ))}
      </div>
      <div className="px-4 pb-3 text-[10px] tracking-widest text-[var(--text-dim)]">
        STEP {idx + 1}/{STEPS.length} — {STEP_LABELS[wizardStep]}
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3">
        {wizardStep === 'identity' && <StepIdentity />}
        {wizardStep === 'vessels' && <StepVessels />}
        {wizardStep === 'phases' && <StepPhases />}
        {wizardStep === 'events' && <StepEvents />}
        {wizardStep === 'review' && <StepReview />}
      </div>

      <div className="flex items-center justify-between px-4 py-3 border-t border-[var(--border)]">
        <button onClick={isFirst ? closeWizard : prevStep} className={btnSec}>
          {isFirst ? 'CANCEL' : '← BACK'}
        </button>
        <div className="flex items-center gap-2">
          {isLast && (
            <button onClick={handleExport} disabled={!canLaunch}
              className="px-4 py-2.5 text-xs tracking-wider text-[var(--text-dim)] border border-[var(--border)] rounded-lg cursor-pointer hover:text-[var(--text-primary)] disabled:opacity-30 disabled:cursor-not-allowed"
            >
              ↓ JSON
            </button>
          )}
          {isLast ? (
            <button onClick={handleLaunch} disabled={!canLaunch}
              className="px-6 py-2.5 text-xs tracking-wider font-bold bg-[var(--accent)] text-[var(--bg-primary)] rounded-lg cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed hover:brightness-110"
            >
              ▶ LAUNCH
            </button>
          ) : (
            <button onClick={nextStep} className="px-5 py-2.5 text-xs tracking-wider text-[var(--text-primary)] border border-[var(--border-bright)] rounded-lg cursor-pointer hover:bg-[var(--bg-hover)]">
              NEXT →
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function StepIdentity() {
  const draft = useMissionStore((s) => s.wizardDraft);
  const updateDraft = useMissionStore((s) => s.updateDraft);
  return (
    <div className="flex flex-col gap-5">
      <label className="flex flex-col gap-2"><span className={labelCls}>Mission Name</span>
        <input type="text" value={draft.name} onChange={(e) => updateDraft({ name: e.target.value })} placeholder="Operation Trident Shield" className={inputCls} />
      </label>
      <label className="flex flex-col gap-2"><span className={labelCls}>Description</span>
        <textarea value={draft.description} onChange={(e) => updateDraft({ description: e.target.value })} placeholder="Mission objectives..." rows={4} className={inputCls + ' resize-none'} />
      </label>
    </div>
  );
}


function StepVessels() {
  const draft = useMissionStore((s) => s.wizardDraft);
  const updateDraft = useMissionStore((s) => s.updateDraft);
  const toggle = (id: string) => {
    const sel = draft.assignedVessels.includes(id) ? draft.assignedVessels.filter((v) => v !== id) : [...draft.assignedVessels, id];
    updateDraft({ assignedVessels: sel, leaderId: sel.includes(draft.leaderId) ? draft.leaderId : sel[0] ?? '' });
  };
  return (
    <div className="flex flex-col gap-3">
      {VESSELS.map((v) => {
        const on = draft.assignedVessels.includes(v.id);
        const isLead = draft.leaderId === v.id;
        return (
          <div key={v.id} onClick={() => toggle(v.id)} className={`flex items-center gap-3 px-4 py-3 rounded-lg border cursor-pointer transition-colors ${on ? 'bg-[var(--bg-hover)] border-[var(--border-bright)]' : 'bg-[var(--bg-card)] border-[var(--border)]'}`}>
            <div className={`w-4 h-4 rounded border-2 flex items-center justify-center ${on ? 'border-[var(--accent)] bg-[var(--accent)]' : 'border-[var(--border-bright)]'}`}>
              {on && <span className="text-[10px] text-[var(--bg-primary)]">✓</span>}
            </div>
            <span className={`text-xs flex-1 ${on ? 'text-[var(--text-primary)]' : 'text-[var(--text-dim)]'}`}>{v.label}</span>
            <span className="text-[10px] text-[var(--text-muted)] px-2 py-0.5 bg-[var(--bg-card)] rounded">{v.type}</span>
            {on && (
              <button onClick={(e) => { e.stopPropagation(); updateDraft({ leaderId: v.id }); }}
                className={`px-2 py-0.5 text-[10px] rounded border cursor-pointer ${isLead ? 'bg-[var(--accent-dim)] border-[var(--accent)] text-[var(--accent)]' : 'border-[var(--border)] text-[var(--text-dim)]'}`}>
                {isLead ? '★ LEADER' : 'LEADER'}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

function StepPhases() {
  const draft = useMissionStore((s) => s.wizardDraft);
  const addPhase = useMissionStore((s) => s.addPhase);
  const removePhase = useMissionStore((s) => s.removePhase);
  const updatePhase = useMissionStore((s) => s.updatePhase);
  const setActive = useMissionStore((s) => s.setActivePhaseIndex);
  const removeWaypoint = useMissionStore((s) => s.removeWaypoint);

  return (
    <div className="flex flex-col gap-4">
      <div className="p-4 rounded-lg border border-dashed border-[var(--border-bright)] bg-[var(--bg-card)] text-xs text-[var(--text-secondary)]">
        Select a phase, then click the globe to add waypoints
      </div>
      {draft.phases.map((phase, pi) => {
        const isActive = pi === draft.activePhaseIndex;
        return (
          <div key={phase.id} onClick={() => setActive(pi)} className={`rounded-lg border p-4 cursor-pointer transition-colors ${isActive ? 'border-[var(--accent)] bg-[var(--bg-hover)]' : 'border-[var(--border)] bg-[var(--bg-card)]'}`}>
            <div className="flex items-center gap-2 mb-3">
              <span className={`text-[10px] px-2 py-0.5 rounded ${isActive ? 'bg-[var(--accent)] text-[var(--bg-primary)]' : 'bg-[var(--border)] text-[var(--text-dim)]'}`}>{pi + 1}</span>
              <input type="text" value={phase.name} onClick={(e) => e.stopPropagation()} onChange={(e) => updatePhase(pi, { name: e.target.value })} onFocus={() => setActive(pi)}
                className="flex-1 bg-transparent text-sm text-[var(--text-primary)] focus:outline-none border-b border-transparent focus:border-[var(--border-bright)]" />
              {draft.phases.length > 1 && <button onClick={(e) => { e.stopPropagation(); removePhase(pi); }} className="text-[var(--text-dim)] hover:text-[var(--critical)] cursor-pointer">✕</button>}
            </div>
            <div className="flex flex-col gap-2 mb-3">
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-[var(--text-dim)] w-20">Formation</span>
                <select value={phase.formation} onClick={(e) => e.stopPropagation()} onChange={(e) => { e.stopPropagation(); updatePhase(pi, { formation: e.target.value as FormationType }); }}
                  className="flex-1 bg-[var(--bg-card)] border border-[var(--border)] rounded px-2 py-1.5 text-[11px] text-[var(--text-primary)] cursor-pointer focus:outline-none">
                  {FORMATIONS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
                </select>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-[var(--text-dim)] w-20">Speed</span>
                <input type="number" value={phase.defaultSpeed} min={1} max={50} onClick={(e) => e.stopPropagation()} onChange={(e) => updatePhase(pi, { defaultSpeed: parseInt(e.target.value) || 25 })}
                  className="w-14 bg-[var(--bg-card)] border border-[var(--border)] rounded px-2 py-1.5 text-center text-[11px] text-[var(--text-primary)] focus:outline-none" />
                <span className="text-[10px] text-[var(--text-dim)]">knots</span>
              </div>
              {phase.waypoints.length >= 2 && (
                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-[var(--text-dim)] w-20">Est. time</span>
                  <span className="text-[11px] text-[var(--text-secondary)]">{estimatePhaseDuration(phase.waypoints, phase.defaultSpeed)}</span>
                </div>
              )}
            </div>
            {phase.waypoints.length === 0 ? (
              <div className="text-[10px] text-[var(--text-muted)] italic">{isActive ? 'Click on the globe to add waypoints...' : 'No waypoints'}</div>
            ) : (
              <div className="flex flex-col gap-1">
                {phase.waypoints.map((wp, wi) => {
                  const elev = wp.elevation;
                  const isShallow = elev !== undefined && elev > -5 && elev < 0;
                  const elevColor = elev === undefined ? 'var(--text-muted)'
                    : isShallow ? 'var(--warning)'
                    : elev <= 0 ? 'var(--info)'
                    : 'var(--accent)';
                  return (
                    <div key={wp.id} className="flex items-center gap-2 text-[10px]">
                      <span className="text-[var(--text-dim)] w-5">{wi + 1}.</span>
                      <span className="text-[var(--text-secondary)] flex-1">{coord(wp.lat, wp.lon)}</span>
                      {elev !== undefined && (
                        <span className="font-bold" style={{ color: elevColor }} title={isShallow ? 'Shallow water warning' : undefined}>
                          {Math.round(elev)}m
                        </span>
                      )}
                      <span className="text-[var(--text-muted)]">{wp.speed}kn</span>
                      <button onClick={(e) => { e.stopPropagation(); removeWaypoint(pi, wi); }} className="text-[var(--text-dim)] hover:text-[var(--critical)] cursor-pointer">✕</button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
      <button onClick={addPhase} className="w-full py-3 border border-dashed border-[var(--border-bright)] rounded-lg text-xs text-[var(--text-dim)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer transition-colors">+ ADD PHASE</button>
    </div>
  );
}

function StepEvents() {
  const draft = useMissionStore((s) => s.wizardDraft);
  const addEvent = useMissionStore((s) => s.addEvent);
  const removeEvent = useMissionStore((s) => s.removeEvent);
  const updateEvent = useMissionStore((s) => s.updateEvent);

  const handleAdd = () => {
    addEvent({ id: `evt-${Date.now()}`, time: 300, type: 'fault', vesselId: draft.assignedVessels[1] ?? null, payload: { metric: 'engine.temp', value: 95, severity: 'warning' } });
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Context banner */}
      <div className="p-4 rounded-lg border border-dashed border-[var(--warning)] bg-[var(--warning-dim)] text-xs text-[var(--warning)]">
        <div className="font-bold mb-1">SIMULATION ONLY</div>
        These are scripted incidents injected during simulation to test operator response. They don't affect the real mission plan.
      </div>

      <p className="text-[11px] text-[var(--text-dim)]">
        Add equipment failures, communication losses, or other incidents that can disrupt the mission and force the operator to react.
      </p>

      {draft.events.map((evt, i) => (
        <div key={evt.id} className="p-4 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <select value={evt.type} onChange={(e) => {
              const type = e.target.value as DraftEvent['type'];
              let payload: Record<string, unknown> = {};
              if (type === 'fault') payload = { metric: 'engine.temp', value: 95, severity: 'warning' };
              else if (type === 'comms-degraded') payload = { quality: 0.4 };
              else if (type === 'comms-lost') payload = { quality: 0 };
              else if (type === 'comms-restored') payload = { quality: 1.0 };
              updateEvent(i, { type, payload });
            }} className="bg-[var(--bg-hover)] border border-[var(--border)] rounded px-2 py-1.5 text-[11px] text-[var(--text-primary)] cursor-pointer focus:outline-none flex-1">
              {EVENT_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
            <button onClick={() => removeEvent(i)} className="text-[var(--text-dim)] hover:text-[var(--critical)] cursor-pointer">✕</button>
          </div>

          {/* Vessel target */}
          <div className="flex items-center gap-2">
            <span className="text-[10px] text-[var(--text-dim)] w-16">Target</span>
            <select value={evt.vesselId ?? ''} onChange={(e) => updateEvent(i, { vesselId: e.target.value || null })}
              className="flex-1 bg-[var(--bg-hover)] border border-[var(--border)] rounded px-2 py-1.5 text-[11px] text-[var(--text-primary)] cursor-pointer focus:outline-none">
              <option value="">— Select vessel —</option>
              {draft.assignedVessels.map((v) => <option key={v} value={v}>{v.toUpperCase()}</option>)}
            </select>
          </div>

          {/* Time */}
          <div className="flex items-center gap-2">
            <span className="text-[10px] text-[var(--text-dim)] w-16">Trigger at</span>
            <input type="number" value={evt.time} min={0} step={30} onChange={(e) => updateEvent(i, { time: parseInt(e.target.value) || 0 })}
              className="w-20 bg-[var(--bg-hover)] border border-[var(--border)] rounded px-2 py-1.5 text-center text-[11px] text-[var(--text-primary)] focus:outline-none" />
            <span className="text-[10px] text-[var(--text-muted)]">sec ({fmtTime(evt.time)})</span>
          </div>

          {/* Fault-specific fields */}
          {evt.type === 'fault' && (
            <>
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-[var(--text-dim)] w-16">Severity</span>
                <select value={(evt.payload.severity as string) ?? 'warning'} onChange={(e) => updateEvent(i, { payload: { ...evt.payload, severity: e.target.value } })}
                  className="flex-1 bg-[var(--bg-hover)] border border-[var(--border)] rounded px-2 py-1.5 text-[11px] text-[var(--text-primary)] cursor-pointer focus:outline-none">
                  <option value="warning">Warning — anomaly detected</option>
                  <option value="critical">Critical — system failure</option>
                </select>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-[var(--text-dim)] w-16">System</span>
                <select value={(evt.payload.metric as string) ?? 'engine.temp'} onChange={(e) => updateEvent(i, { payload: { ...evt.payload, metric: e.target.value } })}
                  className="flex-1 bg-[var(--bg-hover)] border border-[var(--border)] rounded px-2 py-1.5 text-[11px] text-[var(--text-primary)] cursor-pointer focus:outline-none">
                  <option value="engine.temp">Engine Temperature</option>
                  <option value="engine.rpm">Engine RPM</option>
                  <option value="fuel.level">Fuel Level</option>
                  <option value="battery.level">Battery Level</option>
                  <option value="generator.output">Generator Output</option>
                  <option value="radar.range">Radar Range</option>
                  <option value="hull.stress">Hull Stress</option>
                </select>
              </div>
            </>
          )}
        </div>
      ))}

      <button onClick={handleAdd} className="w-full py-3 border border-dashed border-[var(--border-bright)] rounded-lg text-xs text-[var(--text-dim)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer transition-colors">+ ADD INCIDENT</button>
      {draft.events.length === 0 && <p className="text-[10px] text-[var(--text-muted)] italic">No incidents — simulation will run without disruptions.</p>}
    </div>
  );
}

function StepReview() {
  const draft = useMissionStore((s) => s.wizardDraft);
  const totalDuration = draft.phases.reduce((sum, p) => sum + p.durationSeconds, 0);
  const totalWp = draft.phases.reduce((sum, p) => sum + p.waypoints.length, 0);
  return (
    <div className="flex flex-col gap-4">
      <div className="text-sm text-[var(--text-primary)] font-bold">{draft.name || 'Unnamed Mission'}</div>
      {draft.description && <div className="text-xs text-[var(--text-dim)]">{draft.description}</div>}
      <div className="grid grid-cols-2 gap-3">
        <Stat label="Vessels" value={String(draft.assignedVessels.length)} />
        <Stat label="Leader" value={draft.leaderId.toUpperCase()} />
        <Stat label="Phases" value={String(draft.phases.length)} />
        <Stat label="Duration" value={fmtTime(totalDuration)} />
        <Stat label="Waypoints" value={String(totalWp)} />
        <Stat label="Events" value={String(draft.events.length)} />
      </div>
      <div className="text-[10px] text-[var(--text-dim)] uppercase tracking-widest mt-2">Phases</div>
      {draft.phases.map((p, i) => (
        <div key={p.id} className="flex items-center gap-3 text-xs text-[var(--text-secondary)]">
          <span className="text-[10px] px-2 py-0.5 rounded bg-[var(--border)] text-[var(--text-dim)]">{i + 1}</span>
          <span className="flex-1">{p.name}</span>
          <span className="text-[10px] text-[var(--text-muted)]">{p.formation}</span>
          <span className="text-[10px] text-[var(--text-muted)]">{p.waypoints.length} WP</span>
        </div>
      ))}
      {draft.events.length > 0 && <>
        <div className="text-[10px] text-[var(--text-dim)] uppercase tracking-widest mt-2">Events</div>
        {draft.events.map((e) => (
          <div key={e.id} className="flex items-center gap-2 text-[10px] text-[var(--text-muted)]">
            <span>{fmtTime(e.time)}</span><span className="text-[var(--text-secondary)]">{e.type}</span>
            {e.vesselId && <span>{e.vesselId.toUpperCase()}</span>}
          </div>
        ))}
      </>}

      {/* Route elevation profile */}
      <RouteElevationProfile />
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="p-3 rounded-lg bg-[var(--bg-card)] border border-[var(--border)]">
      <div className="text-[10px] text-[var(--text-dim)] uppercase tracking-widest mb-1">{label}</div>
      <div className="text-sm text-[var(--text-primary)] font-bold">{value}</div>
    </div>
  );
}
