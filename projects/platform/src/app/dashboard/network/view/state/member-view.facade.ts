import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, distinctUntilChanged, forkJoin, map, of } from 'rxjs';
import { AnalyticsService } from '../../../../core/analytics/analytics.service';
import { OverviewEnvelope, TeamAnalytics } from '../../../../core/analytics/analytics.models';
import { GoalService } from '../../../../core/goals/goal.service';
import { Goal, GOAL_KIND_LABELS, GoalsEnvelope } from '../../../../core/goals/goal.models';
import { ApiError, userError } from '../../../../core/http/api-error';
import { PresenceStatus } from '../../../../core/presence/presence.service';
import { ViewAsService } from '../../../../core/viewas/viewas.service';
import { PeopleIdentityService, PersonIdentity } from '../../../../_common/services/people-identity.service';
import { LeadPipelineService } from '../../../partner/prospects/lead-pipeline/lead-pipeline.service';
import {
  ProspectLead,
  ProspectListEnvelope,
  ProspectStage,
  STAGE_ORDER,
  StuckEntry,
} from '../../../partner/prospects/lead-pipeline/lead.models';
import {
  NetworkNode,
  NetworkTreeEnvelope,
  UplineEnvelope,
} from '../../tree/network.models';
import { NetworkService } from '../../tree/network.service';
import { Member360 } from '../member-view.models';

const ID_RE = /^[a-fA-F0-9]{24}$/;

export interface MemberStageCount {
  stage: ProspectStage | string;
  count: number;
  width: number;
}

export interface MemberFunnelStep {
  stage: string;
  count: number;
  width: number;
  stepRate: number | null;
}

export interface MemberRiskView {
  label: string;
  tone: 'warn' | 'bad';
}

/**
 * Read-only member 360 store for the native member dossier.
 *
 * The audited `view-as` gate opens the session first, then every subject-scoped
 * read resolves independently so one failing panel never blanks the page.
 * Nothing here writes to the member's account.
 */
@Injectable()
export class MemberViewFacade {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly viewAs = inject(ViewAsService);
  private readonly network = inject(NetworkService);
  private readonly analytics = inject(AnalyticsService);
  private readonly goalsApi = inject(GoalService);
  private readonly pipeline = inject(LeadPipelineService);
  private readonly people = inject(PeopleIdentityService);
  private readonly destroyRef = inject(DestroyRef);

  private requestSeq = 0;

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly subjectId = signal('');
  readonly member = signal<Member360 | null>(null);
  readonly overview = signal<OverviewEnvelope['data'] | null>(null);
  readonly goals = signal<Goal[]>([]);
  readonly leads = signal<ProspectLead[]>([]);
  readonly prospectEnvelope = signal<ProspectListEnvelope | null>(null);
  readonly stuck = signal<StuckEntry[]>([]);
  readonly treeNode = signal<NetworkNode | null>(null);
  readonly uplineNode = signal<NetworkNode | null>(null);
  readonly identity = signal<PersonIdentity | null>(null);

  readonly displayName = computed(() => {
    const name = this.member()?.identity.name?.trim();
    return name || this.viewAs.viewingAs()?.name || 'Member';
  });
  readonly username = computed(() => this.member()?.identity.username ?? null);
  readonly avatarPhoto = computed(
    () => this.treeNode()?.profileImage ?? this.identity()?.photo ?? null,
  );
  readonly presence = computed<PresenceStatus>(() => this.identity()?.presence ?? null);
  readonly presenceLabel = computed(() => {
    if (this.presence() === 'online') return 'Online now';
    if (this.presence() === 'recent') return 'Active recently';
    return null;
  });
  readonly rank = computed(() => this.member()?.identity.commissionRank ?? 'Partner');
  readonly commissionDepth = computed(() => this.member()?.identity.commissionDepth ?? 1);
  readonly state = computed(() => this.member()?.identity.state ?? null);
  readonly email = computed(() => this.member()?.identity.email ?? null);
  readonly phone = computed(() => this.member()?.identity.phone ?? null);
  readonly role = computed(() => this.member()?.identity.role ?? 'member');
  readonly memberSince = computed(() => this.member()?.identity.createdAt ?? null);
  readonly journeyLevel = computed(() => this.member()?.journey.level ?? null);
  readonly relationLabel = computed(() => {
    const relation = this.viewAs.relation();
    if (relation === 'admin') return 'Admin view';
    if (relation === 'upline') return 'Upline view';
    return 'Read-only view';
  });

  readonly suspended = computed(() => this.member()?.identity.suspended === true);
  readonly dormant = computed(() => this.member()?.login.dormant30 === true);
  readonly standing = computed<{ label: string; tone: 'ok' | 'warn' | 'bad' }>(() => {
    if (this.suspended()) return { label: 'Suspended', tone: 'bad' };
    if (this.dormant()) return { label: 'Dormant 30d+', tone: 'warn' };
    return { label: 'Active', tone: 'ok' };
  });

  readonly risks = computed<MemberRiskView[]>(() =>
    (this.member()?.risks ?? []).map((risk) => ({
      label: risk.label,
      tone: risk.tone === 'bad' ? 'bad' : 'warn',
    })),
  );

  readonly walletBalance = computed(() => this.member()?.money.balance ?? 0);
  readonly moneyIn30d = computed(() => this.member()?.money.in30d ?? null);
  readonly transactionCount = computed(() => this.member()?.money.txCount ?? null);
  readonly recentTransactions = computed(() => (this.member()?.money.recent ?? []).slice(0, 4));

  readonly loginAge = computed(() => {
    const login = this.member()?.login;
    if (!login || login.neverSeen || login.daysSinceLogin === null) return 'Never signed in';
    if (login.daysSinceLogin <= 0) return 'Today';
    if (login.daysSinceLogin === 1) return 'Yesterday';
    if (login.daysSinceLogin < 30) return `${login.daysSinceLogin} days ago`;
    const months = Math.floor(login.daysSinceLogin / 30);
    return `${months} month${months === 1 ? '' : 's'} ago`;
  });
  readonly lastLoginAt = computed(() => this.member()?.login.lastLoginAt ?? null);
  readonly loginCount = computed(() => this.member()?.login.loginCount ?? 0);
  readonly lastDevice = computed(() => this.member()?.login.lastAgent ?? null);

  readonly uplineName = computed(() => this.member()?.upline?.name ?? this.uplineNode()?.name ?? null);
  readonly uplineUsername = computed(() => this.member()?.upline?.username ?? this.uplineNode()?.username ?? null);
  readonly uplinePhoto = computed(() => this.uplineNode()?.profileImage ?? null);

  readonly funnel = computed(() => this.overview()?.funnel ?? null);
  readonly team = computed<TeamAnalytics | null>(() => this.overview()?.team ?? null);
  readonly funnelEntered = computed(() => this.funnel()?.entered ?? 0);
  readonly funnelConverted = computed(() => this.funnel()?.converted ?? 0);
  readonly funnelRate = computed(() => this.funnel()?.overallRate ?? null);
  readonly funnelSteps = computed<MemberFunnelStep[]>(() => {
    const steps = this.funnel()?.steps ?? [];
    const max = Math.max(1, ...steps.map((step) => step.count));
    return steps.map((step) => ({
      stage: step.stage,
      count: step.count,
      width: step.count > 0 ? Math.max(5, Math.round((step.count / max) * 100)) : 0,
      stepRate: step.stepRate,
    }));
  });

  readonly downlineTotal = computed(() => this.treeNode()?.childCount ?? 0);
  readonly teamTotal = computed(() => this.team()?.downline.total ?? this.downlineTotal());
  readonly activeDownline = computed(() => this.team()?.downline.active ?? null);
  readonly activationRate = computed(() => {
    const rate = this.team()?.downline.activationRate;
    return rate === null || rate === undefined ? null : Math.round(rate * 100);
  });
  readonly healthScore = computed(() => {
    const score = this.team()?.health.score;
    return score === null || score === undefined ? null : Math.round(score);
  });
  readonly recruits = computed(() => this.team()?.recruits.current ?? 0);
  readonly teamVolume = computed(() => this.team()?.teamVolume.current ?? 0);
  readonly conversions = computed(() => this.team()?.conversions ?? 0);
  readonly recruitDelta = computed(() => this.delta(this.team()?.recruits.deltaPct));
  readonly volumeDelta = computed(() => this.delta(this.team()?.teamVolume.deltaPct));

  readonly pipelineTotal = computed(() => {
    const metaTotal = this.prospectEnvelope()?.meta?.total;
    return Number.isFinite(metaTotal) ? Number(metaTotal) : this.leads().length;
  });
  readonly stageCounts = computed<MemberStageCount[]>(() => {
    const counts = new Map<string, number>();
    for (const lead of this.leads()) {
      const stage = lead.status?.stage ?? 'New';
      counts.set(stage, (counts.get(stage) ?? 0) + 1);
    }
    const ordered: string[] = [...STAGE_ORDER, 'Closed'];
    const stages = ordered
      .filter((stage, index) => ordered.indexOf(stage) === index)
      .map((stage) => ({ stage, count: counts.get(stage) ?? 0 }))
      .filter((row) => row.count > 0);
    const max = Math.max(1, ...stages.map((row) => row.count));
    return stages.map((row) => ({
      ...row,
      width: Math.max(5, Math.round((row.count / max) * 100)),
    }));
  });
  readonly activeLeads = computed(() => this.member()?.growth.activeLeads ?? this.pipelineTotal());
  readonly stuckCount = computed(() => this.stuck().length);
  readonly stuckTop = computed(() => this.stuck().slice(0, 5));

  readonly goalsTotal = computed(() => this.goals().length);
  readonly goalsComplete = computed(() => this.goals().filter((goal) => goal.progress.complete).length);
  readonly goalsBehind = computed(() =>
    this.goals().filter((goal) => !goal.progress.complete && !goal.progress.onTrack).length,
  );
  readonly goalRows = computed(() => this.goals().slice(0, 4));

  constructor() {
    this.route.paramMap
      .pipe(
        map((params) => String(params.get('id') ?? '').trim()),
        distinctUntilChanged(),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((id) => this.load(id));
  }

  reload(): void {
    this.load(this.subjectId());
  }

  clearView(): void {
    this.viewAs.viewingAs.set(null);
    this.viewAs.relation.set(null);
    this.viewAs.error.set(null);
  }

  exitView(): void {
    this.viewAs.exit();
  }

  openTree(): void {
    void this.router.navigate(['/dashboard/network/tree']);
  }

  isCredit(kind: string, method: string): boolean {
    if (/debit|withdraw|purchase|fee|charge/i.test(kind)) return false;
    return /credit|deposit|refund|fund|release|commission|bonus|earning|reward|payout/i.test(
      `${kind} ${method}`,
    );
  }

  kindLabel(kind: string): string {
    return GOAL_KIND_LABELS[kind as keyof typeof GOAL_KIND_LABELS] ?? kind.replace(/_/g, ' ');
  }

  private load(id: string): void {
    if (!id || !ID_RE.test(id)) {
      this.error.set('Member not found — this reference is not valid.');
      this.loading.set(false);
      return;
    }

    this.subjectId.set(id);
    this.loading.set(true);
    this.error.set(null);
    this.resetData();
    const seq = ++this.requestSeq;

    const current = this.viewAs.viewingAs();
    if (current?.id === id) {
      this.fetch(id, seq);
      return;
    }

    this.clearView();
    this.viewAs.enter(id).subscribe({
      next: () => {
        if (seq === this.requestSeq) this.fetch(id, seq);
      },
      error: (err: ApiError) => {
        if (seq !== this.requestSeq) return;
        const message = userError(err);
        this.error.set(
          /permission|forbidden|downline|access/i.test(message)
            ? 'You do not have permission to view this member. Open a partner from your own downline, or ask an admin for access.'
            : message,
        );
        this.loading.set(false);
      },
    });
  }

  private fetch(id: string, seq: number): void {
    forkJoin({
      net360: this.network.member360(id).pipe(catchError(() => of(null))),
      tree: this.network.tree(id, 1).pipe(catchError(() => of(null))),
      upline: this.network.upline(id).pipe(catchError(() => of(null))),
      overview: this.analytics.overview(30, id).pipe(catchError(() => of(null))),
      goals: this.goalsApi.byPartner(id).pipe(catchError(() => of(null))),
      prospects: this.pipeline.listByPartner(id, { limit: 200 }).pipe(catchError(() => of(null))),
      stuck: this.pipeline.stuck(id).pipe(catchError(() => of(null))),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          if (seq !== this.requestSeq) return;
          const member = (res.net360 as { data?: Member360 } | null)?.data ?? null;
          if (!member?.identity) {
            this.error.set('We could not load this member profile. Check the connection and try again.');
            this.loading.set(false);
            return;
          }

          this.member.set(member);
          const tree = (res.tree as NetworkTreeEnvelope | null)?.data?.tree ?? null;
          this.treeNode.set(tree);
          const chain = (res.upline as UplineEnvelope | null)?.data?.chain ?? [];
          const parentId = member.upline?.id ?? '';
          this.uplineNode.set(
            chain.find((node) => node.id === parentId) ?? chain[0] ?? null,
          );
          this.overview.set((res.overview as OverviewEnvelope | null)?.data ?? null);
          this.goals.set((res.goals as GoalsEnvelope | null)?.data ?? []);
          const prospectEnvelope = (res.prospects as ProspectListEnvelope | null) ?? null;
          this.prospectEnvelope.set(prospectEnvelope);
          this.leads.set(prospectEnvelope?.data ?? []);
          this.stuck.set((res.stuck as { data?: StuckEntry[] } | null)?.data ?? []);
          this.loading.set(false);
          this.resolveIdentity(id, seq);
        },
        error: (err: ApiError) => {
          if (seq !== this.requestSeq) return;
          this.error.set(userError(err));
          this.loading.set(false);
        },
      });
  }

  private resolveIdentity(id: string, seq: number): void {
    this.people
      .resolve([id])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((identities) => {
        if (seq === this.requestSeq) this.identity.set(identities[id] ?? null);
      });
  }

  private resetData(): void {
    this.member.set(null);
    this.overview.set(null);
    this.goals.set([]);
    this.leads.set([]);
    this.prospectEnvelope.set(null);
    this.stuck.set([]);
    this.treeNode.set(null);
    this.uplineNode.set(null);
    this.identity.set(null);
  }

  private delta(value: number | null | undefined): number | null {
    return value === null || value === undefined || !Number.isFinite(value) ? null : value;
  }
}
