import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { ReactiveFormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { MobileAuthShellComponent } from '../../mobile-auth-shell/mobile-auth-shell.component';
import { ResetPasswordFacade } from '../state/reset-password.facade';

@Component({
  selector: 'async-partner-reset-password-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, MatProgressBarModule, MobileAuthShellComponent, ReactiveFormsModule, RouterModule],
  template: `
    <async-mobile-auth-shell
      eyebrow="MarketSpase · Partner Platform"
      title="Set a new password"
      [subtitle]="vm.token() ? 'Choose a password of at least 8 characters.' : 'This link is missing its reset token. Tokens expire after 60 minutes and can only be used once.'"
    >
      @if (!vm.token()) {
        <p class="missing">
          <a class="auth-btn auth-btn-primary auth-submit" routerLink="../forgot-password">Request a fresh reset link</a>
        </p>
      } @else {
        <form class="auth-form" [formGroup]="vm.form" (ngSubmit)="vm.onSubmit()" novalidate>
          <label class="auth-field" [class.is-invalid]="vm.form.get('password')?.touched && vm.form.get('password')?.invalid">
            <span class="auth-field-top"><span class="auth-field-label">New password</span></span>
            <span class="auth-input-shell">
              <mat-icon aria-hidden="true">lock</mat-icon>
              <input [type]="vm.hide() ? 'password' : 'text'" formControlName="password" autocomplete="new-password" placeholder="At least 8 characters" />
              <button class="auth-input-action" type="button" (click)="vm.hide.set(!vm.hide())" [attr.aria-label]="vm.hide() ? 'Show password' : 'Hide password'">
                <mat-icon aria-hidden="true">{{ vm.hide() ? 'visibility_off' : 'visibility' }}</mat-icon>
              </button>
            </span>
            @if (vm.form.get('password')?.touched && vm.form.get('password')?.invalid) {
              <span class="auth-field-error" role="alert">
                {{ vm.form.get('password')?.hasError('minlength') ? 'Use at least 8 characters.' : 'Password is required.' }}
              </span>
            }
          </label>

          <label class="auth-field" [class.is-invalid]="vm.form.get('confirm')?.touched && (vm.form.get('confirm')?.invalid || vm.form.hasError('mismatch'))">
            <span class="auth-field-top"><span class="auth-field-label">Confirm password</span></span>
            <span class="auth-input-shell">
              <mat-icon aria-hidden="true">lock_reset</mat-icon>
              <input [type]="vm.hide() ? 'password' : 'text'" formControlName="confirm" autocomplete="new-password" placeholder="Repeat your password" />
            </span>
            @if (vm.form.get('confirm')?.touched && vm.form.hasError('mismatch')) {
              <span class="auth-field-error" role="alert">Passwords do not match.</span>
            }
          </label>

          @if (vm.submitting()) {
            <mat-progress-bar mode="indeterminate" class="auth-progress" aria-label="Saving password" />
          }

          <button type="submit" class="auth-btn auth-btn-primary auth-submit" [disabled]="vm.form.invalid || vm.submitting()">
            {{ vm.submitting() ? 'Saving…' : 'Set password' }}
          </button>
        </form>
      }

      <p authFooter class="footer-links">
        <a routerLink="../signin">Return to sign in</a>
      </p>
    </async-mobile-auth-shell>
  `,
  styles: [`
    form {
      display: flex;
      flex-direction: column;
      gap: 2px;
      text-align: left;
    }

    .progress {
      height: 3px;
      margin: 4px 0 8px;
      --mdc-linear-progress-track-height: 3px;
      --mdc-linear-progress-active-indicator-height: 3px;
      --mdc-linear-progress-active-indicator-color: var(--ms-primary);
      --mdc-linear-progress-track-color: transparent;
    }

    .submit {
      min-height: 48px;
      margin-top: 4px;
    }

    .missing {
      margin: 8px 0;
    }

    .missing a {
      min-height: 48px;
      width: 100%;
    }

    .footer-links {
      display: flex;
      justify-content: center;
      margin: 4px 0 0;
    }

    .footer-links a {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      color: var(--ms-primary-strong);
      font-size: 0.8rem;
      font-weight: 650;
      text-decoration: none;
    }
  `],
})
export class PartnerResetPasswordMobileComponent {
  protected readonly vm = inject(ResetPasswordFacade);
}
