import { ChangeDetectionStrategy, Component } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { StoreCartBase } from './cart-page.base';

/** Desktop cart: order review, line-item controls and a sticky summary. */
@Component({
  selector: 'async-store-cart',
  templateUrl: './cart.component.html',
  styleUrls: ['./cart.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, MatIconModule, RouterModule],
})
export class StoreCartComponent extends StoreCartBase {}
