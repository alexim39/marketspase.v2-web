import { ChangeDetectionStrategy, Component } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { StoreCartBase } from '../cart-page.base';

/** Native mobile bag: line items, summary and a persistent checkout bar. */
@Component({
  selector: 'async-store-cart-mobile',
  templateUrl: './cart.component.html',
  styleUrls: ['./cart.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, MatIconModule, RouterModule],
})
export class StoreCartMobileComponent extends StoreCartBase {}
