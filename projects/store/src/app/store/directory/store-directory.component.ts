import { ChangeDetectionStrategy, Component } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { StoreDirectoryBase } from './store-directory.base';

/** Desktop store explorer: search, sidebar filters and a rich store grid. */
@Component({
  selector: 'async-store-directory',
  templateUrl: './store-directory.component.html',
  styleUrls: ['./store-directory.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, RouterModule],
})
export class StoreDirectoryComponent extends StoreDirectoryBase {}
