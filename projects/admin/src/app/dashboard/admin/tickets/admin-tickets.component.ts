import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { Router } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';
import { EmptyStateComponent } from '@marketspase/shared/ui/empty-state/empty-state.component';
import { ErrorStateComponent } from '@marketspase/shared/ui/error-state/error-state.component';
import { PageHeaderComponent } from '@marketspase/shared/ui/page-header/page-header.component';
import { AvatarComponent } from '../../../_common/avatar.component';
import { AuthService } from '../../../core/auth/auth.service';
import { ApiError, userError } from '../../../core/http/api-error';
import { AdminTicketsService, AdminTicket, TicketStatus } from './admin-tickets.service';

const STATUSES: TicketStatus[] = ['open', 'in-progress', 'resolved', 'closed'];

type TicketCounts = Record<TicketStatus, number>;

/**
 * Support inbox — triage member requests, assign ownership, move the
 * lifecycle and resolve with a note. A master/detail layout keeps the
 * queue scannable while the selected ticket's full context and workflow
 * stay in view. Every decision goes through the audited admin endpoint.
 */
@Component({
  selector: 'async-admin-tickets',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AvatarComponent,
    DatePipe,
    EmptyStateComponent,
    ErrorStateComponent,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    MatSelectModule,
    PageHeaderComponent,
  ],
  templateUrl: './admin-tickets.component.html',
  styleUrls: ['./admin-tickets.component.scss'],
})
export class AdminTicketsComponent implements OnInit {
  private readonly tickets = inject(AdminTicketsService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly statuses = STATUSES;
  protected readonly filters: ReadonlyArray<{ label: string; value: '' | TicketStatus }> = [
    { label: 'All', value: '' },
    { label: 'Open', value: 'open' },
    { label: 'In progress', value: 'in-progress' },
    { label: 'Resolved', value: 'resolved' },
    { label: 'Closed', value: 'closed' },
  ];

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly rows = signal<AdminTicket[]>([]);
  protected readonly total = signal(0);
  protected readonly limit = signal(25);
  protected readonly skip = signal(0);
  protected readonly status = signal<'' | TicketStatus>('');
  protected readonly query = signal('');
  protected readonly actingId = signal<string | null>(null);
  protected readonly selectedId = signal<string | null>(null);
  protected readonly moveTo = signal<TicketStatus>('in-progress');
  protected readonly note = signal('');
  protected readonly counts = signal<TicketCounts>({ open: 0, 'in-progress': 0, resolved: 0, closed: 0 });
  protected readonly countsReady = signal(false);

  protected readonly selected = computed(
    () => this.rows().find((row) => row.id === this.selectedId()) ?? null,
  );

  protected readonly me = computed(() => this.auth.currentUser()?.id ?? null);

  protected readonly pageNumber = computed(() => Math.floor(this.skip() / this.limit()) + 1);
  protected readonly pageCount = computed(() => Math.max(1, Math.ceil(this.total() / this.limit())));
  protected readonly pageStart = computed(() => (this.total() === 0 ? 0 : this.skip() + 1));
  protected readonly pageEnd = computed(() => Math.min(this.skip() + this.limit(), this.total()));
  protected readonly hasFilters = computed(() => !!this.status() || !!this.query().trim());

  protected readonly totalCount = computed(() => {
    const counts = this.counts();
    return counts.open + counts['in-progress'] + counts.resolved + counts.closed;
  });

  protected readonly formDirty = computed(() => {
    const ticket = this.selected();
    if (!ticket) return false;
    return this.moveTo() !== ticket.status
      || this.note().trim() !== (ticket.resolutionNote ?? '').trim();
  });

  private inboxRequest = 0;
  private countsRequest = 0;

  ngOnInit(): void {
    this.refresh();
  }

  /** Reload the queue and the status totals together. */
  protected refresh(): void {
    this.loadInbox();
    this.loadCounts();
  }

  protected setStatus(value: '' | TicketStatus): void {
    if (this.status() === value) return;
    this.status.set(value);
    this.notice.set(null);
    this.navigateInbox();
  }

  protected applySearch(): void {
    this.skip.set(0);
    this.notice.set(null);
    this.navigateInbox();
    this.loadCounts();
  }

  protected clearSearch(): void {
    if (!this.query()) return;
    this.query.set('');
    this.skip.set(0);
    this.notice.set(null);
    this.navigateInbox();
    this.loadCounts();
  }

  protected clearFilters(): void {
    this.status.set('');
    this.query.set('');
    this.skip.set(0);
    this.notice.set(null);
    this.navigateInbox();
    this.loadCounts();
  }

  protected page(direction: 1 | -1): void {
    const next = this.skip() + direction * this.limit();
    if (next < 0 || next >= this.total()) return;
    this.skip.set(next);
    this.notice.set(null);
    this.navigateInbox();
  }

  protected countFor(value: '' | TicketStatus): number {
    return value ? this.counts()[value] : this.totalCount();
  }

  protected select(ticket: AdminTicket, reveal = true): void {
    this.selectedId.set(ticket.id);
    this.syncForm(ticket);
    if (!reveal) return;
    this.notice.set(null);
    this.error.set(null);
    this.revealDetail();
  }

  protected clearSelection(): void {
    this.selectedId.set(null);
    this.resetForm();
    if (!this.isNarrow()) return;
    setTimeout(() => {
      if (typeof document === 'undefined') return;
      document.getElementById('ticket-inbox')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 0);
  }

  protected statusLabel(status: TicketStatus): string {
    if (status === 'in-progress') return 'In progress';
    return status.charAt(0).toUpperCase() + status.slice(1);
  }

  protected statusClass(status: TicketStatus): string {
    if (status === 'resolved') return 'status status--resolved';
    if (status === 'in-progress') return 'status status--progress';
    if (status === 'closed') return 'status status--closed';
    return 'status status--open';
  }

  protected priorityLabel(priority: string): string {
    const value = String(priority ?? '').trim();
    if (!value) return 'Normal';
    return value.charAt(0).toUpperCase() + value.slice(1);
  }

  protected priorityClass(priority: string): string {
    const value = String(priority ?? '').toLowerCase();
    if (value === 'high' || value === 'urgent' || value === 'critical') {
      return 'priority priority--high';
    }
    if (value === 'medium') return 'priority priority--medium';
    if (value === 'low') return 'priority priority--low';
    return 'priority';
  }

  protected isWorking(ticket: AdminTicket): boolean {
    return ticket.status === 'open' || ticket.status === 'in-progress';
  }

  protected ageDays(ticket: AdminTicket): number {
    if (!ticket.createdAt) return 0;
    const created = new Date(ticket.createdAt).getTime();
    if (!Number.isFinite(created)) return 0;
    return Math.max(0, Math.floor((Date.now() - created) / 86_400_000));
  }

  protected assigneeLabel(ticket: AdminTicket): string {
    if (!ticket.assigneeId) return 'Unassigned';
    if (ticket.assigneeId === this.me()) return 'Assigned to you';
    return `Assigned to ${this.shortId(ticket.assigneeId)}`;
  }

  protected saveLabel(ticket: AdminTicket): string {
    if (this.actingId() === ticket.id) return 'Saving...';
    if (ticket.status === 'closed') return 'Save note';
    if (ticket.status === 'open' && this.moveTo() === 'in-progress') return 'Start working';
    if (this.moveTo() === 'resolved') return 'Resolve ticket';
    if (this.moveTo() === 'closed') return 'Close ticket';
    return 'Save update';
  }

  protected shortId(id: string): string {
    return id?.length > 10 ? `…${id.slice(-6)}` : (id ?? '—');
  }

  protected openMember(partnerId: string | null | undefined): void {
    if (!partnerId) return;
    void this.router.navigate(['/members', partnerId]);
  }

  protected assignMe(row: AdminTicket): void {
    if (this.actingId() || row.assigneeId === this.me()) return;
    const me = this.me();
    if (!me) {
      this.error.set('Could not determine your account — reload and try again.');
      return;
    }
    this.actingId.set(row.id);
    this.notice.set(null);
    this.error.set(null);
    this.tickets
      .decide(row.id, { assigneeId: me, ...(row.status === 'open' ? { status: 'in-progress' as TicketStatus } : {}) })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.actingId.set(null);
          this.notice.set('Ticket assigned to you.');
          this.refresh();
        },
        error: (err: ApiError) => {
          this.actingId.set(null);
          this.error.set(userError(err));
        },
      });
  }

  protected save(row: AdminTicket): void {
    if (this.actingId()) return;
    this.actingId.set(row.id);
    this.notice.set(null);
    this.error.set(null);
    const target = this.moveTo();
    this.tickets
      .decide(row.id, { status: target, note: this.note().trim() || undefined })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.actingId.set(null);
          const status = res.data?.status ?? target;
          this.notice.set(
            status === 'resolved' || status === 'closed'
              ? `Ticket ${status} — the requester was notified in-app.`
              : `Ticket moved to ${this.statusLabel(status).toLowerCase()}.`,
          );
          this.refresh();
        },
        error: (err: ApiError) => {
          this.actingId.set(null);
          this.error.set(userError(err));
        },
      });
  }

  protected reopen(row: AdminTicket): void {
    if (this.actingId()) return;
    this.actingId.set(row.id);
    this.notice.set(null);
    this.error.set(null);
    this.tickets
      .decide(row.id, { status: 'in-progress', reopen: true })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.actingId.set(null);
          this.notice.set('Ticket reopened and moved back to in progress.');
          this.refresh();
        },
        error: (err: ApiError) => {
          this.actingId.set(null);
          this.error.set(userError(err));
        },
      });
  }

  private navigateInbox(): void {
    this.rows.set([]);
    this.total.set(0);
    this.selectedId.set(null);
    this.resetForm();
    this.loadInbox();
  }

  private loadInbox(): void {
    const request = ++this.inboxRequest;
    this.loading.set(true);
    this.error.set(null);
    this.tickets
      .inbox({
        status: this.status() || undefined,
        q: this.query().trim(),
        limit: this.limit(),
        skip: this.skip(),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          if (request !== this.inboxRequest) return;
          const items = res.data?.items ?? [];
          const total = res.data?.total ?? 0;
          if (items.length === 0 && total > 0 && this.skip() >= total) {
            this.skip.set(Math.floor((total - 1) / this.limit()) * this.limit());
            this.loadInbox();
            return;
          }
          this.rows.set(items);
          this.total.set(total);
          this.loading.set(false);

          const current = this.selectedId();
          const visible = current ? items.find((item) => item.id === current) : undefined;
          if (visible) {
            this.syncForm(visible);
            return;
          }
          if (items.length > 0 && !this.isNarrow()) {
            this.select(items[0], false);
            return;
          }
          this.selectedId.set(null);
          this.resetForm();
        },
        error: (err: ApiError) => {
          if (request !== this.inboxRequest) return;
          this.error.set(userError(err));
          this.loading.set(false);
        },
      });
  }

  /**
   * Status totals are four bounded count reads. Failures stay quiet: the
   * queue is the source of truth and the cards fall back to a dash.
   */
  private loadCounts(): void {
    const request = ++this.countsRequest;
    const q = this.query().trim();
    const count = (status: TicketStatus) => this.tickets
      .inbox({ status, q, limit: 1, skip: 0 })
      .pipe(catchError(() => of(null)));

    forkJoin([count('open'), count('in-progress'), count('resolved'), count('closed')])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(([open, inProgress, resolved, closed]) => {
        if (request !== this.countsRequest) return;
        if (!open || !inProgress || !resolved || !closed) return;
        this.counts.set({
          open: open.data?.total ?? 0,
          'in-progress': inProgress.data?.total ?? 0,
          resolved: resolved.data?.total ?? 0,
          closed: closed.data?.total ?? 0,
        });
        this.countsReady.set(true);
      });
  }

  private syncForm(ticket: AdminTicket): void {
    this.moveTo.set(ticket.status === 'open' ? 'in-progress' : ticket.status);
    this.note.set(ticket.resolutionNote ?? '');
  }

  private resetForm(): void {
    this.moveTo.set('in-progress');
    this.note.set('');
  }

  private isNarrow(): boolean {
    return typeof window !== 'undefined' && window.matchMedia('(max-width: 1220px)').matches;
  }

  private revealDetail(): void {
    if (!this.isNarrow()) return;
    setTimeout(() => {
      if (typeof document === 'undefined') return;
      document.getElementById('ticket-detail')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 0);
  }
}
