import { useEffect, useRef, useState } from 'react';
import { useUIStore } from '../../core/store/uiStore';
import { useMissionStore } from '../../core/store/missionStore';
import { useFleetStore } from '../../core/store/fleetStore';
import { useDiagnosticsStore } from '../../core/store/diagnosticsStore';
import { useLogStore } from '../../core/store/logStore';
import { simulationEngine } from '../../core/simulation/SimulationEngine';

export function MissionSelector() {
  const [loading, setLoading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // Reset all stores when arriving at the selector
  useEffect(() => {
    simulationEngine.stop();
    useMissionStore.getState().setPlan(null as any);
    useMissionStore.getState().setSimulationTime(0);
    useMissionStore.getState().setPlaybackState('stopped');
    useFleetStore.getState().initVessels([]);
    useDiagnosticsStore.getState().initDiagnostics([], []);
    useLogStore.setState({ entries: [], toasts: [] });
    useUIStore.getState().selectVessel(null);
  }, []);

  const handleImportJSON = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLoading(true);
    try {
      const text = await file.text();
      const plan = JSON.parse(text);
      await simulationEngine.init(plan);
      useUIStore.getState().setAppMode('simulation');
    } catch (err) {
      console.error('Failed to load mission JSON:', err);
    } finally {
      setLoading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const loadDemo = async () => {
    setLoading(true);
    try {
      const plan = await fetch('/data/mission-plan.json').then((r) => r.json());
      await simulationEngine.init(plan);
      useUIStore.getState().setAppMode('simulation');
    } catch (err) {
      console.error('Failed to load demo mission:', err);
    } finally {
      setLoading(false);
    }
  };

  const createNew = () => {
    useMissionStore.getState().openWizard();
    useUIStore.getState().setAppMode('planning');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div
        className="w-full max-w-lg mx-4 rounded-lg border p-6 flex flex-col gap-5"
        style={{
          backgroundColor: 'var(--bg-panel)',
          borderColor: 'var(--border)',
          boxShadow: '0 0 40px rgba(0, 0, 0, 0.5), 0 0 80px rgba(0, 0, 0, 0.3)',
        }}
      >
        {/* Header */}
        <div className="text-center flex flex-col gap-2">
          <h1
            className="text-3xl font-bold tracking-widest uppercase font-mono"
            style={{
              color: 'var(--text-primary)',
              textShadow: '0 0 20px rgba(74, 222, 128, 0.4), 0 0 40px rgba(74, 222, 128, 0.2)',
            }}
          >
            DARK MARINE CMS
          </h1>
          <p
            className="text-sm tracking-wider uppercase font-mono"
            style={{ color: 'var(--text-dim)' }}
          >
            Fleet Command &amp; Control System
          </p>
        </div>

        {/* Divider */}
        <hr className="my-2" style={{ borderColor: 'var(--border)' }} />

        {/* Select Mission */}
        <div className="flex flex-col gap-4">
          <span
            className="text-xs font-mono tracking-widest uppercase"
            style={{ color: 'var(--text-muted)' }}
          >
            Select Mission
          </span>

          {/* Demo mission card */}
          <button
            onClick={loadDemo}
            disabled={loading}
            className="w-full text-left rounded-lg border p-6 flex flex-col gap-4 transition-all duration-200 cursor-pointer group disabled:opacity-60 disabled:cursor-wait"
            style={{
              backgroundColor: 'var(--bg-card)',
              borderColor: 'var(--border)',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.borderColor = 'var(--border-bright)';
              e.currentTarget.style.backgroundColor = 'var(--bg-hover)';
              e.currentTarget.style.boxShadow = 'var(--glow-green), inset 0 0 30px rgba(74, 222, 128, 0.03)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.borderColor = 'var(--border)';
              e.currentTarget.style.backgroundColor = 'var(--bg-card)';
              e.currentTarget.style.boxShadow = 'none';
            }}
          >
            <div className="flex items-center justify-between gap-3">
              <span
                className="text-base font-mono font-bold tracking-wider"
                style={{ color: 'var(--text-primary)' }}
              >
                {loading ? 'Loading...' : 'Operation Trident Shield'}
              </span>
              <span
                className="text-[10px] font-mono tracking-widest uppercase px-3 py-1 rounded-md border shrink-0"
                style={{
                  color: 'var(--accent)',
                  borderColor: 'var(--accent)',
                  backgroundColor: 'transparent',
                }}
              >
                DEMO
              </span>
            </div>
            <p
              className="text-sm font-mono leading-relaxed"
              style={{ color: 'var(--text-dim)' }}
            >
              Strait of Hormuz — 1 mothership + 4 Dark Marines
            </p>
            <span
              className="text-xs font-mono tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              4 phases &middot; 15 waypoints &middot; 15 min
            </span>
          </button>
        </div>

        {/* OR divider */}
        <div className="flex items-center gap-4">
          <hr className="flex-1" style={{ borderColor: 'var(--border)' }} />
          <span
            className="text-xs font-mono tracking-widest"
            style={{ color: 'var(--text-muted)' }}
          >
            OR
          </span>
          <hr className="flex-1" style={{ borderColor: 'var(--border)' }} />
        </div>

        {/* Create new mission */}
        <button
          onClick={createNew}
          className="w-full rounded-lg border border-dashed py-5 px-5 font-mono text-sm tracking-wider transition-all duration-200 cursor-pointer flex items-center justify-center gap-3"
          style={{
            borderColor: 'var(--border)',
            color: 'var(--text-dim)',
            backgroundColor: 'transparent',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.borderColor = 'var(--border-bright)';
            e.currentTarget.style.color = 'var(--text-primary)';
            e.currentTarget.style.backgroundColor = 'var(--bg-hover)';
            e.currentTarget.style.boxShadow = 'var(--glow-green)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.borderColor = 'var(--border)';
            e.currentTarget.style.color = 'var(--text-dim)';
            e.currentTarget.style.backgroundColor = 'transparent';
            e.currentTarget.style.boxShadow = 'none';
          }}
        >
          <span className="text-lg leading-none">+</span>
          <span>CREATE NEW MISSION</span>
        </button>

        {/* Import JSON */}
        <button
          onClick={() => fileRef.current?.click()}
          disabled={loading}
          className="w-full rounded-lg border border-dashed py-4 px-5 font-mono text-sm tracking-wider transition-all duration-200 cursor-pointer flex items-center justify-center gap-3 disabled:opacity-60"
          style={{ borderColor: 'var(--border)', color: 'var(--text-muted)', backgroundColor: 'transparent' }}
          onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'var(--border-bright)'; e.currentTarget.style.color = 'var(--text-dim)'; }}
          onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--border)'; e.currentTarget.style.color = 'var(--text-muted)'; }}
        >
          <span className="text-lg leading-none">↑</span>
          <span>IMPORT MISSION JSON</span>
        </button>
        <input ref={fileRef} type="file" accept=".json" onChange={handleImportJSON} className="hidden" />

        {/* Footer */}
        <p
          className="text-center text-[10px] font-mono tracking-wider uppercase"
          style={{ color: 'var(--text-muted)' }}
        >
          v0.1.0 — POC
        </p>
      </div>
    </div>
  );
}
