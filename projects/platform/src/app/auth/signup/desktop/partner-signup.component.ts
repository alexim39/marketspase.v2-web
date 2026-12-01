import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { ReactiveFormsModule } from '@angular/forms';
import { SignUpFacade } from '../state/signup.facade';

/**
 * Partner signup desktop view.
 *
 * Open registration: no reservation code. New accounts are unverified and
 * receive a single-use verification link before sign-in is allowed.
 */
@Component({
  selector: 'async-partner-signup-desktop',
  imports: [MatIconModule, ReactiveFormsModule, RouterModule],
  templateUrl: './partner-signup.component.html',
  styleUrls: ['./partner-signup.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PartnerSignupDesktopComponent {
  private readonly facade = inject(SignUpFacade);

  protected readonly hide = this.facade.hide;
  protected readonly isSubmitting = this.facade.isSubmitting;
  protected readonly campaignCode = this.facade.campaignCode;
  protected readonly referralCode = this.facade.referralCode;
  protected readonly leadId = this.facade.leadId;
  protected readonly signUpForm = this.facade.form;

  protected onSubmit(): void {
    this.facade.onSubmit();
    if (this.signUpForm.invalid) {
      requestAnimationFrame(() => {
        document.querySelector('.field.is-invalid, .check-row.is-invalid')
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    }
  }

  protected passwordScore(): number {
    return this.facade.passwordScore();
  }

  protected passwordLabel(): string {
    return this.facade.passwordLabel();
  }

  protected invalid(name: string): boolean {
    const control = this.signUpForm.get(name);
    return !!control && control.invalid && control.touched;
  }

  protected scrollToTop(): void {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}
