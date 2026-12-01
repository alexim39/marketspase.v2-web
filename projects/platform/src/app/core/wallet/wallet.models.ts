import { ApiEnvelope } from '../auth/auth.models';

/** Normalized wallet transaction (legacy rows vary by writer). */
export interface WalletTransaction {
  id: string;
  amount: number;
  reference: string;
  status: string;
  method: string;
  type: string;
  at: string | null;
  /** Wallet-to-wallet transfer metadata (absent on legacy rows). */
  transferId?: string | null;
  direction?: 'in' | 'out' | null;
  counterpartyName?: string | null;
  counterpartyUsername?: string | null;
  note?: string | null;
}

export interface WalletHistoryEnvelope extends ApiEnvelope<WalletTransaction[]> {
  data: WalletTransaction[];
  meta?: {
    count?: number;
    total?: number;
    limit?: number;
    skip?: number;
    hasMore?: boolean;
    next_action?: string | null;
  };
}
