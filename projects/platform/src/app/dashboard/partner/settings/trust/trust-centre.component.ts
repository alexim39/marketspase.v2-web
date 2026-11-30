import { ChangeDetectionStrategy, Component, OnInit, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { DeleteAccountComponent } from '../profile-mgr/delete-account.component';
import { TrustCentreFacade } from './trust-centre.facade';

/**
 * Trust & compliance centre — one place for identity, consent, statements,
 * data export, deletion and the plain-language earnings disclaimer.
 */
@Component({
  selector: 'async-trust-centre',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DeleteAccountComponent, MatIconModule, PageSkeletonComponent, RouterModule],
  providers: [TrustCentreFacade],
  templateUrl: './trust-centre.component.html',
  styleUrls: ['./trust-centre.component.scss'],
})
export class TrustCentreComponent implements OnInit {
  protected readonly facade = inject(TrustCentreFacade);

  ngOnInit(): void {
    this.facade.load();
  }
}
