import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { environment } from '../../../../../environments/environment';
import { AuthService } from '../../../../core/auth/auth.service';
import { PartnerInterface, PartnerService } from '../../../../_common/services/partner.service';

export interface MoreLink {
  label: string;
  detail: string;
  icon: string;
  link?: string;
  external?: string;
  quick?: boolean;
}

export interface MoreGroup {
  key: string;
  label: string;
  icon: string;
  tone: 'brand' | 'info' | 'ok' | 'warm';
  links: MoreLink[];
}

export interface ProfileCheck {
  label: string;
  done: boolean;
}

/** Shared account identity, profile completeness and destination search. */
@Injectable()
export class MoreFacade {
  private readonly auth = inject(AuthService);
  private readonly partners = inject(PartnerService);
  private readonly destroyRef = inject(DestroyRef);

  readonly query = signal('');
  readonly user = this.auth.currentUser;
  readonly partner = signal<PartnerInterface | null>(null);
  readonly isAdmin = this.auth.isAdmin;
  readonly adminUrl = environment.adminUrl;

  constructor() {
    this.partners.getSharedPartnerData$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((partner) => this.partner.set(partner ?? null));
  }

  readonly groups: MoreGroup[] = [
    {
      key: 'account',
      label: 'Account',
      icon: 'person',
      tone: 'brand',
      links: [
        { label: 'Settings', detail: 'Profile, contact details and security.', icon: 'settings', link: '/dashboard/settings/profiles', quick: true },
        { label: 'Appearance', detail: 'Light, dark or system theme for this device.', icon: 'palette', link: '/dashboard/settings/appearance' },
        { label: 'Verification & KYC', detail: 'Identity status, age check and review notes.', icon: 'verified_user', link: '/dashboard/settings/verification', quick: true },
        { label: 'Trust & compliance', detail: 'Identity, consent, statements, data export and deletion.', icon: 'shield', link: '/dashboard/settings/trust' },
        { label: 'Personal page', detail: 'Set up the public lead page prospects see.', icon: 'public', link: '/dashboard/settings/landing-page' },
        { label: 'Notification settings', detail: 'Channels and categories.', icon: 'notifications', link: '/dashboard/notifications/preferences' },
        { label: 'Notifications center', detail: 'Everything that needs your attention.', icon: 'inbox', link: '/dashboard/notifications/center' },
      ],
    },
    {
      key: 'insights',
      label: 'Insights',
      icon: 'insights',
      tone: 'ok',
      links: [
        { label: "How I'm doing", detail: 'Personal and team health summary.', icon: 'monitoring', link: '/dashboard/insights' },
        { label: 'My Business', detail: 'Your numbers and next moves in one screen.', icon: 'business_center', link: '/dashboard/insights/my-business' },
        { label: 'Reports & downloads', detail: 'Export your business data.', icon: 'download', link: '/dashboard/insights/downloads' },
      ],
    },
    {
      key: 'support',
      label: 'Support & help',
      icon: 'support_agent',
      tone: 'warm',
      links: [
        { label: 'Ask Ora', detail: 'Context-aware growth coach.', icon: 'smart_toy', link: '/dashboard/ora', quick: true },
        { label: 'Get help', detail: 'Submit a support ticket and track it.', icon: 'help', link: '/dashboard/support/ticket', quick: true },
        { label: 'About', detail: 'About this app and the platform.', icon: 'info', link: '/dashboard/support/about/app' },
      ],
    },
  ];

  readonly adminLink: MoreLink = {
    label: 'Admin console',
    detail: 'Money, growth, commerce and members.',
    icon: 'open_in_new',
    external: this.adminUrl,
  };

  readonly profileImage = computed(() => this.partner()?.profileImage ?? this.user()?.profileImage ?? null);
  readonly userName = computed(() => {
    const partner = this.partner();
    const user = this.user();
    return [partner?.name ?? user?.name, partner?.surname ?? user?.surname].filter(Boolean).join(' ').trim()
      || String(partner?.username ?? user?.username ?? '').trim()
      || 'MarketSpase member';
  });
  readonly userHandle = computed(() => {
    const username = String(this.partner()?.username ?? this.user()?.username ?? '').trim();
    return username ? `@${username}` : '';
  });
  readonly contact = computed(() => String(
    this.partner()?.email ?? this.user()?.email ?? this.partner()?.phone ?? this.user()?.phone ?? '',
  ).trim());
  readonly initials = computed(() => {
    const user = this.user();
    return `${user?.name?.[0] ?? ''}${user?.surname?.[0] ?? ''}`.toUpperCase() || 'MS';
  });
  readonly roleLabel = computed(() => this.auth.role() === 'admin'
    ? 'Admin'
    : (this.user()?.commissionRank ?? 'Partner'));
  readonly accountLabel = computed(() => this.user()?.accountState === 'partner'
    ? 'Activated partner'
    : 'Member');
  readonly kycLabel = computed(() => {
    const status = this.user()?.kycStatus ?? 'not_started';
    return status.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
  });

  readonly profileChecks = computed<ProfileCheck[]>(() => {
    const user = this.user() as unknown as {
      phone?: unknown;
      profileImage?: unknown;
      address?: { street?: unknown; city?: unknown; state?: unknown };
    } | null;
    const filled = (value: unknown): boolean => String(value ?? '').trim().length > 0;
    return [
      { label: 'Phone number', done: filled(user?.phone) },
      { label: 'Street address', done: filled(user?.address?.street) },
      { label: 'City', done: filled(user?.address?.city) },
      { label: 'State', done: filled(user?.address?.state) },
      { label: 'Profile photo', done: filled(user?.profileImage) },
    ];
  });
  readonly profilePercent = computed(() => {
    const checks = this.profileChecks();
    return Math.round((checks.filter((check) => check.done).length / checks.length) * 100);
  });
  readonly missingProfile = computed(() => this.profileChecks().filter((check) => !check.done).length);

  readonly quickLinks = computed(() => this.groups
    .flatMap((group) => group.links)
    .filter((link) => link.quick)
    .slice(0, 4));

  readonly filteredGroups = computed(() => {
    const search = this.query().trim().toLowerCase();
    if (!search) return this.groups;
    return this.groups
      .map((group) => ({
        ...group,
        links: group.links.filter((link) => (
          `${link.label} ${link.detail} ${group.label}`.toLowerCase().includes(search)
        )),
      }))
      .filter((group) => group.links.length > 0);
  });

  readonly resultCount = computed(() => this.filteredGroups()
    .reduce((sum, group) => sum + group.links.length, 0));

  readonly totalDestinations = computed(() => this.groups
    .reduce((sum, group) => sum + group.links.length, 0));

  readonly hasQuery = computed(() => this.query().trim().length > 0);

  setQuery(value: string): void {
    this.query.set(String(value ?? ''));
  }

  clearQuery(): void {
    this.query.set('');
  }

  trackLink(_: number, link: MoreLink): string {
    return link.link ?? link.external ?? link.label;
  }
}
