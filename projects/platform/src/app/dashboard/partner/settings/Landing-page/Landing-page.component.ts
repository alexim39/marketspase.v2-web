import { ChangeDetectionStrategy, Component } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { LandingPageEditorBase } from './landing-page.base';
import { LandingPagePreviewComponent } from './landing-page-preview.component';

/**
 * Desktop personal lead-page workspace — guided setup, live preview and a
 * single save for every public-page field.
 */
@Component({
  selector: 'async-landing-page-setting',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LandingPagePreviewComponent, MatIconModule, ReactiveFormsModule, RouterModule],
  templateUrl: './Landing-page.component.html',
  styleUrls: ['./Landing-page.component.scss'],
})
export class LandingPageSettingComponent extends LandingPageEditorBase {}
