import { describe, expect, it } from 'vitest';
import { serializeForgeScenePackage } from '../../components/worldline/forgeModel';
import { createFounderLedger, importLedgerSnapshot } from '../kernel/fileLedger';
import { hashCanonical } from '../kernel/hash';
import { assertScenarioPackage } from '../scenario/package';
import { executeFounderCommand } from '../scenario/founderCli';
import { COSMIC_CONJECTURE, GLOBAL_SCHEMATIC, NEW_BEDFORD_COMMUNITIES, NEW_BEDFORD_WATERFRONT, SCENARIO_PACKAGES, SOVEREIGN_SCHEMATIC } from '../scenario/packages';
import { admitScenarioMechanism, openLedger, replayLedger, runScenarioPackage } from '../scenario/run';

describe('scenario platform', () => {
  it('rejects epistemic labels outside the Worldline vocabulary', () => {
    expect(() => assertScenarioPackage({ ...NEW_BEDFORD_WATERFRONT, epistemicCeiling: 'CALCULATED' as never })).toThrow(/vocabulary/);
    expect(() => assertScenarioPackage({ ...NEW_BEDFORD_WATERFRONT, epistemicCeiling: 'INFERRED' as never })).toThrow(/vocabulary/);
    expect(() => assertScenarioPackage({ ...NEW_BEDFORD_WATERFRONT, epistemicCeiling: 'VERIFIED' as never })).toThrow(/vocabulary/);
  });

  it('admits two New Bedford forks from one genesis and replays byte-for-byte in a second ledger', () => {
    const first = runScenarioPackage(NEW_BEDFORD_WATERFRONT);
    const second = runScenarioPackage(NEW_BEDFORD_WATERFRONT);
    expect(first.forks.map((fork) => fork.branchId)).toEqual(['nb-land-use', 'nb-access']);
    expect(first.forks.every((fork) => fork.claim === 'exploratory projection')).toBe(true);
    expect(first.branches['nb-land-use'].snapshots[0].metrics.landUseMix).toBe(54);
    expect(first.branches['nb-access'].snapshots[0].metrics.publicAccess).toBe(53);
    expect(first.branches['nb-land-use'].snapshots[0].epistemicClass).toBe('SIMULATED');
    expect(first.ledger.exportSnapshot()).toBe(second.ledger.exportSnapshot());

    const imported = createFounderLedger(importLedgerSnapshot(first.ledger.exportSnapshot()));
    expect(imported.exportSnapshot()).toBe(first.ledger.exportSnapshot());
    const checks = replayLedger(imported);
    expect(checks.length).toBeGreaterThan(0);
    expect(checks.every((check) => check.passed)).toBe(true);
    expect(imported.getRevision(first.genesis.revisionId)?.revision.stateHash).toBe(first.genesis.stateHash);

    for (const fork of first.forks) {
      expect('admitTransition' in fork.envelope).toBe(false);
      expect(fork.envelope.rendererPolicy).toBe('projection-only-no-canonical-write');
    }
  });

  it('keeps a FORGE visual-concept export out of the revision ledger', () => {
    const run = runScenarioPackage(NEW_BEDFORD_WATERFRONT);
    const scene = serializeForgeScenePackage(
      { mode: 'editing', variantId: 'harbor-commons', prompt: 'harbor garden', transformation: 0.25, ghostOpacity: 0.45, ghostVisible: true, parcelSelected: true, generated: true, status: null },
      { center: [-70.9217, 41.6349], zoom: 15, pitch: 45, bearing: 12 },
    );
    const digest = hashCanonical(JSON.parse(scene));
    const ledger = run.ledger.exportSnapshot();
    expect(scene).toContain('VISUAL_CONCEPT');
    expect(ledger).not.toContain('VISUAL_CONCEPT');
    expect(ledger).not.toContain(digest);
  });

  it('rolls a community grain up through the same schema and keeps coarser worlds speculative', () => {
    const community = runScenarioPackage(NEW_BEDFORD_COMMUNITIES);
    expect(community.branches['nb-community-rollup'].snapshots[0].metrics.landUseMix).toBe(40);
    expect(community.forks[0].claim).toBe('exploratory projection');

    const sovereign = runScenarioPackage(SOVEREIGN_SCHEMATIC);
    expect(sovereign.forks).toEqual([]);
    expect(sovereign.skipped[0]).toMatchObject({ status: 'CANDIDATE', claim: 'exploratory projection' });
    expect(sovereign.state.worlds[0].kind).toBe('CIVILIZATION');

    const global = runScenarioPackage(GLOBAL_SCHEMATIC);
    const cosmic = runScenarioPackage(COSMIC_CONJECTURE);
    expect(global.forks).toEqual([]);
    expect(global.state.worlds[0].kind).toBe('EARTH');
    expect(cosmic.state.worlds[0].kind).toBe('EXOWORLD');
    expect(cosmic.branches['cosmos-root'].snapshots[0].epistemicClass).toBe('SPECULATIVE');
    expect(SCENARIO_PACKAGES.every((pkg) => pkg.schema === 'worldline-scenario-package-v1')).toBe(true);
  });

  it('keeps an agent draft as a candidate until a human receipt is present', () => {
    const ledger = openLedger();
    const proposed = executeFounderCommand(['propose', 'sovereign-schematic', 'unreviewed-draft'], ledger);
    expect(proposed.text.startsWith('candidate ')).toBe(true);
    expect(() => admitScenarioMechanism(ledger, SOVEREIGN_SCHEMATIC, SOVEREIGN_SCHEMATIC.mechanisms[0])).toThrow(/candidate/);

    const ready = executeFounderCommand(['propose', 'new-bedford-waterfront', 'land-use-shift'], ledger);
    expect(ready.text).toContain('Nicholas Albertson');
    executeFounderCommand(['genesis', 'new-bedford-waterfront'], ledger);
    const forked = executeFounderCommand(['fork', 'new-bedford-waterfront', 'land-use-shift'], ledger);
    expect(forked.text).toContain('nb-land-use');
    expect(forked.text).toContain('exploratory projection');
    const replay = executeFounderCommand(['replay'], ledger);
    expect(replay.text).not.toContain('fail ');
    expect(executeFounderCommand(['export'], ledger).text).toContain('worldline-file-ledger-v1');
  });
});
