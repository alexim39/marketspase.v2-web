import { Routes } from '@angular/router';
import { WalletDashboardIndexComponent } from './dashboard/index.component';
import { WalletHistoryIndexComponent } from './history/index.component';
import { WalletDepositIndexComponent } from './deposit/index.component';
import { WalletDepositResultIndexComponent } from './deposit/result/index.component';
import { WalletTransferComponent } from './transfer/index.component';

export const WalletRoutes: Routes = [
  {
    path: 'send',
    component: WalletTransferComponent,
    title: 'Send Money - Transfer cash to a MarketSpase member',
  },
  {
    path: '',
    component: WalletDashboardIndexComponent,
    title: 'Wallet - Balance, commissions and cash flow',
  },
  {
    path: 'history',
    component: WalletHistoryIndexComponent,
    title: 'Transaction History - Every naira',
  },
  {
    path: 'deposit',
    component: WalletDepositIndexComponent,
    title: 'Deposit Funds - Top up your wallet',
  },
  {
    path: 'deposit/result',
    component: WalletDepositResultIndexComponent,
    title: 'Deposit Result - Payment confirmation',
  },
];
