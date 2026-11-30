import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe, CurrencyPipe } from '@angular/common';
import { A11yModule } from '@angular/cdk/a11y';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DeviceService } from '@marketspase/shared/core/ui/device.service';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { ApiError, userError } from '../../../core/http/api-error';
import { SmsService } from '../../../core/sms/sms.service';
import {
  SmsCampaign,
  SmsCampaignDetail,
  SmsQuote,
  SmsRecipientItem,
  SmsSuggestion,
  SmsSuppression,
  SmsTemplate,
} from '../../../core/sms/sms.models';

type Tab = 'compose' | 'history' | 'templates' | 'optouts';
type RecipientType = 'prospects' | 'partners' | 'customer_leads';

const PRICE_PER_PAGE = 10;
const RECIPIENT_PAGE_SIZE = 50;

@Component({
  selector: 'async-sms-center',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [A11yModule, CurrencyPipe, DatePipe, MatIconModule, MatProgressBarModule, MatSnackBarModule, RouterModule],
  templateUrl: './sms-center.component.html',
  styleUrls: ['./sms-center.component.scss'],
})
export class SmsCenterComponent implements OnInit {
  private readonly sms = inject(SmsService);
  private readonly route = inject(ActivatedRoute);
  private readonly snack = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly device = inject(DeviceService);

  protected readonly tabs: Array<{ key: Tab; label: string; icon: string }> = [
    { key: 'compose', label: 'Compose', icon: 'edit' },
    { key: 'history', label: 'History', icon: 'history' },
    { key: 'templates', label: 'Templates', icon: 'description' },
    { key: 'optouts', label: 'Opt-outs', icon: 'block' },
  ];
  protected readonly tokens = ['{{first_name}}', '{{my_name}}', '{{lead_page}}', '{{store_link}}'];
  protected readonly pricePerPage = PRICE_PER_PAGE;
  protected readonly tab = signal<Tab>('compose');
  protected readonly mobileStep = signal<1 | 2 | 3>(1);
  protected readonly mobileSteps: Array<{ step: 1 | 2 | 3; label: string }> = [
    { step: 1, label: 'Recipients' },
    { step: 2, label: 'Message' },
    { step: 3, label: 'Review' },
  ];
  protected readonly recipientType = signal<RecipientType>('prospects');
  protected readonly query = signal('');
  protected readonly recipients = signal<SmsRecipientItem[]>([]);
  protected readonly selected = signal<SmsRecipientItem[]>([]);
  protected readonly loadingRecipients = signal(false);
  protected readonly loadingMore = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly recipientTotal = signal(0);
  protected readonly recipientHasMore = signal(false);
  protected readonly walletBalance = signal(0);
  protected readonly suggestions = signal<SmsSuggestion[]>([]);
  protected readonly suggestionName = signal('this contact');
  protected readonly suggestLoading = signal(false);
  protected readonly body = signal('');
  protected readonly templates = signal<SmsTemplate[]>([]);
  protected readonly scheduleEnabled = signal(false);
  protected readonly scheduledAt = signal('');
  protected readonly sending = signal(false);
  protected readonly notice = signal<string | null>(null);
  protected readonly sendError = signal<string | null>(null);
  protected readonly quote = signal<SmsQuote | null>(null);
  protected readonly quoteLoading = signal(false);
  protected readonly quoteError = signal<string | null>(null);
  protected readonly history = signal<SmsCampaign[]>([]);
  protected readonly historyLoading = signal(false);
  protected readonly historyError = signal<string | null>(null);
  protected readonly activeCampaign = signal<SmsCampaignDetail | null>(null);
  protected readonly optouts = signal<SmsSuppression[]>([]);
  protected readonly optoutPhone = signal('');
  protected readonly optoutReason = signal('');
  protected readonly templateName = signal('');
  protected readonly templateBody = signal('');
  private suggestTimer: ReturnType<typeof setTimeout> | null = null;
  private quoteTimer: ReturnType<typeof setTimeout> | null = null;
  private searchTimer: ReturnType<typeof setTimeout> | null = null;
  private quoteRequest = 0;
  private lastQuery = '';

  protected readonly visibleRecipients = computed(() => this.recipients());
  protected readonly pages = computed(() => this.quote()?.pages ?? Math.max(1, Math.ceil(this.body().trim().length / 160)));
  protected readonly estimatedCost = computed(() => {
    if (this.body().trim().length < 3) return 0;
    return this.quote()?.cost ?? this.selected().length * this.pages() * PRICE_PER_PAGE;
  });
  protected readonly ineligible = computed(() => this.quote()?.ineligible ?? []);
  protected readonly previews = computed(() => this.quote()?.previews ?? []);
  protected readonly overBudget = computed(() => {
    const quote = this.quote();
    return quote ? quote.shortfall > 0 : this.estimatedCost() > this.walletBalance();
  });
  protected readonly shortfall = computed(() => {
    const quote = this.quote();
    return quote ? quote.shortfall : Math.max(0, this.estimatedCost() - this.walletBalance());
  });
  protected readonly scheduleInvalid = computed(() => {
    if (!this.scheduleEnabled()) return false;
    const value = this.scheduledAt();
    if (!value) return true;
    const at = new Date(value).getTime();
    return !Number.isFinite(at) || at <= Date.now();
  });
  protected readonly canSend = computed(() =>
    this.selected().length > 0
    && this.body().trim().length >= 3
    && !this.sending()
    && !this.quoteLoading()
    && !this.scheduleInvalid()
    && !this.overBudget());

  ngOnInit(): void {
    this.loadTemplates();
    this.loadOptouts();
    this.loadHistory();
    const prospect = String(this.route.snapshot.queryParamMap.get('prospect') ?? '').trim();
    const partner = String(this.route.snapshot.queryParamMap.get('partner') ?? '').trim();
    const customerLead = String(this.route.snapshot.queryParamMap.get('customerLead') ?? '').trim();
    if (customerLead) {
      this.recipientType.set('customer_leads');
      this.loadRecipients(customerLead);
    } else if (partner) {
      this.recipientType.set('partners');
      this.loadRecipients(partner);
    } else if (prospect) {
      this.loadRecipients(prospect);
    } else {
      this.loadRecipients();
    }
  }

  protected setTab(tab: Tab): void {
    this.tab.set(tab);
    this.activeCampaign.set(null);
    if (tab === 'history') this.loadHistory();
    if (tab === 'templates') this.loadTemplates();
    if (tab === 'optouts') this.loadOptouts();
  }

  protected openMobileSmsTab(tab: Tab): void {
    if (tab === 'compose' && this.tab() !== 'compose') this.mobileStep.set(1);
    this.setTab(tab);
  }

  protected canOpenMobileStep(step: 1 | 2 | 3): boolean {
    if (step === 1) return true;
    if (this.selected().length === 0) return false;
    if (step === 2) return true;
    return this.body().trim().length >= 3;
  }

  protected setMobileStep(step: 1 | 2 | 3): void {
    if (!this.canOpenMobileStep(step)) return;
    if (step === 3) this.refreshQuote();
    this.mobileStep.set(step);
  }

  protected useMobileTemplate(template: SmsTemplate): void {
    this.useTemplateAndCompose(template);
    this.mobileStep.set(this.selected().length > 0 ? 2 : 1);
  }

  protected setType(type: RecipientType): void {
    if (this.recipientType() === type) return;
    this.recipientType.set(type);
    this.selected.set([]);
    this.suggestions.set([]);
    this.mobileStep.set(1);
    this.query.set('');
    this.lastQuery = '';
    if (this.searchTimer) {
      clearTimeout(this.searchTimer);
      this.searchTimer = null;
    }
    this.scheduleQuote();
    this.loadRecipients();
  }

  protected loadRecipients(preselectId = '', append = false): void {
    const skip = append ? this.recipients().length : 0;
    if (append) this.loadingMore.set(true);
    else this.loadingRecipients.set(true);
    this.error.set(null);
    this.sms.recipients(this.recipientType(), this.lastQuery, {
      limit: RECIPIENT_PAGE_SIZE,
      skip,
    }).pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          const items = res.data?.items ?? [];
          if (append) {
            this.recipients.update((rows) => {
              const seen = new Set(rows.map((row) => `${row.type}:${row.id}`));
              return [...rows, ...items.filter((row) => !seen.has(`${row.type}:${row.id}`))];
            });
          } else {
            this.recipients.set(items);
          }
          this.recipientTotal.set(Number(res.data?.total ?? items.length));
          this.recipientHasMore.set(Boolean(res.data?.hasMore));
          this.walletBalance.set(Number(res.data?.walletBalance ?? this.walletBalance()));
          if (preselectId) {
            const found = items.find((row) => row.id === preselectId);
            if (found?.eligible) {
              this.selected.set([found]);
              this.loadSuggestions();
              this.scheduleQuote();
            } else if (found) {
              this.error.set(found.reason ?? 'This contact cannot receive SMS.');
            } else {
              this.loadRecipientById(preselectId);
            }
          }
          this.loadingRecipients.set(false);
          this.loadingMore.set(false);
        },
        error: (err: ApiError) => {
          this.loadingRecipients.set(false);
          this.loadingMore.set(false);
          this.error.set(userError(err));
        },
      });
  }

  protected loadMore(): void {
    if (this.loadingMore() || !this.recipientHasMore()) return;
    this.loadRecipients('', true);
  }

  protected loadRecipientById(id: string): void {
    this.sms.recipients(this.recipientType(), '', { limit: 1, id })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          const item = res.data?.items?.[0];
          if (item?.eligible) {
            this.selected.set([item]);
            this.loadSuggestions();
            this.scheduleQuote();
          } else if (item) {
            this.error.set(item.reason ?? 'This contact cannot receive SMS.');
          }
        },
        error: (err: ApiError) => this.error.set(userError(err)),
      });
  }

  protected onSearch(value: string): void {
    this.query.set(value);
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      const q = value.trim();
      this.lastQuery = q.length >= 2 ? q : '';
      this.loadRecipients();
    }, 300);
  }

  protected typeLabel(type: SmsRecipientItem['type']): string {
    if (type === 'partner') return 'Partner';
    if (type === 'customer_lead') return 'Customer';
    return 'Prospect';
  }

  protected typeNoun(): string {
    if (this.recipientType() === 'partners') return 'partners';
    if (this.recipientType() === 'customer_leads') return 'customers';
    return 'prospects';
  }

  protected isSelected(item: SmsRecipientItem): boolean {
    return this.selected().some((row) => row.type === item.type && row.id === item.id);
  }

  protected toggleRecipient(item: SmsRecipientItem, checked: boolean): void {
    if (!item.eligible) return;
    this.selected.update((rows) => checked
      ? [...rows.filter((row) => !(row.type === item.type && row.id === item.id)), item]
      : rows.filter((row) => !(row.type === item.type && row.id === item.id)));
    this.suggestions.set([]);
    this.loadSuggestions();
    this.scheduleQuote();
  }

  protected clearSelection(): void {
    this.selected.set([]);
    this.suggestions.set([]);
    this.mobileStep.set(1);
    this.scheduleQuote();
  }

  protected loadSuggestions(): void {
    const first = this.selected()[0];
    if (!first) { this.suggestions.set([]); return; }
    this.suggestLoading.set(true);
    this.suggestionName.set(first.name);
    this.sms.suggest(first.type, first.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.suggestions.set(res.data?.suggestions ?? []);
          this.suggestLoading.set(false);
        },
        error: () => this.suggestLoading.set(false),
      });
  }

  /** Debounced authoritative quote; the server expands tokens per recipient. */
  protected scheduleQuote(): void {
    this.quoteRequest += 1;
    if (this.quoteTimer) clearTimeout(this.quoteTimer);
    this.quote.set(null);
    this.quoteError.set(null);
    if (this.selected().length === 0 || this.body().trim().length < 3) {
      this.quoteLoading.set(false);
      return;
    }
    this.quoteLoading.set(true);
    this.quoteTimer = setTimeout(() => this.refreshQuote(), 400);
  }

  protected refreshQuote(): void {
    if (this.quoteTimer) {
      clearTimeout(this.quoteTimer);
      this.quoteTimer = null;
    }
    const recipients = this.selected().map((row) => ({ type: row.type, id: row.id }));
    const body = this.body().trim();
    if (recipients.length === 0 || body.length < 3) {
      this.quote.set(null);
      this.quoteLoading.set(false);
      return;
    }
    const request = ++this.quoteRequest;
    this.quoteLoading.set(true);
    this.quoteError.set(null);
    this.sms.quote(recipients, body)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          if (request !== this.quoteRequest) return;
          this.quote.set(res.data ?? null);
          if (res.data) this.walletBalance.set(Number(res.data.walletBalance ?? this.walletBalance()));
          this.quoteLoading.set(false);
        },
        error: (err: ApiError) => {
          if (request !== this.quoteRequest) return;
          this.quoteLoading.set(false);
          this.quoteError.set(userError(err));
        },
      });
  }

  protected useSuggestion(suggestion: SmsSuggestion): void {
    this.body.set(suggestion.body);
    this.notice.set(null);
    this.sendError.set(null);
    this.scheduleQuote();
  }

  protected onBody(value: string): void {
    this.body.set(value);
    this.sendError.set(null);
    this.notice.set(null);
    this.scheduleQuote();
    if (this.suggestTimer) clearTimeout(this.suggestTimer);
    if (this.selected().length === 0 && value.trim().length >= 2) {
      this.suggestTimer = setTimeout(() => this.loadSuggestions(), 450);
    }
  }

  protected insertToken(token: string): void {
    this.body.update((value) => `${value}${value.endsWith(' ') || !value ? '' : ' '}${token}`);
    this.scheduleQuote();
  }

  protected applyTemplate(template: SmsTemplate): void {
    if (!template) return;
    this.body.set(template.body);
    this.scheduleQuote();
  }

  protected useTemplateAndCompose(template: SmsTemplate): void {
    this.body.set(template.body);
    this.scheduleQuote();
    this.tab.set('compose');
  }

  protected send(): void {
    if (!this.canSend()) {
      if (this.scheduleInvalid()) this.sendError.set('Choose a date and time in the future to schedule this SMS.');
      return;
    }
    if (this.scheduleEnabled() && !this.scheduledAt()) {
      this.sendError.set('Choose a date and time to schedule this SMS.');
      return;
    }
    this.sending.set(true);
    this.sendError.set(null);
    this.notice.set(null);
    const scheduledAt = this.scheduleEnabled() && this.scheduledAt()
      ? new Date(this.scheduledAt()).toISOString()
      : null;
    const idempotencyKey = typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `sms-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    this.sms.send({
      idempotencyKey,
      recipients: this.selected().map((row) => ({ type: row.type, id: row.id })),
      body: this.body(),
      scheduledAt,
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (res) => {
        this.sending.set(false);
        const skipped = res.data?.ineligible?.length ?? 0;
        const skippedNote = skipped
          ? ` ${skipped} selected contact${skipped === 1 ? ' was' : 's were'} skipped because they are no longer eligible.`
          : '';
        this.notice.set((res.data?.status === 'scheduled'
          ? 'SMS scheduled. You can cancel it from History until it starts sending.'
          : 'SMS queued. Delivery results will appear in History.') + skippedNote);
        this.body.set('');
        this.selected.set([]);
        this.suggestions.set([]);
        this.scheduleEnabled.set(false);
        this.scheduledAt.set('');
        this.quote.set(null);
        this.quoteError.set(null);
        this.quoteRequest += 1;
        this.mobileStep.set(1);
        this.loadHistory();
        this.walletBalance.update((value) => value - Number(res.data?.totalCost ?? 0));
        this.snack.open(
          res.data?.status === 'scheduled' ? 'SMS scheduled successfully' : 'SMS queued successfully',
          'Close',
          { duration: 3000 },
        );
      },
      error: (err: ApiError) => {
        this.sending.set(false);
        this.sendError.set(userError(err));
      },
    });
  }

  protected loadHistory(): void {
    this.historyLoading.set(true);
    this.historyError.set(null);
    this.sms.history({ limit: 30 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.history.set(res.data?.items ?? []);
          this.historyLoading.set(false);
        },
        error: (err: ApiError) => {
          this.historyError.set(userError(err));
          this.historyLoading.set(false);
        },
      });
  }

  protected openCampaign(id: string): void {
    this.sms.campaign(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (res) => this.activeCampaign.set(res.data ?? null),
      error: (err: ApiError) => this.snack.open(userError(err), 'Close', { duration: 4000 }),
    });
  }

  protected cancelCampaign(campaign: SmsCampaignDetail): void {
    this.sms.cancel(campaign.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (res) => {
        this.walletBalance.update((value) => value + Number(res.data?.refundedAmount ?? 0));
        this.snack.open('Scheduled SMS cancelled and refunded', 'Close', { duration: 3000 });
        this.activeCampaign.set(null);
        this.loadHistory();
      },
      error: (err: ApiError) => this.snack.open(userError(err), 'Close', { duration: 4000 }),
    });
  }

  protected retryCampaign(campaign: SmsCampaignDetail): void {
    const retryCost = campaign.recipients
      .filter((row) => row.status === 'failed')
      .reduce((total, row) => total + Number(row.cost ?? 0), 0);
    this.sms.retry(campaign.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.walletBalance.update((value) => value - retryCost);
        this.snack.open('Failed messages queued for retry', 'Close', { duration: 3000 });
        this.activeCampaign.set(null);
        this.loadHistory();
      },
      error: (err: ApiError) => this.snack.open(userError(err), 'Close', { duration: 4000 }),
    });
  }

  protected loadTemplates(): void {
    this.sms.templates().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (res) => this.templates.set(res.data ?? []),
      error: () => this.templates.set([]),
    });
  }

  protected createTemplate(): void {
    if (this.templateName().trim().length < 2 || this.templateBody().trim().length < 3) return;
    this.sms.createTemplate(this.templateName(), this.templateBody())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.templateName.set('');
          this.templateBody.set('');
          this.loadTemplates();
          this.snack.open('Template saved', 'Close', { duration: 2500 });
        },
        error: (err: ApiError) => this.snack.open(userError(err), 'Close', { duration: 4000 }),
      });
  }

  protected deleteTemplate(template: SmsTemplate): void {
    if (template.system) return;
    this.sms.deleteTemplate(template.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.loadTemplates(),
      error: (err: ApiError) => this.snack.open(userError(err), 'Close', { duration: 4000 }),
    });
  }

  protected loadOptouts(): void {
    this.sms.suppressions().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (res) => this.optouts.set(res.data ?? []),
      error: () => this.optouts.set([]),
    });
  }

  protected addOptout(): void {
    if (this.optoutPhone().trim().length < 7) return;
    this.sms.addSuppression(this.optoutPhone(), this.optoutReason() || 'Manual opt-out')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.optoutPhone.set('');
          this.optoutReason.set('');
          this.loadOptouts();
          this.loadRecipients();
        },
        error: (err: ApiError) => this.snack.open(userError(err), 'Close', { duration: 4000 }),
      });
  }

  protected removeOptout(row: SmsSuppression): void {
    this.sms.removeSuppression(row.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.loadOptouts(),
      error: (err: ApiError) => this.snack.open(userError(err), 'Close', { duration: 4000 }),
    });
  }

  protected statusLabel(status: string): string {
    switch (status) {
      case 'scheduled': return 'Scheduled';
      case 'sending': return 'Sending';
      case 'sent': return 'Sent';
      case 'partial': return 'Partial';
      case 'failed': return 'Failed';
      case 'cancelled': return 'Cancelled';
      default: return status;
    }
  }
}
