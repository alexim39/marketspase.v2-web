import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { DatePipe, DecimalPipe, LowerCasePipe } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, forkJoin, of } from 'rxjs';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { ErrorStateComponent } from '@marketspase/shared/ui/error-state/error-state.component';
import { MobilePageShellComponent } from '@marketspase/shared/ui/mobile-page-shell/mobile-page-shell.component';
import { AvatarComponent } from '../../../../../../_common/avatar.component';
import { PartnerInterface, PartnerService } from '../../../../../../_common/services/partner.service';
import { PeopleIdentityService, PersonIdentity } from '../../../../../../_common/services/people-identity.service';
import { PresenceStatus } from '../../../../../../core/presence/presence.service';
import { publicStorefrontUrl } from '../../../../../../core/store/public-links';
import { LeadPipelineService } from '../../../../prospects/lead-pipeline/lead-pipeline.service';
import { ActivationBoardItem, StuckEntry } from '../../../../prospects/lead-pipeline/lead.models';
import { ProgressionService } from '../../../../../../core/progression/progression.service';
import { Journey, TRAINING_TRACK } from '../../../../../../core/progression/progression.models';
import { GoalService } from '../../../../../../core/goals/goal.service';
import { Goal } from '../../../../../../core/goals/goal.models';
import { ViewAsService } from '../../../../../../core/viewas/viewas.service';
import { PartnerBusinessKpiComponent } from '../partner-business-kpi.component';
import { MyPartnersService } from '../../my-partners.service';

/** Native mobile partner dossier. */
@Component({
  selector: 'async-my-partner-support-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MyPartnersService],
  imports: [
    AvatarComponent,
    DatePipe,
    DecimalPipe,
    ErrorStateComponent,
    LowerCasePipe,
    MatIconModule,
    MatMenuModule,
    MobilePageShellComponent,
    PageSkeletonComponent,
    PartnerBusinessKpiComponent,
    RouterModule,
  ],
  templateUrl: './support.component.html',
  styleUrls: ['./support.component.scss'],
})
export class MyPartnerSupportMobileComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly partnersApi = inject(MyPartnersService);
  private readonly partnerService = inject(PartnerService);
  private readonly leads = inject(LeadPipelineService);
  private readonly progress = inject(ProgressionService);
  private readonly goalsApi = inject(GoalService);
  private readonly people = inject(PeopleIdentityService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly viewAs = inject(ViewAsService);

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly myPartner = signal<PartnerInterface | null>(null);
  protected readonly downline = signal<PartnerInterface[]>([]);
  protected readonly currentPartner = signal<PartnerInterface | null>(null);
  protected readonly supportInfo = signal<ActivationBoardItem | null>(null);
  protected readonly journey = signal<Journey | null>(null);
  protected readonly goals = signal<Goal[]>([]);
  protected readonly stuck = signal<StuckEntry[]>([]);
  protected readonly showKpi = signal(false);
  protected readonly identity = signal<PersonIdentity | null>(null);
  protected readonly trainingTrack = TRAINING_TRACK;

  protected readonly memberId = computed(() =>
    String((this.myPartner() as { _id?: unknown } | null)?._id ?? ''));

  protected readonly avatarPhoto = computed(() =>
    this.myPartner()?.profileImage ?? this.identity()?.photo ?? null);

  protected readonly presence = computed<PresenceStatus>(() => this.identity()?.presence ?? null);

  protected readonly presenceLabel = computed(() => {
    if (this.presence() === 'online') return 'Online now';
    if (this.presence() === 'recent') return 'Active recently';
    return null;
  });

  protected readonly displayName = computed(() => {
    const p = this.myPartner();
    if (!p) return 'Partner';
    return `${p.name ?? ''} ${p.surname ?? ''}`.trim() || p.username || 'Partner';
  });

  protected readonly atRisk = computed(() => this.supportInfo()?.playbook?.atRisk === true);

  protected readonly trainingCount = computed(() =>
    ['ipo', 'qsg', 'smo'].filter((key) => this.trainingDone(key)).length);

  protected readonly goalsComplete = computed(() =>
    this.goals().filter((goal) => goal.progress.complete).length);

  ngOnInit(): void {
    this.partnerService.getSharedPartnerData$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((partner) => this.currentPartner.set(partner as PartnerInterface));
    this.load();
  }

  protected reload(): void {
    this.load();
  }

  protected back(): void {
    void this.router.navigateByUrl('/dashboard/mentorship/partners/my-partners');
  }

  protected chat(): void {
    const id = this.memberId();
    if (!id) return;
    void this.router.navigate(['/dashboard/messages'], {
      queryParams: { chat: id, chatName: this.displayName() },
    });
  }

  protected viewContactList(): void {
    const id = this.memberId();
    if (!id) return;
    void this.router.navigate(['/dashboard/mentorship/partners/my-partners/contacts', id]);
  }

  protected canViewContact(): boolean {
    const me = this.currentPartner()?._id ? String(this.currentPartner()?._id) : '';
    const mine = this.memberId();
    if (!me || !mine) return false;
    if (me === mine) return true;
    if (String(this.currentPartner()?.role ?? '').toLowerCase() === 'admin') return true;
    const raw = (this.myPartner() as unknown as { partnerOf?: unknown })?.partnerOf;
    const upline = raw != null && typeof raw === 'object'
      ? String((raw as { _id?: unknown })._id ?? '')
      : String(raw ?? '');
    return !!upline && upline === me;
  }

  protected publicLink(): string {
    const handle = String(
      (this.myPartner() as unknown as { storeSlug?: string })?.storeSlug
      ?? this.myPartner()?.username
      ?? '',
    ).toLowerCase();
    return publicStorefrontUrl(handle);
  }

  protected trainingDone(key: string): boolean {
    const stamp = (this.journey()?.milestones?.[key] ?? {}) as { done?: boolean };
    return stamp.done === true;
  }

  protected checkinLabel(kind: string | null | undefined): string {
    if (kind === 'welcome') return 'Welcome call';
    if (kind === 'day3') return 'Day 3 check-in';
    if (kind === 'day7') return 'Day 7 review';
    return 'Check-in';
  }

  protected checklistPercent(done: number, total: number): number {
    return total > 0 ? Math.round((done / total) * 100) : 0;
  }

  private load(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) {
      this.error.set('Member not found.');
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    this.identity.set(null);
    forkJoin({
      partner: this.partnersApi.getPartnerById(id, { maskContacts: true }),
      downline: this.partnersApi.getPartnersOf(id, { maskContacts: true }),
      board: this.leads.activationBoard().pipe(catchError(() => of(null))),
      journey: this.progress.byMember(id).pipe(catchError(() => of(null))),
      goals: this.goalsApi.byPartner(id).pipe(catchError(() => of(null))),
      stuck: this.leads.stuck(id).pipe(catchError(() => of(null))),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          const partner = (res.partner?.data ?? null) as PartnerInterface | null;
          this.myPartner.set(partner);
          this.downline.set((res.downline?.data ?? []) as PartnerInterface[]);
          const items = res.board?.data?.items ?? [];
          this.supportInfo.set(items.find((item) => String(item.partnerId) === id) ?? null);
          this.journey.set(res.journey?.data ?? null);
          this.goals.set(res.goals?.data ?? []);
          this.stuck.set(res.stuck?.data ?? []);
          this.loading.set(false);
          this.resolveIdentity(id);
        },
        error: () => {
          this.error.set('This member could not be loaded — they may have been reassigned.');
          this.loading.set(false);
        },
      });
  }

  private resolveIdentity(id: string): void {
    this.people.resolve([id])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((identity) => this.identity.set(identity[id] ?? null));
  }
}
