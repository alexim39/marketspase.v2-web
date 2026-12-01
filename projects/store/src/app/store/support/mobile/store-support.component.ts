import { ChangeDetectionStrategy, Component } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { StoreSupportBase } from '../store-support.base';

/** Native mobile help hub: search, quick topics, category rail and FAQ accordion. */
@Component({
  selector: 'async-store-support-mobile',
  templateUrl: './store-support.component.html',
  styleUrls: ['./store-support.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, RouterModule],
})
export class StoreSupportMobileComponent extends StoreSupportBase {}
