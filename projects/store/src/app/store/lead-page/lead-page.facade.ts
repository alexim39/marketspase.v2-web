import { computed, inject, Injectable, signal } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import type { NgForm } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { finalize } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PublicLeadPage } from '../store.models';
import { StoreService, storeAssetUrl, storeError } from '../store.service';

export interface LeadPageFormValue {
  name: string;
  surname: string;
  phone: string;
  email: string;
  state: string;
  message: string;
  consent: boolean;
}

export interface LeadPageStep {
  title: string;
  copy: string;
}

export interface LeadPageSocial {
  label: string;
  url: string;
  icon: string;
}

/**
 * Shared state and behaviour for the public personal lead page. The desktop
 * and mobile presentations deliberately share one source of truth so the
 * content, form validation and submission rules cannot drift apart.
 */
@Injectable()
export class LeadPageFacade {
  private readonly route = inject(ActivatedRoute);
  private readonly store = inject(StoreService);
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly page = signal<PublicLeadPage | null>(null);
  readonly submitting = signal(false);
  readonly submitted = signal(false);
  readonly successMessage = signal('');
  readonly formError = signal<string | null>(null);
  readonly hashWantsForm = signal(false);

  readonly form: LeadPageFormValue = {
    name: '',
    surname: '',
    phone: '',
    email: '',
    state: '',
    message: '',
    consent: false,
  };

  readonly firstName = computed(() => {
    const page = this.page();
    return String(page?.name ?? '').trim().split(/\s+/)[0] || 'your host';
  });

  readonly heroBadge = computed(() => this.text(this.page(), 'heroBadge') || 'Partner introduction');
  readonly heroHeadline = computed(
    () => this.text(this.page(), 'headline') || 'A simpler way to build something of your own.',
  );
  readonly heroTagline = computed(() => {
    const page = this.page();
    return (
      this.text(page, 'businessTagline') ||
      page?.store?.tagline ||
      `A personal invitation from ${this.firstName()}`
    );
  });
  readonly heroSub = computed(
    () =>
      this.text(this.page(), 'subHeadline') ||
      this.text(this.page(), 'bio') ||
      'No hype. Just a straightforward conversation about what you want next.',
  );
  readonly story = computed(() => {
    const page = this.page();
    const written = this.text(page, 'aboutStory');
    if (written) return written;
    const role = this.text(page, 'jobTitle');
    const intro = role ? `I work in ${role.toLowerCase()} and I’m building something of my own.` : `I’m ${this.firstName()}.`;
    return `${intro} I created this page as a simple place to start a real conversation — no pitch, no pressure, and no obligation to decide anything today. If you’re curious about a different path, I’d be glad to talk it through with you.`;
  });
  readonly inviteNote = computed(() => this.text(this.page(), 'inviteNote'));
  readonly testimonial = computed(() => this.text(this.page(), 'testimonial'));
  readonly location = computed(() => this.text(this.page(), 'locationDisplay'));
  readonly displayPhone = computed(() => this.text(this.page(), 'displayPhone'));
  readonly displayEmail = computed(() => this.text(this.page(), 'displayEmail'));
  readonly jobTitle = computed(() => this.text(this.page(), 'jobTitle'));

  readonly points = computed(() => {
    const written = this.rawArray(this.page()?.landing?.['opportunityPoints']);
    if (written.length) return written.slice(0, 6);
    return [
      `A direct conversation with ${this.firstName()}`,
      'A clear explanation of what this involves',
      'Time to decide, with no pressure',
      'A next step only if it feels right for you',
    ];
  });

  readonly achievements = computed(() => {
    const raw = this.text(this.page(), 'achievements');
    return raw
      ? raw
          .split(/\r?\n|;/)
          .map((line) => line.trim())
          .filter(Boolean)
          .slice(0, 6)
      : [];
  });

  readonly steps: LeadPageStep[] = [
    {
      title: 'Share a little about you',
      copy: 'A first name and a phone number are enough to get the conversation started.',
    },
    {
      title: 'Have a real conversation',
      copy: 'You’ll hear back personally — no call centre, no automated sales sequence.',
    },
    {
      title: 'Choose your next step',
      copy: 'Ask questions, take your time, and decide only when the fit feels right.',
    },
  ];

  readonly socials = computed<LeadPageSocial[]>(() => {
    const page = this.page();
    const links: Array<{ key: string; label: string; icon: string }> = [
      { key: 'facebookPage', label: 'Facebook', icon: 'public' },
      { key: 'instagramPage', label: 'Instagram', icon: 'photo_camera' },
      { key: 'tiktokPage', label: 'TikTok', icon: 'music_note' },
      { key: 'twitterPage', label: 'X', icon: 'alternate_email' },
      { key: 'linkedinPage', label: 'LinkedIn', icon: 'work' },
      { key: 'youtubePage', label: 'YouTube', icon: 'play_circle' },
    ];
    return links
      .map(({ key, label, icon }) => ({ label, icon, url: this.text(page, key) }))
      .filter((link) => /^https?:\/\//i.test(link.url));
  });

  readonly whatsappUrl = computed(() => {
    const page = this.page();
    if (!page) return null;
    const direct = this.text(page, 'whatsappChatLink');
    if (direct && /^https?:\/\//i.test(direct)) return direct;
    const phone = this.text(page, 'displayPhone');
    if (!phone) return null;
    const digits = phone.replace(/\D/g, '').replace(/^0/, '234');
    return digits ? `https://wa.me/${digits}` : null;
  });

  readonly groupUrl = computed(() => {
    const group = this.text(this.page(), 'whatsappGroupLink');
    return /^https?:\/\//i.test(group) ? group : null;
  });

  readonly joinUrl = computed(() => {
    const username = this.page()?.username;
    if (!username) return null;
    const base = String((environment as { platformUrl?: string }).platformUrl ?? '').replace(/\/+$/, '');
    return base ? `${base}/join?ref=${encodeURIComponent(username)}` : null;
  });

  readonly videoUrl = computed(() => {
    const url = this.text(this.page(), 'videoTestimonialUrl');
    return /^https?:\/\//i.test(url) ? url : null;
  });

  readonly videoDomain = computed(() => {
    const url = this.videoUrl();
    if (!url) return 'Video testimonial';
    try {
      return new URL(url).hostname.replace(/^www\./, '');
    } catch {
      return 'Video testimonial';
    }
  });

  readonly hasDirectContact = computed(
    () => Boolean(this.whatsappUrl() || this.displayPhone() || this.displayEmail() || this.page()?.store),
  );

  load(): void {
    const username = String(this.route.snapshot.paramMap.get('username') ?? '').trim();
    if (!username) {
      this.error.set('This page link is incomplete.');
      this.loading.set(false);
      return;
    }

    this.store.publicLeadPage(username).subscribe({
      next: (res) => {
        this.page.set(res.data);
        this.applyMeta(res.data);
        this.loading.set(false);
        this.hashWantsForm.set(typeof window !== 'undefined' && window.location.hash === '#lead-form');
      },
      error: (err: unknown) => {
        this.error.set(storeError(err));
        this.loading.set(false);
      },
    });
  }

  submit(form: NgForm): void {
    const page = this.page();
    if (!page || this.submitting()) return;

    this.formError.set(null);
    if (form.invalid || !this.form.consent) {
      form.control.markAllAsTouched();
      this.formError.set(
        !this.form.consent
          ? 'Please agree to be contacted so the conversation can continue.'
          : 'Please complete your name and phone number.',
      );
      return;
    }

    this.submitting.set(true);
    this.store
      .submitPublicLead(page.username, {
        name: this.form.name.trim(),
        surname: this.form.surname.trim(),
        phone: this.form.phone.trim(),
        email: this.form.email.trim(),
        state: this.form.state.trim(),
        message: this.form.message.trim(),
      })
      .pipe(finalize(() => this.submitting.set(false)))
      .subscribe({
        next: (res) => {
          this.submitted.set(true);
          this.successMessage.set(res.message ?? 'Your details are with the team.');
        },
        error: (err: unknown) => this.formError.set(storeError(err)),
      });
  }

  reset(): void {
    this.submitted.set(false);
    this.successMessage.set('');
    this.formError.set(null);
    this.form.name = '';
    this.form.surname = '';
    this.form.phone = '';
    this.form.email = '';
    this.form.state = '';
    this.form.message = '';
    this.form.consent = false;
  }

  async share(): Promise<'shared' | 'copied' | 'failed'> {
    if (typeof window === 'undefined') return 'failed';
    const page = this.page();
    const url = window.location.href;
    const title = page ? `${page.name} · MarketSpase` : 'MarketSpase';
    const text = page ? this.heroHeadline() : 'Start a conversation on MarketSpase.';

    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ title, text, url });
        return 'shared';
      } catch {
        /* Fall through to copy when the share sheet is dismissed. */
      }
    }

    try {
      await navigator.clipboard.writeText(url);
      return 'copied';
    } catch {
      return 'failed';
    }
  }

  text(page: PublicLeadPage | null, key: string): string {
    const value = page?.landing?.[key];
    return Array.isArray(value) ? value.join(', ') : String(value ?? '').trim();
  }

  image(value: string): string {
    return storeAssetUrl(value);
  }

  initial(name: string): string {
    return String(name ?? 'M').trim().charAt(0).toUpperCase();
  }

  private rawArray(value: string | string[] | undefined): string[] {
    return Array.isArray(value) ? value.map((item) => String(item).trim()).filter(Boolean) : [];
  }

  private applyMeta(page: PublicLeadPage): void {
    const name = page.name || 'MarketSpase partner';
    const headline = this.text(page, 'headline') || 'Let’s connect';
    const description =
      this.text(page, 'subHeadline') ||
      this.text(page, 'bio') ||
      `Start a personal conversation with ${name} on MarketSpase.`;
    const image = this.image(page.profileImage);
    const url = typeof window !== 'undefined' ? window.location.href : '';

    this.title.setTitle(`${name} · ${headline}`);
    this.meta.updateTag({ name: 'description', content: description });
    this.meta.updateTag({ property: 'og:title', content: `${name} · ${headline}` });
    this.meta.updateTag({ property: 'og:description', content: description });
    this.meta.updateTag({ property: 'og:type', content: 'profile' });
    if (url) this.meta.updateTag({ property: 'og:url', content: url });
    if (image) this.meta.updateTag({ property: 'og:image', content: image });
  }
}
