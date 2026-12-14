import { ChangeDetectionStrategy, Component, inject, OnInit } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { MobilePageShellComponent } from '@marketspase/shared/ui/mobile-page-shell/mobile-page-shell.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { MyStoreFacade } from '../state/my-store.facade';
import { StoreListingsComponent } from './store-listings.component';
import { StoreOverviewComponent } from './store-overview.component';
import { StoreFeedbackComponent } from '../components/store-feedback.component';
import { StoreReceiptsComponent } from './store-receipts.component';
import { StoreSettingsComponent } from './store-settings.component';

/**
 * Native mobile My Store workspace.
 *
 * The page frame owns store identity, stats, section navigation and the settings
 * save bar. Each section is a focused child component sharing the store facade.
 */
@Component({
  selector: 'async-my-store-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatButtonModule,
    MatIconModule,
    MobilePageShellComponent,
    PageSkeletonComponent,
    RouterModule,
    StoreListingsComponent,
    StoreOverviewComponent,
    StoreFeedbackComponent,
    StoreReceiptsComponent,
    StoreSettingsComponent,
  ],
  templateUrl: './my-store.component.html',
  styleUrls: ['./my-store.component.scss'],
})
export class MyStoreMobileComponent implements OnInit {
  private readonly facade = inject(MyStoreFacade);

  protected readonly loading = this.facade.loading;
  protected readonly saving = this.facade.saving;
  protected readonly error = this.facade.error;
  protected readonly store = this.facade.store;
  protected readonly counts = this.facade.counts;
  protected readonly pendingQuestionCount = this.facade.pendingQuestionCount;
  protected readonly tab = this.facade.tab;
  protected readonly isPartner = this.facade.isPartner;
  protected readonly kycReady = this.facade.kycReady;
  protected readonly storeUrl = this.facade.storeUrl;

  ngOnInit(): void { this.facade.ensureLoaded(); }

  protected setTab(tab: Parameters<MyStoreFacade['setTab']>[0]): void { this.facade.setTab(tab); }
  protected reload(): void { this.facade.reload(); }
  protected copyStoreLink(): void { this.facade.copyStoreLink(); }
  protected copyLeadPageLink(): void { this.facade.copyLeadPageLink(); }
  protected imageUrl(image: string): string { return this.facade.imageUrl(image); }
  protected saveSettings(): void { this.facade.saveSettings(); }
  protected setStoreStatus(status: 'draft' | 'published'): void { this.facade.setStoreStatus(status); }
}
