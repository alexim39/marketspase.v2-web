import { ChangeDetectionStrategy, Component } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { StoreSupportBase } from './store-support.base';

/** Desktop support workspace: search, topics, filters and expandable answers. */
@Component({
  selector: 'async-store-support',
  templateUrl: './store-support.component.html',
  styleUrls: ['./store-support.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, RouterModule],
})
export class StoreSupportComponent extends StoreSupportBase {}
