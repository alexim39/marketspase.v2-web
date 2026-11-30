import {
  ChangeDetectorRef, DestroyRef, Directive, Input, OnChanges, OnDestroy, SimpleChanges,
  computed, inject, signal,
} from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Subscription } from 'rxjs';
import { PartnerInterface, PartnerService } from '../../../../_common/services/partner.service';
import { HelpDialogComponent } from '../../../../_common/help-dialog.component';
import { userError } from '../../../../core/http/api-error';
import { publicLeadPageUrl } from '../../../../core/store/public-links';
import { LandingPageService } from './landing-page.service';

export type LandingSectionKey = 'hero' | 'story' | 'opportunity' | 'proof' | 'contact' | 'share';

export interface LandingPageDraft {
  heroBadge: string;
  headline: string;
  subHeadline: string;
  jobTitle: string;
  businessTagline: string;
  bio: string;
  aboutStory: string;
  achievements: string;
  locationDisplay: string;
  opportunityPointsText: string;
  inviteNote: string;
  testimonial: string;
  videoTestimonialUrl: string;
  whatsappGroupLink: string;
  whatsappChatLink: string;
  whatsappCtaText: string;
  displayPhone: string;
  displayEmail: string;
  facebookPage: string;
  instagramPage: string;
  tiktokPage: string;
  twitterPage: string;
  linkedinPage: string;
  youtubePage: string;
}

export interface LandingSectionMeta {
  key: LandingSectionKey;
  label: string;
  short: string;
  eyebrow: string;
  icon: string;
  description: string;
}

export const LANDING_SECTIONS: LandingSectionMeta[] = [
  { key: 'hero', label: 'Hero & first impression', short: 'Hero', eyebrow: 'Step 1', icon: 'auto_awesome', description: 'The badge, headline and sub-headline visitors see first. Keep it short and inviting.' },
  { key: 'story', label: 'Your story', short: 'Story', eyebrow: 'Step 2', icon: 'person_book', description: 'Why should a prospect trust you? Write like you speak to a friend.' },
  { key: 'opportunity', label: 'The opportunity', short: 'Offer', eyebrow: 'Step 3', icon: 'rocket_launch', description: 'One benefit per line. These render as checkmarks beside the MarketSpase pillars.' },
  { key: 'proof', label: 'Proof & testimonial', short: 'Proof', eyebrow: 'Step 4', icon: 'format_quote', description: 'A short testimonial or video link builds confidence before someone joins.' },
  { key: 'contact', label: 'Contact & social', short: 'Contact', eyebrow: 'Step 5', icon: 'contact_phone', description: 'Public contact details and social profiles. Leave anything blank to hide it.' },
  { key: 'share', label: 'Publish & share', short: 'Share', eyebrow: 'Step 6', icon: 'share', description: 'Your page is ready when the link is. Copy it, preview it and share it with prospects.' },
];

const EMPTY_DRAFT: LandingPageDraft = {
  heroBadge: '',
  headline: '',
  subHeadline: '',
  jobTitle: '',
  businessTagline: '',
  bio: '',
  aboutStory: '',
  achievements: '',
  locationDisplay: '',
  opportunityPointsText: '',
  inviteNote: '',
  testimonial: '',
  videoTestimonialUrl: '',
  whatsappGroupLink: '',
  whatsappChatLink: '',
  whatsappCtaText: '',
  displayPhone: '',
  displayEmail: '',
  facebookPage: '',
  instagramPage: '',
  tiktokPage: '',
  twitterPage: '',
  linkedinPage: '',
  youtubePage: '',
};

/**
 * Shared personal lead-page editor state for the desktop workspace and the
 * native mobile setup flow. One form, one PUT, every field preserved.
 */
@Directive()
export abstract class LandingPageEditorBase implements OnChanges, OnDestroy {
  @Input() partner!: PartnerInterface;

  private readonly fb = inject(FormBuilder);
  private readonly landing = inject(LandingPageService);
  private readonly partners = inject(PartnerService);
  private readonly snack = inject(MatSnackBar);
  private readonly dialog = inject(MatDialog);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);
  private subs: Subscription[] = [];

  protected readonly form: FormGroup;
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly draft = signal<LandingPageDraft>({ ...EMPTY_DRAFT });
  protected readonly activeSection = signal<LandingSectionKey>('hero');
  protected readonly previewOpen = signal(false);

  protected readonly sections = computed(() => LANDING_SECTIONS.map((section) => ({
    ...section,
    complete: this.sectionComplete(section.key),
  })));
  protected readonly activeIndex = computed(() => (
    LANDING_SECTIONS.findIndex((section) => section.key === this.activeSection())
  ));
  protected readonly activeMeta = computed(() => LANDING_SECTIONS[this.activeIndex()] ?? LANDING_SECTIONS[0]);
  protected readonly isFirst = computed(() => this.activeIndex() <= 0);
  protected readonly isLast = computed(() => this.activeIndex() >= LANDING_SECTIONS.length - 1);
  protected readonly completedCount = computed(() => this.sections().filter((section) => section.complete).length);
  protected readonly completionPercent = computed(() => (
    Math.round((this.completedCount() / LANDING_SECTIONS.length) * 100)
  ));
  protected readonly opportunityPoints = computed(() => (
    this.draft().opportunityPointsText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, 8)
  ));
  protected readonly partnerName = computed(() => {
    const name = [this.partner?.name, this.partner?.surname].filter(Boolean).join(' ').trim();
    return name || this.partner?.username || 'Your name';
  });
  protected readonly partnerPhoto = computed(() => this.partner?.profileImage ?? null);
  protected readonly partnerInitials = computed(() => {
    const parts = this.partnerName().split(/\s+/).filter(Boolean);
    return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || 'MS';
  });

  constructor() {
    this.form = this.fb.group({
      heroBadge: [''],
      headline: ['', Validators.maxLength(140)],
      subHeadline: ['', Validators.maxLength(300)],
      jobTitle: ['', Validators.maxLength(80)],
      businessTagline: ['', Validators.maxLength(140)],
      bio: ['', Validators.maxLength(500)],
      aboutStory: ['', Validators.maxLength(2000)],
      achievements: ['', Validators.maxLength(1000)],
      locationDisplay: ['', Validators.maxLength(120)],
      opportunityPointsText: [''],
      inviteNote: ['', Validators.maxLength(1000)],
      testimonial: [''],
      videoTestimonialUrl: [''],
      whatsappGroupLink: [''],
      whatsappChatLink: [''],
      whatsappCtaText: ['', Validators.maxLength(140)],
      displayPhone: [''],
      displayEmail: [''],
      facebookPage: [''],
      instagramPage: [''],
      tiktokPage: [''],
      twitterPage: [''],
      linkedinPage: [''],
      youtubePage: [''],
    });
    this.subs.push(this.form.valueChanges.subscribe(() => this.syncDraft()));
    this.patchFromPartner();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['partner']) {
      this.patchFromPartner();
      this.cdr.markForCheck();
    }
  }

  ngOnDestroy(): void {
    this.subs.forEach((subscription) => subscription.unsubscribe());
  }

  protected goToSection(key: LandingSectionKey): void {
    this.activeSection.set(key);
  }

  protected nextSection(): void {
    const index = this.activeIndex();
    if (index < LANDING_SECTIONS.length - 1) this.activeSection.set(LANDING_SECTIONS[index + 1].key);
  }

  protected previousSection(): void {
    const index = this.activeIndex();
    if (index > 0) this.activeSection.set(LANDING_SECTIONS[index - 1].key);
  }

  protected publicUrl(): string | null {
    const username = this.partner?.username;
    return username ? publicLeadPageUrl(username) : null;
  }

  protected copyLink(): void {
    const url = this.publicUrl();
    if (!url) return;
    const done = () => this.snack.open('Personal lead page link copied — share it anywhere', 'OK', { duration: 3000 });
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(url).then(done, done);
    else done();
  }

  protected openPreview(): void {
    this.previewOpen.set(true);
  }

  protected closePreview(): void {
    this.previewOpen.set(false);
  }

  protected onSave(): void {
    if (this.form.invalid || this.saving() || !this.partner?._id) return;
    const v = this.form.getRawValue();
    const payload: Record<string, unknown> = {
      partnerId: this.partner._id,
      heroBadge: v.heroBadge,
      headline: v.headline,
      subHeadline: v.subHeadline,
      jobTitle: v.jobTitle,
      businessTagline: v.businessTagline,
      bio: v.bio,
      aboutStory: v.aboutStory,
      achievements: v.achievements,
      locationDisplay: v.locationDisplay,
      opportunityPoints: String(v.opportunityPointsText ?? '').split(/\r?\n/),
      inviteNote: v.inviteNote,
      testimonial: v.testimonial,
      videoTestimonialUrl: v.videoTestimonialUrl,
      whatsappGroupLink: v.whatsappGroupLink,
      whatsappChatLink: v.whatsappChatLink,
      whatsappCtaText: v.whatsappCtaText,
      displayPhone: v.displayPhone,
      displayEmail: v.displayEmail,
      facebookPage: v.facebookPage,
      instagramPage: v.instagramPage,
      tiktokPage: v.tiktokPage,
      twitterPage: v.twitterPage,
      linkedinPage: v.linkedinPage,
      youtubePage: v.youtubePage,
    };
    this.saving.set(true);
    this.error.set(null);
    this.subs.push(
      this.landing.updateLandingPage(payload).subscribe({
        next: (res: any) => {
          this.saving.set(false);
          const updated = res?.data ?? { ...this.partner, ...payload };
          try { this.partners.updatePartnerService({ ...this.partner, ...updated }); } catch { /* preview only */ }
          this.snack.open('Your personal page is live — preview or copy the link', 'OK', { duration: 3500 });
        },
        error: (err: any) => {
          this.saving.set(false);
          this.error.set(userError(err));
        },
      }),
    );
  }

  protected showDescription(): void {
    this.dialog.open(HelpDialogComponent, {
      data: { help: 'Everything here renders on your personal lead page (/lead/your-username). Fill hero + story + opportunity + proof, save once, then copy your link and share it. Leads submit the form and land in Prospects → Pipeline.' },
    });
  }

  protected fieldValue(name: keyof LandingPageDraft): string {
    return String(this.draft()[name] ?? '').trim();
  }

  private sectionComplete(key: LandingSectionKey): boolean {
    const d = this.draft();
    switch (key) {
      case 'hero': return !!d.headline.trim() && !!d.subHeadline.trim();
      case 'story': return !!d.bio.trim() && !!d.aboutStory.trim();
      case 'opportunity': return !!d.opportunityPointsText.trim();
      case 'proof': return !!d.testimonial.trim() || !!d.videoTestimonialUrl.trim();
      case 'contact': return !!(
        d.whatsappGroupLink.trim() ||
        d.whatsappChatLink.trim() ||
        d.displayPhone.trim() ||
        d.displayEmail.trim() ||
        d.facebookPage.trim() ||
        d.instagramPage.trim() ||
        d.tiktokPage.trim() ||
        d.twitterPage.trim() ||
        d.linkedinPage.trim() ||
        d.youtubePage.trim()
      );
      case 'share': return !!this.publicUrl();
      default: return false;
    }
  }

  private syncDraft(): void {
    const value = this.form.getRawValue() as LandingPageDraft;
    this.draft.set({ ...EMPTY_DRAFT, ...value });
  }

  private patchFromPartner(): void {
    const p: any = this.partner ?? {};
    if (!this.form) return;
    this.form.patchValue({
      heroBadge: p.heroBadge ?? '',
      headline: p.headline ?? '',
      subHeadline: p.subHeadline ?? '',
      jobTitle: p.jobTitle ?? '',
      businessTagline: p.businessTagline ?? '',
      bio: p.bio ?? '',
      aboutStory: p.aboutStory ?? '',
      achievements: p.achievements ?? '',
      locationDisplay: p.locationDisplay ?? '',
      opportunityPointsText: Array.isArray(p.opportunityPoints) ? p.opportunityPoints.join('\n') : '',
      inviteNote: p.inviteNote ?? '',
      testimonial: p.testimonial ?? '',
      videoTestimonialUrl: p.videoTestimonialUrl ?? '',
      whatsappGroupLink: p.whatsappGroupLink ?? '',
      whatsappChatLink: p.whatsappChatLink ?? '',
      whatsappCtaText: p.whatsappCtaText ?? '',
      displayPhone: p.displayPhone ?? p.phone ?? '',
      displayEmail: p.displayEmail ?? '',
      facebookPage: p.facebookPage ?? '',
      instagramPage: p.instagramPage ?? '',
      tiktokPage: p.tiktokPage ?? '',
      twitterPage: p.twitterPage ?? '',
      linkedinPage: p.linkedinPage ?? '',
      youtubePage: p.youtubePage ?? '',
    }, { emitEvent: false });
    this.syncDraft();
  }
}
