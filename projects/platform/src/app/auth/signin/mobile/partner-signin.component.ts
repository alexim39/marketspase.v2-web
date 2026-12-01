import { ChangeDetectionStrategy, Component, ElementRef, inject, viewChild } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ReactiveFormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { ThemeService } from '@marketspase/shared/core/ui/theme.service';
import { BrandLogoComponent } from '@marketspase/shared/ui/brand-logo/brand-logo.component';
import { StatePanelComponent } from '@marketspase/shared/ui/state-panel/state-panel.component';
import { SignInFacade } from '../state/signin.facade';

/** Native mobile sign-in view. */
@Component({
  selector: 'async-partner-signin-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BrandLogoComponent,
    MatIconModule,
    ReactiveFormsModule,
    RouterModule,
    StatePanelComponent,
  ],
  templateUrl: './partner-signin.component.html',
  styleUrls: ['./partner-signin.component.scss'],
})
export class PartnerSigninMobileComponent {
  private readonly facade = inject(SignInFacade);
  private readonly themes = inject(ThemeService);

  protected readonly theme = this.themes.theme;
  protected readonly hide = this.facade.hide;
  protected readonly isSubmitting = this.facade.isSubmitting;
  protected readonly isResending = this.facade.isResending;
  protected readonly serverError = this.facade.serverError;
  protected readonly info = this.facade.info;
  protected readonly needsVerification = this.facade.needsVerification;
  protected readonly accessState = this.facade.accessState;
  protected readonly signInForm = this.facade.form;
  protected readonly emailInput = viewChild<ElementRef<HTMLInputElement>>('emailInput');

  protected invalid(name: string): boolean {
    const control = this.signInForm.get(name);
    return !!control && control.invalid && control.touched;
  }

  protected onSubmit(): void {
    this.facade.onSubmit();
    if (this.signInForm.invalid) {
      requestAnimationFrame(() => {
        document.querySelector('.field.is-invalid')
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    }
  }

  protected focusSignIn(): void {
    const input = this.emailInput()?.nativeElement;
    if (!input) return;
    input.focus({ preventScroll: true });
    input.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  protected resendVerification(): void {
    this.facade.resendVerification();
  }
}
