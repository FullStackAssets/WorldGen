import type { FounderLedger } from '../kernel/fileLedger';
import { getScenarioPackage } from './packages';
import { admitScenarioMechanism, ensureGenesis, openLedger, replayLedger } from './run';

export function executeFounderCommand(argv: string[], ledger: FounderLedger = openLedger()): { ledger: FounderLedger; text: string } {
  const [command, packageId, mechanismId] = argv;
  switch (command) {
    case 'genesis': {
      const pkg = getScenarioPackage(packageId ?? '');
      const created = ensureGenesis(ledger, pkg);
      return { ledger, text: `genesis ${pkg.id} ${created.revision.revisionId} ${created.revision.stateHash}` };
    }
    case 'propose': {
      const pkg = getScenarioPackage(packageId ?? '');
      const item = pkg.mechanisms.find((mechanism) => mechanism.id === mechanismId);
      if (!item) throw new Error(`Package ${pkg.id} has no mechanism ${mechanismId ?? ''}`);
      if (!item.receipt || item.mechanism.promotionStatus !== 'APPROVED_EXECUTABLE') {
        return { ledger, text: `candidate ${item.mechanism.mechanismId} ${item.mechanism.mechanismHash}` };
      }
      return { ledger, text: `ready ${item.mechanism.mechanismId} ${item.receipt.receiptId} ${item.receipt.actor}` };
    }
    case 'fork': {
      const pkg = getScenarioPackage(packageId ?? '');
      const item = pkg.mechanisms.find((mechanism) => mechanism.id === mechanismId);
      if (!item) throw new Error(`Package ${pkg.id} has no mechanism ${mechanismId ?? ''}`);
      const fork = admitScenarioMechanism(ledger, pkg, item);
      return { ledger, text: `fork ${fork.branchId} ${fork.revision.revisionId} ${fork.revision.stateHash} ${fork.claim}` };
    }
    case 'replay': {
      const checks = replayLedger(ledger);
      const lines = checks.map((check) => `${check.passed ? 'pass' : 'fail'} ${check.id} ${check.detail}`);
      return { ledger, text: lines.join('\n') };
    }
    case 'export':
      return { ledger, text: ledger.exportSnapshot() };
    default:
      throw new Error('Commands: genesis, propose, fork, replay, export');
  }
}
