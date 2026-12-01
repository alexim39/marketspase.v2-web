import { ChangeDetectionStrategy, Component } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { StoreHomeBase } from './store-home.base';

/** Desktop marketplace home: search, categories, stores and featured products. */
@Component({
  selector: 'async-store-home',
  templateUrl: './store-home.component.html',
  styleUrls: ['./store-home.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, RouterModule],
})
export class StoreHomeComponent extends StoreHomeBase {}
