import { SCENARIO_PACKAGES } from '../../worldline/scenario/packages';
import { claimLanguage } from '../../worldline/scenario/package';
import { MetricReadout } from './MetricReadout';
import './scenario.css';

export function ScenarioLab({
  onPlace,
  onSelectBranch,
}: {
  onPlace: (packageId: string) => void;
  onSelectBranch?: (branchId: string) => void;
}) {
  return (
    <section className="wl-scenario-lab" aria-label="Scenario packages">
      <div className="wl-panel-kicker">SCENARIO PACKAGE</div>
      <h2>Admitted what-if</h2>
      <p className="wl-help">These figures are authored assumptions admitted through the canonical kernel. A picture, including a FORGE scene, does not write the ledger. Only an identified mechanism may be worded as a causal claim.</p>
      {SCENARIO_PACKAGES.map((pkg) => {
        const approved = pkg.mechanisms.filter((item) => item.receipt && item.mechanism.promotionStatus === 'APPROVED_EXECUTABLE');
        return (
          <article className="wl-scenario-card" key={pkg.id}>
            <h3>{pkg.title}</h3>
            <p className="wl-help">{pkg.grain} · {pkg.clock} · {pkg.renderer === 'open-earth' ? 'Open Earth projection' : 'Planetary record'} · ceiling {pkg.epistemicCeiling}</p>
            <div className="wl-compare-grid">
              {pkg.variables.map((variable) => (
                <MetricReadout
                  key={variable.id}
                  label={variable.label}
                  value={`${variable.genesis.toLocaleString()} ${variable.unit}`}
                  epistemicClass={pkg.epistemicCeiling}
                  fallbackClass={pkg.epistemicCeiling}
                  detail={`${variable.min.toLocaleString()}–${variable.max.toLocaleString()} ${variable.unit}`}
                />
              ))}
            </div>
            {pkg.mechanisms.length === 0 && <p className="wl-help">This package renders a conjecture. No intervention has been admitted.</p>}
            {pkg.mechanisms.map((item) => (
              <p className="wl-help" key={item.id}>
                {item.label}: {claimLanguage(item.identifiability)}. {item.receipt ? 'Human receipt on file.' : 'Candidate until a human receipt matches its hash.'} {item.assumptions.join(' ')}
              </p>
            ))}
            {pkg.abstractions.map((mapping) => (
              <p className="wl-help" key={mapping.mappingId}>{mapping.targetVariable} is an {claimLanguage(mapping.identifiability)} from {mapping.sourceVariables.join(', ')} by {mapping.aggregation}.</p>
            ))}
            <div className="wl-scenario-actions">
              <button className="wl-primary" type="button" onClick={() => onPlace(pkg.id)}>
                {approved.length > 0 ? 'Place admitted branches' : 'Place conjecture'}
              </button>
              {approved.map((item) => (
                <button key={item.id} type="button" onClick={() => onSelectBranch?.(item.targetBranchId)}>{item.label}</button>
              ))}
            </div>
          </article>
        );
      })}
    </section>
  );
}
