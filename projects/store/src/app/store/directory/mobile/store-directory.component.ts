import { ChangeDetectionStrategy, Component } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { StoreDirectoryBase } from '../store-directory.base';

/** Native mobile store finder: search, category rail, sort and store cards. */
@Component({
  selector: 'async-store-directory-mobile',
  templateUrl: './store-directory.component.html',
  styleUrls: ['./store-directory.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, RouterModule],
})
export class StoreDirectoryMobileComponent extends StoreDirectoryBase {}
