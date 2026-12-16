import { admitTransition, applyTransitionIr, KERNEL_VERSION_V1, type AdmissionDependencies } from '../kernel/admission';
import { createFounderLedger, createMemoryDirectory, type FounderLedger } from '../kernel/fileLedger';
import { verifyHumanReceipt, type HumanReceipt } from '../kernel/humanReceipt';
import { hashCanonical } from '../kernel/hash';
import { createRenderEnvelope } from '../kernel/projection';
import { createGenesisRevision } from '../kernel/revisionStore';
import type { CanonicalRevision, CanonicalWorldState, RenderEnvelope, TransitionReceiptEnvelope } from '../kernel/types';
import type { BranchRecord, EpistemicClass } from '../types';
import type { ScenarioMechanism, ScenarioPackage } from './package';
import { claimLanguage } from './package';

export const SCENARIO_RECORDED_AT = '2026-12-16T00:00:00.000Z';
const VERIFIER_ID = 'verifier:worldline-kernel-v1';

export interface ScenarioFork {
  mechanismId: string;
  label: string;
  claim: ReturnType<typeof claimLanguage>;
  branchId: string;
  receipt: TransitionReceiptEnvelope;
  revision: CanonicalRevision;
  envelope: RenderEnvelope;
}

export interface ScenarioSkip {
  mechanismId: string;
  status: 'CANDIDATE';
  claim: ReturnType<typeof claimLanguage>;
}

export interface ScenarioRun {
  packageId: string;
  ledger: FounderLedger;
  genesis: CanonicalRevision;
  state: CanonicalWorldState;
  forks: ScenarioFork[];
  skipped: ScenarioSkip[];
  focusBranchId: string;
  branches: Record<string, BranchRecord>;
}

function genesisBranch(pkg: ScenarioPackage, metrics: Record<string, number>): BranchRecord {
  return {
    id: pkg.rootBranchId,
    label: 'Baseline',
    parentId: null,
    forkYear: pkg.simulationYear,
    seed: 2026,
    events: [],
    snapshots: [{
      id: `${pkg.rootBranchId}-${pkg.simulationYear}`,
      worldId: pkg.world.id,
      branchId: pkg.rootBranchId,
      year: pkg.simulationYear,
      metrics,
      eventIds: [],
      commitment: `${pkg.epistemicCeiling}:${pkg.rootBranchId}:${pkg.simulationYear}`,
      epistemicClass: pkg.epistemicCeiling,
    }],
  };
}

function genesisState(pkg: ScenarioPackage): CanonicalWorldState {
  const metrics = Object.fromEntries(pkg.variables.map((variable) => [variable.id, variable.genesis]));
  const root = genesisBranch(pkg, metrics);
  return {
    schema: 'worldline-canonical-state-v1',
    worlds: [structuredClone(pkg.world)],
    branches: { [root.id]: root },
  };
}

function withinBounds(pkg: ScenarioPackage, metrics: Record<string, number>): boolean {
  return pkg.variables.every((variable) => {
    if (!Object.hasOwn(metrics, variable.id)) return true;
    const value = metrics[variable.id];
    return Number.isFinite(value) && value >= variable.min && value <= variable.max;
  });
}

function receiptMap(pkg: ScenarioPackage): Map<string, HumanReceipt> {
  const map = new Map<string, HumanReceipt>();
  for (const item of pkg.mechanisms) {
    if (item.receipt) map.set(item.receipt.receiptId, item.receipt);
  }
  return map;
}

function dependencies(ledger: FounderLedger, receipts: Map<string, HumanReceipt>): AdmissionDependencies {
  return {
    store: ledger,
    kernelVersion: KERNEL_VERSION_V1,
    verifierId: VERIFIER_ID,
    verifierConfigDigest: 'sha256:worldline-kernel-v1',
    now: () => SCENARIO_RECORDED_AT,
    verifyProducerIdentity: (producerId) => producerId.startsWith('producer:'),
    verifyVerifierIndependence: ({ producerId, verifierId }) => producerId !== verifierId && verifierId === VERIFIER_ID,
    verifyMechanismApproval: (claim) => {
      const receipt = receipts.get(claim.approvalReceiptId);
      return Boolean(receipt && verifyHumanReceipt(receipt, claim));
    },
  };
}

function proposalFor(genesisId: string, item: ScenarioMechanism) {
  const normalizedInputs = {
    assumptions: item.assumptions,
    identifiability: item.identifiability,
    evidenceRefs: item.evidenceRefs,
  };
  return {
    schema: 'worldline-transition-proposal-v1' as const,
    proposalId: `proposal:${item.id}`,
    baseRevisionId: genesisId,
    mechanismId: item.mechanism.mechanismId,
    normalizedInputs,
    inputHash: hashCanonical(normalizedInputs),
    seed: null,
    producerId: item.mechanism.producerId,
    causalClaims: [],
  };
}

export function openLedger(existing?: FounderLedger): FounderLedger {
  return existing ?? createFounderLedger(createMemoryDirectory());
}

export function ensureGenesis(ledger: FounderLedger, pkg: ScenarioPackage): { revision: CanonicalRevision; state: CanonicalWorldState } {
  const existing = ledger.getRecord<{ revisionId: string }>('meta', `genesis-${pkg.id}`);
  if (existing) {
    const stored = ledger.getRevision(existing.revisionId);
    if (!stored) throw new Error(`Genesis record for ${pkg.id} is missing its revision.`);
    return stored;
  }
  const state = genesisState(pkg);
  if (!withinBounds(pkg, state.branches[pkg.rootBranchId].snapshots[0].metrics)) {
    throw new Error(`Genesis metrics for ${pkg.id} leave their declared bounds.`);
  }
  const created = createGenesisRevision({
    worldId: pkg.world.id,
    branchId: pkg.rootBranchId,
    simulationTime: pkg.simulationYear,
    state,
    epistemicClass: pkg.epistemicCeiling,
    kernelVersion: KERNEL_VERSION_V1,
  });
  ledger.putRevision(created.revision, state);
  ledger.putRecord('meta', `genesis-${pkg.id}`, { packageId: pkg.id, revisionId: created.revision.revisionId, stateHash: created.revision.stateHash });
  return { revision: created.revision, state };
}

export function admitScenarioMechanism(ledger: FounderLedger, pkg: ScenarioPackage, item: ScenarioMechanism): ScenarioFork {
  if (!item.receipt || item.mechanism.promotionStatus !== 'APPROVED_EXECUTABLE') {
    throw new Error(`Mechanism ${item.id} is still a candidate. A matching human receipt is required before admission.`);
  }
  const genesis = ensureGenesis(ledger, pkg);
  const parentBefore = JSON.stringify(genesis.state.branches[pkg.rootBranchId]);
  const admitted = admitTransition(dependencies(ledger, receiptMap(pkg)), {
    mechanism: item.mechanism,
    proposal: proposalFor(genesis.revision.revisionId, item),
    simulationTime: pkg.simulationYear,
    targetBranchId: item.targetBranchId === pkg.rootBranchId ? null : item.targetBranchId,
  });
  if (admitted.core.decision !== 'ACCEPTED' || !admitted.acceptedRevisionId) {
    throw new Error(`Scenario admission rejected ${item.id}: ${admitted.notes.join(' ')}`);
  }
  const stored = ledger.getRevision(admitted.acceptedRevisionId);
  if (!stored) throw new Error(`Admitted revision for ${item.id} was not stored.`);
  if (JSON.stringify(stored.state.branches[pkg.rootBranchId]) !== parentBefore) {
    throw new Error(`Fork ${item.id} mutated its parent branch.`);
  }
  for (const branch of Object.values(stored.state.branches)) {
    for (const snapshot of branch.snapshots) {
      if (!withinBounds(pkg, snapshot.metrics)) throw new Error(`Admitted metrics for ${item.id} left declared bounds.`);
      if (snapshot.epistemicClass && snapshot.epistemicClass !== pkg.epistemicCeiling) {
        throw new Error(`Snapshot ${snapshot.id} changed its epistemic class.`);
      }
    }
  }
  ledger.putRecord('receipts', item.receipt.receiptId, item.receipt);
  ledger.putRecord('admissions', stored.revision.revisionId, {
    mechanism: item.mechanism,
    proposal: proposalFor(genesis.revision.revisionId, item),
    receipt: admitted,
  });
  const envelope = createRenderEnvelope({
    revision: stored.revision,
    state: stored.state,
    renderingIntent: pkg.renderer,
    rendererPolicy: 'projection-only-no-canonical-write',
  });
  return {
    mechanismId: item.id,
    label: item.label,
    claim: claimLanguage(item.identifiability),
    branchId: item.targetBranchId,
    receipt: admitted,
    revision: stored.revision,
    envelope,
  };
}

export function runScenarioPackage(pkg: ScenarioPackage, ledger = openLedger()): ScenarioRun {
  const genesis = ensureGenesis(ledger, pkg);
  const forks: ScenarioFork[] = [];
  const skipped: ScenarioSkip[] = [];
  for (const item of pkg.mechanisms) {
    if (!item.receipt || item.mechanism.promotionStatus !== 'APPROVED_EXECUTABLE') {
      skipped.push({ mechanismId: item.id, status: 'CANDIDATE', claim: claimLanguage(item.identifiability) });
      continue;
    }
    forks.push(admitScenarioMechanism(ledger, pkg, item));
  }
  const latest = forks.at(-1);
  const state = latest ? ledger.getRevision(latest.revision.revisionId)?.state ?? genesis.state : genesis.state;
  const branches = { ...genesis.state.branches };
  for (const fork of forks) {
    const admitted = ledger.getRevision(fork.revision.revisionId)?.state.branches[fork.branchId];
    if (admitted) branches[fork.branchId] = admitted;
  }
  return {
    packageId: pkg.id,
    ledger,
    genesis: genesis.revision,
    state,
    forks,
    skipped,
    focusBranchId: latest?.branchId ?? pkg.rootBranchId,
    branches,
  };
}

export interface ReplayCheck {
  id: string;
  passed: boolean;
  detail: string;
}

export function replayLedger(ledger: FounderLedger): ReplayCheck[] {
  const checks: ReplayCheck[] = [];
  const seen = new Set<string>(ledger.listRecords('revisions'));
  for (const revisionId of seen) {
    const stored = ledger.getRevision(revisionId);
    if (!stored) {
      checks.push({ id: revisionId, passed: false, detail: 'Revision is missing from the ledger.' });
      continue;
    }
    const hashed = hashCanonical(stored.state) === stored.revision.stateHash;
    checks.push({ id: `${revisionId}:state-hash`, passed: hashed, detail: hashed ? 'State hash matches the stored revision.' : 'State hash drifted.' });
    const admission = ledger.getRecord<{ mechanism: ScenarioMechanism['mechanism']; receipt: TransitionReceiptEnvelope }>('admissions', revisionId);
    if (!admission || !stored.revision.parentRevisionId) continue;
    const parent = ledger.getRevision(stored.revision.parentRevisionId);
    if (!parent) {
      checks.push({ id: `${revisionId}:parent`, passed: false, detail: 'Parent revision is missing.' });
      continue;
    }
    try {
      const replayed = applyTransitionIr(parent.state, admission.mechanism);
      const replayHash = hashCanonical(replayed);
      const passed = replayHash === stored.revision.stateHash;
      checks.push({ id: `${revisionId}:replay`, passed, detail: passed ? 'Independent replay matches.' : 'Independent replay diverged.' });
    } catch (error) {
      checks.push({ id: `${revisionId}:replay`, passed: false, detail: error instanceof Error ? error.message : 'Replay failed.' });
    }
  }
  return checks;
}

export function snapshotEpistemicClass(value: EpistemicClass | undefined, fallback: EpistemicClass): EpistemicClass {
  return value ?? fallback;
}
