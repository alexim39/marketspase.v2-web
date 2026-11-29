import { ChangeDetectionStrategy, Component, ElementRef, Injector, OnInit, inject, viewChild } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { MatBottomSheet, MatBottomSheetModule } from '@angular/material/bottom-sheet';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { RouterModule } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DestroyRef } from '@angular/core';
import { ErrorStateComponent } from '@marketspase/shared/ui/error-state/error-state.component';
import { MobilePageShellComponent } from '@marketspase/shared/ui/mobile-page-shell/mobile-page-shell.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { StoreCustomerLead } from '../../../../../core/store/store.models';
import { CustomerLeadsFacade, CustomerSegment } from '../state/customer-leads.facade';
import { CustomerCardMobileComponent } from './customer-card.component';
import { CustomerDetailSheetComponent } from './detail-sheet.component';
import { CustomerFilterSheetComponent } from './filter-sheet.component';

/** Native mobile customer book — pulse, segments, cards and profile sheet. */
@Component({
  selector: 'async-customer-leads-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CurrencyPipe,
    CustomerCardMobileComponent,
    ErrorStateComponent,
    MatBottomSheetModule,
    MatDialogModule,
    MatIconModule,
    MatMenuModule,
    MobilePageShellComponent,
    PageSkeletonComponent,
    RouterModule,
  ],
  templateUrl: './customer-leads.component.html',
  styleUrls: ['./customer-leads.component.scss'],
})
export class CustomerLeadsMobileComponent implements OnInit {
  protected readonly facade = inject(CustomerLeadsFacade);
  private readonly dialog = inject(MatDialog);
  private readonly bottomSheet = inject(MatBottomSheet);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('searchInput');

  ngOnInit(): void {
    this.facade.ensureLoaded();
  }

  protected load(): void {
    this.facade.load();
  }

  protected onSearch(value: string): void {
    this.facade.onSearch(value);
  }

  protected clearSearch(): void {
    this.facade.onSearch('');
  }

  protected focusSearch(): void {
    const input = this.searchInput()?.nativeElement;
    if (!input) return;
    input.scrollIntoView({ block: 'center', behavior: 'smooth' });
    input.focus({ preventScroll: true });
  }

  protected setStatus(value: string): void {
    this.facade.setStatus(value);
  }

  protected setSegment(value: CustomerSegment): void {
    this.facade.setSegment(value);
  }

  protected resetFilters(): void {
    this.facade.resetFilters();
  }

  protected loadMore(): void {
    this.facade.loadMore();
  }

  protected openFilters(): void {
    this.bottomSheet.open(CustomerFilterSheetComponent, {
      panelClass: 'ms-filter-sheet-panel',
      injector: this.injector,
      autoFocus: 'dialog',
      restoreFocus: true,
    });
  }

  protected openCustomer(row: StoreCustomerLead): void {
    this.facade.select(row);
    this.dialog.open(CustomerDetailSheetComponent, {
      panelClass: 'ms-customer-detail-dialog',
      injector: this.injector,
      width: '100%',
      height: '100%',
      maxWidth: '100vw',
      maxHeight: '100vh',
      autoFocus: 'dialog',
      restoreFocus: true,
    }).afterClosed().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.facade.selected.set(null);
      this.facade.notice.set(null);
    });
  }
}
