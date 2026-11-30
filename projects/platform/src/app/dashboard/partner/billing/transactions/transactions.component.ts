import {
  ChangeDetectionStrategy,
  Component,
  Input,
  OnChanges,
  OnInit,
  SimpleChanges,
  computed,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { MatTableModule } from '@angular/material/table';
import { TransactionInterface } from '../paystack.service';

interface TransactionRow {
  reference?: string;
  date?: string | Date;
  amount?: number;
  bonusAmount?: number;
  paymentMethod?: string;
  transactionType?: string;
  status?: string;
  paymentStatus?: boolean;
}

type TransactionFilter = 'all' | 'in' | 'out' | 'pending';

/**
 * Wallet ledger for the billing workspace.
 *
 * One search + filter + page state drives a desktop table and a touch-first
 * mobile list. Receipts and the CSV export use the same filtered rows.
 */
@Component({
  selector: 'async-transactions',
  styleUrls: ['transactions.component.scss'],
  templateUrl: 'transactions.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    MatIconModule,
    MatTableModule,
  ],
})
export class TransactionsComponent implements OnInit, OnChanges {
  @Input() transactions!: TransactionInterface;

  protected readonly displayedColumns = [
    'transactionId',
    'dateOfPayment',
    'amount',
    'paymentStatus',
    'action',
  ];
  protected readonly pageSize = 10;

  protected readonly rows = signal<TransactionRow[]>([]);
  protected readonly query = signal('');
  protected readonly typeFilter = signal<TransactionFilter>('all');
  protected readonly page = signal(0);

  protected readonly inCount = computed(() => this.rows().filter((row) => this.isCredit(row)).length);
  protected readonly outCount = computed(() => this.rows().filter((row) => this.isDebit(row)).length);
  protected readonly pendingCount = computed(() => this.rows().filter((row) => this.isPending(row)).length);

  protected readonly filtered = computed(() => {
    const needle = this.query().trim().toLowerCase();
    const mode = this.typeFilter();
    return this.rows().filter((row) => {
      if (mode === 'in' && !this.isCredit(row)) return false;
      if (mode === 'out' && !this.isDebit(row)) return false;
      if (mode === 'pending' && !this.isPending(row)) return false;
      if (!needle) return true;
      return [
        row.reference,
        row.paymentMethod,
        row.transactionType,
        row.status,
        String(row.amount ?? ''),
        row.date ? new Date(row.date).toISOString() : '',
      ].some((value) => String(value ?? '').toLowerCase().includes(needle));
    });
  });

  protected readonly pageCount = computed(() => (
    Math.max(1, Math.ceil(this.filtered().length / this.pageSize))
  ));

  protected readonly currentPage = computed(() => Math.min(this.page(), this.pageCount() - 1));

  protected readonly paged = computed(() => {
    const page = this.currentPage();
    const start = page * this.pageSize;
    return this.filtered().slice(start, start + this.pageSize);
  });

  protected readonly rangeStart = computed(() => (
    this.filtered().length === 0 ? 0 : this.currentPage() * this.pageSize + 1
  ));

  protected readonly rangeEnd = computed(() => (
    Math.min((this.currentPage() + 1) * this.pageSize, this.filtered().length)
  ));

  ngOnInit(): void {
    this.loadRows();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['transactions']) this.loadRows();
  }

  private loadRows(): void {
    const data = (this.transactions?.data ?? []) as TransactionRow[];
    this.rows.set(
      data
        .slice()
        .sort((a, b) => new Date(b.date ?? 0).getTime() - new Date(a.date ?? 0).getTime()),
    );
    this.resetPage();
  }

  protected onFilter(value: string): void {
    this.query.set(value);
    this.resetPage();
  }

  protected clearSearch(): void {
    this.onFilter('');
  }

  protected setTypeFilter(filter: TransactionFilter): void {
    this.typeFilter.set(filter);
    this.resetPage();
  }

  protected prevPage(): void {
    this.page.set(Math.max(0, this.currentPage() - 1));
  }

  protected nextPage(): void {
    this.page.set(Math.min(this.pageCount() - 1, this.currentPage() + 1));
  }

  protected isCredit(row: TransactionRow): boolean {
    return String(row.transactionType ?? '').toLowerCase() === 'credit';
  }

  protected isDebit(row: TransactionRow): boolean {
    return String(row.transactionType ?? '').toLowerCase() === 'debit';
  }

  protected isPending(row: TransactionRow): boolean {
    return ['pending', 'processing', 'queued', 'scheduled'].includes(this.statusLabel(row).toLowerCase());
  }

  protected iconFor(row: TransactionRow): string {
    if (this.isCredit(row)) return 'south_west';
    if (this.isDebit(row)) return 'north_east';
    return 'swap_horiz';
  }

  protected titleFor(row: TransactionRow): string {
    const method = String(row.paymentMethod ?? '').trim();
    return method || String(row.transactionType ?? '').trim() || 'Wallet transaction';
  }

  protected statusLabel(row: TransactionRow): string {
    const status = String(row.status ?? '').trim();
    if (status) return status;
    return row.paymentStatus ? 'Completed' : 'Pending';
  }

  protected statusClass(row: TransactionRow): string {
    const status = this.statusLabel(row).toLowerCase();
    if (['completed', 'success', 'successful', 'paid', 'released'].includes(status)) return 'is-success';
    if (['pending', 'processing', 'queued', 'scheduled'].includes(status)) return 'is-pending';
    if (['rejected', 'failed', 'reversed', 'cancelled', 'voided'].includes(status)) return 'is-error';
    return 'is-neutral';
  }

  protected amountPrefix(row: TransactionRow): string {
    if (this.isCredit(row)) return '+';
    if (this.isDebit(row)) return '−';
    return '';
  }

  protected amountValue(row: TransactionRow): number {
    const value = Number(row.amount ?? 0);
    return Number.isFinite(value) ? Math.abs(value) : 0;
  }

  protected download(row: TransactionRow): void {
    const lines = [
      ['MarketSpase transaction receipt'],
      ['Reference', row.reference ?? ''],
      ['Date', row.date ? new Date(row.date).toISOString() : ''],
      ['Type', row.transactionType ?? ''],
      ['Method', row.paymentMethod ?? ''],
      ['Amount', Number(row.amount ?? 0).toFixed(2)],
      ['Status', this.statusLabel(row)],
    ];
    this.saveCsv(lines, `marketspase-${row.reference ?? 'transaction'}.csv`);
  }

  protected exportCsv(): void {
    if (this.filtered().length === 0) return;
    const header = ['Reference', 'Date', 'Type', 'Method', 'Amount', 'Status'];
    const rows = this.filtered().map((row) => [
      row.reference ?? '',
      row.date ? new Date(row.date).toISOString() : '',
      row.transactionType ?? '',
      row.paymentMethod ?? '',
      Number(row.amount ?? 0).toFixed(2),
      this.statusLabel(row),
    ]);
    this.saveCsv([header, ...rows], 'marketspase-wallet-activity.csv');
  }

  private saveCsv(rows: string[][], filename: string): void {
    if (typeof document === 'undefined') return;
    const cell = (value: string): string => `"${String(value).replace(/"/g, '""')}"`;
    const csv = rows.map((row) => row.map(cell).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  }

  private resetPage(): void {
    this.page.set(0);
  }
}
