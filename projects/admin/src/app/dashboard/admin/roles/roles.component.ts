import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DecimalPipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatDividerModule } from '@angular/material/divider';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { EmptyStateComponent } from '@marketspase/shared/ui/empty-state/empty-state.component';
import { ErrorStateComponent } from '@marketspase/shared/ui/error-state/error-state.component';
import { PageHeaderComponent } from '@marketspase/shared/ui/page-header/page-header.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { AdminService } from '../../../core/admin/admin.service';
import { ManagedPartner, PlatformStats } from '../../../core/admin/admin.models';
import { ApiError, userError } from '../../../core/http/api-error';
import { UserRole } from '../../../core/auth/auth.models';
import { AvatarComponent } from '../../../_common/avatar.component';
import { Member360DialogComponent } from './member-360-dialog.component';

const ROLE_META: Record<UserRole, { label: string }> = {
  user: { label: 'Partner' },
  leader: { label: 'Leader (legacy)' },
  admin: { label: 'Admin' },
};

/**
 * @title Access & roles - admin console.
 *
 * Server is authoritative: every action hits `/v1/admin/*` (requireRole
 * enforced in the API). Self-edits are rejected with 403, last-admin
 * demotion with 409 - both surfaced inline from the `ApiError` envelope.
 *
 * The directory stays readable: one 360 button and one overflow menu per
 * person. Role changes, suspension, upline moves and erasure open a single
 * pending-action bar above the table instead of crowding every row.
 */
@Component({
  selector: 'async-manage-roles',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AvatarComponent,
    DecimalPipe,
    EmptyStateComponent,
    ErrorStateComponent,
    MatButtonModule,
    MatDividerModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatMenuModule,
    MatProgressBarModule,
    MatSelectModule,
    MatTableModule,
    MatTooltipModule,
    PageHeaderComponent,
    PageSkeletonComponent,
    RouterModule,
  ],
  templateUrl: './roles.component.html',
  styleUrls: ['./roles.component.scss'],
})
export class ManageRolesComponent implements OnInit {
  private readonly admin = inject(AdminService);
  private readonly dialog = inject(MatDialog);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly rows = signal<ManagedPartner[]>([]);
  protected readonly total = signal(0);
  protected readonly stats = signal<PlatformStats | null>(null);
  protected readonly limit = signal(25);
  protected readonly skip = signal(0);
  protected readonly query = signal('');
  protected readonly searchText = signal('');
  protected readonly roleFilter = signal('all');
  protected readonly statusFilter = signal('all');
  protected readonly loginFilter = signal('all');
  protected readonly actingId = signal<string | null>(null);
  protected readonly confirmId = signal<string | null>(null);
  protected readonly pendingRole = signal<UserRole>('admin');
  protected readonly suspendId = signal<string | null>(null);
  protected readonly suspendReason = signal('');
  protected readonly eraseId = signal<string | null>(null);
  protected readonly uplineId = signal<string | null>(null);
  protected readonly uplineUsername = signal('');

  protected readonly displayedColumns = ['name', 'contact', 'activity', 'role', 'account', 'plan', 'action'];

  protected readonly pendingRow = computed(() => {
    const id = this.confirmId() ?? this.suspendId() ?? this.uplineId() ?? this.eraseId();
    return id ? this.rows().find((row) => row.id === id) ?? null : null;
  });

  protected readonly pageNumber = computed(() => Math.floor(this.skip() / this.limit()) + 1);

  protected readonly pageCount = computed(() => Math.max(1, Math.ceil(this.total() / this.limit())));

  protected readonly pageStart = computed(() => (
    this.total() === 0 ? 0 : Math.min(this.skip() + 1, this.total())
  ));

  protected readonly pageEnd = computed(() => Math.min(this.skip() + this.limit(), this.total()));

  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  ngOnInit(): void {
    const suspended = String(this.route.snapshot.queryParamMap.get('suspended') ?? '').toLowerCase();
    if (suspended === 'yes' || suspended === 'no') this.statusFilter.set(suspended);
    this.reload();
    this.refreshStats();
  }

  protected refreshStats(): void {
    this.admin
      .stats()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => this.stats.set(res.data ?? null),
        error: () => this.stats.set(null),
      });
  }

  protected onSearch(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.searchText.set(value);
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      this.query.set(value.trim());
      this.skip.set(0);
      this.reload();
    }, 300);
  }

  protected hasFilters(): boolean {
    return this.searchText().trim() !== ''
      || this.roleFilter() !== 'all'
      || this.statusFilter() !== 'all'
      || this.loginFilter() !== 'all';
  }

  protected emptyTitle(): string {
    if (this.statusFilter() === 'yes') return 'No suspended accounts';
    if (this.hasFilters()) return 'No people match this view';
    return 'No people in the directory yet';
  }

  protected emptyMessage(): string {
    if (this.statusFilter() === 'yes') {
      return 'No account currently has an active suspension on record.';
    }
    if (this.hasFilters()) return 'We could not find a person for this search.';
    return 'New accounts will appear here as people join.';
  }

  protected emptyReason(): string {
    if (this.statusFilter() === 'yes') {
      return 'Accounts appear here when an admin suspends them. Erased accounts are excluded from the directory.';
    }
    if (this.hasFilters()) {
      return 'The name may be misspelled, or the role, status or activity filter may hide the account.';
    }
    return '';
  }

  protected emptyNext(): string {
    if (this.statusFilter() === 'yes') {
      return 'Clear the filter to return to the full directory.';
    }
    if (this.hasFilters()) {
      return 'Use a shorter name, check the spelling, or clear the filters.';
    }
    return 'Check back after the next signup.';
  }

  protected clearFilters(): void {
    this.query.set('');
    this.searchText.set('');
    this.roleFilter.set('all');
    this.statusFilter.set('all');
    this.loginFilter.set('all');
    this.skip.set(0);
    this.cancelPending();
    this.reload();
  }

  protected setLimit(value: number | string): void {
    const next = Math.min(Math.max(Number(value) || 25, 1), 100);
    this.limit.set(next);
    this.skip.set(0);
    this.reload();
  }

  protected reload(): void {
    this.loading.set(true);
    this.cancelPending();
    this.error.set(null);
    this.admin
      .directory({
        q: this.query(),
        role: this.roleFilter(),
        suspended: this.statusFilter(),
        login: this.loginFilter(),
        limit: this.limit(),
        skip: this.skip(),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          const items = res.data?.items ?? [];
          const total = res.data?.total ?? 0;
          if (items.length === 0 && this.skip() > 0 && total > 0) {
            this.skip.set(Math.max(0, Math.floor((total - 1) / this.limit()) * this.limit()));
            this.reload();
            return;
          }
          this.rows.set(items);
          this.total.set(total);
          this.loading.set(false);
        },
        error: (err: ApiError) => {
          this.error.set(userError(err));
          this.loading.set(false);
        },
      });
  }

  protected page(direction: 1 | -1): void {
    this.skip.set(Math.max(0, this.skip() + direction * this.limit()));
    this.reload();
  }

  protected meta(role: UserRole | string): { label: string } {
    const key = String(role ?? '').toLowerCase() === 'g8' ? 'leader' : String(role ?? '').toLowerCase();
    return ROLE_META[key as UserRole] ?? ROLE_META.user;
  }

  /** Plain-span role pill - mat-chip repaints internals from theme tokens. */
  protected roleClass(role: UserRole | string): string {
    const key = String(role ?? '').toLowerCase() === 'g8' ? 'leader' : String(role ?? '').toLowerCase();
    if (key === 'leader') return 'dp-status dp-status--info';
    if (key === 'admin') return 'dp-status dp-status--purple';
    return 'dp-status dp-status--neutral';
  }

  protected isActivated(row: ManagedPartner): boolean {
    return row.accountState === 'partner' || Boolean(row.activatedAt);
  }

  protected displayName(row: ManagedPartner): string {
    return `${row.name ?? ''} ${row.surname ?? ''}`.trim() || row.username;
  }

  /** Directory login cell: never-seen vs relative age from the telemetry. */
  protected loginLabel(row: ManagedPartner): string {
    const at = row.lastLoginAt ? new Date(row.lastLoginAt).getTime() : NaN;
    if (!Number.isFinite(at)) return 'never';
    const days = Math.floor((Date.now() - at) / 86400000);
    if (days <= 0) return 'today';
    if (days === 1) return 'yesterday';
    if (days < 30) return `${days}d ago`;
    return `${Math.floor(days / 30)}mo ago`;
  }

  protected isDormant(row: ManagedPartner): boolean {
    const at = row.lastLoginAt ? new Date(row.lastLoginAt).getTime() : NaN;
    if (!Number.isFinite(at)) {
      const created = row.createdAt ? new Date(row.createdAt).getTime() : NaN;
      return Number.isFinite(created) ? Date.now() - created >= 30 * 86400000 : false;
    }
    return Date.now() - at >= 30 * 86400000;
  }

  /**
   * Presence from the heartbeat (`lastSeenAt`): online <= 5 min, recent <= 60.
   * Null when never seen with the app open - the login label carries it.
   */
  protected presenceOf(row: ManagedPartner): 'online' | 'recent' | null {
    const at = row.lastSeenAt ? new Date(row.lastSeenAt).getTime() : NaN;
    if (!Number.isFinite(at)) return null;
    const mins = (Date.now() - at) / 60000;
    if (mins <= 5) return 'online';
    if (mins <= 60) return 'recent';
    return null;
  }

  /** Row -> 360 dialog; dialog actions drive the row's own handlers. */
  protected open360(row: ManagedPartner): void {
    this.dialog.open(Member360DialogComponent, {
      data: {
        partnerId: row.id,
        onAction: (kind: 'reset' | 'signout' | 'suspend') => {
          if (kind === 'reset') this.resetOnBehalf(row);
          else if (kind === 'signout') this.forceSignOut(row);
          else this.applySuspend(row, !row.suspended);
        },
      },
    });
  }

  /**
   * Access-role transitions only. `leader` is a legacy account role and is no
   * longer assignable; existing legacy leaders can still be promoted to admin
   * or cleaned up to partner. Commission rank is managed in Compensation.
   */
  protected transitions(role: UserRole): UserRole[] {
    if (role === 'admin') return ['user'];
    if (role === 'leader') return ['admin', 'user'];
    return ['admin'];
  }

  protected roleLabel(role: UserRole): string {
    return this.meta(role).label;
  }

  protected roleActionLabel(role: UserRole): string {
    return role === 'admin' ? 'Make admin' : 'Make partner';
  }

  protected beginRole(row: ManagedPartner, role: UserRole): void {
    this.resetPending();
    this.pendingRole.set(role);
    this.confirmId.set(row.id);
    this.revealPending();
  }

  protected beginSuspend(row: ManagedPartner): void {
    this.resetPending();
    this.suspendId.set(row.id);
    this.suspendReason.set('');
    this.revealPending();
  }

  protected beginUpline(row: ManagedPartner): void {
    this.resetPending();
    this.uplineId.set(row.id);
    this.uplineUsername.set('');
    this.revealPending();
  }

  protected beginErase(row: ManagedPartner): void {
    this.resetPending();
    this.eraseId.set(row.id);
    this.revealPending();
  }

  protected cancelPending(): void {
    this.resetPending();
  }

  private resetPending(): void {
    this.confirmId.set(null);
    this.suspendId.set(null);
    this.suspendReason.set('');
    this.eraseId.set(null);
    this.uplineId.set(null);
    this.uplineUsername.set('');
  }

  private revealPending(): void {
    setTimeout(() => {
      if (typeof document === 'undefined') return;
      document.getElementById('pending-action')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 0);
  }

  protected applyRole(row: ManagedPartner, role: UserRole): void {
    this.actingId.set(row.id);
    this.error.set(null);
    this.notice.set(null);
    this.admin
      .setRole(row.id, role)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.actingId.set(null);
          this.cancelPending();
          this.notice.set(`${this.displayName(row)} is now ${this.roleLabel(role)}.`);
          this.refreshStats();
          this.reload();
        },
        error: (err: ApiError) => {
          this.actingId.set(null);
          this.cancelPending();
          this.error.set(userError(err));
        },
      });
  }

  protected applySuspend(row: ManagedPartner, suspended: boolean): void {
    this.actingId.set(row.id);
    this.error.set(null);
    this.notice.set(null);
    this.admin
      .setSuspended(row.id, suspended, this.suspendReason())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.actingId.set(null);
          const reason = this.suspendReason().trim();
          this.cancelPending();
          this.notice.set(suspended
            ? `${this.displayName(row)} suspended${reason ? `: ${reason}` : '.'}`
            : `${this.displayName(row)} reactivated.`);
          this.refreshStats();
          this.reload();
        },
        error: (err: ApiError) => {
          this.actingId.set(null);
          this.cancelPending();
          this.error.set(userError(err));
        },
      });
  }

  protected forceSignOut(row: ManagedPartner): void {
    if (!window.confirm(`Revoke all live sessions for ${this.displayName(row)}? They sign in again with their password.`)) return;
    this.actingId.set(row.id);
    this.error.set(null);
    this.notice.set(null);
    this.admin
      .forceSignOut(row.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.actingId.set(null);
          this.notice.set(`Sessions revoked for ${this.displayName(row)}.`);
        },
        error: (err: ApiError) => {
          this.actingId.set(null);
          this.error.set(userError(err));
        },
      });
  }

  protected resetOnBehalf(row: ManagedPartner): void {
    if (!window.confirm(`Send a password-reset link to ${row.email}? You will not see their password.`)) return;
    this.actingId.set(row.id);
    this.error.set(null);
    this.notice.set(null);
    this.admin
      .resetOnBehalf(row.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.actingId.set(null);
          this.notice.set(res.message ?? 'Reset link sent to the member email.');
        },
        error: (err: ApiError) => {
          this.actingId.set(null);
          this.error.set(userError(err));
        },
      });
  }

  protected applyUpline(row: ManagedPartner): void {
    const username = this.uplineUsername().trim().replace(/^@/, '');
    if (!username) {
      this.error.set('Enter a new upline @username');
      return;
    }
    this.actingId.set(row.id);
    this.error.set(null);
    this.notice.set(null);
    this.admin
      .reassignUpline(row.id, username)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.actingId.set(null);
          this.cancelPending();
          this.notice.set(res.message ?? `Upline moved to @${username}.`);
          this.reload();
        },
        error: (err: ApiError) => {
          this.actingId.set(null);
          this.error.set(userError(err));
        },
      });
  }

  protected erase(row: ManagedPartner): void {
    this.actingId.set(row.id);
    this.error.set(null);
    this.notice.set(null);
    this.admin
      .erase(row.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.actingId.set(null);
          this.cancelPending();
          const removed = res.data?.removed;
          const bits = removed ? Object.entries(removed).map(([k, v]) => `${v} ${k}`).join(', ') : '';
          this.notice.set(`Account erased.${bits ? ` Removed: ${bits}.` : ''} Ledger, orders and posts retained.`);
          this.reload();
          this.refreshStats();
        },
        error: (err: ApiError) => {
          this.actingId.set(null);
          this.cancelPending();
          const msg = userError(err);
          this.error.set(msg);
          // Downline guard: turn the dead-end 409 into the inline
          // "Change upline" editor instead of sending the admin to a
          // route that does not exist in the standalone admin app.
          const downline = /reassign (\d+) downline/i.exec(`${err.message ?? ''} ${msg}`);
          if (err.status === 409 && downline) {
            const n = downline[1];
            this.error.set(
              `${msg} Reassign the ${n} downline member${n === '1' ? '' : 's'} first using "Change upline" on this row.`,
            );
            this.beginUpline(row);
          }
        },
      });
  }
}
