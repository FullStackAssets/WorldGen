import type { BranchRecord, EpistemicClass, WorldRecord } from '../types';
import type { CanonicalJsonValue } from '../kernel/types';
import { authorMechanism } from './author';
import { applyAbstraction, assertScenarioPackage, claimLanguage, type ScenarioPackage } from './package';

function jsonValue<T>(value: T): CanonicalJsonValue {
  return JSON.parse(JSON.stringify(value)) as CanonicalJsonValue;
}

function world(record: WorldRecord): WorldRecord {
  return record;
}

function branch(input: {
  id: string;
  label: string;
  parentId: string | null;
  worldId: string;
  year: number;
  metrics: Record<string, number>;
  epistemicClass: EpistemicClass;
}): BranchRecord {
  return {
    id: input.id,
    label: input.label,
    parentId: input.parentId,
    forkYear: input.year,
    seed: 2026,
    events: [],
    snapshots: [{
      id: `${input.id}-${input.year}`,
      worldId: input.worldId,
      branchId: input.id,
      year: input.year,
      metrics: input.metrics,
      eventIds: [],
      commitment: `${input.epistemicClass}:${input.id}:${input.year}`,
      epistemicClass: input.epistemicClass,
    }],
  };
}

const NEW_BEDFORD_WORLD = world({
  id: 'new-bedford-001',
  name: 'New Bedford · World #001',
  kind: 'EARTH',
  epistemicClass: 'RECONSTRUCTED',
  surfaceEpistemicClass: 'RECONSTRUCTED',
  fidelity: 'COHORT',
  provider: 'Open Earth projection',
  spatialReference: 'EPSG:4326',
  description: 'Municipal study place. What-if numbers in this package are authored simulated assumptions, not measurements.',
});

const BASELINE = {
  landUseMix: 42,
  publicAccess: 35,
  floodExposure: 48,
  housingCapacity: 4200,
  operatingLoad: 55,
};

const landUseMetrics = { ...BASELINE, landUseMix: 54, housingCapacity: 5000, operatingLoad: 59 };
const accessMetrics = { ...BASELINE, publicAccess: 53, floodExposure: 42 };

const landUse = authorMechanism({
  mechanismId: 'new-bedford:land-use-shift',
  sourceType: 'HUMAN_AUTHORED',
  epistemicCeiling: 'SIMULATED',
  readSet: ['/branches/nb-root/snapshots/0/metrics'],
  writeSet: ['/branches/nb-land-use'],
  receiptId: 'human-receipt:new-bedford:land-use-shift',
  operations: [
    { op: 'ASSERT', path: '/branches/nb-root/snapshots/0/metrics/landUseMix', equals: BASELINE.landUseMix },
    { op: 'SET', path: '/branches/nb-land-use', value: jsonValue(branch({ id: 'nb-land-use', label: 'Land-use shift', parentId: 'nb-root', worldId: 'new-bedford-001', year: 2035, metrics: landUseMetrics, epistemicClass: 'SIMULATED' })) },
  ],
});

const access = authorMechanism({
  mechanismId: 'new-bedford:access-shift',
  sourceType: 'HUMAN_AUTHORED',
  epistemicCeiling: 'SIMULATED',
  readSet: ['/branches/nb-root/snapshots/0/metrics'],
  writeSet: ['/branches/nb-access'],
  receiptId: 'human-receipt:new-bedford:access-shift',
  operations: [
    { op: 'ASSERT', path: '/branches/nb-root/snapshots/0/metrics/publicAccess', equals: BASELINE.publicAccess },
    { op: 'SET', path: '/branches/nb-access', value: jsonValue(branch({ id: 'nb-access', label: 'Access shift', parentId: 'nb-root', worldId: 'new-bedford-001', year: 2035, metrics: accessMetrics, epistemicClass: 'SIMULATED' })) },
  ],
});

const COMMUNITY_SOURCES = { southLandUse: 30, centralLandUse: 50, northLandUse: 40 };
const communityMap = {
  mappingId: 'new-bedford-community-land-use',
  fromGrain: 'community' as const,
  toGrain: 'municipality' as const,
  sourceVariables: ['southLandUse', 'centralLandUse', 'northLandUse'],
  targetVariable: 'landUseMix',
  aggregation: 'mean' as const,
  identifiability: 'NOT_IDENTIFIED' as const,
  evidenceRefs: ['assumption:authored-subarea-indices'],
  assumptions: ['Subarea indices are authored, unweighted, and not identified causal effects.'],
};
const communityRollup = applyAbstraction(communityMap, [COMMUNITY_SOURCES.southLandUse, COMMUNITY_SOURCES.centralLandUse, COMMUNITY_SOURCES.northLandUse]);
const communityFork = authorMechanism({
  mechanismId: 'new-bedford:community-rollup',
  sourceType: 'HUMAN_AUTHORED',
  epistemicCeiling: 'SIMULATED',
  readSet: ['/branches/nb-community-root/snapshots/0/metrics'],
  writeSet: ['/branches/nb-community-rollup'],
  receiptId: 'human-receipt:new-bedford:community-rollup',
  operations: [
    { op: 'ASSERT', path: '/branches/nb-community-root/snapshots/0/metrics/southLandUse', equals: COMMUNITY_SOURCES.southLandUse },
    { op: 'SET', path: '/branches/nb-community-rollup', value: jsonValue(branch({
      id: 'nb-community-rollup',
      label: 'Community rollup',
      parentId: 'nb-community-root',
      worldId: 'new-bedford-communities',
      year: 2035,
      metrics: { ...COMMUNITY_SOURCES, landUseMix: communityRollup },
      epistemicClass: 'SIMULATED',
    })) },
  ],
});

const sovereignDraft = authorMechanism({
  mechanismId: 'sovereign:unreviewed-draft',
  sourceType: 'AGENT_GENERATED',
  epistemicCeiling: 'SPECULATIVE',
  readSet: ['/branches/sovereign-root/snapshots/0/metrics/fiscalCapacity'],
  writeSet: ['/branches/sovereign-root/snapshots/0/metrics/fiscalCapacity'],
  operations: [
    { op: 'INCREMENT', path: '/branches/sovereign-root/snapshots/0/metrics/fiscalCapacity', value: 1 },
  ],
});

function speculativeWorld(input: Pick<WorldRecord, 'id' | 'name' | 'kind' | 'description'>): WorldRecord {
  return world({
    ...input,
    epistemicClass: 'SPECULATIVE',
    surfaceEpistemicClass: 'SPECULATIVE',
    fidelity: 'EXPERIENTIAL_MODEL',
    provider: 'Scenario package conjecture',
    description: input.description,
  });
}

export const NEW_BEDFORD_WATERFRONT = assertScenarioPackage({
  schema: 'worldline-scenario-package-v1',
  id: 'new-bedford-waterfront',
  title: 'New Bedford waterfront what-if',
  grain: 'municipality',
  clock: 'year',
  epistemicCeiling: 'SIMULATED',
  world: NEW_BEDFORD_WORLD,
  simulationYear: 2035,
  rootBranchId: 'nb-root',
  variables: [
    { id: 'landUseMix', label: 'Land-use mix', unit: 'index', min: 0, max: 100, genesis: 42 },
    { id: 'publicAccess', label: 'Public waterfront access', unit: 'index', min: 0, max: 100, genesis: 35 },
    { id: 'floodExposure', label: 'Flood-exposure index', unit: 'index', min: 0, max: 100, genesis: 48 },
    { id: 'housingCapacity', label: 'Housing capacity', unit: 'dwellings', min: 0, max: 20000, genesis: 4200 },
    { id: 'operatingLoad', label: 'Municipal operating load', unit: 'index', min: 0, max: 100, genesis: 55 },
  ],
  mechanisms: [
    { id: 'land-use-shift', label: 'Land-use shift', assumptions: ['Authored +12 land-use mix, +800 dwellings, +4 operating load. Not a forecast.'], identifiability: 'ASSUMED', evidenceRefs: ['assumption:waterfront-study'], targetBranchId: 'nb-land-use', ...landUse },
    { id: 'access-shift', label: 'Access shift', assumptions: ['Authored +18 public access and -6 flood-exposure index. Not a forecast.'], identifiability: 'ASSUMED', evidenceRefs: ['assumption:waterfront-study'], targetBranchId: 'nb-access', ...access },
  ],
  abstractions: [],
  evidenceRefs: ['place:new-bedford-001'],
  renderer: 'open-earth',
});

export const NEW_BEDFORD_COMMUNITIES = assertScenarioPackage({
  schema: 'worldline-scenario-package-v1',
  id: 'new-bedford-communities',
  title: 'New Bedford community rollup',
  grain: 'community',
  clock: 'year',
  epistemicCeiling: 'SIMULATED',
  world: world({
    id: 'new-bedford-communities',
    name: 'New Bedford communities',
    kind: 'EARTH',
    epistemicClass: 'SIMULATED',
    fidelity: 'COHORT',
    provider: 'Scenario abstraction',
    description: 'Three authored subarea indices rolled up to a municipal figure.',
  }),
  simulationYear: 2035,
  rootBranchId: 'nb-community-root',
  variables: [
    { id: 'southLandUse', label: 'South subarea land use', unit: 'index', min: 0, max: 100, genesis: 30 },
    { id: 'centralLandUse', label: 'Central subarea land use', unit: 'index', min: 0, max: 100, genesis: 50 },
    { id: 'northLandUse', label: 'North subarea land use', unit: 'index', min: 0, max: 100, genesis: 40 },
    { id: 'landUseMix', label: 'Municipal land-use mix', unit: 'index', min: 0, max: 100, genesis: communityRollup },
  ],
  mechanisms: [{
    id: 'community-rollup',
    label: 'Community rollup',
    assumptions: communityMap.assumptions,
    identifiability: 'NOT_IDENTIFIED',
    evidenceRefs: communityMap.evidenceRefs,
    targetBranchId: 'nb-community-rollup',
    ...communityFork,
  }],
  abstractions: [communityMap],
  evidenceRefs: ['place:new-bedford-001'],
  renderer: 'open-earth',
});

export const SOVEREIGN_SCHEMATIC = assertScenarioPackage({
  schema: 'worldline-scenario-package-v1',
  id: 'sovereign-schematic',
  title: 'Sovereign schematic',
  grain: 'sovereign',
  clock: 'century',
  epistemicCeiling: 'SPECULATIVE',
  world: speculativeWorld({
    id: 'sovereign-schematic',
    name: 'Sovereign schematic',
    kind: 'CIVILIZATION',
    description: 'A century-scale conjecture with no admitted intervention.',
  }),
  simulationYear: 2100,
  rootBranchId: 'sovereign-root',
  variables: [
    { id: 'fiscalCapacity', label: 'Fiscal capacity', unit: 'index', min: 0, max: 100, genesis: 40 },
    { id: 'treatyLoad', label: 'Treaty load', unit: 'index', min: 0, max: 100, genesis: 20 },
  ],
  mechanisms: [{
    id: 'unreviewed-draft',
    label: 'Unreviewed draft',
    assumptions: ['Agent draft. It stays a candidate until a human receipt matches its hash.'],
    identifiability: 'NOT_IDENTIFIED',
    evidenceRefs: [],
    targetBranchId: 'sovereign-root',
    ...sovereignDraft,
  }],
  abstractions: [],
  evidenceRefs: [],
  renderer: 'planetary',
});

export const GLOBAL_SCHEMATIC = assertScenarioPackage({
  schema: 'worldline-scenario-package-v1',
  id: 'global-schematic',
  title: 'Global schematic',
  grain: 'planet',
  clock: 'century',
  epistemicCeiling: 'SPECULATIVE',
  world: speculativeWorld({
    id: 'earth-global',
    name: 'Earth global conjecture',
    kind: 'EARTH',
    description: 'A planetary conjecture. No mechanism has been admitted.',
  }),
  simulationYear: 2100,
  rootBranchId: 'earth-global-root',
  variables: [
    { id: 'meanSurfaceIndex', label: 'Mean surface index', unit: 'index', min: 0, max: 100, genesis: 15 },
  ],
  mechanisms: [],
  abstractions: [],
  evidenceRefs: [],
  renderer: 'planetary',
});

export const COSMIC_CONJECTURE = assertScenarioPackage({
  schema: 'worldline-scenario-package-v1',
  id: 'cosmic-conjecture',
  title: 'Cosmic conjecture',
  grain: 'cosmos',
  clock: 'epoch',
  epistemicCeiling: 'SPECULATIVE',
  world: speculativeWorld({
    id: 'exoworld-a',
    name: 'Exoworld A',
    kind: 'EXOWORLD',
    description: 'An epoch-scale conjecture attached to the existing exoworld record.',
  }),
  simulationYear: 10000,
  rootBranchId: 'cosmos-root',
  variables: [
    { id: 'habitabilityIndex', label: 'Habitability index', unit: 'index', min: 0, max: 10, genesis: 2 },
  ],
  mechanisms: [],
  abstractions: [],
  evidenceRefs: [],
  renderer: 'planetary',
});

export const SCENARIO_PACKAGES: readonly ScenarioPackage[] = [
  NEW_BEDFORD_WATERFRONT,
  NEW_BEDFORD_COMMUNITIES,
  SOVEREIGN_SCHEMATIC,
  GLOBAL_SCHEMATIC,
  COSMIC_CONJECTURE,
];

export function getScenarioPackage(id: string): ScenarioPackage {
  const found = SCENARIO_PACKAGES.find((item) => item.id === id);
  if (!found) throw new Error(`Unknown scenario package ${id}`);
  return found;
}

export function scenarioMetricLabel(metricId: string): string {
  for (const pkg of SCENARIO_PACKAGES) {
    const variable = pkg.variables.find((item) => item.id === metricId);
    if (variable) return variable.label;
  }
  return metricId;
}

export function scenarioClaimForBranch(branchId: string): 'causal claim' | 'exploratory projection' | null {
  for (const pkg of SCENARIO_PACKAGES) {
    const mechanism = pkg.mechanisms.find((item) => item.targetBranchId === branchId);
    if (mechanism) return claimLanguage(mechanism.identifiability);
    if (pkg.rootBranchId === branchId) {
      const authored = pkg.mechanisms[0]?.identifiability ?? 'NOT_IDENTIFIED';
      return claimLanguage(authored);
    }
  }
  return null;
}
