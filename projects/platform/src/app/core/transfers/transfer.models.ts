import { ApiEnvelope } from '../auth/auth.models';

export interface TransferContext {
  currency: string;
  balanceNgn: number;
  bonusBalanceNgn: number;
  availableNgn: number;
  minNgn: number;
  maxNgn: number;
  dailyLimitNgn: number;
  feeNgn: number;
  canSend: boolean;
  reason: string;
}

export interface TransferRecipient {
  id: string;
  name: string;
  username: string;
  accountState: 'member' | 'partner';
  photo: string | null;
  lastSeenAt: string | null;
  contactHint: string;
  matchType: 'username' | 'email' | 'phone';
  isSelf: boolean;
}

export interface WalletTransferParty {
  id: string;
  name: string;
  username: string;
}

export interface WalletTransfer {
  id: string;
  reference: string;
  status: 'completed' | 'reversed';
  currency: string;
  amountNgn: number;
  feeNgn: number;
  note: string;
  sender: WalletTransferParty;
  recipient: WalletTransferParty;
  senderBalanceAfter: number | null;
  recipientBalanceAfter: number | null;
  createdAt: string | null;
  completedAt: string | null;
  reversedAt: string | null;
}

export interface TransferContextEnvelope extends ApiEnvelope<TransferContext> {
  data: TransferContext;
}

export interface TransferRecipientEnvelope extends ApiEnvelope<{ match: TransferRecipient | null }> {
  data: { match: TransferRecipient | null };
}

export interface WalletTransferEnvelope extends ApiEnvelope<WalletTransfer> {
  data: WalletTransfer;
}
