import { ChangeDetectionStrategy, Component, inject, Input, OnDestroy, OnInit, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { Subscription } from 'rxjs';
import { DeviceService } from '@marketspase/shared/core/ui/device.service';
import { PartnerInterface } from '../../../../_common/services/partner.service';
import { HelpDialogComponent } from '../../../../_common/help-dialog.component';
import { userError } from '../../../../core/http/api-error';
import { UiFeedbackService } from '../../../../core/ui/ui-feedback.service';
import { TicketInterface, TicketService } from './submit-ticket.service';

interface HelpTopic {
  label: string;
  detail: string;
  icon: string;
  link: string;
}

/**
 * Help centre — a guided ticket submission with support routing,
 * response expectations, self-service topics and a clear success state.
 */
@Component({
  selector: 'async-submit-ticket',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, ReactiveFormsModule, RouterModule],
  providers: [TicketService],
  templateUrl: './submit-ticket.component.html',
  styleUrls: ['./submit-ticket.component.scss'],
})
export class SubmitTicketComponent implements OnInit, OnDestroy {
  protected readonly device = inject(DeviceService);
  private readonly tickets = inject(TicketService);
  private readonly ui = inject(UiFeedbackService);
  private readonly dialog = inject(MatDialog);

  @Input() partner!: PartnerInterface;
  ticketForm!: FormGroup;
  subscriptions: Array<Subscription> = [];

  protected readonly submitting = signal(false);
  protected readonly submitted = signal(false);
  protected readonly ticketReference = signal<string | null>(null);

  protected readonly categories = [
    'Technical Issue',
    'Feature Request',
    'Feedback/Suggestion',
    'Account Issues',
    'Billing/Payment Issues',
    'Usability Issue',
    'Performance Issues',
    'Bug Report',
    'Accessibility Issue',
    'Security Concern',
    'Onboarding/Setup Assistance',
    'Integration Questions',
    'General Inquiry',
  ];

  protected readonly priorities = [
    { value: 'Low', label: 'Low', note: 'General question', icon: 'chat_bubble_outline' },
    { value: 'Medium', label: 'Medium', note: 'Work is affected', icon: 'schedule' },
    { value: 'High', label: 'High', note: 'Blocked or urgent', icon: 'priority_high' },
  ];

  protected readonly topics: HelpTopic[] = [
    { label: 'Billing & payouts', detail: 'Deposits, withdrawals and payout accounts.', icon: 'account_balance_wallet', link: '/dashboard/settings/billing' },
    { label: 'SMS centre', detail: 'Credits, campaigns, templates and opt-outs.', icon: 'sms', link: '/dashboard/messages/sms' },
    { label: 'Trust & compliance', detail: 'Identity, consent, records and data rights.', icon: 'shield', link: '/dashboard/settings/trust' },
    { label: 'About MarketSpase', detail: 'How the platform and activation work.', icon: 'info', link: '/dashboard/support/about/app' },
  ];

  protected readonly todayIso = (() => {
    const d = new Date();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${d.getFullYear()}-${month}-${day}`;
  })();

  ngOnInit(): void {
    if (!this.partner) return;
    this.ticketForm = new FormGroup({
      subject: new FormControl('', Validators.required),
      description: new FormControl('', Validators.required),
      date: new FormControl<Date | null>(null, Validators.required),
      category: new FormControl('', Validators.required),
      priority: new FormControl('', Validators.required),
      comment: new FormControl(''),
      partnerId: new FormControl(this.partner._id),
    });
  }

  protected showError(path: string): boolean {
    const control = this.ticketForm?.get(path);
    return !!control && control.invalid && (control.touched || control.dirty);
  }

  protected dateValue(): string {
    const raw = this.ticketForm?.get('date')?.value;
    if (!raw) return '';
    const date = new Date(raw);
    if (Number.isNaN(date.getTime())) return '';
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${date.getFullYear()}-${month}-${day}`;
  }

  protected openDatePicker(input: HTMLInputElement): void {
    if (!input) return;
    if (typeof input.showPicker === 'function') {
      try {
        input.showPicker();
        return;
      } catch {
        // Fall through to focus/click for browsers without a picker API.
      }
    }
    input.focus();
    input.click();
  }

  protected onDateInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    const control = this.ticketForm?.get('date');
    if (!control) return;
    control.setValue(value ? new Date(`${value}T00:00:00`) : null);
    control.markAsDirty();
    control.markAsTouched();
  }

  protected selectedDateLabel(): string {
    const raw = this.ticketForm?.get('date')?.value;
    if (!raw) return '—';
    const date = new Date(raw);
    if (Number.isNaN(date.getTime())) return '—';
    return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  }

  protected onSubmit(): void {
    if (!this.ticketForm || this.submitting()) return;
    if (this.ticketForm.invalid) {
      this.ticketForm.markAllAsTouched();
      this.ui.error('Check the highlighted fields before submitting your ticket.');
      return;
    }
    this.submitting.set(true);
    this.subscriptions.push(
      this.tickets.submitTicket(this.ticketForm.getRawValue() as TicketInterface).subscribe({
        next: (response) => {
          this.submitting.set(false);
          this.submitted.set(true);
          const data = response?.data ?? {};
          this.ticketReference.set(String(data.ticketNumber ?? data.reference ?? data._id ?? ''));
          this.ui.success(response.message || 'Your ticket has been submitted. We will follow up with updates.');
        },
        error: (error: HttpErrorResponse) => {
          this.submitting.set(false);
          this.ui.error(userError(error));
        },
      }),
    );
  }

  protected submitAnother(): void {
    this.submitted.set(false);
    this.ticketReference.set(null);
    this.ticketForm.reset({
      subject: '',
      description: '',
      date: null,
      category: '',
      priority: '',
      comment: '',
      partnerId: this.partner?._id ?? '',
    });
  }

  protected showDescription(): void {
    this.dialog.open(HelpDialogComponent, {
      data: {
        help: `
          Contact the application administrator for assistance, feedback and suggestions for improvement.

          <p>Feel free to share any challenges you encounter while using the app, along with any suggestions for improvements or features you would like to see added.</p>
        `,
      },
    });
  }

  ngOnDestroy(): void {
    this.subscriptions.forEach((subscription) => subscription.unsubscribe());
  }
}
