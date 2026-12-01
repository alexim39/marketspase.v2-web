import { ChangeDetectionStrategy, Component } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { StoreHomeBase } from '../store-home.base';

/** Native-style mobile storefront: search, category rail, store and product rails. */
@Component({
  selector: 'async-store-home-mobile',
  templateUrl: './store-home.component.html',
  styleUrls: ['./store-home.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, RouterModule],
})
export class StoreHomeMobileComponent extends StoreHomeBase {}
