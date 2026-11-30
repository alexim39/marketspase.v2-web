import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, finalize, forkJoin, of } from 'rxjs';
import { CompensationService } from '../../../core/compensation/compensation.service';
import { ProgressionService } from '../../../core/progression/progression.service';
import { StoreService } from '../../../core/store/store.service';
import { Journey } from '../../../core/progression/progression.models';
import { MentorBonus, MyCompensation } from '../../../core/compensation/compensation.models';
import { StoreEarnings } from '../../../core/store/store.models';
import { ApiError, userError } from '../../../core/http/api-error';
import { formatMoney } from '../../../core/format/money';

export type CompensationTab = 'overview' | 'ledger' | 'plan' | 'bonuses';
export type LedgerFilter = 'all' | 'released' | 'pending' | 'other';

export interface IncomeStream {
  key: string;
  label: string;
  caption: string;
  icon: string;
  tone: 'sky' | 'violet' | 'warm' | 'ok';
  released: number;
  pending: number;
  count: number;
  link: string;
}

const TAB_VALUES: CompensationTab[] = ['overview', 'ledger', 'plan', 'bonuses'];
const FILTER_VALUES: LedgerFilter[] = ['released', 'pending', 'other'];
const LEDGER_PAGE_SIZE = 8;

/** Shared compensation state, ledger workspace, simulator and statement export. */
@Injectable()
export class CompensationFacade {
  private readonly service = inject(CompensationService);
  private readonly progression = inject(ProgressionService);
  private readonly store = inject(StoreService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly data = signal<MyCompensation | null>(null);
  readonly journey = signal<Journey | null>(null);
  readonly storeEarnings = signal<StoreEarnings | null>(null);
  readonly simulatedMargin = signal(100000);

  readonly tab = signal<CompensationTab>(this.readTabParam());
  readonly ledgerQuery = signal(String(this.route.snapshot.queryParamMap.get('q') ?? ''));
  readonly ledgerFilter = signal<LedgerFilter>(this.readLedgerFilterParam());
  readonly ledgerPage = signal(0);

  private started = false;
  private searchSyncTimer: ReturnType<typeof setTimeout> | null = null;

  readonly productEntries = computed(() => this.data()?.entries.filter((e) => e.saleType !== 'activation') ?? []);
  readonly activationEntries = computed(() => this.data()?.entries.filter((e) => e.saleType === 'activation') ?? []);

  readonly lifetimeEarned = computed(() => {
    const me = this.data();
    return Number(me?.summary.released ?? 0) + Number(me?.summary.mentorPaid ?? 0) + Number(this.storeEarnings()?.released ?? 0);
  });
  readonly pendingTotal = computed(() => {
    const me = this.data();
    return Number(me?.summary.pending ?? 0) + Number(this.storeEarnings()?.pending ?? 0);
  });

  readonly productReleased = computed(() => this.sumEntries(this.productEntries(), 'Released'));
  readonly productPending = computed(() => this.sumEntries(this.productEntries(), 'Pending'));
  readonly activationReleased = computed(() => this.sumEntries(this.activationEntries(), 'Released'));
  readonly activationPending = computed(() => this.sumEntries(this.activationEntries(), 'Pending'));
  readonly scheduledBonus = computed(() => (this.data()?.mentorBonuses ?? []).filter((b) => b.status === 'scheduled').length);
  readonly scheduledBonusAmount = computed(() =>
    (this.data()?.mentorBonuses ?? [])
      .filter((bonus) => bonus.status === 'scheduled')
      .reduce((sum, bonus) => sum + Number(bonus.amount ?? 0), 0));

  readonly payableRates = computed(() => {
    const me = this.data();
    if (!me) return [];
    return me.plan.rates.filter((rate) => rate.level <= me.partner.depth);
  });
  readonly simulatedCommission = computed(() => {
    const me = this.data();
    const rates = this.payableRates();
    if (!me || rates.length === 0) return 0;
    const margin = Math.max(0, Number(this.simulatedMargin()) || 0);
    const perLevel = margin / rates.length;
    return rates.reduce((sum, rate) => sum + perLevel * rate.rate, 0);
  });

  readonly streams = computed<IncomeStream[]>(() => {
    const me = this.data();
    return [
      {
        key: 'product',
        label: 'Product commissions',
        caption: 'Personal and team product orders',
        icon: 'shopping_bag',
        tone: 'sky',
        released: this.productReleased(),
        pending: this.productPending(),
        count: this.productEntries().length,
        link: '/dashboard/products/my-store',
      },
      {
        key: 'activation',
        label: 'Activation commissions',
        caption: 'Settled activation orders in your team',
        icon: 'verified',
        tone: 'violet',
        released: this.activationReleased(),
        pending: this.activationPending(),
        count: this.activationEntries().length,
        link: '/dashboard/team',
      },
      {
        key: 'mentor',
        label: 'Mentor bonus',
        caption: 'Paid when a supported partner activates',
        icon: 'volunteer_activism',
        tone: 'warm',
        released: Number(me?.summary.mentorPaid ?? 0),
        pending: this.scheduledBonusAmount(),
        count: me?.mentorBonuses.length ?? 0,
        link: '/dashboard/team',
      },
      {
        key: 'store',
        label: 'Store & resale',
        caption: 'Released store orders and retail margin',
        icon: 'storefront',
        tone: 'ok',
        released: Number(this.storeEarnings()?.released ?? 0),
        pending: Number(this.storeEarnings()?.pending ?? 0),
        count: this.storeEarnings()?.paidOrders ?? 0,
        link: '/dashboard/products/my-store',
      },
    ];
  });

  readonly activeStreams = computed(() => this.streams().filter((stream) => stream.released > 0).length);
  readonly availableWallet = computed(() => Number(this.data()?.partner.balance ?? 0));
  readonly currentRank = computed(() => this.data()?.partner.commissionRank ?? 'Partner');
  readonly rankDepth = computed(() => Number(this.data()?.partner.depth ?? 0));
  readonly rankSource = computed(() => this.data()?.partner.commissionRankSource === 'admin' ? 'Manual override' : 'Auto journey');
  readonly rankProgress = computed(() => Number(this.journey()?.percent ?? 0));
  readonly nextRank = computed(() => {
    const me = this.data();
    if (!me) return null;
    const index = me.plan.ranks.findIndex((rank) => rank.rank === me.partner.commissionRank);
    return index >= 0 ? me.plan.ranks[index + 1] ?? null : me.plan.ranks[1] ?? null;
  });

  readonly releasedCount = computed(() =>
    (this.data()?.entries ?? []).filter((entry) => entry.status === 'Released').length);
  readonly pendingCount = computed(() =>
    (this.data()?.entries ?? []).filter((entry) => entry.status === 'Pending').length);
  readonly otherCount = computed(() =>
    (this.data()?.entries ?? []).filter((entry) => entry.status === 'Voided' || entry.status === 'Reversed').length);

  readonly filteredEntries = computed(() => {
    const term = this.ledgerQuery().trim().toLowerCase();
    const filter = this.ledgerFilter();
    return [...(this.data()?.entries ?? [])]
      .filter((entry) => {
        if (filter === 'released' && entry.status !== 'Released') return false;
        if (filter === 'pending' && entry.status !== 'Pending') return false;
        if (filter === 'other' && entry.status !== 'Voided' && entry.status !== 'Reversed') return false;
        if (!term) return true;
        return [
          entry.buyer?.name,
          entry.buyer?.username,
          entry.orderId,
          entry.saleType,
          entry.status,
        ].filter(Boolean).join(' ').toLowerCase().includes(term);
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  });

  readonly ledgerPages = computed(() => Math.max(1, Math.ceil(this.filteredEntries().length / LEDGER_PAGE_SIZE)));
  readonly pagedEntries = computed(() => {
    const page = Math.min(this.ledgerPage(), this.ledgerPages() - 1);
    return this.filteredEntries().slice(page * LEDGER_PAGE_SIZE, page * LEDGER_PAGE_SIZE + LEDGER_PAGE_SIZE);
  });
  readonly ledgerPageStart = computed(() =>
    !this.filteredEntries().length ? 0 : Math.min(this.ledgerPage(), this.ledgerPages() - 1) * LEDGER_PAGE_SIZE + 1);
  readonly ledgerPageEnd = computed(() =>
    Math.min(this.filteredEntries().length, this.ledgerPageStart() + this.pagedEntries().length - 1));
  readonly ledgerHasFilters = computed(() =>
    !!this.ledgerQuery().trim() || this.ledgerFilter() !== 'all');

  readonly bonusPaid = computed(() =>
    (this.data()?.mentorBonuses ?? []).filter((bonus) => bonus.status === 'paid').reduce((sum, bonus) => sum + bonus.amount, 0));
  readonly bonusScheduled = computed(() =>
    (this.data()?.mentorBonuses ?? []).filter((bonus) => bonus.status === 'scheduled').reduce((sum, bonus) => sum + bonus.amount, 0));

  constructor() {
    this.destroyRef.onDestroy(() => {
      if (this.searchSyncTimer) clearTimeout(this.searchSyncTimer);
    });
  }

  ensureLoaded(): void {
    if (this.started) return;
    this.started = true;
    this.load();
  }

  reload(): void {
    this.started = true;
    this.loading.set(true);
    this.error.set(null);
    this.load();
  }

  setTab(tab: CompensationTab): void {
    this.tab.set(tab);
    this.syncUrl();
    this.scrollToSections();
  }

  setSimulatedMargin(value: number): void {
    this.simulatedMargin.set(Number.isFinite(value) ? Math.max(0, value) : 0);
  }

  setLedgerFilter(filter: LedgerFilter): void {
    this.ledgerFilter.set(filter);
    this.ledgerPage.set(0);
    this.syncUrl();
  }

  onLedgerSearch(value: string): void {
    this.ledgerQuery.set(value);
    this.ledgerPage.set(0);
    if (this.searchSyncTimer) clearTimeout(this.searchSyncTimer);
    this.searchSyncTimer = setTimeout(() => this.syncUrl(), 400);
  }

  clearLedgerFilters(): void {
    this.ledgerQuery.set('');
    this.ledgerFilter.set('all');
    this.ledgerPage.set(0);
    this.syncUrl();
  }

  goToLedgerPage(page: number): void {
    const next = Math.min(Math.max(0, page), this.ledgerPages() - 1);
    if (next !== this.ledgerPage()) this.ledgerPage.set(next);
  }

  prevLedgerPage(): void {
    this.goToLedgerPage(this.ledgerPage() - 1);
  }

  nextLedgerPage(): void {
    this.goToLedgerPage(this.ledgerPage() + 1);
  }

  bonusLabel(bonus: MentorBonus): string {
    if (bonus.status === 'scheduled') return 'Scheduled';
    if (bonus.status === 'paid') return 'Paid';
    if (bonus.status === 'clawed_back') return 'Clawed back';
    if (bonus.status === 'cancelled') return 'Cancelled';
    return 'Forfeited';
  }

  money(value: number): string {
    return formatMoney(value, 0);
  }

  downloadStatement(): void {
    const me = this.data();
    if (!me) return;
    const rows: Array<Array<string | number>> = [
      ['Date', 'Source', 'Sale type', 'Level', 'Rate', 'Gross margin', 'Commission', 'Status'],
      ...me.entries.map((entry) => [
        new Date(entry.createdAt).toISOString().slice(0, 10),
        `${entry.buyer?.name ?? 'Partner'}${entry.buyer?.username ? ` (@${entry.buyer.username})` : ''}`,
        entry.saleType ?? 'activation',
        entry.level,
        `${Math.round(entry.rate * 1000) / 10}%`,
        entry.grossMargin,
        entry.amount,
        entry.status,
      ]),
      ...me.mentorBonuses.map((bonus) => [
        new Date(bonus.dueAt).toISOString().slice(0, 10),
        `Mentor bonus — ${bonus.activationPartner?.name ?? 'Placed partner'}`,
        'mentor bonus',
        '',
        '',
        '',
        bonus.amount,
        bonus.status,
      ]),
    ];
    const csv = rows.map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `marketspase-earnings-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  private load(): void {
    forkJoin({
      compensation: this.service.me(),
      journey: this.progression.mine().pipe(catchError(() => of(null))),
      store: this.store.earnings().pipe(catchError(() => of(null))),
    }).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading.set(false)),
    ).subscribe({
      next: ({ compensation, journey, store }) => {
        this.data.set(compensation.data);
        this.journey.set(journey?.data ?? null);
        this.storeEarnings.set(store?.data ?? null);
        this.ledgerPage.set(Math.min(this.ledgerPage(), this.ledgerPages() - 1));
      },
      error: (err: ApiError) => this.error.set(userError(err)),
    });
  }

  private sumEntries(entries: MyCompensation['entries'], status: 'Released' | 'Pending'): number {
    return entries.filter((entry) => entry.status === status).reduce((sum, entry) => sum + entry.amount, 0);
  }

  private readTabParam(): CompensationTab {
    const value = String(this.route.snapshot.queryParamMap.get('view') ?? '').toLowerCase();
    return TAB_VALUES.includes(value as CompensationTab) ? value as CompensationTab : 'overview';
  }

  private readLedgerFilterParam(): LedgerFilter {
    const value = String(this.route.snapshot.queryParamMap.get('status') ?? '').toLowerCase();
    return FILTER_VALUES.includes(value as LedgerFilter) ? value as LedgerFilter : 'all';
  }

  private syncUrl(): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        view: this.tab() === 'overview' ? null : this.tab(),
        status: this.ledgerFilter() === 'all' ? null : this.ledgerFilter(),
        q: this.ledgerQuery().trim() || null,
      },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    }).catch(() => undefined);
  }

  private scrollToSections(): void {
    if (typeof document === 'undefined') return;
    requestAnimationFrame(() => {
      document.getElementById('compensation-sections')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }
}
