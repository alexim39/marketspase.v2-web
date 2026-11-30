import { ChangeDetectionStrategy, Component } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { LandingPageEditorBase } from '../landing-page.base';
import { LandingPagePreviewComponent } from '../landing-page-preview.component';

/** Native mobile setup flow for the public lead page. */
@Component({
  selector: 'async-landing-page-setting-mobile',
  changeDetection: ChangeDetectionStrategy.Default,
  imports: [LandingPagePreviewComponent, MatIconModule, ReactiveFormsModule, RouterModule],
  templateUrl: './Landing-page.component.html',
  styleUrls: ['./Landing-page.component.scss'],
})
export class LandingPageSettingMobileComponent extends LandingPageEditorBase {}
