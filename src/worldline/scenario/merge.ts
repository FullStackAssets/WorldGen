import type { WorldlineState } from '../types';
import type { ScenarioRun } from './run';

export function mergeAdmittedScenario(state: WorldlineState, run: ScenarioRun): WorldlineState {
  const worlds = state.worlds.some((world) => world.id === run.state.worlds[0]?.id)
    ? state.worlds
    : [...state.worlds, ...run.state.worlds];
  const activeWorld = worlds.find((world) => world.id === run.state.worlds[0]?.id) ?? state.activeWorld;
  return {
    ...state,
    worlds,
    activeWorld,
    branches: { ...state.branches, ...run.branches },
    activeBranchId: run.focusBranchId,
    selectedYear: run.state.branches[run.focusBranchId]?.forkYear ?? state.selectedYear,
  };
}
