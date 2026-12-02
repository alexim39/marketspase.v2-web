import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { RouterModule } from '@angular/router';
import { ReactiveFormsModule } from '@angular/forms';
import { ResetPasswordFacade } from '../state/reset-password.facade';

/**
 * @title Set a new password — consumes the emailed reset token.
 *
 * Token arrives as ?token= (v1 reset flow, 60-minute expiry, single-use).
 * No token → guidance back to forgot-password instead of a dead form.
 * Token-blind dark shells (no fixed-light panels), 44px targets, OnPush.
 */
@Component({
  selector: 'async-partner-reset-password-desktop',
  providers: [],
  imports: [MatIconModule, MatProgressBarModule, ReactiveFormsModule, RouterModule],
  template: `
    <div class="page">
      <div class="login-panel dp-card">
        <a class="back" routerLink="/" (click)="scrollTop()">← Back to home</a>
        <p class="eyebrow">MarketSpase · Partner Platform</p>
        <h1>Set a new password</h1>

        @if (!token()) {
          <p class="sub">This link is missing its reset token. Tokens expire after 60 minutes and can only be used once.</p>
          <p class="alt">
            <a routerLink="../forgot-password">Request a fresh reset link</a>
          </p>
        } @else {
          <p class="sub">Choose a password of at least 8 characters.</p>
          <form class="auth-form" [formGroup]="form" (submit)="onSubmit()" novalidate>
            <label class="auth-field" [class.is-invalid]="form.get('password')?.touched && form.get('password')?.invalid">
              <span class="auth-field-top"><span class="auth-field-label">New password</span></span>
              <span class="auth-input-shell">
                <mat-icon aria-hidden="true">lock</mat-icon>
                <input [type]="hide() ? 'password' : 'text'" formControlName="password" autocomplete="new-password" placeholder="At least 8 characters" />
                <button class="auth-input-action" type="button" (click)="hide.set(!hide())" [attr.aria-label]="hide() ? 'Show password' : 'Hide password'">
                  <mat-icon aria-hidden="true">{{ hide() ? 'visibility_off' : 'visibility' }}</mat-icon>
                </button>
              </span>
              @if (form.get('password')?.touched && form.get('password')?.invalid) {
                <span class="auth-field-error" role="alert">
                  {{ form.get('password')?.hasError('minlength') ? 'Use at least 8 characters.' : 'Password is required.' }}
                </span>
              }
            </label>

            <label class="auth-field" [class.is-invalid]="form.get('confirm')?.touched && (form.get('confirm')?.invalid || form.hasError('mismatch'))">
              <span class="auth-field-top"><span class="auth-field-label">Confirm password</span></span>
              <span class="auth-input-shell">
                <mat-icon aria-hidden="true">lock_reset</mat-icon>
                <input [type]="hide() ? 'password' : 'text'" formControlName="confirm" autocomplete="new-password" placeholder="Repeat your password" />
              </span>
              @if (form.get('confirm')?.touched && form.hasError('mismatch')) {
                <span class="auth-field-error" role="alert">Passwords do not match.</span>
              }
            </label>

            @if (submitting()) {
              <mat-progress-bar mode="indeterminate" class="auth-progress" aria-label="Saving password" />
            }

            <button type="submit" class="auth-btn auth-btn-primary auth-submit" [disabled]="form.invalid || submitting()">
              {{ submitting() ? 'Saving…' : 'Set password' }}
            </button>
          </form>
        }

        <p class="alt">
          <a routerLink="../signin" routerLinkActive="active" [routerLinkActiveOptions]="{exact: true}">Return to login?</a>
        </p>
      </div>
    </div>
  `,
  styles: [`
    .page {
      background: var(--ms-canvas);
      display: flex;
      justify-content: center;
      padding: 3em 1em 4em;
      .login-panel {
        display: flex;
        flex-direction: column;
        text-align: center;
        width: min(440px, 100%);
        padding: 2em 1.75em;
        .back {
          align-self: flex-start;
          text-decoration: none;
          color: var(--ms-primary-strong);
          font-weight: 700;
          font-size: 0.9em;
          min-height: 44px;
          display: inline-flex;
          align-items: center;
        }
        .eyebrow {
          font-size: 0.75rem;
          font-weight: 700;
          letter-spacing: 0.15em;
          text-transform: uppercase;
          color: var(--ms-primary-strong);
          margin: 0.5em 0 0;
        }
        h1 { margin: 0.3em 0 0.2em; font-size: 1.9rem; }
        .sub { margin: 0 0 1.25em; color: var(--ms-text-muted); font-size: 0.95rem; line-height: 1.6; }
        form {
          display: flex;
          flex-direction: column;
          gap: 0.25em;
          text-align: left;
          .progress-bar {
            margin-bottom: 1em;
          }
          button[type="submit"], button:not([mat-icon-button]) { min-height: 48px; margin-top: 0.5em; }
        }
        .alt {
          margin: 1.25em 0 0;
          a {
            text-decoration: none;
            color: var(--ms-primary-strong);
            font-weight: 700;
            min-height: 44px;
            display: inline-flex;
            align-items: center;
          }
        }
      }
    }
  `],
})
export class PartnerResetPasswordDesktopComponent {
  private readonly facade = inject(ResetPasswordFacade);

  protected readonly hide = this.facade.hide;
  protected readonly submitting = this.facade.submitting;
  protected readonly token = this.facade.token;
  protected readonly form = this.facade.form;

  protected scrollTop(): void {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  protected onSubmit(): void {
    this.facade.onSubmit();
  }
}
