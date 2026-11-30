import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { DatePipe, DOCUMENT } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { RouterModule } from '@angular/router';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { ErrorStateComponent } from '@marketspase/shared/ui/error-state/error-state.component';
import { MobilePageShellComponent } from '@marketspase/shared/ui/mobile-page-shell/mobile-page-shell.component';
import { DeviceService } from '@marketspase/shared/core/ui/device.service';
import { CommunityService } from '../../../core/community/community.service';
import { PresenceService, PresenceStatus } from '../../../core/presence/presence.service';
import { AuthService } from '../../../core/auth/auth.service';
import { AvatarComponent } from '../../../_common/avatar.component';
import { API_BASE_URL } from '../../../core/config/api-tokens';
import { AudienceScope, DirectoryEntry, FeedComment, FeedPost, POST_KIND_LABELS, PostAttachment, PostKind } from '../../../core/community/community.models';
import { ApiError } from '../../../core/http/api-error';

const MAX_ATTACHMENTS = 4;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_VIDEO_BYTES = 100 * 1024 * 1024;

interface StagedMedia {
  key: string;
  kind: 'image' | 'video';
  previewUrl: string;
  attachment: PostAttachment | null;
  uploading: boolean;
  error: string | null;
}

interface CommunityVoice {
  id: string;
  name: string;
  username: string;
  photo: string | null;
  posts: number;
  likes: number;
}

type MobileFeedFilter = 'all' | 'saved' | PostKind;

const KIND_STYLES: Record<PostKind, string> = {
  standard: 'dp-status--info',
  announcement: 'dp-status--warn',
  recognition: 'dp-status--ok',
  training: 'dp-status--info',
  event: 'dp-status--warn',
};

/**
 * @title Community — team feed, recognition and announcements.
 *
 * Compose by kind + audience, like, thread comments, save, report.
 * Visibility is enforced server-side (team = downline, leadership = ECL+).
 * OnPush + signals, fully typed.
 */
@Component({
  selector: 'async-community-feed',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AvatarComponent, DatePipe, ErrorStateComponent, MatButtonModule, MatChipsModule, MatIconModule, MatInputModule,
    MatProgressBarModule, MatSelectModule, MobilePageShellComponent, PageSkeletonComponent, ReactiveFormsModule, RouterModule,
  ],
  templateUrl: './community-feed.component.html',
  styleUrls: ['./community-feed.component.scss', './community-feed.mobile.scss'],
})
export class CommunityFeedComponent implements OnInit, OnDestroy {
  private readonly community = inject(CommunityService);
  private readonly auth = inject(AuthService);
  private readonly presence = inject(PresenceService);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly apiBase = inject(API_BASE_URL);
  private readonly document = inject(DOCUMENT);
  protected readonly device = inject(DeviceService);
  private stagedSeq = 0;
  /** authorId → lastSeenAt (null = offline/stranger); drives avatar dots. */
  protected readonly presenceMap = signal<Record<string, string | null>>({});

  protected readonly loading = signal(true);
  protected readonly loadingMore = signal(false);
  protected readonly loadingComments = signal(false);
  protected readonly publishing = signal(false);
  protected readonly sendingComment = signal(false);
  protected readonly actingId = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly publishError = signal<string | null>(null);
  protected readonly commentError = signal<string | null>(null);
  protected readonly showCompose = signal(false);
  protected readonly posts = signal<FeedPost[]>([]);
  protected readonly totalLikes = computed(() => this.posts().reduce((sum, p) => sum + (p.likeCount ?? 0), 0));
  protected readonly totalComments = computed(() => this.posts().reduce((sum, p) => sum + (p.commentCount ?? 0), 0));
  protected readonly pinnedCount = computed(() => this.posts().filter((p) => p.pinned).length);
  protected readonly nextCursor = signal<string | null>(null);
  protected readonly openThread = signal<string | null>(null);
  protected readonly comments = signal<FeedComment[]>([]);
  protected readonly draft = signal('');
  protected readonly replyTo = signal<{ postId: string; parentId: string; name: string } | null>(null);
  protected readonly mentionSuggestions = signal<DirectoryEntry[]>([]);
  protected readonly mentionTarget = signal<'post' | 'comment' | null>(null);
  private lastMentionQuery = '';
  protected readonly staged = signal<StagedMedia[]>([]);
  protected readonly uploadError = signal<string | null>(null);
  protected readonly editingId = signal<string | null>(null);
  protected readonly editTitle = signal('');
  protected readonly editBody = signal('');
  protected readonly editLink = signal('');
  protected readonly savingEdit = signal(false);
  protected readonly editError = signal<string | null>(null);
  protected readonly confirmingDeleteId = signal<string | null>(null);
  protected readonly deleting = signal(false);
  protected readonly pinError = signal<string | null>(null);
  /** In-page media viewer (lightbox) — null when closed. */
  protected readonly viewer = signal<{ items: PostAttachment[]; index: number } | null>(null);
  private swipeStartX: number | null = null;

  protected readonly me = computed(() => this.auth.currentUser());
  protected readonly meName = computed(() => {
    const user = this.me();
    return [user?.name, user?.surname].filter(Boolean).join(' ').trim() || user?.username || 'You';
  });

  protected readonly mobileFilter = signal<MobileFeedFilter>('all');
  protected readonly mobileFilters: Array<{ key: MobileFeedFilter; label: string }> = [
    { key: 'all', label: 'All' },
    { key: 'recognition', label: 'Recognition' },
    { key: 'announcement', label: 'Announcements' },
    { key: 'training', label: 'Training' },
    { key: 'event', label: 'Events' },
    { key: 'saved', label: 'Saved' },
  ];
  protected readonly visiblePosts = computed(() => {
    const filter = this.mobileFilter();
    const posts = this.posts();
    if (filter === 'all') return posts;
    if (filter === 'saved') return posts.filter((post) => post.savedByMe);
    return posts.filter((post) => post.kind === filter);
  });

  /* ---------- Desktop workspace ---------- */
  protected readonly feedQuery = signal('');
  protected readonly desktopPosts = computed(() => {
    const needle = this.feedQuery().trim().toLowerCase();
    const posts = this.visiblePosts();
    if (!needle) return posts;
    return posts.filter((post) => (
      `${post.title} ${post.body} ${post.author?.name ?? ''} ${post.author?.username ?? ''}`
        .toLowerCase()
        .includes(needle)
    ));
  });
  protected readonly topVoices = computed<CommunityVoice[]>(() => {
    const map = new Map<string, CommunityVoice>();
    for (const post of this.posts()) {
      const current = map.get(post.authorId);
      if (current) {
        current.posts += 1;
        current.likes += post.likeCount ?? 0;
        current.photo = current.photo ?? post.author?.profileImage ?? null;
      } else {
        map.set(post.authorId, {
          id: post.authorId,
          name: post.author?.name ?? 'Teammate',
          username: post.author?.username ?? '',
          photo: post.author?.profileImage ?? null,
          posts: 1,
          likes: post.likeCount ?? 0,
        });
      }
    }
    return [...map.values()]
      .sort((a, b) => b.likes - a.likes || b.posts - a.posts)
      .slice(0, 4);
  });
  protected readonly upcomingEvents = computed(() => (
    this.posts().filter((post) => post.kind === 'event').slice(0, 3)
  ));
  protected readonly savedCount = computed(() => this.posts().filter((post) => post.savedByMe).length);
  protected readonly isFeedFiltered = computed(() => (
    this.mobileFilter() !== 'all' || this.feedQuery().trim().length > 0
  ));
  protected readonly desktopFilterLabel = computed(() => (
    this.mobileFilters.find((filter) => filter.key === this.mobileFilter())?.label ?? 'All posts'
  ));

  protected readonly mobileMenuPostId = signal<string | null>(null);
  protected readonly mobileMenuPost = computed(() => (
    this.posts().find((post) => post.id === this.mobileMenuPostId()) ?? null
  ));
  protected readonly activeThreadPost = computed(() => (
    this.posts().find((post) => post.id === this.openThread()) ?? null
  ));
  protected readonly editingPost = computed(() => (
    this.posts().find((post) => post.id === this.editingId()) ?? null
  ));
  protected readonly deletingPost = computed(() => (
    this.posts().find((post) => post.id === this.confirmingDeleteId()) ?? null
  ));

  protected readonly kinds: PostKind[] = ['standard', 'announcement', 'recognition', 'training', 'event'];

  protected readonly form = this.fb.nonNullable.group({
    kind: ['standard' as PostKind, Validators.required],
    scope: ['global' as AudienceScope, Validators.required],
    title: ['', Validators.maxLength(120)],
    body: ['', [Validators.required, Validators.maxLength(2000)]],
    link: ['', Validators.maxLength(500)],
  });

  ngOnInit(): void {
    this.reload();
  }

  ngOnDestroy(): void {
    try {
      this.document.body.style.overflow = '';
    } catch { /* viewer simply stays closed */ }
  }

  /** Presence dot for an author id (null hides it). */
  protected presenceOf(authorId: string | null | undefined): PresenceStatus {
    if (!authorId) return null;
    return this.presence.statusOf(this.presenceMap()[String(authorId)] ?? null);
  }

  /** Refresh presence for visible post + comment authors (single bulk call). */
  private refreshPresence(): void {
    const ids = [
      ...this.posts().map((p) => p.authorId),
      ...this.comments().map((c) => c.authorId),
    ];
    if (ids.length === 0) return;
    this.presence
      .lookup(ids)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((map) => this.presenceMap.set({ ...this.presenceMap(), ...map }));
  }

  protected kindLabel(kind: PostKind): string {
    return POST_KIND_LABELS[kind] ?? kind;
  }

  protected scopeLabel(scope: AudienceScope): string {
    switch (scope) {
      case 'team': return 'My team';
      case 'leadership': return 'Leadership';
      default: return 'Everyone';
    }
  }

  protected setMobileFilter(filter: MobileFeedFilter): void {
    this.mobileFilter.set(filter);
  }

  protected desktopCount(filter: MobileFeedFilter): number {
    const posts = this.posts();
    if (filter === 'all') return posts.length;
    if (filter === 'saved') return posts.filter((post) => post.savedByMe).length;
    return posts.filter((post) => post.kind === filter).length;
  }

  protected desktopFilterIcon(filter: MobileFeedFilter): string {
    switch (filter) {
      case 'saved': return 'bookmark';
      case 'recognition': return 'emoji_events';
      case 'announcement': return 'campaign';
      case 'training': return 'school';
      case 'event': return 'event';
      default: return 'dynamic_feed';
    }
  }

  protected openComposer(kind: PostKind = 'standard'): void {
    this.setKind(kind);
    this.showCompose.set(true);
    this.publishError.set(null);
  }

  protected clearFeedFilters(): void {
    this.mobileFilter.set('all');
    this.feedQuery.set('');
  }

  protected openMobileMenu(post: FeedPost): void {
    this.mobileMenuPostId.set(post.id);
  }

  protected closeMobileMenu(): void {
    this.mobileMenuPostId.set(null);
  }

  protected setScope(scope: AudienceScope): void {
    this.form.controls['scope'].setValue(scope);
  }

  protected setKind(kind: PostKind): void {
    this.form.controls['kind'].setValue(kind);
  }

  protected timeAgo(value: string | null | undefined): string {
    if (!value) return '';
    const then = new Date(value).getTime();
    if (!Number.isFinite(then)) return '';
    const minutes = Math.floor((Date.now() - then) / 60000);
    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes}m`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days}d`;
    return new Date(then).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }

  protected kindStyle(kind: PostKind): string {
    return KIND_STYLES[kind] ?? 'dp-status--info';
  }

  /** Split body into plain/mention runs for highlighted rendering. */
  protected segments(text: string): Array<{ text: string; mention: boolean }> {
    const parts = String(text ?? '').split(/(@[A-Za-z0-9_.]{2,40})/g);
    return parts
      .filter((p) => p.length > 0)
      .map((p) => ({ text: p, mention: /^@[A-Za-z0-9_.]{2,40}$/.test(p) }));
  }

  protected onComposerBodyInput(value: string): void {
    this.lookupMentions(value, 'post');
  }

  protected onDraftInput(value: string): void {
    this.draft.set(value);
    this.lookupMentions(value, 'comment');
  }

  /** Trailing @query → directory lookup (2+ chars, deduped). */
  private lookupMentions(value: string, target: 'post' | 'comment'): void {
    const m = String(value ?? '').match(/@([A-Za-z0-9_.]{2,40})$/);
    const query = m ? m[1] : '';
    if (!query || query === this.lastMentionQuery) {
      if (!query) {
        this.mentionSuggestions.set([]);
        this.mentionTarget.set(null);
      }
      return;
    }
    this.lastMentionQuery = query;
    this.community
      .directory(query)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.mentionSuggestions.set(res.data ?? []);
          this.mentionTarget.set(target);
        },
        error: () => {
          this.mentionSuggestions.set([]);
          this.mentionTarget.set(null);
        },
      });
  }

  protected insertMention(username: string): void {
    const target = this.mentionTarget();
    if (target === 'post') {
      const current = this.form.getRawValue().body ?? '';
      this.form.patchValue({ body: current.replace(/@[A-Za-z0-9_.]{2,40}$/, `@${username} `) });
    } else if (target === 'comment') {
      this.draft.set(this.draft().replace(/@[A-Za-z0-9_.]{2,40}$/, `@${username} `));
    }
    this.lastMentionQuery = '';
    this.mentionSuggestions.set([]);
    this.mentionTarget.set(null);
  }

  protected replyingToPost(): string | null {
    const r = this.replyTo();
    return r && this.openThread() === r.postId ? r.postId : null;
  }

  protected reload(): void {
    this.loading.set(true);
    this.error.set(null);
    this.community
      .feed(undefined, 20)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.posts.set(res.data?.items ?? []);
          this.nextCursor.set(res.data?.nextCursor ?? null);
          this.loading.set(false);
          this.refreshPresence();
        },
        error: (err: ApiError) => {
          this.error.set(err.message);
          this.loading.set(false);
        },
      });
  }

  protected loadMore(): void {
    const cursor = this.nextCursor();
    if (!cursor) return;
    this.loadingMore.set(true);
    this.community
      .feed(cursor, 20)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.loadingMore.set(false);
          // Pinned-first server sort breaks chronological cursors: an old
          // pinned post can rank on both pages. Dedupe by id as the guard.
          const seen = new Set(this.posts().map((p) => p.id));
          const fresh = (res.data?.items ?? []).filter((p) => !seen.has(p.id));
          this.posts.set([...this.posts(), ...fresh]);
          this.nextCursor.set(res.data?.nextCursor ?? null);
          this.refreshPresence();
        },
        error: (err: ApiError) => {
          this.loadingMore.set(false);
          this.error.set(err.message);
        },
      });
  }

  protected toggleCompose(): void {
    this.showCompose.set(!this.showCompose());
    this.publishError.set(null);
  }

  protected maxAttachments(): number {
    return MAX_ATTACHMENTS;
  }

  protected uploadingCount(): number {
    return this.staged().filter((s) => s.uploading).length;
  }

  /** Relative upload paths resolve against the API origin. */
  protected resolveAttachment(url: string): string {
    const u = String(url ?? '');
    if (/^(https?:\/\/|data:)/i.test(u)) return u;
    return `${this.apiBase}${u.startsWith('/') ? '' : '/'}${u}`;
  }

  protected hideImage(event: Event): void {
    const image = event.target as HTMLImageElement | null;
    if (image) image.style.display = 'none';
  }

  protected isVideoAttachment(attachment: PostAttachment): boolean {
    return String(attachment?.mime ?? '').startsWith('video/');
  }

  /** Open the in-page viewer on one attachment (images enlarge, videos play). */
  protected openViewer(attachments: PostAttachment[] | undefined, index: number): void {
    const items = (attachments ?? []).filter((a) => !!a?.url);
    if (items.length === 0) return;
    this.viewer.set({ items, index: Math.min(Math.max(index, 0), items.length - 1) });
    try {
      this.document.body.style.overflow = 'hidden';
    } catch { /* viewer still renders without the scroll lock */ }
  }

  protected closeViewer(): void {
    if (!this.viewer()) return;
    this.viewer.set(null);
    try {
      this.document.body.style.overflow = '';
    } catch { /* viewer simply stays closed */ }
  }

  protected stepViewer(dir: 1 | -1): void {
    const v = this.viewer();
    if (!v || v.items.length === 0) return;
    const next = (v.index + dir + v.items.length) % v.items.length;
    this.viewer.set({ items: v.items, index: next });
  }

  protected viewerGo(index: number): void {
    const v = this.viewer();
    if (!v || index < 0 || index >= v.items.length) return;
    this.viewer.set({ items: v.items, index });
  }

  protected onSwipeStart(event: TouchEvent): void {
    this.swipeStartX = event.touches[0]?.clientX ?? null;
  }

  protected onSwipeEnd(event: TouchEvent): void {
    if (this.swipeStartX === null) return;
    const endX = event.changedTouches[0]?.clientX ?? this.swipeStartX;
    const dx = endX - this.swipeStartX;
    this.swipeStartX = null;
    if (Math.abs(dx) < 48) return;
    this.stepViewer(dx < 0 ? 1 : -1);
  }

  protected viewerItem(): PostAttachment | null {
    const v = this.viewer();
    return v ? v.items[v.index] ?? null : null;
  }

  protected onViewerKey(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      this.closeViewer();
      event.preventDefault();
    } else if (event.key === 'ArrowRight') {
      this.stepViewer(1);
      event.preventDefault();
    } else if (event.key === 'ArrowLeft') {
      this.stepViewer(-1);
      event.preventDefault();
    }
  }

  protected onFiles(files: FileList | null): void {
    if (!files || files.length === 0) return;
    this.uploadError.set(null);
    const room = MAX_ATTACHMENTS - this.staged().length;
    if (room <= 0) {
      this.uploadError.set(`At most ${MAX_ATTACHMENTS} photos or videos per post.`);
      return;
    }
    [...files].slice(0, room).forEach((file) => {
      const name = String(file.name ?? '').toLowerCase();
      const isVideo = file.type.startsWith('video/') || (!file.type && /\.(mp4|webm|mov)$/.test(name));
      const isImage = file.type.startsWith('image/') || (!file.type && /\.(jpe?g|png|webp|gif)$/.test(name));
      if (!isImage && !isVideo) {
        this.uploadError.set(`${file.name} is not a supported image or video.`);
        return;
      }
      const maxBytes = isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
      if (file.size > maxBytes) {
        this.uploadError.set(`${file.name} is too large (max ${Math.round(maxBytes / 1024 / 1024)}MB).`);
        return;
      }
      const key = `staged-${++this.stagedSeq}`;
      const previewUrl = URL.createObjectURL(file);
      this.staged.set([...this.staged(), { key, kind: isVideo ? 'video' : 'image', previewUrl, attachment: null, uploading: true, error: null }]);
      this.community
        .uploadMedia(file)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (res) => {
            this.staged.set(this.staged().map((s) =>
              s.key === key ? { ...s, attachment: res.data ?? null, uploading: false } : s,
            ));
          },
          error: (err: ApiError) => {
            this.staged.set(this.staged().map((s) =>
              s.key === key ? { ...s, uploading: false, error: err.message } : s,
            ));
          },
        });
    });
    if (files.length > room) {
      this.uploadError.set(`At most ${MAX_ATTACHMENTS} photos or videos per post.`);
    }
  }

  protected removeStaged(key: string): void {
    const found = this.staged().find((s) => s.key === key);
    if (found) URL.revokeObjectURL(found.previewUrl);
    this.staged.set(this.staged().filter((s) => s.key !== key));
  }

  private clearStaged(): void {
    for (const s of this.staged()) URL.revokeObjectURL(s.previewUrl);
    this.staged.set([]);
    this.uploadError.set(null);
  }

  protected publish(): void {
    if (this.form.invalid) return;
    this.publishing.set(true);
    this.publishError.set(null);
    const v = this.form.getRawValue();
    const attachments = this.staged()
      .filter((s) => s.attachment !== null)
      .map((s) => s.attachment as PostAttachment);
    this.community
      .create({ kind: v.kind, title: v.title.trim(), body: v.body.trim(), link: v.link.trim(), scope: v.scope, attachments })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.publishing.set(false);
          this.showCompose.set(false);
          this.form.reset({ kind: 'standard', scope: 'global', title: '', body: '', link: '' });
          this.clearStaged();
          this.mentionSuggestions.set([]);
          this.mentionTarget.set(null);
          this.lastMentionQuery = '';
          // POST returns the raw row — normalize enrichment fields locally.
          if (res.data) {
            const me = this.auth.currentUser();
            const fresh: FeedPost = {
              ...(res.data as object) as FeedPost,
              author: {
                username: me?.username ?? 'you',
                name: this.meName(),
                profileImage: me?.profileImage ?? null,
              },
              likeCount: 0, commentCount: 0, likedByMe: false, savedByMe: false, saveCount: 0,
            };
            this.posts.set([fresh, ...this.posts()]);
          }
        },
        error: (err: ApiError) => {
          this.publishing.set(false);
          this.publishError.set(err.message);
        },
      });
  }

  protected toggleLike(post: FeedPost): void {
    this.actingId.set(post.id);
    this.community
      .toggleLike(post.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.actingId.set(null);
          this.posts.set(this.posts().map((p) => p.id === post.id
            ? { ...p, likedByMe: !p.likedByMe, likeCount: (p.likeCount ?? 0) + (p.likedByMe ? -1 : 1) }
            : p));
        },
        error: (err: ApiError) => {
          this.actingId.set(null);
          this.error.set(err.message);
        },
      });
  }

  protected toggleCommentLike(comment: FeedComment): void {
    this.actingId.set(comment.id);
    this.community
      .toggleCommentLike(comment.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.actingId.set(null);
          this.comments.set(this.comments().map((c) => c.id === comment.id
            ? { ...c, likedByMe: !c.likedByMe, likeCount: (c.likeCount ?? 0) + (c.likedByMe ? -1 : 1) }
            : c));
        },
        error: (err: ApiError) => {
          this.actingId.set(null);
          this.commentError.set(err.message);
        },
      });
  }

  protected toggleSave(post: FeedPost): void {
    this.actingId.set(post.id);
    this.community
      .toggleSave(post.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.actingId.set(null);
          this.posts.set(this.posts().map((p) => p.id === post.id
            ? { ...p, savedByMe: !p.savedByMe, saveCount: (p.saveCount ?? 0) + (p.savedByMe ? -1 : 1) }
            : p));
        },
        error: (err: ApiError) => {
          this.actingId.set(null);
          this.error.set(err.message);
        },
      });
  }

  protected isMine(post: FeedPost): boolean {
    const me = this.auth.currentUser()?.id;
    return !!me && String(post.authorId) === String(me);
  }

  /** Pin-eligible: own announcement/event (or admin), never auto posts. */
  protected canPin(post: FeedPost): boolean {
    if (post.auto) return false;
    if (post.kind !== 'announcement' && post.kind !== 'event') return false;
    if (this.isMine(post)) return true;
    try {
      return this.auth.isAdmin();
    } catch {
      return false;
    }
  }

  /** Optimistic pin toggle — rolls back on 403/409 so cap errors read plainly. */
  protected togglePin(post: FeedPost): void {
    if (this.actingId() === post.id) return;
    const want = !post.pinned;
    const prev = this.posts();
    this.actingId.set(post.id);
    this.pinError.set(null);
    this.posts.set(prev.map((p) => (p.id === post.id ? { ...p, pinned: want } : p)));
    this.community
      .pin(post.id, want)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.actingId.set(null);
          const updated = res.data ?? null;
          if (updated) {
            this.posts.set(this.posts().map((p) => (p.id === post.id ? { ...p, ...updated } : p)));
          }
        },
        error: (err: ApiError) => {
          this.actingId.set(null);
          this.posts.set(prev);
          this.pinError.set(err.message);
        },
      });
  }

  protected startEdit(post: FeedPost): void {
    this.editingId.set(post.id);
    this.editTitle.set(post.title ?? '');
    this.editBody.set(post.body ?? '');
    this.editLink.set(post.link ?? '');
    this.editError.set(null);
    this.confirmingDeleteId.set(null);
  }

  protected cancelEdit(): void {
    this.editingId.set(null);
    this.editError.set(null);
  }

  protected saveEdit(post: FeedPost): void {
    const body = this.editBody().trim();
    if (!body || this.savingEdit()) return;
    this.savingEdit.set(true);
    this.editError.set(null);
    this.community
      .update(post.id, { title: this.editTitle().trim(), body, link: this.editLink().trim() })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.savingEdit.set(false);
          this.editingId.set(null);
          const updated = res.data as FeedPost | undefined;
          this.posts.set(this.posts().map((p) => p.id === post.id
            ? { ...p, title: updated?.title ?? this.editTitle().trim(), body, link: updated?.link ?? this.editLink().trim(), mentions: updated?.mentions ?? p.mentions }
            : p));
        },
        error: (err: ApiError) => {
          this.savingEdit.set(false);
          this.editError.set(err.message);
        },
      });
  }

  protected confirmDelete(post: FeedPost): void {
    if (this.deleting()) return;
    this.deleting.set(true);
    this.community
      .remove(post.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.deleting.set(false);
          this.confirmingDeleteId.set(null);
          if (this.openThread() === post.id) this.openThread.set(null);
          this.posts.set(this.posts().filter((p) => p.id !== post.id));
        },
        error: (err: ApiError) => {
          this.deleting.set(false);
          this.confirmingDeleteId.set(null);
          this.error.set(err.message);
        },
      });
  }

  protected report(post: FeedPost): void {    this.actingId.set(post.id);
    this.community
      .report(post.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.actingId.set(null);
          this.posts.set(this.posts().filter((p) => p.id !== post.id));
        },
        error: (err: ApiError) => {
          this.actingId.set(null);
          this.error.set(err.message);
        },
      });
  }

  protected toggleComments(post: FeedPost): void {
    if (this.openThread() === post.id) {
      this.closeThread();
      return;
    }
    this.openThread.set(post.id);
    this.replyTo.set(null);
    this.draft.set('');
    this.commentError.set(null);
    this.mentionSuggestions.set([]);
    this.mentionTarget.set(null);
    this.lastMentionQuery = '';
    this.loadingComments.set(true);
    this.community
      .comments(post.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.loadingComments.set(false);
          this.comments.set(res.data ?? []);
          this.refreshPresence();
        },
        error: (err: ApiError) => {
          this.loadingComments.set(false);
          this.commentError.set(err.message);
        },
      });
  }

  protected closeThread(): void {
    this.openThread.set(null);
    this.replyTo.set(null);
    this.draft.set('');
    this.mentionSuggestions.set([]);
    this.mentionTarget.set(null);
    this.lastMentionQuery = '';
    this.commentError.set(null);
  }

  protected sendComment(post: FeedPost): void {
    const body = this.draft().trim();
    if (!body) return;
    const reply = this.replyTo();
    this.sendingComment.set(true);
    this.commentError.set(null);
    this.community
      .addComment(post.id, body, reply && reply.postId === post.id ? reply.parentId : undefined)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.sendingComment.set(false);
          this.draft.set('');
          this.replyTo.set(null);
          this.mentionSuggestions.set([]);
          this.mentionTarget.set(null);
          this.lastMentionQuery = '';
          if (res.data) this.comments.set([...this.comments(), res.data as FeedComment]);
          this.posts.set(this.posts().map((p) => p.id === post.id ? { ...p, commentCount: p.commentCount + 1 } : p));
        },
        error: (err: ApiError) => {
          this.sendingComment.set(false);
          this.commentError.set(err.message);
        },
      });
  }
}
