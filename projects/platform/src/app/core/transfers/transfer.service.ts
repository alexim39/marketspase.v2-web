import { inject, Injectable } from '@angular/core';
import { HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ApiClient } from '../http/api-client.service';
import {
  TransferContextEnvelope,
  TransferRecipientEnvelope,
  WalletTransferEnvelope,
} from './transfer.models';

export interface CreateTransferInput {
  recipient: string;
  amountNgn: number;
  note: string;
  password: string;
  idempotencyKey: string;
}

/** Wallet-to-wallet transfers. */
@Injectable({ providedIn: 'root' })
export class TransferService {
  private readonly api = inject(ApiClient);

  context(): Observable<TransferContextEnvelope> {
    return this.api.get<TransferContextEnvelope>('v1/wallet/transfer/context');
  }

  lookup(query: string): Observable<TransferRecipientEnvelope> {
    return this.api.get<TransferRecipientEnvelope>(
      `v1/wallet/transfer/recipients?q=${encodeURIComponent(query.trim())}`,
    );
  }

  create(input: CreateTransferInput): Observable<WalletTransferEnvelope> {
    const headers = new HttpHeaders({ 'Idempotency-Key': input.idempotencyKey });
    return this.api.post<WalletTransferEnvelope>(
      'v1/wallet/transfers',
      {
        recipient: input.recipient,
        amountNgn: input.amountNgn,
        note: input.note,
        password: input.password,
      },
      headers,
    );
  }

  get(reference: string): Observable<WalletTransferEnvelope> {
    return this.api.get<WalletTransferEnvelope>(
      `v1/wallet/transfers/${encodeURIComponent(reference)}`,
    );
  }
}
