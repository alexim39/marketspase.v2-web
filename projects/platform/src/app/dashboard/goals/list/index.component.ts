import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { DeviceService } from '@marketspase/shared/core/ui/device.service';
import { GoalsDesktopComponent } from './desktop/goals.component';
import { GoalsMobileComponent } from './mobile/goals.component';
import { GoalsFacade } from './state/goals.facade';

@Component({
  selector: 'async-goals-index',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GoalsDesktopComponent, GoalsMobileComponent],
  providers: [GoalsFacade],
  template: `
    @if (device.isMobileView()) {
      <async-goals-mobile />
    } @else {
      <async-goals-desktop />
    }
  `,
})
export class GoalsIndexComponent {
  protected readonly device = inject(DeviceService);
}
