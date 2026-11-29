import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  output,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { ErrorStateComponent } from '@marketspase/shared/ui/error-state/error-state.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { AvatarComponent } from '../../../../../../_common/avatar.component';
import { PartnerInterface } from '../../../../../../_common/services/partner.service';
import { ContactListQuery, ContactListStats, ProspectContact } from '../contacts.service';
import {
  buildContactsWorkspaceContext,
  ContactsWorkspaceContext,
} from '../contacts-workspace.context';
import { ContactsDesktopFacade } from './contacts-desktop.facade';
import { ContactsOverviewDesktopComponent } from './contacts-overview.component';
import { ContactsPipelineDesktopComponent } from './contacts-pipeline.component';
import { ContactsProspectsDesktopComponent } from './contacts-prospects.component';
import { ContactsToolsDesktopComponent } from './contacts-tools.component';

const EMPTY_STATS: ContactListStats = {
  total: 0, attention: 0, unworked: 0, hot: 0, converted: 0, archived: 0,
};

/**
 * Desktop partner prospect workspace.
 *
 * A coaching cockpit in the same shape as My Store: partner hero, live KPIs,
 * sticky section tabs and focused overview/prospects/pipeline/tools sections.
 */
@Component({
  selector: 'async-my-partners-contacts-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ContactsDesktopFacade],
  imports: [
    AvatarComponent,
    ContactsOverviewDesktopComponent,
    ContactsPipelineDesktopComponent,
    ContactsProspectsDesktopComponent,
    ContactsToolsDesktopComponent,
    DatePipe,
    ErrorStateComponent,
    MatIconModule,
    PageSkeletonComponent,
    RouterModule,
  ],
  templateUrl: './contacts.component.html',
  styleUrls: ['./contacts.component.scss'],
})
export class MyPartnersContactsDesktopComponent {
  readonly partner = input<PartnerInterface | null>(null);
  readonly myPartner = input<PartnerInterface | null>(null);
  readonly items = input<ProspectContact[]>([]);
  readonly total = input(0);
  readonly serverStats = input<ContactListStats | null>(null);
  readonly loadingList = input(false);
  readonly canViewContact = input(true);
  readonly loading = input(false);
  readonly error = input<string | null>(null);
  readonly listError = input<string | null>(null);
  readonly contactsReady = input(false);
  readonly ownerId = input('');

  readonly queryChange = output<ContactListQuery>();
  readonly refreshRequest = output<void>();
  readonly retryRequest = output<void>();

  protected readonly facade = inject(ContactsDesktopFacade);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly context = computed<ContactsWorkspaceContext>(() =>
    buildContactsWorkspaceContext({
      myPartner: this.myPartner(),
      ownerId: this.ownerId(),
      canViewContact: this.canViewContact(),
      loading: this.loading(),
      loadingList: this.loadingList(),
      error: this.error(),
      listError: this.listError(),
      contactsReady: this.contactsReady(),
      responded: this.serverStats() !== null,
      stats: this.serverStats() ?? EMPTY_STATS,
      total: this.total(),
      items: this.items(),
    }),
  );

  constructor() {
    effect(() => {
      const ownerId = String(this.ownerId() || this.myPartner()?._id || '');
      this.facade.setOwner(ownerId);
    });

    this.facade.queryRequests
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((query) => this.queryChange.emit(query));
    this.facade.refreshRequests
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.refreshRequest.emit());
    this.facade.retryRequests
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.retryRequest.emit());
  }
}
