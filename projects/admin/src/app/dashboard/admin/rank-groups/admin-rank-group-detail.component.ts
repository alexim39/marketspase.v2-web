import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe, DecimalPipe } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { EmptyStateComponent } from '@marketspase/shared/ui/empty-state/empty-state.component';
import { ErrorStateComponent } from '@marketspase/shared/ui/error-state/error-state.component';
import { PageHeaderComponent } from '@marketspase/shared/ui/page-header/page-header.component';
import { AvatarComponent } from '../../../_common/avatar.component';
import { environment } from '../../../../environments/environment';
import { ApiError, userError } from '../../../core/http/api-error';
import {
  AdminRankGroupsService,
  RankGroupDetail,
  RankGroupMember,
  RankGroupMessage,
  RankGroupRank,
  RankGroupReport,
} from './admin-rank-groups.service';

const RANKS: RankGroupRank[] = ['Partner', 'Builder', 'Leader', 'Ambassador'];
const isRank = (value: string): value is RankGroupRank => (RANKS as string[]).includes(value);

type SideTab = 'members' | 'bans' | 'reports';
type MemberRoleFilter = 'all' | 'admin' | 'member';

interface ReportTarget {
  report: RankGroupReport;
  banMember: boolean;
}

/**
 * Moderation workspace for one official rank group. The chat is the primary
 * surface; group health, the pinned welcome, membership, bans and reports sit
 * alongside it. Destructive decisions (message removal, bans, report removals)
 * use one explicit confirmation surface at a time.
 */
@Component({
  selector: 'async-admin-rank-group-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AvatarComponent,
    DatePipe,
    DecimalPipe,
    EmptyStateComponent,
    ErrorStateComponent,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    MatSnackBarModule,
    PageHeaderComponent,
    RouterModule,
  ],
  templateUrl: './admin-rank-group-detail.component.html',
  styleUrls: ['./admin-rank-group-detail.component.scss'],
})
export class AdminRankGroupDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly service = inject(AdminRankGroupsService);
  private readonly snack = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly rank = signal<RankGroupRank | null>(null);
  protected readonly detail = signal<RankGroupDetail | null>(null);
  protected readonly loading = signal(true);
  protected readonly busy = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  protected readonly draft = signal('');
  protected readonly pinnedDraft = signal('');
  protected readonly editingPinned = signal(false);

  protected readonly sideTab = signal<SideTab>('members');
  protected readonly memberQuery = signal('');
  protected readonly memberRole = signal<MemberRoleFilter>('all');
  protected readonly deleteTarget = signal<RankGroupMessage | null>(null);
  protected readonly banTarget = signal<RankGroupMember | null>(null);
  protected readonly banReason = signal('');
  protected readonly reportTarget = signal<ReportTarget | null>(null);

  protected readonly memberRoleFilters: ReadonlyArray<{ label: string; value: MemberRoleFilter }> = [
    { label: 'All', value: 'all' },
    { label: 'Admins', value: 'admin' },
    { label: 'Members', value: 'member' },
  ];

  protected readonly messages = computed(
    () => [...(this.detail()?.messages ?? [])].reverse(),
  );

  protected readonly pinnedBody = computed(() => this.detail()?.pinnedMessage?.body ?? '');

  protected readonly groupTitle = computed(() => {
    const detail = this.detail();
    if (detail) return detail.name;
    const rank = this.rank();
    return rank ? `${rank} Circle` : 'Rank group';
  });

  protected readonly groupDescription = computed(() => (
    this.detail()?.description
    || 'Official journey-level community, moderated by the MarketSpase team.'
  ));

  protected readonly filteredMembers = computed(() => {
    let rows = [...(this.detail()?.members ?? [])];
    const role = this.memberRole();
    if (role !== 'all') rows = rows.filter((member) => member.role === role);

    const query = this.memberQuery().trim().toLowerCase();
    if (query) {
      rows = rows.filter((member) => (
        `${member.name} ${member.username ?? ''}`.toLowerCase().includes(query)
      ));
    }
    return rows;
  });

  private loadRequest = 0;

  ngOnInit(): void {
    this.route.paramMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        const value = String(params.get('rank') ?? '');
        if (!isRank(value)) {
          this.rank.set(null);
          this.resetForRank();
          this.loading.set(false);
          this.error.set('Unknown rank group.');
          return;
        }
        if (this.rank() === value && this.detail()) return;
        this.rank.set(value);
        this.resetForRank();
        this.load();
      });
  }

  protected load(): void {
    const rank = this.rank();
    if (!rank) return;
    const request = ++this.loadRequest;
    this.cancelDelete();
    this.cancelBan();
    this.cancelReportRemoval();
    this.loading.set(true);
    this.error.set(null);
    this.service
      .get(rank)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          if (request !== this.loadRequest) return;
          const data = res.data ?? null;
          this.detail.set(data);
          if (!this.editingPinned()) this.pinnedDraft.set(data?.pinnedMessage?.body ?? '');
          this.loading.set(false);
        },
        error: (err: ApiError) => {
          if (request !== this.loadRequest) return;
          this.error.set(userError(err));
          this.loading.set(false);
        },
      });
  }

  protected send(): void {
    const rank = this.rank();
    const body = this.draft().trim();
    if (!rank || !body || this.busy()) return;
    this.busy.set('send');
    this.error.set(null);
    this.notice.set(null);
    this.service
      .send(rank, body)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.draft.set('');
          this.busy.set(null);
          this.notice.set('Message sent.');
          this.load();
        },
        error: (err: ApiError) => {
          this.busy.set(null);
          this.failed(err);
        },
      });
  }

  protected startPinnedEdit(): void {
    if (this.busy()) return;
    this.pinnedDraft.set(this.pinnedBody());
    this.editingPinned.set(true);
  }

  protected cancelPinnedEdit(): void {
    this.editingPinned.set(false);
    this.pinnedDraft.set(this.pinnedBody());
  }

  protected savePinned(): void {
    const rank = this.rank();
    const body = this.pinnedDraft().trim();
    if (!rank || !body || this.busy()) return;
    this.busy.set('pinned');
    this.error.set(null);
    this.notice.set(null);
    this.service
      .setPinned(rank, body)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(null);
          this.editingPinned.set(false);
          this.notice.set('Pinned welcome updated.');
          this.load();
        },
        error: (err: ApiError) => {
          this.busy.set(null);
          this.failed(err);
        },
      });
  }

  protected startDelete(message: RankGroupMessage): void {
    if (this.busy()) return;
    this.deleteTarget.set(message);
    this.scrollTo('message-action');
  }

  protected cancelDelete(): void {
    this.deleteTarget.set(null);
  }

  protected confirmDelete(): void {
    const rank = this.rank();
    const target = this.deleteTarget();
    if (!rank || !target || this.busy()) return;
    this.busy.set(`message:${target.id}`);
    this.error.set(null);
    this.notice.set(null);
    this.service
      .removeMessage(rank, target.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(null);
          this.deleteTarget.set(null);
          this.notice.set('Message removed.');
          this.load();
        },
        error: (err: ApiError) => {
          this.busy.set(null);
          this.failed(err);
        },
      });
  }

  protected setSideTab(tab: SideTab): void {
    this.sideTab.set(tab);
    this.cancelBan();
    this.cancelReportRemoval();
  }

  protected onMemberQuery(event: Event): void {
    this.memberQuery.set((event.target as HTMLInputElement).value);
  }

  protected clearMemberSearch(): void {
    this.memberQuery.set('');
  }

  protected setMemberRole(role: MemberRoleFilter): void {
    this.memberRole.set(role);
  }

  protected startBan(member: RankGroupMember): void {
    if (this.busy() || member.role === 'admin') return;
    this.cancelReportRemoval();
    this.banTarget.set(member);
    this.banReason.set('');
    this.scrollTo('ban-action');
  }

  protected cancelBan(): void {
    this.banTarget.set(null);
    this.banReason.set('');
  }

  protected confirmBan(): void {
    const rank = this.rank();
    const target = this.banTarget();
    if (!rank || !target || this.busy()) return;
    this.busy.set(`ban:${target.id}`);
    this.error.set(null);
    this.notice.set(null);
    this.service
      .ban(rank, target.id, this.banReason().trim())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(null);
          this.banTarget.set(null);
          this.banReason.set('');
          this.notice.set('Member banned. They were removed from the group.');
          this.load();
        },
        error: (err: ApiError) => {
          this.busy.set(null);
          this.failed(err);
        },
      });
  }

  protected unban(partnerId: string): void {
    const rank = this.rank();
    if (!rank || this.busy()) return;
    this.busy.set(`unban:${partnerId}`);
    this.error.set(null);
    this.notice.set(null);
    this.service
      .unban(rank, partnerId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(null);
          this.notice.set('Member unbanned. They will rejoin automatically when their level matches.');
          this.load();
        },
        error: (err: ApiError) => {
          this.busy.set(null);
          this.failed(err);
        },
      });
  }

  protected dismissReport(report: RankGroupReport): void {
    if (this.busy()) return;
    this.cancelReportRemoval();
    this.decideReport(report.id, 'dismiss', false, 'Report dismissed.');
  }

  protected startReportRemoval(report: RankGroupReport, banMember: boolean): void {
    if (this.busy()) return;
    this.cancelBan();
    this.reportTarget.set({ report, banMember });
    this.scrollTo('report-action');
  }

  protected cancelReportRemoval(): void {
    this.reportTarget.set(null);
  }

  protected confirmReportRemoval(): void {
    const target = this.reportTarget();
    if (!target) return;
    this.decideReport(target.report.id, 'remove', target.banMember, 'Report resolved.');
  }

  protected openMember(id: string): void {
    void this.router.navigate(['/members', id]);
  }

  protected groupUrl(groupId: string): string {
    return `${environment.platformUrl}/dashboard/messages?group=${encodeURIComponent(groupId)}`;
  }

  protected rankIcon(rank: RankGroupRank): string {
    if (rank === 'Partner') return 'person';
    if (rank === 'Builder') return 'construction';
    if (rank === 'Leader') return 'groups';
    return 'workspace_premium';
  }

  protected memberRoleLabel(role: 'admin' | 'member'): string {
    return role === 'admin' ? 'Admin' : 'Member';
  }

  private decideReport(
    reportId: string,
    decision: 'dismiss' | 'remove',
    banMember: boolean,
    success: string,
  ): void {
    const rank = this.rank();
    if (!rank || this.busy()) return;
    this.busy.set(`report:${reportId}`);
    this.error.set(null);
    this.notice.set(null);
    this.service
      .decideReport(rank, reportId, decision, banMember)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(null);
          this.reportTarget.set(null);
          this.notice.set(success);
          this.load();
        },
        error: (err: ApiError) => {
          this.busy.set(null);
          this.failed(err);
        },
      });
  }

  private failed(err: ApiError): void {
    const message = userError(err);
    this.error.set(message);
    this.snack.open(message, 'Close', { duration: 5000 });
  }

  private resetForRank(): void {
    this.loadRequest++;
    this.cancelDelete();
    this.cancelBan();
    this.cancelReportRemoval();
    this.detail.set(null);
    this.draft.set('');
    this.pinnedDraft.set('');
    this.editingPinned.set(false);
    this.memberQuery.set('');
    this.memberRole.set('all');
    this.sideTab.set('members');
    this.notice.set(null);
    this.error.set(null);
    this.loading.set(true);
  }

  private scrollTo(id: string): void {
    setTimeout(() => {
      if (typeof document === 'undefined') return;
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 0);
  }
}
