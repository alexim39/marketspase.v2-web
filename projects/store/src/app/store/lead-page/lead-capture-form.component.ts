import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { LeadPageFacade } from './lead-page.facade';

/**
 * The conversion surface shared by the desktop card and the mobile bottom
 * sheet. Keeping it in one component guarantees identical validation,
 * privacy copy and success handling on both layouts.
 */
@Component({
  selector: 'async-lead-capture-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, MatIconModule],
  template: `
    @if (facade.submitted()) {
      <div class="form-success">
        <span class="success-icon" aria-hidden="true"><mat-icon>check</mat-icon></span>
        <p class="eyebrow">Message received</p>
        <h2>Thanks — I’ll be in touch.</h2>
        <p>{{ facade.successMessage() }}</p>
        <ol class="success-steps">
          <li>I’ll read your note personally.</li>
          <li>You’ll hear back through the contact details you shared.</li>
          <li>No pressure — just a straightforward next conversation.</li>
        </ol>
        <div class="success-actions">
          <button type="button" class="btn btn-soft" (click)="facade.reset()">Send another message</button>
          @if (facade.joinUrl(); as join) {
            <a class="btn btn-primary" [href]="join">Join my team</a>
          }
        </div>
      </div>
    } @else {
      <div class="form-intro">
        <p class="eyebrow">Say hello</p>
        <h2>Let’s start with a conversation.</h2>
        <p>
          Share your details and {{ facade.firstName() }} will reach out personally.
          No pressure, no spam.
        </p>
      </div>

      <form #leadForm="ngForm" (ngSubmit)="facade.submit(leadForm)" class="lead-form" novalidate>
        <div class="ms-form-grid">
          <label class="ms-field">
            <span class="ms-field-label">First name <em>*</em></span>
            <input
              name="name"
              [(ngModel)]="facade.form.name"
              required
              minlength="2"
              maxlength="80"
              autocomplete="given-name"
              placeholder="Your first name"
            />
          </label>
          <label class="ms-field">
            <span class="ms-field-label">Surname</span>
            <input
              name="surname"
              [(ngModel)]="facade.form.surname"
              maxlength="80"
              autocomplete="family-name"
              placeholder="Your surname"
            />
          </label>
        </div>

        <label class="ms-field">
          <span class="ms-field-label">Phone number <em>*</em></span>
          <input
            name="phone"
            [(ngModel)]="facade.form.phone"
            required
            minlength="7"
            maxlength="20"
            inputmode="tel"
            autocomplete="tel"
            placeholder="e.g. 0801 234 5678"
          />
        </label>

        <label class="ms-field">
          <span class="ms-field-label">Email <small>Optional</small></span>
          <input
            name="email"
            type="email"
            [(ngModel)]="facade.form.email"
            maxlength="254"
            autocomplete="email"
            placeholder="you@example.com"
          />
        </label>

        <label class="ms-field">
          <span class="ms-field-label">State / city <small>Optional</small></span>
          <input
            name="state"
            [(ngModel)]="facade.form.state"
            maxlength="80"
            autocomplete="address-level1"
            placeholder="Where you’re joining from"
          />
        </label>

        <label class="ms-field ms-field--full">
          <span class="ms-field-label">What would you like to change? <small>Optional</small></span>
          <textarea
            name="message"
            rows="3"
            [(ngModel)]="facade.form.message"
            maxlength="1000"
            placeholder="A sentence about what you’re looking for is enough."
          ></textarea>
        </label>

        <label class="ms-form-consent">
          <input type="checkbox" name="consent" [(ngModel)]="facade.form.consent" required />
          <span>
            I agree to be contacted about this conversation. My details are shared only
            with this partner.
          </span>
        </label>

        @if (facade.formError(); as message) {
          <p class="form-error" role="alert">{{ message }}</p>
        }

        <button class="ms-form-submit" type="submit" [disabled]="facade.submitting()">
          <span>{{ facade.submitting() ? 'Sending…' : 'Send my details' }}</span>
          <mat-icon aria-hidden="true">{{ facade.submitting() ? 'progress_activity' : 'arrow_forward' }}</mat-icon>
        </button>

        <p class="privacy">
          <mat-icon aria-hidden="true">lock</mat-icon>
          Your information is used for this conversation and is never sold.
        </p>

        @if (facade.whatsappUrl(); as wa) {
          <a class="whatsapp-link" [href]="wa" target="_blank" rel="noopener">
            <mat-icon aria-hidden="true">chat</mat-icon>
            Prefer WhatsApp? Start there instead
            <mat-icon aria-hidden="true">arrow_outward</mat-icon>
          </a>
        }
      </form>
    }
  `,
  styles: [`
    :host { display: block; min-width: 0; }
    .eyebrow { margin: 0; color: var(--ms-primary-strong); font-size: 0.62rem; font-weight: 800; letter-spacing: 0.12em; text-transform: uppercase; }
    h2 { margin: 4px 0 0; font-family: var(--ms-font-display); font-size: 1.45rem; letter-spacing: -0.035em; line-height: 1.1; }
    .form-intro > p:last-child { margin: 8px 0 0; color: var(--ms-text-muted); font-size: 0.78rem; line-height: 1.5; }

    .lead-form { display: flex; flex-direction: column; gap: 9px; margin-top: 16px; }
    .ms-form-grid { grid-template-columns: minmax(0, 1fr); }
    .ms-form-submit { margin-top: 2px; }
    .form-error { margin: 0; color: var(--ms-error); font-size: 0.72rem; line-height: 1.4; }
    .privacy { display: flex; align-items: center; justify-content: center; gap: 4px; margin: 0; color: var(--ms-text-muted); font-size: 0.58rem; line-height: 1.4; text-align: center; }
    .privacy mat-icon { width: 12px; height: 12px; flex: none; font-size: 12px; }
    .whatsapp-link { display: flex; align-items: center; justify-content: center; gap: 3px; margin-top: 1px; color: var(--ms-primary-strong); font-size: 0.64rem; font-weight: 750; text-decoration: none; }
    .whatsapp-link mat-icon { width: 14px; height: 14px; font-size: 14px; }

    .form-success { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; }
    .success-icon { display: grid; width: 46px; height: 46px; place-items: center; margin-bottom: 4px; border-radius: 50%; background: var(--ms-success-soft); color: var(--ms-success); }
    .success-icon mat-icon { width: 24px; height: 24px; font-size: 24px; }
    .form-success h2 { font-size: 1.35rem; }
    .form-success > p:not(.eyebrow) { margin: 4px 0 0; color: var(--ms-text-muted); font-size: 0.78rem; line-height: 1.5; }
    .success-steps { display: flex; flex-direction: column; gap: 5px; margin: 10px 0 2px; padding: 0 0 0 16px; color: var(--ms-text-muted); font-size: 0.7rem; line-height: 1.45; }
    .success-actions { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
    .btn { display: inline-flex; min-height: 40px; align-items: center; justify-content: center; padding: 0 13px; border-radius: 10px; font: inherit; font-size: 0.68rem; font-weight: 800; text-decoration: none; cursor: pointer; }
    .btn-soft { border: 1px solid var(--ms-line); background: var(--ms-surface); color: var(--ms-text); }
    .btn-primary { border: 0; background: linear-gradient(135deg, var(--ms-primary-strong), var(--ms-secondary)); color: #fff; }

  `],
})
export class LeadCaptureFormComponent {
  protected readonly facade = inject(LeadPageFacade);
}
