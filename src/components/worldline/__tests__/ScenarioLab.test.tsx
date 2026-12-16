import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ComparePanel } from '../ComparePanel';
import { DataPanel } from '../DataPanel';
import { ScenarioLab } from '../ScenarioLab';
import { FutureNavigator } from '../FutureNavigator';
import { mergeAdmittedScenario } from '../../../worldline/scenario/merge';
import { NEW_BEDFORD_WATERFRONT } from '../../../worldline/scenario/packages';
import { runScenarioPackage } from '../../../worldline/scenario/run';
import { createFlagshipWorldlineState } from '../../../worldline/state';

describe('Scenario lab', () => {
  it('shows an epistemic class beside every authored number', () => {
    const html = renderToStaticMarkup(createElement(ScenarioLab, { onPlace: () => undefined }));
    expect(html).toContain('SIMULATED');
    expect(html).toContain('SPECULATIVE');
    expect(html).toContain('exploratory projection');
    expect(html).toContain('Open Earth projection');
    expect(html).toContain('No intervention has been admitted');
    expect(html).toContain('Candidate until a human receipt');
    expect(html).not.toContain('Run experiment');
  });

  it('keeps the unattached futures notice while offering scenario packages', () => {
    const state = createFlagshipWorldlineState();
    const html = renderToStaticMarkup(createElement(FutureNavigator, {
      state,
      onCreateBranch: () => undefined,
      onSelectBranch: () => undefined,
      onPlaceScenario: () => undefined,
    }));
    expect(state.activeWorld.id).toBe('new-bedford-001');
    expect(html).toContain('Simulation model not attached');
    expect(html).toContain('Place admitted branches');
    expect(html).not.toContain('Run experiment');
  });

  it('labels placed New Bedford branches as an exploratory projection on compare and data', () => {
    const run = runScenarioPackage(NEW_BEDFORD_WATERFRONT);
    const state = mergeAdmittedScenario(createFlagshipWorldlineState(), run);
    const compare = renderToStaticMarkup(createElement(ComparePanel, { state }));
    const data = renderToStaticMarkup(createElement(DataPanel, { state }));
    expect(compare).toContain('Land-use mix');
    expect(compare).toContain('Public waterfront access');
    expect(compare).toContain('exploratory projection');
    expect(compare).toContain('SIMULATED');
    expect(compare).toContain('not a forecast');
    expect(data).toContain('SIMULATED');
    expect(data).toContain('exploratory projection');
  });
});
