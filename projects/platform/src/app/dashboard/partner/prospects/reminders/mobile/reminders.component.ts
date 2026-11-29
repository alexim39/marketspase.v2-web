import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { ErrorStateComponent } from '@marketspase/shared/ui/error-state/error-state.component';
import { MobilePageShellComponent } from '@marketspase/shared/ui/mobile-page-shell/mobile-page-shell.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { AvatarComponent } from '../../../../../_common/avatar.component';
import {
  PeopleIdentityService,
  PersonIdentity,
} from '../../../../../_common/services/people-identity.service';
import { PresenceStatus } from '../../../../../core/presence/presence.service';
import { STAGE_TONE, type ProspectStage, type ReminderEntry } from '../../lead-pipeline/lead.models';
import { RemindersFacade } from '../state/reminders.facade';

type ReminderFilter = 'all' | 'overdue' | 'today' | 'upcoming';

/** Native mobile follow-up reminders. */
@Component({
  selector: 'async-reminders-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    MatIconModule,
    RouterModule,
    ErrorStateComponent,
    MobilePageShellComponent,
    PageSkeletonComponent,
    AvatarComponent,
  ],
  templateUrl: './reminders.component.html',
  styleUrls: ['./reminders.component.scss'],
})
export class RemindersMobileComponent implements OnInit {
  private readonly facade = inject(RemindersFacade);
  private readonly people = inject(PeopleIdentityService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = this.facade.loading;
  protected readonly error = this.facade.error;
  protected readonly data = this.facade.data;
  protected readonly query = this.facade.query;
  protected readonly filter = this.facade.filter;
  protected readonly stats = this.facade.stats;
  protected readonly focus = this.facade.focus;
  protected readonly filteredGroups = this.facade.filteredGroups;
  protected readonly identities = signal<Record<string, PersonIdentity>>({});

  protected readonly filteredCount = computed(() =>
    this.filteredGroups().reduce((sum, group) => sum + group.items.length, 0));

  protected readonly filterTitle = computed(() => {
    switch (this.filter()) {
      case 'overdue': return 'Overdue promises';
      case 'today': return 'Due today';
      case 'upcoming': return 'Coming up';
      default: return 'All promises';
    }
  });

  constructor() {
    effect(() => {
      const d = this.data();
      if (!d) return;
      const ids = [...d.overdue, ...d.today, ...d.upcoming]
        .map((entry) => entry.convertedPartnerId)
        .filter((id): id is string => Boolean(id));
      if (ids.length === 0) return;
      this.people.resolve(ids)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe((map) => this.identities.update((current) => ({ ...current, ...map })));
    });
  }

  ngOnInit(): void {
    this.facade.ensureLoaded();
  }

  protected reload(): void { this.facade.reload(); }
  protected setFilter(filter: ReminderFilter): void { this.facade.filter.set(filter); }
  protected onSearch(value: string): void { this.facade.query.set(value); }
  protected clearFilters(): void {
    this.facade.query.set('');
    this.facade.filter.set('all');
  }

  protected photoOf(entry: ReminderEntry): string | null {
    const id = entry.convertedPartnerId;
    return id ? this.identities()[id]?.photo ?? null : null;
  }

  protected presenceOf(entry: ReminderEntry): PresenceStatus {
    const id = entry.convertedPartnerId;
    return id ? this.identities()[id]?.presence ?? null : null;
  }

  protected stageTone(stage: string | undefined): string {
    return STAGE_TONE[(stage ?? 'New') as ProspectStage] ?? 'dp-status--neutral';
  }

  protected dueLabel(entry: ReminderEntry, bucket: 'overdue' | 'today' | 'upcoming'): string {
    if (bucket === 'overdue') return `${entry.daysOverdue}d late`;
    if (bucket === 'today') return 'Today';
    return 'Upcoming';
  }
}
