import type { EpistemicClass, WorldKind, WorldRecord } from '../types';
import type { HumanReceipt } from '../kernel/humanReceipt';
import type { TransitionMechanismArtifact } from '../kernel/types';

export const SCENARIO_SCHEMA = 'worldline-scenario-package-v1' as const;

export const WORLD_LINE_EPISTEMIC_CLASSES = [
  'OBSERVED',
  'RECONSTRUCTED',
  'SIMULATED',
  'GENERATED',
  'SPECULATIVE',
] as const;

export const SCENARIO_GRAINS = ['parcel', 'community', 'municipality', 'sovereign', 'planet', 'cosmos'] as const;
export const SCENARIO_CLOCKS = ['year', 'season', 'century', 'epoch'] as const;
export const IDENTIFIABILITY_STATUSES = ['IDENTIFIED', 'PARTIALLY_IDENTIFIED', 'NOT_IDENTIFIED', 'ASSUMED'] as const;

export type ScenarioGrain = typeof SCENARIO_GRAINS[number];
export type ScenarioClock = typeof SCENARIO_CLOCKS[number];
export type IdentifiabilityStatus = typeof IDENTIFIABILITY_STATUSES[number];
export type RendererBinding = 'open-earth' | 'planetary';
export type AggregationKind = 'sum' | 'mean' | 'weighted_mean' | 'identity';

const GRAIN_RANK: Record<ScenarioGrain, number> = {
  parcel: 0,
  community: 1,
  municipality: 2,
  sovereign: 3,
  planet: 4,
  cosmos: 5,
};

export interface ScenarioVariable {
  id: string;
  label: string;
  unit: string;
  min: number;
  max: number;
  genesis: number;
}

export interface ScenarioMechanism {
  id: string;
  label: string;
  assumptions: string[];
  identifiability: IdentifiabilityStatus;
  evidenceRefs: string[];
  targetBranchId: string;
  mechanism: TransitionMechanismArtifact;
  receipt: HumanReceipt | null;
}

export interface ScenarioAbstraction {
  mappingId: string;
  fromGrain: ScenarioGrain;
  toGrain: ScenarioGrain;
  sourceVariables: string[];
  targetVariable: string;
  aggregation: AggregationKind;
  weights?: number[];
  identifiability: IdentifiabilityStatus;
  evidenceRefs: string[];
  assumptions: string[];
}

export interface ScenarioPackage {
  schema: typeof SCENARIO_SCHEMA;
  id: string;
  title: string;
  grain: ScenarioGrain;
  clock: ScenarioClock;
  epistemicCeiling: EpistemicClass;
  world: WorldRecord;
  simulationYear: number;
  rootBranchId: string;
  variables: ScenarioVariable[];
  mechanisms: ScenarioMechanism[];
  abstractions: ScenarioAbstraction[];
  evidenceRefs: string[];
  renderer: RendererBinding;
}

export function isWorldlineEpistemicClass(value: string): value is EpistemicClass {
  return (WORLD_LINE_EPISTEMIC_CLASSES as readonly string[]).includes(value);
}

export function claimLanguage(status: IdentifiabilityStatus): 'causal claim' | 'exploratory projection' {
  return status === 'IDENTIFIED' ? 'causal claim' : 'exploratory projection';
}

export function applyAbstraction(mapping: ScenarioAbstraction, values: number[]): number {
  if (GRAIN_RANK[mapping.toGrain] <= GRAIN_RANK[mapping.fromGrain]) {
    throw new Error(`Abstraction ${mapping.mappingId} must move from a finer grain to a coarser grain.`);
  }
  if (values.length !== mapping.sourceVariables.length || values.some((value) => !Number.isFinite(value))) {
    throw new Error(`Abstraction ${mapping.mappingId} needs one finite value per source variable.`);
  }
  switch (mapping.aggregation) {
    case 'sum':
      return values.reduce((total, value) => total + value, 0);
    case 'mean':
      return values.reduce((total, value) => total + value, 0) / values.length;
    case 'identity':
      if (values.length !== 1) throw new Error(`Identity abstraction ${mapping.mappingId} needs one source.`);
      return values[0];
    case 'weighted_mean': {
      const weights = mapping.weights ?? [];
      if (weights.length !== values.length) throw new Error(`Weighted abstraction ${mapping.mappingId} needs one weight per source.`);
      const denom = weights.reduce((total, weight) => total + weight, 0);
      if (denom === 0) throw new Error(`Weighted abstraction ${mapping.mappingId} has a zero weight sum.`);
      return values.reduce((total, value, index) => total + value * weights[index], 0) / denom;
    }
    default:
      throw new Error(`Unsupported aggregation on ${mapping.mappingId}.`);
  }
}

function assertMember<T extends string>(value: string, allowed: readonly T[], label: string): T {
  if (!(allowed as readonly string[]).includes(value)) throw new Error(`${label} is not one of ${allowed.join(', ')}.`);
  return value as T;
}

export function assertScenarioPackage(value: ScenarioPackage): ScenarioPackage {
  if (value.schema !== SCENARIO_SCHEMA) throw new Error('Scenario package schema must be worldline-scenario-package-v1.');
  if (!value.id.trim() || !value.title.trim() || !value.rootBranchId.trim()) throw new Error('Scenario package needs an id, title, and root branch.');
  assertMember(value.grain, SCENARIO_GRAINS, 'grain');
  assertMember(value.clock, SCENARIO_CLOCKS, 'clock');
  if (!isWorldlineEpistemicClass(value.epistemicCeiling)) {
    throw new Error(`Epistemic ceiling ${value.epistemicCeiling} is outside the Worldline vocabulary.`);
  }
  if (!isWorldlineEpistemicClass(value.world.epistemicClass)) {
    throw new Error(`World ${value.world.id} uses an epistemic class outside the Worldline vocabulary.`);
  }
  const kinds: WorldKind[] = ['EARTH', 'SOLAR_SYSTEM', 'EXOWORLD', 'GENERATED', 'SCIENTIFIC', 'CIVILIZATION'];
  assertMember(value.world.kind, kinds, 'world kind');
  if (value.renderer !== 'open-earth' && value.renderer !== 'planetary') throw new Error('Renderer binding must be open-earth or planetary.');
  if (!Number.isFinite(value.simulationYear)) throw new Error('Scenario clock year must be finite.');
  const variableIds = new Set<string>();
  for (const variable of value.variables) {
    if (variableIds.has(variable.id)) throw new Error(`Duplicate variable ${variable.id}.`);
    variableIds.add(variable.id);
    if (!Number.isFinite(variable.genesis) || variable.genesis < variable.min || variable.genesis > variable.max) {
      throw new Error(`Genesis value for ${variable.id} is outside its declared bounds.`);
    }
  }
  for (const mapping of value.abstractions) {
    assertMember(mapping.identifiability, IDENTIFIABILITY_STATUSES, 'identifiability');
    if (mapping.sourceVariables.some((id) => !variableIds.has(id))) throw new Error(`Abstraction ${mapping.mappingId} names an unknown source.`);
    applyAbstraction(mapping, mapping.sourceVariables.map((id) => value.variables.find((item) => item.id === id)?.genesis ?? Number.NaN));
  }
  for (const item of value.mechanisms) {
    assertMember(item.identifiability, IDENTIFIABILITY_STATUSES, 'identifiability');
    if (item.mechanism.epistemicCeiling !== value.epistemicCeiling && item.mechanism.promotionStatus === 'APPROVED_EXECUTABLE') {
      throw new Error(`Approved mechanism ${item.id} exceeds the package epistemic ceiling.`);
    }
    if (!isWorldlineEpistemicClass(item.mechanism.epistemicCeiling)) {
      throw new Error(`Mechanism ${item.id} uses an epistemic class outside the Worldline vocabulary.`);
    }
  }
  return value;
}
