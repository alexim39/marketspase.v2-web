import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ValidationErrors, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { forkJoin } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { EventService } from '../../../../core/events/event.service';
import {
  AudienceScope,
  CommunityEvent,
  EventAttendee,
  EventComment,
  RsvpStatus,
} from '../../../../core/events/event.models';
import { ApiError, validationDetail } from '../../../../core/http/api-error';
import { PresenceService, PresenceStatus } from '../../../../core/presence/presence.service';
import { publicStorefrontUrl } from '../../../../core/store/public-links';

type EventTab = 'upcoming' | 'mine';

const pad = (value: number): string => String(value).padStart(2, '0');

const toInputDateTime = (date: Date): string => (
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
);

const defaultStart = (): string => {
  const date = new Date(Date.now() + 86_400_000);
  date.setHours(9, 0, 0, 0);
  return toInputDateTime(date);
};

const endAfterStart = (group: AbstractControl): ValidationErrors | null => {
  const starts = String(group.get('startsAt')?.value ?? '');
  const ends = String(group.get('endsAt')?.value ?? '');
  if (!starts || !ends) return null;
  return ends <= starts ? { endsBeforeStart: true } : null;
};

const withDetail = (err: ApiError): string => {
  const detail = validationDetail(err);
  return detail ? `${err.message} — ${detail}` : err.message;
};

/** Shared community events, RSVP, discussion, attendance and composer state. */
@Injectable()
export class CommunityEventsFacade {
  private readonly eventsApi = inject(EventService);
  private readonly presence = inject(PresenceService);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  readonly loading = signal(true);
  readonly publishing = signal(false);
  readonly actingId = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly publishError = signal<string | null>(null);
  readonly featureError = signal<string | null>(null);
  readonly composerOpen = signal(false);
  readonly editingId = signal<string | null>(null);
  readonly confirmingCancelId = signal<string | null>(null);
  readonly teamId = signal<string | null>(null);
  readonly teamName = signal('');
  readonly tab = signal<EventTab>('upcoming');
  readonly upcoming = signal<CommunityEvent[]>([]);
  readonly mine = signal<CommunityEvent[]>([]);
  readonly presenceMap = signal<Record<string, string | null>>({});

  readonly shareEventId = signal<string | null>(null);
  readonly openThreadId = signal<string | null>(null);
  readonly attendeesOpenId = signal<string | null>(null);
  readonly attendees = signal<Record<string, EventAttendee[]>>({});
  readonly attendeesLoading = signal(false);
  readonly markingId = signal<string | null>(null);
  readonly threadComments = signal<Record<string, EventComment[]>>({});
  readonly threadLoading = signal(false);
  readonly threadError = signal<string | null>(null);
  readonly threadSending = signal(false);
  readonly threadDraft = signal('');
  readonly replyTo = signal<{ id: string; name: string } | null>(null);
  readonly confirmingCommentId = signal<string | null>(null);

  private started = false;

  readonly form = this.fb.nonNullable.group({
    title: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(120)]],
    body: ['', [Validators.required, Validators.maxLength(2000)]],
    startsAt: [defaultStart(), Validators.required],
    endsAt: [''],
    location: ['', Validators.maxLength(200)],
    scope: ['global' as AudienceScope, Validators.required],
  }, { validators: endAfterStart });

  readonly rsvpOptions: Array<{ label: string; value: RsvpStatus; icon: string }> = [
    { label: 'Going', value: 'going', icon: 'check_circle' },
    { label: 'Interested', value: 'interested', icon: 'star_border' },
    { label: 'Declined', value: 'declined', icon: 'cancel' },
  ];

  readonly sortedUpcoming = computed(() => [...this.upcoming()].sort((a, b) => {
    if (!!a.featured !== !!b.featured) return a.featured ? -1 : 1;
    return new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime();
  }));

  readonly sortedMine = computed(() => [...this.mine()].sort((a, b) => {
    if (!!a.featured !== !!b.featured) return a.featured ? -1 : 1;
    const aPast = this.isPast(a);
    const bPast = this.isPast(b);
    if (aPast !== bPast) return aPast ? 1 : -1;
    const delta = new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime();
    return aPast ? -delta : delta;
  }));

  readonly visible = computed(() => this.tab() === 'upcoming' ? this.sortedUpcoming() : this.sortedMine());

  readonly totalGoing = computed(() => this.upcoming().reduce((sum, event) => sum + (event.rsvps?.going ?? 0), 0));

  readonly featuredCount = computed(() => {
    const featured = new Map<string, boolean>();
    for (const event of [...this.upcoming(), ...this.mine()]) featured.set(event.id, !!event.featured);
    return [...featured.values()].filter(Boolean).length;
  });

  readonly pageError = computed(() => this.error() ?? this.featureError());

  readonly nextEvent = computed(() => [...this.upcoming()]
    .filter((event) => !this.isPast(event))
    .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime())[0] ?? null);

  readonly nextEventTitle = computed(() => this.nextEvent()?.title ?? 'Your calendar is open');

  readonly featuredEvent = computed(() => this.sortedUpcoming().find((event) => !!event.featured) ?? null);

  readonly nextEventIn = computed(() => {
    const event = this.nextEvent();
    if (!event) return 'No event scheduled';
    const start = new Date(event.startsAt);
    if (Number.isNaN(start.getTime()) || start.getTime() < Date.now()) return 'Happening now';
    const today = new Date();
    const from = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
    const to = new Date(start.getFullYear(), start.getMonth(), start.getDate()).getTime();
    const days = Math.round((to - from) / 86_400_000);
    if (days <= 0) return 'Today';
    if (days === 1) return 'Tomorrow';
    return `In ${days} days`;
  });

  ensureLoaded(): void {
    if (this.started) return;
    this.started = true;
    this.applyTeamHandoff();
    this.reload();
  }

  reload(silent = false): void {
    if (!silent || (this.upcoming().length === 0 && this.mine().length === 0)) this.loading.set(true);
    this.error.set(null);
    this.featureError.set(null);
    forkJoin({ upcoming: this.eventsApi.upcoming(), mine: this.eventsApi.mine() })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ upcoming, mine }) => {
          this.upcoming.set(upcoming.data?.items ?? []);
          this.mine.set(mine.data?.items ?? []);
          this.loading.set(false);
          this.refreshPresence();
        },
        error: (err: ApiError) => {
          this.error.set(err.message);
          this.loading.set(false);
        },
      });
  }

  setTab(tab: EventTab): void {
    this.tab.set(tab);
    this.confirmingCancelId.set(null);
  }

  openComposer(): void {
    this.resetForm();
    this.editingId.set(null);
    this.publishError.set(null);
    this.composerOpen.set(true);
  }

  closeComposer(): void {
    if (this.publishing()) return;
    this.composerOpen.set(false);
    this.editingId.set(null);
    this.publishError.set(null);
  }

  startEdit(event: CommunityEvent): void {
    this.form.reset({
      title: event.title,
      body: event.body,
      startsAt: toInputDateTime(new Date(event.startsAt)),
      endsAt: event.endsAt ? toInputDateTime(new Date(event.endsAt)) : '',
      location: event.location ?? '',
      scope: event.scope,
    });
    this.teamId.set(event.teamId ?? this.teamId());
    this.editingId.set(event.id);
    this.composerOpen.set(true);
    this.publishError.set(null);
    this.confirmingCancelId.set(null);
  }

  publish(): void {
    if (this.form.invalid || this.publishing()) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    if (value.scope === 'members' && !this.teamId()) {
      this.publishError.set('Team context is missing — reopen the composer from the team page.');
      return;
    }
    this.publishing.set(true);
    this.publishError.set(null);
    const payload = {
      title: value.title.trim(),
      body: value.body.trim(),
      startsAt: value.startsAt,
      ...(value.endsAt.trim() ? { endsAt: value.endsAt.trim() } : {}),
      location: value.location.trim(),
      scope: value.scope,
      ...(value.scope === 'members' && this.teamId() ? { teamId: this.teamId() as string } : {}),
    };
    const editing = this.editingId();
    const request = editing ? this.eventsApi.update(editing, payload) : this.eventsApi.create(payload);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.publishing.set(false);
        this.composerOpen.set(false);
        this.editingId.set(null);
        this.notice.set(editing ? 'Event updated.' : 'Event created and added to your events.');
        this.resetForm();
        this.tab.set('mine');
        this.reload(true);
      },
      error: (err: ApiError) => {
        this.publishing.set(false);
        this.publishError.set(withDetail(err));
      },
    });
  }

  rsvp(event: CommunityEvent, status: RsvpStatus): void {
    if (this.actingId()) return;
    this.actingId.set(event.id);
    this.error.set(null);
    this.eventsApi.rsvp(event.id, status)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.actingId.set(null);
          const counts = res.data?.counts;
          const patch = (list: CommunityEvent[]): CommunityEvent[] => list.map((item) => (
            item.id === event.id ? { ...item, myRsvp: status, ...(counts ? { rsvps: counts } : {}) } : item
          ));
          this.upcoming.set(patch(this.upcoming()));
          this.mine.set(patch(this.mine()));
        },
        error: (err: ApiError) => {
          this.actingId.set(null);
          this.error.set(err.message);
        },
      });
  }

  toggleFeature(event: CommunityEvent): void {
    if (this.actingId() === event.id) return;
    const want = !event.featured;
    const previousUpcoming = this.upcoming();
    const previousMine = this.mine();
    this.actingId.set(event.id);
    this.featureError.set(null);
    const patch = (list: CommunityEvent[]): CommunityEvent[] => list.map((item) => (
      item.id === event.id ? { ...item, featured: want } : item
    ));
    this.upcoming.set(patch(previousUpcoming));
    this.mine.set(patch(previousMine));
    this.eventsApi.feature(event.id, want)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.actingId.set(null);
          const updated = res.data ?? null;
          if (updated) {
            const apply = (list: CommunityEvent[]): CommunityEvent[] => list.map((item) => (
              item.id === event.id ? { ...item, ...updated } : item
            ));
            this.upcoming.set(apply(this.upcoming()));
            this.mine.set(apply(this.mine()));
          } else {
            this.reload(true);
          }
        },
        error: (err: ApiError) => {
          this.actingId.set(null);
          this.upcoming.set(previousUpcoming);
          this.mine.set(previousMine);
          this.featureError.set(err.message);
        },
      });
  }

  requestCancel(event: CommunityEvent): void {
    this.confirmingCancelId.set(event.id);
  }

  cancelDelete(): void {
    this.confirmingCancelId.set(null);
  }

  confirmCancel(event: CommunityEvent): void {
    if (this.actingId()) return;
    this.actingId.set(event.id);
    this.eventsApi.cancel(event.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.actingId.set(null);
          this.confirmingCancelId.set(null);
          this.notice.set('Event cancelled.');
          this.reload(true);
        },
        error: (err: ApiError) => {
          this.actingId.set(null);
          this.error.set(err.message);
        },
      });
  }

  toggleShare(event: CommunityEvent): void {
    this.shareEventId.set(this.shareEventId() === event.id ? null : event.id);
  }

  toggleThread(event: CommunityEvent): void {
    const open = this.openThreadId() === event.id ? null : event.id;
    this.openThreadId.set(open);
    this.threadError.set(null);
    this.replyTo.set(null);
    this.confirmingCommentId.set(null);
    if (open) this.loadThread(event.id);
  }

  loadThread(eventId: string): void {
    this.threadLoading.set(true);
    this.threadError.set(null);
    this.eventsApi.comments(eventId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          const rows = res.data ?? [];
          this.threadComments.set({ ...this.threadComments(), [eventId]: rows });
          this.threadLoading.set(false);
          this.refreshPresence(rows.map((comment) => comment.authorId));
        },
        error: (err: ApiError) => {
          this.threadLoading.set(false);
          this.threadError.set(err.message);
        },
      });
  }

  sendThreadComment(event: CommunityEvent): void {
    const body = this.threadDraft().trim();
    if (!body || this.threadSending()) return;
    const reply = this.replyTo();
    this.threadSending.set(true);
    this.threadError.set(null);
    this.eventsApi.addComment(event.id, body, reply?.id ?? null)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.threadSending.set(false);
          this.threadDraft.set('');
          this.replyTo.set(null);
          if (res.data) {
            const rows = [...(this.threadComments()[event.id] ?? []), res.data];
            this.threadComments.set({ ...this.threadComments(), [event.id]: rows });
            this.refreshPresence([res.data.authorId]);
          }
          this.bumpCount(event.id, 1);
        },
        error: (err: ApiError) => {
          this.threadSending.set(false);
          this.threadError.set(err.message);
        },
      });
  }

  requestDeleteComment(comment: EventComment): void {
    this.confirmingCommentId.set(comment.id);
  }

  cancelDeleteComment(): void {
    this.confirmingCommentId.set(null);
  }

  deleteThreadComment(event: CommunityEvent, comment: EventComment): void {
    this.eventsApi.deleteComment(event.id, comment.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          const ids = new Set([comment.id, ...this.replies(event.id, comment.id).map((reply) => reply.id)]);
          const rows = (this.threadComments()[event.id] ?? []).filter((item) => !ids.has(item.id));
          this.threadComments.set({ ...this.threadComments(), [event.id]: rows });
          this.confirmingCommentId.set(null);
          this.bumpCount(event.id, comment.parentId ? -1 : -ids.size);
        },
        error: (err: ApiError) => {
          this.confirmingCommentId.set(null);
          this.threadError.set(err.message);
        },
      });
  }

  topComments(eventId: string): EventComment[] {
    return (this.threadComments()[eventId] ?? []).filter((comment) => !comment.parentId);
  }

  replies(eventId: string, parentId: string): EventComment[] {
    return (this.threadComments()[eventId] ?? []).filter((comment) => String(comment.parentId) === String(parentId));
  }

  canDeleteComment(event: CommunityEvent, comment: EventComment): boolean {
    const id = this.myId();
    return !!id && (String(comment.authorId) === id || String(event.authorId) === id);
  }

  toggleAttendees(event: CommunityEvent): void {
    const open = this.attendeesOpenId() === event.id ? null : event.id;
    this.attendeesOpenId.set(open);
    if (open && !this.attendees()[event.id]) this.loadAttendees(event.id);
  }

  attendeeList(eventId: string): EventAttendee[] {
    return this.attendees()[eventId] ?? [];
  }

  recap(eventId: string): { going: number; attended: number; noShow: number } {
    const rows = this.attendeeList(eventId);
    const going = rows.filter((row) => row.status === 'going').length;
    const attended = rows.filter((row) => row.attended === true).length;
    return { going, attended, noShow: Math.max(0, going - attended) };
  }

  setAttendance(event: CommunityEvent, attendee: EventAttendee, attended: boolean): void {
    const key = `${event.id}:${attendee.partnerId}`;
    if (this.markingId()) return;
    this.markingId.set(key);
    this.eventsApi.markAttendance(event.id, attendee.partnerId, attended)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.markingId.set(null);
          const rows = this.attendeeList(event.id).map((row) => (
            row.partnerId === attendee.partnerId ? { ...row, attended } : row
          ));
          this.attendees.set({ ...this.attendees(), [event.id]: rows });
        },
        error: (err: ApiError) => {
          this.markingId.set(null);
          this.error.set(err.message);
        },
      });
  }

  isMine(event: CommunityEvent): boolean {
    return this.mine().some((item) => item.id === event.id);
  }

  isPast(event: CommunityEvent): boolean {
    const time = new Date(event.startsAt).getTime();
    return !Number.isNaN(time) && time <= Date.now();
  }

  canManageAttendees(event: CommunityEvent): boolean {
    return this.isMine(event) || this.auth.isAdmin();
  }

  canFeature(event: CommunityEvent): boolean {
    if (this.isMine(event)) return true;
    try {
      return this.auth.isAdmin();
    } catch {
      return false;
    }
  }

  scopeLabel(scope: AudienceScope): string {
    switch (scope) {
      case 'team': return 'My team';
      case 'leadership': return 'Leadership';
      case 'members': return 'Team members';
      default: return 'Everyone';
    }
  }

  whenLabel(event: CommunityEvent): string {
    const at = new Date(event.startsAt);
    const when = Number.isNaN(at.getTime())
      ? 'Date to be confirmed'
      : at.toLocaleString('en-NG', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
    return event.location ? `${when} · ${event.location}` : when;
  }

  personalLink(): string {
    const user = this.auth.currentUser();
    const handle = String(user?.storeSlug ?? user?.username ?? '').trim().toLowerCase();
    return publicStorefrontUrl(handle);
  }

  inviteText(event: CommunityEvent): string {
    return `You're invited: ${event.title} — ${this.whenLabel(event)}. Join me here: ${this.personalLink()}`;
  }

  presenceOf(authorId: string | null | undefined): PresenceStatus {
    if (!authorId) return null;
    return this.presence.statusOf(this.presenceMap()[String(authorId)] ?? null);
  }

  clearNotice(): void {
    this.notice.set(null);
  }

  clearError(): void {
    this.error.set(null);
    this.featureError.set(null);
  }

  private loadAttendees(eventId: string): void {
    this.attendeesLoading.set(true);
    this.eventsApi.attendees(eventId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.attendees.set({ ...this.attendees(), [eventId]: res.data?.attendees ?? [] });
          this.attendeesLoading.set(false);
        },
        error: (err: ApiError) => {
          this.attendeesLoading.set(false);
          this.error.set(err.message);
        },
      });
  }

  private bumpCount(eventId: string, delta: number): void {
    const bump = (list: CommunityEvent[]) => list.map((event) => event.id === eventId
      ? { ...event, commentCount: Math.max(0, (event.commentCount ?? 0) + delta) }
      : event);
    this.upcoming.set(bump(this.upcoming()));
    this.mine.set(bump(this.mine()));
  }

  private refreshPresence(extraIds: string[] = []): void {
    const ids = [...[...this.upcoming(), ...this.mine()].map((event) => event.authorId), ...extraIds];
    if (ids.length === 0) return;
    this.presence.lookup(ids)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((map) => this.presenceMap.set({ ...this.presenceMap(), ...map }));
  }

  private myId(): string {
    return String(this.auth.currentUser()?.id ?? '');
  }

  private resetForm(): void {
    this.form.reset({
      title: '',
      body: '',
      startsAt: defaultStart(),
      endsAt: '',
      location: '',
      scope: 'global',
    });
  }

  private applyTeamHandoff(): void {
    const team = this.route.snapshot.queryParamMap.get('team')?.trim() ?? '';
    const teamName = this.route.snapshot.queryParamMap.get('teamName')?.trim() ?? '';
    if (!team || !teamName) return;
    this.teamId.set(team);
    this.teamName.set(teamName);
    this.form.patchValue({
      title: `${teamName} — `,
      body: `For the ${teamName} team. `,
      scope: 'members',
    });
    this.composerOpen.set(true);
  }
}
