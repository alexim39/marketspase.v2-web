import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { MatSnackBar } from '@angular/material/snack-bar';
import { catchError, forkJoin, of } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { PartnerInterface, PartnerService } from '../../../_common/services/partner.service';
import { publicLeadPageUrl } from '../../../core/store/public-links';
import { LeadPipelineService } from '../../partner/prospects/lead-pipeline/lead-pipeline.service';

export type PromoteTab = 'overview' | 'share' | 'page' | 'tools';
export type PromoteCopyTarget = 'page' | 'referral' | 'message';

export interface PromoteCheck {
  key: string;
  label: string;
  hint: string;
  done: boolean;
}

export interface PromoteSocial {
  key: string;
  label: string;
  icon: string;
  url: string;
}

export interface PromoteChannel {
  key: string;
  label: string;
  hint: string;
  brand: string;
  tone: string;
  href: string;
}

const TAB_VALUES: PromoteTab[] = ['overview', 'share', 'page', 'tools'];
const SOCIAL_KEYS = [
  { key: 'facebookPage', label: 'Facebook', icon: 'public' },
  { key: 'instagramPage', label: 'Instagram', icon: 'photo_camera' },
  { key: 'tiktokPage', label: 'TikTok', icon: 'music_note' },
  { key: 'linkedinPage', label: 'LinkedIn', icon: 'work' },
  { key: 'twitterPage', label: 'X', icon: 'alternate_email' },
  { key: 'youtubePage', label: 'YouTube', icon: 'smart_display' },
] as const;

/**
 * Promote workspace.
 *
 * Owns the personal lead page identity, readiness checks, share actions,
 * promotion links and a fail-soft pipeline snapshot for both views.
 */
@Injectable()
export class PromoteFacade {
  private readonly auth = inject(AuthService);
  private readonly partners = inject(PartnerService);
  private readonly leads = inject(LeadPipelineService);
  private readonly snack = inject(MatSnackBar);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  private readonly initialPartner = this.auth.currentUser() as unknown as PartnerInterface | null;

  readonly partner = signal<PartnerInterface | null>(this.initialPartner);
  readonly loading = signal(!this.initialPartner);
  readonly error = signal<string | null>(null);

  readonly tab = signal<PromoteTab>(this.readTabParam());
  readonly copied = signal<PromoteCopyTarget | null>(null);
  readonly leadTotal = signal<number | null>(null);
  readonly stageCounts = signal<Record<string, number>>({});
  readonly followUps = signal<number | null>(null);
  readonly overdueFollowUps = signal<number | null>(null);

  readonly name = computed(() => {
    const p = this.partner();
    return [p?.name, p?.surname].map((part) => String(part ?? '').trim()).filter(Boolean).join(' ') || 'Your name';
  });

  readonly firstName = computed(() => {
    const p = this.partner();
    return String(p?.name ?? '').trim().split(/\s+/)[0] || 'there';
  });

  readonly username = computed(() => String(this.partner()?.username ?? '').trim());

  readonly publicUrl = computed(() => {
    const username = this.username();
    return username ? publicLeadPageUrl(username) : null;
  });

  readonly referralUrl = computed(() => {
    const username = this.username();
    if (!username || typeof window === 'undefined') return null;
    return `${window.location.origin}/join?ref=${encodeURIComponent(username)}`;
  });

  readonly headline = computed(() => this.field('headline') || this.field('businessTagline'));
  readonly subHeadline = computed(() => this.field('subHeadline') || this.field('bio') || this.field('aboutStory'));
  readonly previewHeadline = computed(() => this.headline() || 'Your headline goes here');
  readonly previewSubHeadline = computed(() => this.subHeadline() || 'Add your story and offer in Page settings.');
  readonly pageCta = computed(() => this.field('whatsappCtaText') || 'Start a conversation');
  readonly pageLocation = computed(() => this.field('locationDisplay'));
  readonly photo = computed(() => String(this.partner()?.profileImage ?? '').trim() || null);
  readonly visits = computed(() => Number(this.partner()?.visits ?? 0) || 0);

  readonly checks = computed<PromoteCheck[]>(() => {
    const opportunity = this.partner()?.opportunityPoints;
    const hasOffer = (Array.isArray(opportunity) && opportunity.some((item) => this.has(item)))
      || this.has(this.field('inviteNote'));
    const hasContact = this.has(this.field('whatsappGroupLink'))
      || this.has(this.field('whatsappChatLink'))
      || this.has(this.field('displayPhone'))
      || this.has(this.field('displayEmail'));

    return [
      {
        key: 'headline',
        label: 'Headline and subheadline',
        hint: 'Say who you help and what changes for them.',
        done: this.has(this.field('headline')) && this.has(this.field('subHeadline')),
      },
      {
        key: 'story',
        label: 'Your story',
        hint: 'A short, human reason to trust you.',
        done: this.has(this.field('aboutStory')) || this.has(this.field('bio')),
      },
      {
        key: 'offer',
        label: 'Opportunity or offer',
        hint: 'Show what a visitor can actually start with.',
        done: hasOffer,
      },
      {
        key: 'proof',
        label: 'Testimonial or proof',
        hint: 'One real result beats ten claims.',
        done: this.has(this.field('testimonial')) || this.has(this.field('videoTestimonialUrl')),
      },
      {
        key: 'contact',
        label: 'WhatsApp or contact details',
        hint: 'Make the first conversation effortless.',
        done: hasContact,
      },
      {
        key: 'social',
        label: 'At least one social profile',
        hint: 'Give visitors a place to follow you.',
        done: this.socials().length > 0,
      },
    ];
  });

  readonly completedCount = computed(() => this.checks().filter((check) => check.done).length);
  readonly readiness = computed(() => {
    const total = this.checks().length;
    return total ? Math.round((this.completedCount() / total) * 100) : 0;
  });
  readonly nextCheck = computed(() => this.checks().find((check) => !check.done) ?? null);

  readonly socials = computed<PromoteSocial[]>(() => SOCIAL_KEYS
    .map((social) => ({ ...social, url: this.field(social.key) }))
    .filter((social) => !!social.url));

  readonly leadsInterested = computed(() => Number(this.stageCounts()['Interested'] ?? 0));
  readonly leadsConverted = computed(() => Number(this.stageCounts()['Converted'] ?? 0));

  readonly shareMessage = computed(() => {
    const intro = this.headline()
      ? this.headline()
      : 'I am building a flexible online business and sharing the simple steps with people who want a real way to start.';
    return `Hi! I'm ${this.firstName()}. ${intro}\n\nTake a look at my page:`;
  });

  readonly channels = computed<PromoteChannel[]>(() => {
    const url = this.publicUrl();
    if (!url) return [];
    const message = this.shareMessage();
    const text = `${message} ${url}`;
    return [
      {
        key: 'whatsapp',
        label: 'WhatsApp',
        hint: 'Chat or status',
        brand: 'WA',
        tone: 'whatsapp',
        href: `https://wa.me/?text=${encodeURIComponent(text)}`,
      },
      {
        key: 'facebook',
        label: 'Facebook',
        hint: 'Feed or story',
        brand: 'f',
        tone: 'facebook',
        href: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`,
      },
      {
        key: 'x',
        label: 'X',
        hint: 'Post or repost',
        brand: 'X',
        tone: 'x',
        href: `https://twitter.com/intent/tweet?text=${encodeURIComponent(message)}&url=${encodeURIComponent(url)}`,
      },
      {
        key: 'linkedin',
        label: 'LinkedIn',
        hint: 'Professional feed',
        brand: 'in',
        tone: 'linkedin',
        href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`,
      },
      {
        key: 'telegram',
        label: 'Telegram',
        hint: 'Groups and chats',
        brand: 'TG',
        tone: 'telegram',
        href: `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(message)}`,
      },
      {
        key: 'email',
        label: 'Email',
        hint: 'Personal note',
        brand: '@',
        tone: 'email',
        href: `mailto:?subject=${encodeURIComponent('A page worth a look')}&body=${encodeURIComponent(text)}`,
      },
      {
        key: 'sms',
        label: 'SMS',
        hint: 'Direct message',
        brand: 'SMS',
        tone: 'sms',
        href: `sms:?&body=${encodeURIComponent(text)}`,
      },
    ];
  });

  private started = false;
  private copyTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => {
      if (this.copyTimer) clearTimeout(this.copyTimer);
    });
  }

  ensureLoaded(): void {
    if (this.started) return;
    this.started = true;
    this.reload();
  }

  reload(): void {
    const current = this.partner();
    this.loading.set(!current);
    this.error.set(null);

    this.partners.getPartner({ fresh: true })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          this.partner.set({ ...(current ?? {}), ...(response.data ?? {}) } as PartnerInterface);
          this.loading.set(false);
          this.loadPipeline();
        },
        error: () => {
          this.loading.set(false);
          if (!current) this.error.set('Your promotion page could not be loaded.');
          this.loadPipeline();
        },
      });
  }

  setTab(tab: PromoteTab): void {
    this.tab.set(tab);
    this.syncUrl();
    this.scrollToSections();
  }

  openPage(): void {
    const url = this.publicUrl();
    if (url && typeof window !== 'undefined') window.open(url, '_blank', 'noopener');
  }

  copy(target: PromoteCopyTarget): void {
    const message = target === 'message'
      ? [this.shareMessage(), this.publicUrl()].filter(Boolean).join(' ')
      : null;
    const value = target === 'page'
      ? this.publicUrl()
      : target === 'referral'
        ? this.referralUrl()
        : message;

    if (!value) {
      this.snack.open('Add your username in Page settings first', 'OK', { duration: 3200 });
      return;
    }

    const done = () => this.markCopied(target);
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(value).then(done, done);
    else done();
  }

  nativeShare(): void {
    const url = this.publicUrl();
    if (!url) {
      this.snack.open('Add your username in Page settings first', 'OK', { duration: 3200 });
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.share) {
      void navigator.share({
        title: this.headline() || 'My personal page',
        text: this.shareMessage(),
        url,
      }).catch(() => undefined);
      return;
    }
    this.copy('page');
  }

  private field(key: string): string {
    const record = this.partner() as Record<string, unknown> | null;
    return String(record?.[key] ?? '').trim();
  }

  private has(value: unknown): boolean {
    if (Array.isArray(value)) return value.some((item) => this.has(item));
    return String(value ?? '').trim().length > 0;
  }

  private markCopied(target: PromoteCopyTarget): void {
    this.copied.set(target);
    if (this.copyTimer) clearTimeout(this.copyTimer);
    this.copyTimer = setTimeout(() => this.copied.set(null), 2200);
    const label = target === 'page' ? 'Personal link' : target === 'referral' ? 'Referral link' : 'Message';
    this.snack.open(`${label} copied`, 'OK', { duration: 2200 });
  }

  private loadPipeline(): void {
    const partnerId = String(this.auth.currentUser()?.id ?? '').trim();
    if (!partnerId) return;

    forkJoin({
      list: this.leads.listByPartner(partnerId, { limit: 1 }).pipe(catchError(() => of(null))),
      reminders: this.leads.reminders().pipe(catchError(() => of(null))),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ list, reminders }) => {
        this.leadTotal.set(list?.meta?.total ?? list?.data?.length ?? 0);
        this.stageCounts.set(list?.meta?.stageCounts ?? {});
        this.followUps.set(reminders?.data?.total ?? 0);
        this.overdueFollowUps.set(reminders?.data?.overdue?.length ?? 0);
      });
  }

  private readTabParam(): PromoteTab {
    const value = String(this.route.snapshot.queryParamMap.get('view') ?? '').toLowerCase();
    return TAB_VALUES.includes(value as PromoteTab) ? value as PromoteTab : 'overview';
  }

  private syncUrl(): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        view: this.tab() === 'overview' ? null : this.tab(),
      },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    }).catch(() => undefined);
  }

  private scrollToSections(): void {
    if (typeof document === 'undefined') return;
    requestAnimationFrame(() => {
      document.getElementById('promote-sections')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }
}
