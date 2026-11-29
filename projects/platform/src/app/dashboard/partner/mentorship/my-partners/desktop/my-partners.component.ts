import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { ErrorStateComponent } from '@marketspase/shared/ui/error-state/error-state.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { MyPartnersFacade, PartnerDirectoryFilter } from '../state/my-partners.facade';
import { PartnerCardDesktopComponent } from './partner-card.component';

/** Native desktop direct-partner directory. */
@Component({
  selector: 'async-my-partners-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ErrorStateComponent,
    MatIconModule,
    PageSkeletonComponent,
    PartnerCardDesktopComponent,
    RouterModule,
  ],
  templateUrl: './my-partners.component.html',
  styleUrls: ['./my-partners.component.scss'],
})
export class MyPartnersDesktopComponent {
  protected readonly facade = inject(MyPartnersFacade);

  constructor() {
    this.facade.ensureLoaded();
  }

  protected reload(): void {
    this.facade.reload();
  }

  protected onSearch(event: Event): void {
    this.facade.applyFilter((event.target as HTMLInputElement).value);
  }

  protected setStatus(value: PartnerDirectoryFilter): void {
    this.facade.setStatus(value);
  }

  protected clearFilters(): void {
    this.facade.clearFilters();
  }

  protected prevPage(): void {
    this.facade.prevPage();
  }

  protected nextPage(): void {
    this.facade.nextPage();
  }
}
