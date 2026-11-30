import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { ErrorStateComponent } from '@marketspase/shared/ui/error-state/error-state.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { CompensationFacade } from '../state/compensation.facade';
import { CompBonusesDesktopComponent } from './comp-bonuses.component';
import { CompLedgerDesktopComponent } from './comp-ledger.component';
import { CompOverviewDesktopComponent } from './comp-overview.component';
import { CompPlanDesktopComponent } from './comp-plan.component';

/** Desktop compensation command centre. */
@Component({
  selector: 'async-compensation-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CompBonusesDesktopComponent,
    CompLedgerDesktopComponent,
    CompOverviewDesktopComponent,
    CompPlanDesktopComponent,
    ErrorStateComponent,
    MatIconModule,
    PageSkeletonComponent,
    RouterModule,
  ],
  templateUrl: './compensation.component.html',
  styleUrls: ['./compensation.component.scss'],
})
export class CompensationDesktopComponent {
  protected readonly facade = inject(CompensationFacade);

  constructor() { this.facade.ensureLoaded(); }
}
