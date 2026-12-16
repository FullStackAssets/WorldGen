import { hashCanonical } from './hash';
import type { TransitionReceiptCore, TransitionReceiptEnvelope } from './types';

export function sealTransitionReceipt(
  core: TransitionReceiptCore,
  input: { recordedAt: string; notes: string[]; acceptedRevisionId: string | null },
): TransitionReceiptEnvelope {
  return {
    schema: 'worldline-transition-receipt-v1',
    core,
    coreHash: hashCanonical(core),
    recordedAt: input.recordedAt,
    notes: [...input.notes],
    acceptedRevisionId: input.acceptedRevisionId,
  };
}

export function verifyTransitionReceipt(receipt: TransitionReceiptEnvelope): boolean {
  return hashCanonical(receipt.core) === receipt.coreHash && receipt.schema === 'worldline-transition-receipt-v1';
}
