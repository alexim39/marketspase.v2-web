import { ChangeDetectionStrategy, Component, ElementRef, inject, viewChild } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ReactiveFormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { StatePanelComponent } from '@marketspase/shared/ui/state-panel/state-panel.component';
import { SignInFacade } from '../state/signin.facade';

/**
 * Partner sign-in desktop view.
 *
 * Session is the backend httpOnly cookie. Nothing is written to localStorage.
 */
@Component({
  selector: 'async-partner-signin-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, ReactiveFormsModule, RouterModule, StatePanelComponent],
  templateUrl: './partner-signin.component.html',
  styleUrls: ['./partner-signin.component.scss'],
})
export class PartnerSigninDesktopComponent {
  private readonly facade = inject(SignInFacade);

  protected readonly hide = this.facade.hide;
  protected readonly isSubmitting = this.facade.isSubmitting;
  protected readonly isResending = this.facade.isResending;
  protected readonly serverError = this.facade.serverError;
  protected readonly info = this.facade.info;
  protected readonly needsVerification = this.facade.needsVerification;
  protected readonly accessState = this.facade.accessState;
  protected readonly signInForm = this.facade.form;
  protected readonly emailInput = viewChild<ElementRef<HTMLInputElement>>('emailInput');

  protected get email() {
    return this.facade.email;
  }

  protected get password() {
    return this.facade.password;
  }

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

  protected scrollTop(): void {
    window.scrollTo({ top: 0, behavior: 'smooth' });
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
