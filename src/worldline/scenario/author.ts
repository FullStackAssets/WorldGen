import { promoteWithHumanReceipt, type HumanReceipt } from '../kernel/humanReceipt';
import { computeMechanismHash } from '../kernel/transitionIr';
import type { TransitionIrOperation, TransitionMechanismArtifact } from '../kernel/types';
import type { EpistemicClass } from '../types';

export function authorMechanism(input: {
  mechanismId: string;
  sourceType: 'HUMAN_AUTHORED' | 'AGENT_GENERATED';
  epistemicCeiling: EpistemicClass;
  readSet: string[];
  writeSet: string[];
  operations: TransitionIrOperation[];
  receiptId?: string;
  actor?: string;
}): { mechanism: TransitionMechanismArtifact; receipt: HumanReceipt | null } {
  const partial: Omit<TransitionMechanismArtifact, 'mechanismHash'> = {
    schema: 'worldline-transition-mechanism-v1',
    mechanismId: input.mechanismId,
    producerId: `producer:${input.mechanismId}`,
    sourceType: input.sourceType,
    executorKind: 'TRANSITION_IR_V1',
    stateSchema: 'worldline-canonical-state-v1',
    inputSchema: 'scenario-assumptions-v1',
    readSet: input.readSet,
    writeSet: input.writeSet,
    epistemicCeiling: input.epistemicCeiling,
    deterministicSeedPolicy: 'FORBIDDEN',
    invariantSuiteIds: ['core'],
    riskClass: 'LOW',
    executionPolicy: 'AUTO_LOW_RISK',
    promotionStatus: 'CANDIDATE',
    approvalReceiptId: null,
    ir: { version: '1', operations: input.operations },
  };
  const mechanismHash = computeMechanismHash(partial);
  const candidate: TransitionMechanismArtifact = { ...partial, mechanismHash };
  if (!input.receiptId) return { mechanism: candidate, receipt: null };
  const receipt: HumanReceipt = {
    schema: 'worldline-human-receipt-v1',
    receiptId: input.receiptId,
    actorType: 'human',
    actor: input.actor ?? 'Nicholas Albertson',
    mechanismId: input.mechanismId,
    mechanismHash,
    approved: true,
  };
  return { mechanism: promoteWithHumanReceipt(candidate, receipt), receipt };
}
