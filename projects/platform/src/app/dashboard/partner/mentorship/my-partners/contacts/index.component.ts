import { ChangeDetectionStrategy, Component } from '@angular/core';
import { MyPartnersContactsContainerComponent } from './contacts-container.component';

/** Partner prospect book route — responsive shell owned by the container. */
@Component({
  selector: 'async-my-partners-contacts-index',
  changeDetection: ChangeDetectionStrategy.Default,
  imports: [MyPartnersContactsContainerComponent],
  template: `<async-manage-contacts-container />`,
})
export class MyPartnersContactsIndexComponent {}
