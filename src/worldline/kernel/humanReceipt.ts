import type { Sha256Digest, TransitionMechanismArtifact } from './types';

export interface HumanReceipt {
  schema: 'worldline-human-receipt-v1';
  receiptId: string;
  actorType: 'human';
  actor: string;
  mechanismId: string;
  mechanismHash: Sha256Digest;
  approved: true;
}

export function verifyHumanReceipt(
  receipt: HumanReceipt,
  claim: { mechanismId: string; mechanismHash: Sha256Digest; approvalReceiptId?: string | null },
): boolean {
  if (receipt.schema !== 'worldline-human-receipt-v1') return false;
  if (receipt.actorType !== 'human' || receipt.approved !== true) return false;
  if (!receipt.actor.trim() || !receipt.receiptId.trim()) return false;
  if (receipt.mechanismId !== claim.mechanismId) return false;
  if (receipt.mechanismHash !== claim.mechanismHash) return false;
  if (claim.approvalReceiptId && claim.approvalReceiptId !== receipt.receiptId) return false;
  return true;
}

/** An agent-authored mechanism stays a candidate until a human receipt matches its hash. */
export function promoteWithHumanReceipt(
  mechanism: TransitionMechanismArtifact,
  receipt: HumanReceipt,
): TransitionMechanismArtifact {
  if (!verifyHumanReceipt(receipt, mechanism)) {
    throw new Error(`Human receipt ${receipt.receiptId} does not authorize ${mechanism.mechanismId}.`);
  }
  return {
    ...mechanism,
    promotionStatus: 'APPROVED_EXECUTABLE',
    approvalReceiptId: receipt.receiptId,
  };
}
