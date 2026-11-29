import { ChangeDetectionStrategy, Component, ElementRef, inject, viewChild } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { RouterModule } from '@angular/router';
import { ErrorStateComponent } from '@marketspase/shared/ui/error-state/error-state.component';
import { MobilePageShellComponent } from '@marketspase/shared/ui/mobile-page-shell/mobile-page-shell.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { MyPartnersFacade, PartnerDirectoryFilter } from '../state/my-partners.facade';
import { PartnerCardMobileComponent } from './partner-card.component';

/** Native mobile direct-partner directory. */
@Component({
  selector: 'async-my-partners-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ErrorStateComponent,
    MatIconModule,
    MatMenuModule,
    MobilePageShellComponent,
    PageSkeletonComponent,
    PartnerCardMobileComponent,
    RouterModule,
  ],
  templateUrl: './my-partners.component.html',
  styleUrls: ['./my-partners.component.scss'],
})
export class MyPartnersMobileComponent {
  protected readonly facade = inject(MyPartnersFacade);
  private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('searchInput');

  constructor() {
    this.facade.ensureLoaded();
  }

  protected focusSearch(): void {
    const input = this.searchInput()?.nativeElement;
    if (!input) return;
    input.scrollIntoView({ block: 'center', behavior: 'smooth' });
    input.focus({ preventScroll: true });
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

  protected reload(): void {
    this.facade.reload();
  }

  protected prevPage(): void {
    this.facade.prevPage();
  }

  protected nextPage(): void {
    this.facade.nextPage();
  }
}
