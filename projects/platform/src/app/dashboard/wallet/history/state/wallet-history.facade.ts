import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AuthService } from '../../../../core/auth/auth.service';
import { ApiError } from '../../../../core/http/api-error';
import { formatMoney, formatSignedMoney, isWalletCredit } from '../../../../core/format/money';
import { WalletTransaction } from '../../../../core/wallet/wallet.models';
import { WalletService } from '../../../../core/wallet/wallet.service';

export type HistoryQuickFilter = 'all' | 'credit' | 'debit' | 'pending';

export interface HistoryGroup {
  key: string;
  label: string;
  count: number;
  net: number;
  rows: WalletTransaction[];
}

export interface HistorySummary {
  inTotal: number;
  outTotal: number;
  net: number;
  creditCount: number;
  debitCount: number;
  pendingCount: number;
  failedCount: number;
  count: number;
}

const DAY_LABEL = new Intl.DateTimeFormat('en-NG', { day: 'numeric', month: 'short' });
const DAY_YEAR_LABEL = new Intl.DateTimeFormat('en-NG', { day: 'numeric', month: 'short', year: 'numeric' });
const WEEKDAY_LABEL = new Intl.DateTimeFormat('en-NG', { weekday: 'long' });
const TIME_LABEL = new Intl.DateTimeFormat('en-NG', { hour: 'numeric', minute: '2-digit' });
const FULL_LABEL = new Intl.DateTimeFormat('en-NG', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

const PENDING_STATUS = /pend|process|await|review/i;
const FAILED_STATUS = /fail|reject|cancel|void|revers|declin/i;

const humanize = (value: string): string => String(value ?? '')
  .replace(/[_-]+/g, ' ')
  .replace(/([a-z])([A-Z])/g, '$1 $2')
  .replace(/\s+/g, ' ')
  .trim()
  .replace(/\b\w/g, (letter) => letter.toUpperCase());

const dayKey = (date: Date): string => (
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
);

const parseDate = (value: string | null): Date | null => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const relativeDay = (date: Date, now = new Date()): string => {
  const current = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const days = Math.round((current - target) / 86_400_000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days > 1 && days < 7) return WEEKDAY_LABEL.format(date);
  return date.getFullYear() === now.getFullYear() ? DAY_LABEL.format(date) : DAY_YEAR_LABEL.format(date);
};

/** Shared wallet-history filters, pagination, grouping and loading state. */
@Injectable()
export class WalletHistoryFacade {
  private readonly wallet = inject(WalletService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  readonly loading = signal(true);
  readonly loadingMore = signal(false);
  readonly hasMore = signal(false);
  readonly error = signal<string | null>(null);
  readonly rows = signal<WalletTransaction[]>([]);
  readonly query = signal('');
  readonly typeFilter = signal('');
  readonly statusFilter = signal('');
  readonly quickFilter = signal<HistoryQuickFilter>('all');
  readonly pageIndex = signal(0);
  readonly pageSize = signal(25);
  readonly visibleLimit = signal(25);
  readonly selected = signal<WalletTransaction | null>(null);
  readonly copiedReference = signal<string | null>(null);
  private nextSkip = 0;
  private started = false;
  private copyTimer: ReturnType<typeof setTimeout> | null = null;
  private exportTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => {
      if (this.copyTimer) clearTimeout(this.copyTimer);
      if (this.exportTimer) clearTimeout(this.exportTimer);
    });
  }

  readonly currentBalance = computed(() => {
    const user = this.auth.currentUser() as Record<string, unknown> | null;
    const value = Number(user?.['balance'] ?? 0);
    return Number.isFinite(value) ? value : 0;
  });

  readonly types = computed(() => [...new Set(this.rows().map((row) => row.type).filter(Boolean))].sort());
  readonly statuses = computed(() => [...new Set(this.rows().map((row) => row.status).filter(Boolean))].sort());

  readonly counts = computed(() => {
    let credit = 0;
    let debit = 0;
    let pending = 0;
    let failed = 0;
    for (const row of this.rows()) {
      if (isWalletCredit(row)) credit += 1;
      else debit += 1;
      if (PENDING_STATUS.test(row.status)) pending += 1;
      if (FAILED_STATUS.test(row.status)) failed += 1;
    }
    return { all: this.rows().length, credit, debit, pending, failed };
  });

  readonly filtered = computed(() => {
    const query = this.query().trim().toLowerCase();
    const quick = this.quickFilter();
    return this.rows().filter((row) => {
      const credit = isWalletCredit(row);
      if (this.typeFilter() && row.type !== this.typeFilter()) return false;
      if (this.statusFilter() && row.status !== this.statusFilter()) return false;
      if (quick === 'credit' && !credit) return false;
      if (quick === 'debit' && credit) return false;
      if (quick === 'pending' && !PENDING_STATUS.test(row.status)) return false;
      if (query && ![
        row.reference,
        row.type,
        row.method,
        row.counterpartyName,
        row.counterpartyUsername,
        row.note,
        String(row.amount),
      ]
        .join(' ')
        .toLowerCase()
        .includes(query)) return false;
      return true;
    });
  });

  readonly summary = computed<HistorySummary>(() => {
    let inTotal = 0;
    let outTotal = 0;
    let pendingCount = 0;
    let failedCount = 0;
    let creditCount = 0;
    let debitCount = 0;
    for (const row of this.filtered()) {
      const amount = Math.abs(Number(row.amount) || 0);
      const failed = FAILED_STATUS.test(row.status);
      if (PENDING_STATUS.test(row.status)) pendingCount += 1;
      if (failed) {
        failedCount += 1;
        continue;
      }
      if (isWalletCredit(row)) {
        inTotal += amount;
        creditCount += 1;
      } else {
        outTotal += amount;
        debitCount += 1;
      }
    }
    return {
      inTotal,
      outTotal,
      net: inTotal - outTotal,
      creditCount,
      debitCount,
      pendingCount,
      failedCount,
      count: this.filtered().length,
    };
  });

  readonly paged = computed(() => {
    const start = this.pageIndex() * this.pageSize();
    return this.filtered().slice(start, start + this.pageSize());
  });

  readonly pageCount = computed(() => Math.max(1, Math.ceil(this.filtered().length / this.pageSize())));

  readonly visibleRows = computed(() => this.filtered().slice(0, this.visibleLimit()));

  readonly hasVisibleMore = computed(() => this.visibleLimit() < this.filtered().length);

  readonly visibleGroups = computed<HistoryGroup[]>(() => this.groupRows(this.visibleRows()));

  readonly activeFilterCount = computed(() => {
    let count = 0;
    if (this.query().trim()) count += 1;
    if (this.typeFilter()) count += 1;
    if (this.statusFilter()) count += 1;
    if (this.quickFilter() !== 'all') count += 1;
    return count;
  });

  readonly selectedIsCredit = computed(() => {
    const row = this.selected();
    return row ? isWalletCredit(row) : false;
  });

  ensureLoaded(): void {
    if (this.started) return;
    this.started = true;
    this.reload();
  }

  hasFilters(): boolean {
    return this.activeFilterCount() > 0;
  }

  isCreditRow(row: WalletTransaction): boolean {
    return isWalletCredit(row);
  }

  isPendingRow(row: WalletTransaction): boolean {
    return PENDING_STATUS.test(row.status);
  }

  isFailedRow(row: WalletTransaction): boolean {
    return FAILED_STATUS.test(row.status);
  }

  amountText(row: WalletTransaction): string {
    return formatSignedMoney(row.amount, isWalletCredit(row));
  }

  statusTone(status: string): string {
    const value = String(status ?? '').toLowerCase();
    if (/complet|success|paid|approved|released|credit/.test(value)) return 'dp-status--ok';
    if (/pend|process|await|review/.test(value)) return 'dp-status--warn';
    if (/fail|reject|cancel|void|revers|declin/.test(value)) return 'dp-status--bad';
    return 'dp-status--info';
  }

  money(value: number | null | undefined, decimals = 0): string {
    return formatMoney(value, decimals);
  }

  signedMoney(value: number | null | undefined, decimals = 0): string {
    const amount = Number(value) || 0;
    if (amount === 0) return formatMoney(0, decimals);
    return `${amount > 0 ? '+' : '−'}${formatMoney(Math.abs(amount), decimals)}`;
  }

  typeLabel(type: string): string {
    const value = String(type ?? '').trim();
    return !value || value === '—' ? 'Other' : humanize(value);
  }

  statusLabel(status: string): string {
    const value = String(status ?? '').trim();
    return !value || value.toLowerCase() === 'unknown' ? 'Unknown' : humanize(value);
  }

  methodLabel(row: WalletTransaction): string {
    const raw = String(row.method ?? '').trim();
    const key = raw.toLowerCase().replace(/\s+/g, '');
    if (!raw || raw === '—') return 'Wallet';
    if (key.includes('paystack')) return 'Paystack';
    if (key === 'opay') return 'OPay';
    if (key.includes('bank')) return 'Bank transfer';
    if (key.includes('ussd')) return 'USSD';
    if (key.includes('card')) return 'Card';
    if (key.includes('manual')) return 'Manual transfer';
    if (key.includes('wallet')) return 'Wallet';
    return humanize(raw);
  }

  rowTitle(row: WalletTransaction): string {
    if (row.transferId || /wallet transfer/i.test(row.method ?? '')) {
      const who = row.counterpartyName
        || (row.counterpartyUsername ? `@${row.counterpartyUsername}` : 'a member');
      if (/reversal/i.test(row.method ?? '')) return `Transfer reversal · ${who}`;
      return row.direction === 'in' ? `Received from ${who}` : `Sent to ${who}`;
    }
    const type = String(row.type ?? '').trim();
    if (!type || type === '—' || type.toLowerCase() === 'unknown') {
      return isWalletCredit(row) ? 'Wallet credit' : 'Wallet debit';
    }
    return humanize(type);
  }

  rowIcon(row: WalletTransaction): string {
    const text = `${row.type ?? ''} ${row.method ?? ''}`.toLowerCase();
    if (/refund|reversal|revers/.test(text)) return 'replay';
    if (/deposit|fund|top.?up/.test(text)) return 'add_card';
    if (/withdraw|payout|cash.?out/.test(text)) return 'account_balance';
    if (/purchase|order|store|sale/.test(text)) return 'shopping_bag';
    if (/commission|release|earning|bonus/.test(text)) return 'payments';
    if (/transfer/.test(text)) return 'swap_horiz';
    return isWalletCredit(row) ? 'south_west' : 'north_east';
  }

  timeLabel(row: WalletTransaction): string {
    const date = parseDate(row.at);
    return date ? TIME_LABEL.format(date) : 'No time';
  }

  dateLabel(row: WalletTransaction): string {
    const date = parseDate(row.at);
    return date ? relativeDay(date) : 'Undated';
  }

  fullDate(row: WalletTransaction): string {
    const date = parseDate(row.at);
    return date ? FULL_LABEL.format(date) : 'Date unavailable';
  }

  dayTotalText(group: HistoryGroup): string {
    return this.signedMoney(group.net, 0);
  }

  rangeLabel(): string {
    const total = this.filtered().length;
    if (total === 0) return '0 of 0';
    const start = this.pageIndex() * this.pageSize() + 1;
    const end = Math.min(start + this.pageSize() - 1, total);
    return `${start}–${end} of ${total}`;
  }

  visibleRangeLabel(): string {
    const total = this.filtered().length;
    if (total === 0) return '0 of 0';
    return `${Math.min(this.visibleLimit(), total)} of ${total}`;
  }

  moreLabel(): string {
    if (this.hasVisibleMore()) return 'Load more';
    return this.hasMore() ? 'Load older' : '';
  }

  setQuery(value: string): void {
    this.query.set(String(value ?? ''));
    this.resetView();
  }

  setType(value: string): void {
    this.typeFilter.set(String(value ?? ''));
    this.resetView();
  }

  setStatus(value: string): void {
    this.statusFilter.set(String(value ?? ''));
    this.resetView();
  }

  setQuickFilter(value: HistoryQuickFilter): void {
    this.quickFilter.set(value);
    this.resetView();
  }

  clearFilters(): void {
    this.query.set('');
    this.typeFilter.set('');
    this.statusFilter.set('');
    this.quickFilter.set('all');
    this.resetView();
  }

  setPage(pageIndex: number, pageSize = this.pageSize()): void {
    this.pageSize.set(Math.max(1, Number(pageSize) || 25));
    this.pageIndex.set(Math.max(0, Math.min(Number(pageIndex) || 0, this.pageCount() - 1)));
    this.clearSelection();
  }

  nextPage(): void {
    this.setPage(this.pageIndex() + 1);
  }

  previousPage(): void {
    this.setPage(this.pageIndex() - 1);
  }

  showMore(): void {
    if (this.hasVisibleMore()) {
      this.visibleLimit.update((value) => value + 25);
      return;
    }
    if (this.hasMore() && !this.loadingMore()) {
      this.visibleLimit.update((value) => value + 25);
      this.loadMore();
    }
  }

  select(row: WalletTransaction): void {
    this.selected.set(row);
  }

  clearSelection(): void {
    this.selected.set(null);
  }

  copyReference(row: WalletTransaction): void {
    const reference = String(row.reference ?? '').trim();
    if (!reference || typeof navigator === 'undefined' || !navigator.clipboard) return;
    void navigator.clipboard.writeText(reference).then(() => {
      this.copiedReference.set(reference);
      if (this.copyTimer) clearTimeout(this.copyTimer);
      this.copyTimer = setTimeout(() => this.copiedReference.set(null), 1800);
    }).catch(() => undefined);
  }

  exportCsv(): void {
    const rows = this.filtered();
    if (!rows.length || typeof document === 'undefined') return;
    const escape = (value: string): string => `"${value.replace(/"/g, '""')}"`;
    const header = ['Date', 'Type', 'Method', 'Direction', 'Amount (NGN)', 'Status', 'Reference'];
    const body = rows.map((row) => [
      this.fullDate(row),
      this.rowTitle(row),
      this.methodLabel(row),
      this.isCreditRow(row) ? 'Credit' : 'Debit',
      (this.isCreditRow(row) ? 1 : -1) * Math.abs(Number(row.amount) || 0),
      this.statusLabel(row.status),
      row.reference || '',
    ].map((value) => escape(String(value))).join(','));
    const csv = [header.map(escape).join(','), ...body].join('\r\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `marketspase-wallet-${new Date().toISOString().slice(0, 10)}.csv`;
    anchor.click();
    if (this.exportTimer) clearTimeout(this.exportTimer);
    this.exportTimer = setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  reload(): void {
    this.loading.set(true);
    this.error.set(null);
    this.nextSkip = 0;
    this.visibleLimit.set(25);
    this.clearSelection();
    this.wallet
      .historyPage({ limit: 100, skip: 0 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.rows.set([...res.data].sort((a, b) =>
            new Date(b.at ?? 0).getTime() - new Date(a.at ?? 0).getTime()));
          this.nextSkip = res.data.length;
          this.hasMore.set(res.meta?.hasMore === true);
          this.pageIndex.set(0);
          this.loading.set(false);
        },
        error: (err: ApiError) => {
          this.error.set(err.message);
          this.loading.set(false);
        },
      });
  }

  loadMore(): void {
    if (this.loadingMore() || !this.hasMore()) return;
    this.loadingMore.set(true);
    this.wallet.historyPage({ limit: 100, skip: this.nextSkip })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          const seen = new Set(this.rows().map((row) => row.id));
          this.rows.update((current) => [
            ...current,
            ...res.data.filter((row) => !seen.has(row.id)),
          ]);
          this.nextSkip += res.data.length;
          this.hasMore.set(res.meta?.hasMore === true);
          this.loadingMore.set(false);
        },
        error: () => this.loadingMore.set(false),
      });
  }

  private resetView(): void {
    this.pageIndex.set(0);
    this.visibleLimit.set(25);
    this.clearSelection();
  }

  private groupRows(rows: WalletTransaction[]): HistoryGroup[] {
    const groups = new Map<string, HistoryGroup>();
    for (const row of rows) {
      const date = parseDate(row.at);
      const key = date ? dayKey(date) : 'undated';
      const label = date ? relativeDay(date) : 'Undated';
      let group = groups.get(key);
      if (!group) {
        group = { key, label, count: 0, net: 0, rows: [] };
        groups.set(key, group);
      }
      group.rows.push(row);
      group.count += 1;
      if (!FAILED_STATUS.test(row.status)) {
        group.net += (isWalletCredit(row) ? 1 : -1) * Math.abs(Number(row.amount) || 0);
      }
    }
    return [...groups.values()];
  }
}
