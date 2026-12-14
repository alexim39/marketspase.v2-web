import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { StoreService } from '../../../../../core/store/store.service';
import { StoreCustomerLead } from '../../../../../core/store/store.models';
import { ApiError, userError } from '../../../../../core/http/api-error';

const STATUSES = ['New', 'Contacted', 'Qualified', 'Converted', 'Closed'] as const;

export type CustomerSegment = 'all' | 'new' | 'repeat' | 'dormant' | 'loyal' | 'abandoned';

export interface CustomerSegmentOption {
  id: CustomerSegment;
  label: string;
  icon: string;
  count: number;
}

/** Shared customer-lead CRM state and outreach actions. */
@Injectable()
export class CustomerLeadsFacade {
  private readonly store = inject(StoreService);
  private readonly destroyRef = inject(DestroyRef);

  readonly statuses = STATUSES;
  readonly loading = signal(true);
  readonly loadingMore = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly rows = signal<StoreCustomerLead[]>([]);
  readonly total = signal(0);
  readonly statusCounts = signal<Record<string, number>>({});
  readonly summary = signal<{
    totalLeads: number; repeatCustomers: number; paidOrders: number; revenue: number; newThisMonth: number;
    segments?: { new: number; repeat: number; dormant: number; loyal: number; abandoned?: number };
  } | null>(null);
  readonly query = signal('');
  readonly status = signal('');
  readonly segment = signal<CustomerSegment>('all');
  readonly pageIndex = signal(0);
  readonly pageSize = 50;
  readonly selected = signal<StoreCustomerLead | null>(null);
  readonly draftStatus = signal<StoreCustomerLead['status']>('New');
  readonly draftNotes = signal('');
  readonly communicationChannel = signal<'whatsapp' | 'email' | 'call' | 'note'>('note');
  readonly communicationOutcome = signal<'connected' | 'no_answer' | 'interested' | 'ordered' | 'not_interested' | 'other'>('connected');
  readonly communicationNote = signal('');
  readonly loggingConversation = signal(false);
  readonly hasNext = computed(() => this.pageIndex() + this.pageSize < this.total());
  readonly pageCount = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize)));
  readonly pageNumber = computed(() => this.pageIndex() + 1);
  readonly initialLoading = computed(() => this.loading() && this.summary() === null);
  readonly hasFilters = computed(
    () => this.query().trim().length > 0 || this.status().length > 0 || this.segment() !== 'all',
  );
  readonly dormantCount = computed(() => this.summary()?.segments?.dormant ?? 0);
  readonly segmentOptions = computed<CustomerSegmentOption[]>(() => {
    const summary = this.summary();
    const segments = summary?.segments;
    return [
      { id: 'all', label: 'All', icon: 'groups', count: summary?.totalLeads ?? this.total() },
      { id: 'new', label: 'New', icon: 'fiber_new', count: segments?.new ?? 0 },
      { id: 'repeat', label: 'Repeat', icon: 'repeat', count: segments?.repeat ?? 0 },
      { id: 'loyal', label: 'Loyal', icon: 'workspace_premium', count: segments?.loyal ?? 0 },
      { id: 'dormant', label: 'Reorder due', icon: 'schedule', count: segments?.dormant ?? 0 },
      { id: 'abandoned', label: 'Checkout follow-up', icon: 'shopping_cart_checkout', count: segments?.abandoned ?? 0 },
    ];
  });
  readonly segmentLabel = computed(() => {
    if (this.segment() === 'all') return 'All customers';
    return this.segmentOptions().find((option) => option.id === this.segment())?.label ?? 'Customers';
  });
  private started = false;

  ensureLoaded(): void {
    if (this.started) return;
    this.started = true;
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.store.customerLeads({
      q: this.query().trim(),
      status: this.status() || undefined,
      segment: this.segment(),
      limit: this.pageSize,
      skip: this.pageIndex() * this.pageSize,
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (res) => {
        this.rows.set(res.data ?? []);
        this.total.set(res.meta?.total ?? 0);
        this.summary.set(res.meta?.summary ?? null);
        this.statusCounts.set(res.meta?.statusCounts ?? {});
        const selectedId = this.selected()?.id;
        if (selectedId) {
          const fresh = (res.data ?? []).find((row) => row.id === selectedId);
          this.selected.set(fresh ?? null);
        }
        this.loading.set(false);
      },
      error: (err: ApiError) => {
        this.error.set(userError(err));
        this.loading.set(false);
      },
    });
  }

  loadMore(): void {
    if (this.loading() || this.loadingMore() || !this.hasNext()) return;
    this.loadingMore.set(true);
    this.error.set(null);
    const nextPage = this.pageIndex() + 1;
    this.store.customerLeads({
      q: this.query().trim(),
      status: this.status() || undefined,
      segment: this.segment(),
      limit: this.pageSize,
      skip: nextPage * this.pageSize,
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (res) => {
        this.rows.update((rows) => [...rows, ...(res.data ?? [])]);
        this.total.set(res.meta?.total ?? this.total());
        this.summary.set(res.meta?.summary ?? this.summary());
        this.statusCounts.set(res.meta?.statusCounts ?? this.statusCounts());
        this.pageIndex.set(nextPage);
        this.loadingMore.set(false);
      },
      error: (err: ApiError) => {
        this.error.set(userError(err));
        this.loadingMore.set(false);
      },
    });
  }

  resetFilters(): void {
    this.query.set('');
    this.status.set('');
    this.segment.set('all');
    this.pageIndex.set(0);
    this.load();
  }

  onSearch(value: string): void {
    this.query.set(value);
    this.pageIndex.set(0);
    this.load();
  }

  setStatus(value: string): void {
    this.status.set(value);
    this.pageIndex.set(0);
    this.load();
  }

  setSegment(value: CustomerSegment): void {
    this.segment.set(value);
    this.pageIndex.set(0);
    this.load();
  }

  prevPage(): void {
    if (this.pageIndex() === 0) return;
    this.pageIndex.update((p) => Math.max(0, p - 1));
    this.load();
  }

  nextPage(): void {
    if (!this.hasNext()) return;
    this.pageIndex.update((p) => p + 1);
    this.load();
  }

  select(row: StoreCustomerLead): void {
    this.selected.set(row);
    this.draftStatus.set(row.status);
    this.draftNotes.set(row.partnerNotes ?? '');
    this.communicationChannel.set('note');
    this.communicationOutcome.set('connected');
    this.communicationNote.set('');
    this.notice.set(null);
  }

  save(): void {
    const customer = this.selected();
    if (!customer || this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    this.notice.set(null);
    this.store.updateCustomerLead(customer.id, {
      status: this.draftStatus(),
      partnerNotes: this.draftNotes(),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (res) => {
        this.saving.set(false);
        this.notice.set('Customer updated.');
        const fresh = res.data;
        this.rows.update((rows) => rows.map((row) => (row.id === fresh.id ? fresh : row)));
        this.selected.set(fresh);
        this.load();
      },
      error: (err: ApiError) => {
        this.saving.set(false);
        this.error.set(userError(err));
      },
    });
  }

  initial(row: StoreCustomerLead): string {
    return String(row.name || row.email || 'C').trim().charAt(0).toUpperCase();
  }

  recordOutreach(row: StoreCustomerLead, channel: 'whatsapp' | 'email' | 'call'): void {
    this.store.recordCustomerOutreach(row.id, channel)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          const fresh = res.data;
          this.rows.update((rows) => rows.map((item) => (item.id === fresh.id ? fresh : item)));
          if (this.selected()?.id === fresh.id) this.selected.set(fresh);
        },
        error: () => { /* tracking is best-effort */ },
      });
  }

  logConversation(): void {
    const customer = this.selected();
    if (!customer || this.loggingConversation()) return;
    this.loggingConversation.set(true);
    this.notice.set(null);
    this.store.recordCustomerCommunication(customer.id, {
      channel: this.communicationChannel(),
      outcome: this.communicationOutcome(),
      note: this.communicationNote().trim(),
    }).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loggingConversation.set(false)),
    ).subscribe({
      next: (res) => {
        const fresh = res.data;
        this.rows.update((rows) => rows.map((item) => (item.id === fresh.id ? fresh : item)));
        this.selected.set(fresh);
        this.communicationNote.set('');
        this.notice.set('Conversation logged.');
      },
      error: (err: ApiError) => this.error.set(userError(err)),
    });
  }

  communicationLabel(entry: { channel: string; outcome: string }): string {
    const channel = entry.channel === 'note' ? 'Note' : entry.channel.charAt(0).toUpperCase() + entry.channel.slice(1);
    return `${channel} · ${entry.outcome.replaceAll('_', ' ')}`;
  }

  segmentFor(row: StoreCustomerLead): { label: string; tone: 'new' | 'repeat' | 'loyal' | 'dormant' } {
    if (this.isReorderDue(row)) return { label: 'Reorder due', tone: 'dormant' };
    if (row.paidOrders >= 3) return { label: 'Loyal', tone: 'loyal' };
    if (row.paidOrders >= 2) return { label: 'Repeat', tone: 'repeat' };
    if (row.paidOrders >= 1) return { label: 'Customer', tone: 'new' };
    return { label: 'New lead', tone: 'new' };
  }

  isReorderDue(row: StoreCustomerLead): boolean {
    if (!row.lastPaidAt || row.paidOrders < 1) return false;
    const last = new Date(row.lastPaidAt).getTime();
    if (Number.isNaN(last)) return false;
    return Date.now() - last >= 60 * 86400000;
  }

  averageOrder(row: StoreCustomerLead): string {
    if (!row.paidOrders) return '—';
    return `₦${(row.totalSpent / row.paidOrders).toLocaleString('en-NG', { maximumFractionDigits: 0 })}`;
  }

  repeatRate(total: number, repeat: number): number {
    return total > 0 ? Math.round((repeat / total) * 100) : 0;
  }

  lastOrderLabel(row: StoreCustomerLead): string {
    if (!row.lastPaidAt) return '—';
    const time = new Date(row.lastPaidAt).getTime();
    if (Number.isNaN(time)) return '—';
    const days = Math.floor((Date.now() - time) / 86_400_000);
    if (days <= 0) return 'Today';
    if (days === 1) return 'Yesterday';
    if (days < 30) return `${days}d ago`;
    if (days < 365) return `${Math.floor(days / 30)}mo ago`;
    return `${Math.floor(days / 365)}y ago`;
  }

  lastOutreachLabel(row: StoreCustomerLead): string {
    if (!row.lastOutreachAt) return 'No outreach yet';
    const at = new Date(row.lastOutreachAt);
    if (Number.isNaN(at.getTime())) return 'No outreach yet';
    const channel = row.lastOutreachChannel ? ` via ${row.lastOutreachChannel}` : '';
    return `${at.toLocaleDateString('en-NG', { day: 'numeric', month: 'short' })}${channel}`;
  }

  reorderText(row: StoreCustomerLead): string {
    if (!row.lastPaidAt) return 'No paid order yet — keep the first conversation warm.';
    const last = new Date(row.lastPaidAt).getTime();
    if (Number.isNaN(last)) return 'Last order date unavailable.';
    const days = Math.floor((Date.now() - last) / 86400000);
    if (this.isReorderDue(row)) return `Reorder due — last order was ${days} day${days === 1 ? '' : 's'} ago.`;
    const next = new Date(last + 60 * 86400000);
    return `Next reorder check-in after ${next.toLocaleDateString('en-NG', { day: 'numeric', month: 'short' })}.`;
  }

  reorderMessage(row: StoreCustomerLead): string {
    const first = String(row.name || 'there').trim().split(/\s+/)[0] || 'there';
    return `Hi ${first}, it has been a while since your last order. Would you like me to help you restock or recommend something that fits what you bought before?`;
  }

  whatsapp(phone: string, name = '', message = ''): string {
    const digits = String(phone ?? '').replace(/\D/g, '').replace(/^0/, '234');
    const text = message || `Hi ${String(name || 'there').trim().split(/\s+/)[0] || 'there'}, just checking in. How can I help with your next order?`;
    return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
  }

  email(row: StoreCustomerLead, message = ''): string {
    const subject = encodeURIComponent('Checking in from MarketSpase');
    const body = encodeURIComponent(message || `Hi ${String(row.name || 'there').trim().split(/\s+/)[0] || 'there'}, just checking in. How can I help with your next order?`);
    return `mailto:${row.email}?subject=${subject}&body=${body}`;
  }
}
