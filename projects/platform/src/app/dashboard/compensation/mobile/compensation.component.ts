import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { RouterModule } from '@angular/router';
import { ErrorStateComponent } from '@marketspase/shared/ui/error-state/error-state.component';
import { MobilePageShellComponent } from '@marketspase/shared/ui/mobile-page-shell/mobile-page-shell.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { CompensationFacade } from '../state/compensation.facade';
import { CompBonusesMobileComponent } from './comp-bonuses.component';
import { CompLedgerMobileComponent } from './comp-ledger.component';
import { CompOverviewMobileComponent } from './comp-overview.component';
import { CompPlanMobileComponent } from './comp-plan.component';

/** Native mobile compensation workspace. */
@Component({
  selector: 'async-compensation-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CompBonusesMobileComponent,
    CompLedgerMobileComponent,
    CompOverviewMobileComponent,
    CompPlanMobileComponent,
    ErrorStateComponent,
    MatIconModule,
    MatMenuModule,
    MobilePageShellComponent,
    PageSkeletonComponent,
    RouterModule,
  ],
  templateUrl: './compensation.component.html',
  styleUrls: ['./compensation.component.scss'],
})
export class CompensationMobileComponent {
  protected readonly facade = inject(CompensationFacade);

  constructor() { this.facade.ensureLoaded(); }
}
