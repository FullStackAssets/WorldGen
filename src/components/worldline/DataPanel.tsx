import { scenarioClaimForBranch, scenarioMetricLabel } from '../../worldline/scenario/packages';
import type { WorldlineState } from '../../worldline/types';
import { listEarthAdapters } from '../../worldline/earthAdapters';
import { createProviderRegistry } from '../../worldline/providers';
import { MetricReadout } from './MetricReadout';
import { PlanetaryStatePanel } from './PlanetaryStatePanel';
import { SourceInspector } from './SourceInspector';

export function DataPanel({ state }: { state: WorldlineState }) {
  const snapshots = (state.branches[state.activeBranchId]?.snapshots ?? []).filter((snapshot) => snapshot.worldId === state.activeWorld.id);
  const nearest = [...snapshots].sort((a, b) => Math.abs(a.year - state.selectedYear) - Math.abs(b.year - state.selectedYear))[0];
  return (
    <section className="wl-panel glass-panel">
      <div className="wl-panel-kicker">DATA</div>
      <h2>{state.activeWorld.name}</h2>
      {nearest ? (
        <div className="wl-compare-grid">
          {Object.entries(nearest.metrics).map(([key, value]) => (
            <MetricReadout
              key={key}
              label={scenarioMetricLabel(key)}
              value={value.toLocaleString()}
              epistemicClass={nearest.epistemicClass}
              fallbackClass={state.activeWorld.epistemicClass}
              detail={state.activeWorld.id === 'worldgen-prime'
                ? `nearest committed WorldGen slice · ${nearest.year}`
                : `${scenarioClaimForBranch(state.activeBranchId) ?? 'admitted scenario snapshot'} · ${nearest.year}`}
            />
          ))}
        </div>
      ) : (
        <p className="wl-help">No committed WorldGen metric series is attached to this world. Real-world source state, planetary metadata, and simulation metrics remain separate.</p>
      )}
      <PlanetaryStatePanel world={state.activeWorld} />
      <SourceInspector worldId={state.activeWorld.id} />
      <section className="wl-earth-adapters">
        <div className="wl-panel-kicker">EARTH ADAPTERS</div>
        <p className="wl-help">Provider IDs never become world identity. Free-first Open Earth remains the mandatory path; credentialed photoreal tiles stay optional.</p>
        {listEarthAdapters(createProviderRegistry({ localNewBedfordAvailable: true })).map((adapter) => (
          <div key={adapter.id} className="wl-metric">
            <span>{adapter.label}</span>
            <strong>{adapter.available ? 'available' : 'unavailable'}</strong>
            <small>{adapter.epistemicRendering} · {adapter.credentialRequired ? 'credentialed optional' : 'free-first'} · not canonical</small>
          </div>
        ))}
      </section>
    </section>
  );
}
