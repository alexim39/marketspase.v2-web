import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, finalize, firstValueFrom, forkJoin, of } from 'rxjs';
import { AuthService } from '../../../../../core/auth/auth.service';
import { ApiError, userError } from '../../../../../core/http/api-error';
import { PresenceService, PresenceStatus } from '../../../../../core/presence/presence.service';
import { viewsLabel } from '../../../../../core/ui/view-count';
import { WeeklyVideoService } from '../../../../../core/weekly-video/weekly-video.service';
import {
  CurrentWeeklyVideo,
  WeeklyVideoHistoryItem,
  WeeklyVideoProgress,
  WeeklyVideoReflection,
} from '../../../../../core/weekly-video/weekly-video.models';

const MIN_REFLECTION = 20;

/** Shared weekly briefing, watch progress, reflections and archive state. */
@Injectable()
export class WeeklyVideoFacade {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly videoApi = inject(WeeklyVideoService);
  private readonly auth = inject(AuthService);
  private readonly presence = inject(PresenceService);
  private readonly destroyRef = inject(DestroyRef);

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly data = signal<CurrentWeeklyVideo | null>(null);
  readonly history = signal<WeeklyVideoHistoryItem[]>([]);
  readonly comments = signal<WeeklyVideoReflection[]>([]);
  readonly commentsTotal = signal(0);
  readonly commentsLoading = signal(false);
  readonly commentsError = signal<string | null>(null);
  readonly reflectionText = signal('');
  readonly reflectionSaving = signal(false);
  readonly reflectionError = signal<string | null>(null);
  readonly reflectionNotice = signal<string | null>(null);
  readonly editingReflection = signal(false);
  readonly presenceMap = signal<Record<string, string | null>>({});
  readonly commentsPreviewSize = 5;

  private commentsLoadedFor: string | null = null;
  private started = false;

  readonly me = computed(() => this.auth.currentUser());
  readonly meName = computed(() => {
    const user = this.me();
    return [user?.name, user?.surname].filter(Boolean).join(' ').trim()
      || String(user?.username ?? '').trim()
      || 'You';
  });
  readonly video = computed(() => this.data()?.video ?? null);
  readonly progress = computed(() => this.data()?.progress ?? null);
  readonly reflection = computed(() => this.data()?.reflection ?? null);
  readonly engagement = computed(() => this.data()?.engagement ?? null);
  readonly verifiedPercent = computed(() => Number(this.progress()?.percent ?? 0));
  readonly watchRequirement = computed(() => this.engagement()?.completionPercent ?? 90);
  readonly remainingPercent = computed(() => (
    Math.max(0, Math.ceil((this.watchRequirement() - this.verifiedPercent()) * 10) / 10)
  ));
  readonly weekCommitted = computed(() => Boolean(this.progress()?.completed && this.reflection()));
  readonly completed = computed(() => Boolean(this.progress()?.completed));
  readonly viewCount = computed(() => Math.max(0, Math.floor(Number(this.video()?.viewCount ?? 0) || 0)));
  readonly viewLabel = computed(() => viewsLabel(this.viewCount()));
  readonly isCurrentWeek = computed(() => {
    const video = this.video();
    const engagement = this.engagement();
    return Boolean(video && engagement && video.weekStart === engagement.currentWeek);
  });
  readonly isPastWeek = computed(() => Boolean(this.video() && !this.isCurrentWeek()));
  readonly statusLabel = computed(() => {
    if (!this.video()) return 'No video';
    if (this.weekCommitted()) return 'Week complete';
    if (this.completed()) return 'Reflection pending';
    if (this.verifiedPercent() > 0) return 'In progress';
    return 'Not started';
  });
  readonly statusTone = computed(() => {
    if (this.weekCommitted()) return 'is-complete';
    if (this.completed()) return 'is-ready';
    if (this.verifiedPercent() > 0) return 'is-progress';
    return 'is-idle';
  });
  readonly reflectionStatus = computed(() => (
    this.reflection() ? 'Submitted' : this.completed() ? 'Ready' : 'Locked'
  ));
  readonly reflectionStatusTone = computed(() => (
    this.reflection() ? 'is-complete' : this.completed() ? 'is-ready' : 'is-idle'
  ));
  readonly reflectionReady = computed(() => this.reflectionText().trim().length >= MIN_REFLECTION);
  readonly reflectionLength = computed(() => this.reflectionText().trim().length);
  readonly pastVideos = computed(() => {
    const currentId = this.video()?.id;
    return this.history().filter((item) => item.id !== currentId);
  });
  readonly unlockLabel = computed(() => (
    this.completed() ? 'Reflection unlocked' : `${this.remainingPercent()}% more to unlock`
  ));
  readonly streakLabel = computed(() => {
    const streak = this.engagement()?.currentStreak ?? 0;
    return `${streak}-week streak`;
  });

  ensureLoaded(): void {
    if (this.started) return;
    this.started = true;
    this.route.paramMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => this.load(params.get('id')));
  }

  retry(): void {
    this.load(this.route.snapshot.paramMap.get('id'));
  }

  load(id: string | null): void {
    this.loading.set(true);
    this.error.set(null);
    this.data.set(null);
    this.history.set([]);
    this.comments.set([]);
    this.commentsTotal.set(0);
    this.commentsError.set(null);
    this.commentsLoadedFor = null;
    this.reflectionText.set('');
    this.reflectionError.set(null);
    this.reflectionNotice.set(null);
    this.editingReflection.set(false);

    const main = id ? this.videoApi.detail(id) : this.videoApi.current();
    forkJoin({
      main: main.pipe(catchError((err) => {
        this.error.set(userError(err as ApiError));
        return of(null);
      })),
      history: this.videoApi.list().pipe(catchError(() => of(null))),
    }).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading.set(false)),
    ).subscribe({
      next: ({ main: response, history }) => {
        if (!response) return;
        const current = response.data ?? null;
        this.data.set(current);
        this.history.set(history?.data?.items ?? []);
        if (current?.progress?.completed) void this.loadComments();
      },
      error: (err: ApiError) => this.error.set(userError(err)),
    });
  }

  applyProgress(progress: WeeklyVideoProgress): void {
    this.data.update((current) => current ? { ...current, progress } : current);
    if (progress.completed) void this.loadComments();
  }

  applyViewCount(viewCount: number | undefined): void {
    if (viewCount === undefined || viewCount === null) return;
    const count = Math.max(0, Math.floor(Number(viewCount) || 0));
    this.data.update((current) => current?.video
      ? { ...current, video: { ...current.video, viewCount: count } }
      : current);
  }

  async loadComments(force = false): Promise<void> {
    const video = this.video();
    if (!video || !this.completed()) return;
    if (!force && this.commentsLoadedFor === video.id) return;
    this.commentsLoading.set(true);
    this.commentsError.set(null);
    if (force) {
      this.comments.set([]);
      this.commentsTotal.set(0);
      this.commentsLoadedFor = null;
    }
    try {
      const response = await firstValueFrom(
        this.videoApi.comments(video.id, { limit: this.commentsPreviewSize }),
      );
      const data = response.data;
      if (data) {
        this.comments.set(data.items ?? []);
        this.commentsTotal.set(data.total ?? 0);
        this.commentsLoadedFor = video.id;
        this.refreshPresence();
      }
    } catch {
      this.commentsError.set('Reflections could not be loaded. Please try again.');
    } finally {
      this.commentsLoading.set(false);
    }
  }

  async submitReflection(): Promise<void> {
    const video = this.video();
    const body = this.reflectionText().trim();
    if (!video || this.reflectionSaving()) return;
    if (body.length < MIN_REFLECTION) {
      this.reflectionError.set(`Write at least ${MIN_REFLECTION} characters about what you learned.`);
      return;
    }
    this.reflectionSaving.set(true);
    this.reflectionError.set(null);
    this.reflectionNotice.set(null);
    try {
      const response = await firstValueFrom(this.videoApi.reflect(video.id, body));
      const result = response.data;
      if (result?.comment) {
        this.data.update((current) => current ? {
          ...current,
          reflection: result.comment,
          engagement: result.engagement ?? current.engagement,
        } : current);
        this.reflectionNotice.set('Reflection saved. Thank you for doing the work.');
        this.editingReflection.set(false);
        this.reflectionText.set(result.comment.body);
        await this.loadComments(true);
      }
    } catch (err) {
      this.reflectionError.set(userError(err as ApiError));
    } finally {
      this.reflectionSaving.set(false);
    }
  }

  editReflection(): void {
    const reflection = this.reflection();
    if (!reflection) return;
    this.reflectionText.set(reflection.body);
    this.editingReflection.set(true);
    this.reflectionNotice.set(null);
    this.reflectionError.set(null);
  }

  cancelEditReflection(): void {
    this.editingReflection.set(false);
    this.reflectionText.set(this.reflection()?.body ?? '');
    this.reflectionError.set(null);
  }

  selectHistory(item: WeeklyVideoHistoryItem): void {
    if (item.id === this.video()?.id) return;
    this.scrollTop();
    void this.router.navigate(['/dashboard/learn/video-of-the-week', item.id]);
  }

  goCurrent(): void {
    this.scrollTop();
    void this.router.navigate(['/dashboard/learn/video-of-the-week']);
  }

  historyStatus(item: WeeklyVideoHistoryItem): string {
    if (item.progress?.completed && item.reflected) return 'Complete';
    if (item.progress?.completed) return 'Reflection pending';
    if ((item.progress?.percent ?? 0) > 0) return `${Math.round(item.progress?.percent ?? 0)}% watched`;
    return 'Not started';
  }

  historyTone(item: WeeklyVideoHistoryItem): string {
    if (item.progress?.completed && item.reflected) return 'is-complete';
    if (item.progress?.completed) return 'is-ready';
    if ((item.progress?.percent ?? 0) > 0) return 'is-progress';
    return 'is-idle';
  }

  formatDuration(seconds: number): string {
    const total = Math.max(Number(seconds) || 0, 0);
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const secs = String(total % 60).padStart(2, '0');
    return hours > 0
      ? `${hours}:${String(minutes).padStart(2, '0')}:${secs}`
      : `${minutes}:${secs}`;
  }

  authorName(reflection: WeeklyVideoReflection): string {
    return reflection.author?.name || reflection.author?.username || 'Member';
  }

  presenceOf(authorId: string | null | undefined): PresenceStatus {
    if (!authorId) return null;
    if (String(authorId) === String(this.me()?.id ?? '')) return 'online';
    return this.presence.statusOf(this.presenceMap()[String(authorId)] ?? null);
  }

  reflectionCountLabel(): string {
    const count = this.commentsTotal() || this.data()?.commentCount || 0;
    return count === 1 ? '1 reflection' : `${count} reflections`;
  }

  private refreshPresence(): void {
    const ids = this.comments()
      .map((item) => item.author?.id)
      .filter((id): id is string => Boolean(id));
    if (ids.length === 0) return;
    this.presence.lookup(ids)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((map) => {
        this.presenceMap.update((current) => ({ ...current, ...map }));
      });
  }

  private scrollTop(): void {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }
}
