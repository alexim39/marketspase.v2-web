import { ChangeDetectionStrategy, Component } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterModule } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { VerificationBase } from '../verification.base';

/** Native mobile verification journey. */
@Component({
  selector: 'async-verification-mobile',
  changeDetection: ChangeDetectionStrategy.Default,
  imports: [DatePipe, MatIconModule, PageSkeletonComponent, RouterModule],
  templateUrl: './verification-mobile.component.html',
  styleUrls: ['./verification-mobile.component.scss'],
})
export class VerificationMobileComponent extends VerificationBase {}
