import { computed, DestroyRef, effect, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { userError } from '../../../../../../core/http/api-error';
import { publicLeadPageUrl } from '../../../../../../core/store/public-links';
import {
  ContactListQuery,
  ContactsService,
  ProspectContact,
  contactId,
  daysSince,
  fullNameOf,
  needsAttention,
  statusLabelOf,
  statusToneOf,
} from '../contacts.service';
import {
  CONTACT_SORT_LABEL,
  ContactAttentionFilter,
  ContactChannel,
  ContactSortMode,
  ContactTab,
} from '../contacts-workspace.types';

const DESKTOP_PAGE_SIZE = 20;
const PAGE_SIZE_OPTIONS = [10, 20, 50, 100];

const SEGMENT_LABEL: Record<ContactAttentionFilter, string> = {
  all: 'All',
  attention: 'Needs you',
  unworked: 'New',
  hot: 'Hot',
  converted: 'Won',
  archived: 'Archived',
};

export interface ActiveFilterChip {
  key: 'query' | 'status' | 'attention' | 'channel' | 'sort';
  label: string;
}

/** Interaction state for the desktop partner prospect workspace. */
@Injectable()
export class ContactsDesktopFacade {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly contactsApi = inject(ContactsService);
  private readonly snack = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);

  readonly ownerId = signal('');
  readonly tab = signal<ContactTab>(this.readTabParam());
  readonly query = signal(String(this.route.snapshot.queryParamMap.get('q') ?? ''));
  readonly status = signal(String(this.route.snapshot.queryParamMap.get('status') ?? ''));
  readonly attention = signal<ContactAttentionFilter>(this.readAttentionParam());
  readonly channel = signal<ContactChannel>(this.readChannelParam());
  readonly sort = signal<ContactSortMode>(this.readSortParam());
  readonly pageIndex = signal(0);
  readonly pageSize = signal(DESKTOP_PAGE_SIZE);
  readonly selection = signal<Set<string>>(new Set());
  readonly bulkStatus = signal('');
  readonly busy = signal(false);
  readonly exporting = signal(false);
  readonly previewLoading = signal(false);
  readonly attentionPreview = signal<ProspectContact[]>([]);

  readonly queryRequests = new Subject<ContactListQuery>();
  readonly refreshRequests = new Subject<void>();
  readonly retryRequests = new Subject<void>();

  readonly pageSizeOptions = PAGE_SIZE_OPTIONS;
  readonly selectionCount = computed(() => this.selection().size);
  readonly sortLabel = computed(() => CONTACT_SORT_LABEL[this.sort()]);
  readonly listLabel = computed(() => {
    const segment = SEGMENT_LABEL[this.attention()];
    return this.status() ? `${segment} · ${this.status()}` : segment;
  });
  readonly activeFilters = computed<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];
    if (this.query().trim()) chips.push({ key: 'query', label: `Search: ${this.query().trim()}` });
    if (this.status()) chips.push({ key: 'status', label: this.status() });
    if (this.attention() !== 'all') {
      chips.push({ key: 'attention', label: SEGMENT_LABEL[this.attention()] });
    }
    if (this.channel() !== 'all') {
      chips.push({ key: 'channel', label: this.channel() === 'link' ? 'From link' : 'Other source' });
    }
    if (this.sort() !== 'attention') chips.push({ key: 'sort', label: this.sortLabel() });
    return chips;
  });
  readonly hasActiveFilters = computed(
    () =>
      !!this.query().trim() ||
      !!this.status() ||
      this.attention() !== 'all' ||
      this.channel() !== 'all' ||
      this.sort() !== 'attention',
  );
  readonly previewCandidates = computed(() => this.attentionPreview().slice(0, 4));
  readonly stagePath = [
    'New Prospect', 'Contacted', 'Engaged', 'Interested', 'Closing', 'Member',
  ];

  private lastEmitKey = '';
  private previewOwner = '';
  private selectionOwner = '';
  private searchSyncTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    effect((onCleanup) => {
      const owner = this.ownerId();
      const payload = this.buildQuery();
      if (!owner) return;
      const key = JSON.stringify({ owner, ...payload });
      if (key === this.lastEmitKey) return;
      const timer = setTimeout(() => {
        this.lastEmitKey = key;
        this.queryRequests.next(payload);
      }, 220);
      onCleanup(() => clearTimeout(timer));
    });

    effect(() => {
      const owner = this.ownerId();
      if (!owner || owner === this.previewOwner) return;
      this.previewOwner = owner;
      this.loadAttentionPreview(owner);
    });

    effect(() => {
      const owner = this.ownerId();
      if (!owner || owner === this.selectionOwner) return;
      this.selectionOwner = owner;
      this.selection.set(new Set());
      this.bulkStatus.set('');
      this.pageIndex.set(0);
    });

    this.destroyRef.onDestroy(() => {
      if (this.searchSyncTimer) clearTimeout(this.searchSyncTimer);
    });
  }

  setOwner(ownerId: string): void {
    this.ownerId.set(String(ownerId ?? ''));
  }

  /* ---------------- shell + navigation ---------------- */

  setTab(tab: ContactTab): void {
    this.tab.set(tab);
    this.syncUrl();
    this.scrollToSections();
  }

  focusSegment(segment: ContactAttentionFilter): void {
    this.attention.set(segment);
    this.pageIndex.set(0);
    this.setTab('prospects');
  }

  focusStage(stage: string): void {
    this.status.set(stage);
    this.attention.set('all');
    this.pageIndex.set(0);
    this.setTab('prospects');
  }

  backToPartners(): void {
    void this.router.navigateByUrl('/dashboard/mentorship/partners/my-partners');
  }

  openDossier(ownerId: string): void {
    if (!ownerId) {
      this.backToPartners();
      return;
    }
    void this.router.navigate(['/dashboard/mentorship/partners/my-partners/detail', ownerId]);
  }

  messagePartner(ownerId: string, ownerName: string): void {
    if (!ownerId) return;
    void this.router.navigate(['/dashboard/messages'], {
      queryParams: { chat: ownerId, chatName: ownerName },
    });
  }

  copyLeadPage(username: string | undefined): void {
    const handle = String(username ?? '').trim();
    if (!handle) {
      this.snack.open('This partner has no public lead page yet.', 'Close', { duration: 3500 });
      return;
    }
    const url = publicLeadPageUrl(handle);
    const done = (): void => {
      this.snack.open('Partner lead page link copied.', 'Close', { duration: 3000 });
    };
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(url).then(done, done);
    else done();
  }

  openProspect(contact: ProspectContact, ownerId: string): void {
    const id = contactId(contact);
    if (!id) return;
    void this.router.navigate(
      ['/dashboard/mentorship/partners/my-partners/contact-detail', id],
      { queryParams: { from: ownerId || null } },
    );
  }

  refresh(ownerId: string, contactsReady: boolean): void {
    if (contactsReady) this.refreshRequests.next();
    else this.retryRequests.next();
    if (ownerId) this.loadAttentionPreview(ownerId);
  }

  /* ---------------- filters ---------------- */

  onSearch(value: string): void {
    this.query.set(value);
    this.pageIndex.set(0);
    if (this.searchSyncTimer) clearTimeout(this.searchSyncTimer);
    this.searchSyncTimer = setTimeout(() => this.syncUrl(), 500);
  }

  clearSearch(): void {
    this.onSearch('');
  }

  setAttention(value: ContactAttentionFilter): void {
    this.attention.set(value);
    this.pageIndex.set(0);
    this.syncUrl();
  }

  setStatus(value: string): void {
    this.status.set(value);
    // Legacy prospect records omit the status field; the API's status filter
    // does not match them, while its unworked segment does. Treat the default
    // "New Prospect" stage as that segment and avoid stacking a stale segment.
    if (value.trim().toLowerCase() === 'new prospect') this.attention.set('all');
    this.pageIndex.set(0);
    this.syncUrl();
  }

  setChannel(value: ContactChannel): void {
    this.channel.set(value);
    this.pageIndex.set(0);
    this.syncUrl();
  }

  setSort(value: ContactSortMode): void {
    this.sort.set(value);
    this.pageIndex.set(0);
    this.syncUrl();
  }

  clearFilterChip(key: ActiveFilterChip['key']): void {
    if (key === 'query') this.query.set('');
    if (key === 'status') this.status.set('');
    if (key === 'attention') this.attention.set('all');
    if (key === 'channel') this.channel.set('all');
    if (key === 'sort') this.sort.set('attention');
    this.pageIndex.set(0);
    this.syncUrl();
  }

  clearAllFilters(): void {
    this.query.set('');
    this.status.set('');
    this.attention.set('all');
    this.channel.set('all');
    this.sort.set('attention');
    this.pageIndex.set(0);
    this.syncUrl();
  }

  readTabParam(): ContactTab {
    const value = String(this.route.snapshot.queryParamMap.get('view') ?? '').toLowerCase();
    return (['overview', 'prospects', 'pipeline', 'tools'] as const).includes(value as never)
      ? (value as ContactTab)
      : 'overview';
  }

  private readAttentionParam(): ContactAttentionFilter {
    const value = String(this.route.snapshot.queryParamMap.get('filter') ?? '').toLowerCase();
    return (['attention', 'unworked', 'hot', 'converted', 'archived'] as const).includes(value as never)
      ? (value as ContactAttentionFilter)
      : 'all';
  }

  private readChannelParam(): ContactChannel {
    const value = String(this.route.snapshot.queryParamMap.get('channel') ?? '').toLowerCase();
    return value === 'link' || value === 'other' ? value : 'all';
  }

  private readSortParam(): ContactSortMode {
    const value = String(this.route.snapshot.queryParamMap.get('sort') ?? '').toLowerCase();
    return (['newest', 'oldest', 'stuck', 'name'] as const).includes(value as never)
      ? (value as ContactSortMode)
      : 'attention';
  }

  private syncUrl(): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        q: this.query().trim() || null,
        status: this.status() || null,
        filter: this.attention() === 'all' ? null : this.attention(),
        channel: this.channel() === 'all' ? null : this.channel(),
        sort: this.sort() === 'attention' ? null : this.sort(),
        view: this.tab() === 'overview' ? null : this.tab(),
      },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    }).catch(() => undefined);
  }

  /* ---------------- paging ---------------- */

  pageCount(total: number): number {
    return Math.max(1, Math.ceil(total / this.pageSize()));
  }

  pageStart(total: number): number {
    return total === 0 ? 0 : this.pageIndex() * this.pageSize() + 1;
  }

  pageEnd(total: number): number {
    return Math.min(total, (this.pageIndex() + 1) * this.pageSize());
  }

  goToPage(index: number, total: number): void {
    const next = Math.min(Math.max(0, index), this.pageCount(total) - 1);
    if (next !== this.pageIndex()) this.pageIndex.set(next);
  }

  prevPage(): void {
    if (this.pageIndex() > 0) this.pageIndex.update((page) => page - 1);
  }

  nextPage(total: number): void {
    if (this.pageIndex() + 1 < this.pageCount(total)) this.pageIndex.update((page) => page + 1);
  }

  setPageSize(size: number): void {
    if (size === this.pageSize()) return;
    this.pageSize.set(size);
    this.pageIndex.set(0);
  }

  pageNumbers(total: number): number[] {
    const count = this.pageCount(total);
    if (count <= 7) return Array.from({ length: count }, (_, index) => index);
    const current = this.pageIndex();
    const start = Math.max(0, Math.min(current - 2, count - 5));
    return Array.from({ length: 5 }, (_, index) => start + index);
  }

  private buildQuery(): ContactListQuery {
    const status = this.status().trim();
    const isDefaultStage = status.toLowerCase() === 'new prospect';
    return {
      ...(this.query().trim() ? { q: this.query().trim() } : {}),
      ...(isDefaultStage ? { attention: 'unworked' } : status ? { status } : {}),
      ...(!isDefaultStage && this.attention() !== 'all' ? { attention: this.attention() } : {}),
      ...(this.channel() !== 'all' ? { channel: this.channel() } : {}),
      sort: this.sort(),
      page: this.pageIndex() + 1,
      limit: this.pageSize(),
    };
  }

  /* ---------------- selection + bulk ---------------- */

  toggleOne(contact: ProspectContact): void {
    const id = contactId(contact);
    if (!id) return;
    const next = new Set(this.selection());
    if (next.has(id)) next.delete(id);
    else next.add(id);
    this.selection.set(next);
  }

  isSelected(contact: ProspectContact): boolean {
    return this.selection().has(contactId(contact));
  }

  allPageSelected(items: ProspectContact[]): boolean {
    const ids = items.map((contact) => contactId(contact)).filter(Boolean);
    if (!ids.length) return false;
    const selected = this.selection();
    return ids.every((id) => selected.has(id));
  }

  somePageSelected(items: ProspectContact[]): boolean {
    const selected = this.selection();
    if (!selected.size || this.allPageSelected(items)) return false;
    return items.map((contact) => contactId(contact)).some((id) => selected.has(id));
  }

  togglePage(items: ProspectContact[]): void {
    const ids = items.map((contact) => contactId(contact)).filter(Boolean);
    const next = new Set(this.selection());
    if (this.allPageSelected(items)) {
      for (const id of ids) next.delete(id);
    } else {
      for (const id of ids) next.add(id);
    }
    this.selection.set(next);
  }

  clearSelection(): void {
    this.selection.set(new Set());
    this.bulkStatus.set('');
  }

  applyBulkStatus(): void {
    const ids = [...this.selection()];
    const target = this.bulkStatus().trim();
    if (!ids.length || !target || this.busy()) return;
    this.busy.set(true);
    this.contactsApi.updateManyStatuses(ids, target)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          const moved = result.data?.updated ?? ids;
          const skipped = result.data?.skipped ?? [];
          this.busy.set(false);
          this.clearSelection();
          this.snack.open(
            skipped.length
              ? `Moved ${moved.length} prospect${moved.length === 1 ? '' : 's'} to ${target} — ${skipped.length} skipped (no access).`
              : `Moved ${moved.length} prospect${moved.length === 1 ? '' : 's'} to ${target}.`,
            'Close',
            { duration: 4000 },
          );
          this.refreshRequests.next();
          const owner = this.ownerId();
          if (owner) this.loadAttentionPreview(owner);
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.snack.open(userError(error) || 'Could not move those prospects — try again.', 'Close', { duration: 4500 });
        },
      });
  }

  /* ---------------- export ---------------- */

  exportCsv(ownerId: string, canViewContact: boolean): void {
    if (this.exporting()) return;
    if (!canViewContact) {
      this.snack.open('Contact details are visible to the direct upline only — export disabled.', 'Close', { duration: 4000 });
      return;
    }
    if (!ownerId) {
      this.snack.open('Open a partner prospect book before exporting.', 'Close', { duration: 3500 });
      return;
    }

    this.exporting.set(true);
    const { page: _page, limit: _limit, ...unpaged } = this.buildQuery();
    this.contactsApi.getContactsPage(ownerId, unpaged)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          this.exporting.set(false);
          const selected = this.selection();
          const rows = selected.size
            ? (response.data ?? []).filter((contact) => selected.has(contactId(contact)))
            : (response.data ?? []);
          if (!rows.length) {
            this.snack.open('Nothing matches the current view to export.', 'Close', { duration: 3500 });
            return;
          }
          this.downloadCsv(rows);
        },
        error: (error: unknown) => {
          this.exporting.set(false);
          this.snack.open(userError(error) || 'Could not prepare the export — try again.', 'Close', { duration: 4500 });
        },
      });
  }

  private downloadCsv(rows: ProspectContact[]): void {
    const escape = (value: unknown): string => {
      const text = String(value ?? '');
      return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    };
    const lines = [
      'Name,Surname,Phone,Email,Consent,Channel,Stage,Last updated',
      ...rows.map((contact) => [
        escape(contact.prospectName),
        escape(contact.prospectSurname),
        escape(contact.prospectPhone),
        escape(contact.prospectEmail),
        contact.consentToContact ? 'Yes' : 'No',
        escape(contact.prospectSource),
        escape(statusLabelOf(contact)),
        escape(contact.updatedAt ?? contact.createdAt ?? ''),
      ].join(',')),
    ];
    const blob = new Blob([`\uFEFF${lines.join('\n')}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `prospects-${this.ownerId() || 'partner'}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    this.snack.open(`Exported ${rows.length} prospect${rows.length === 1 ? '' : 's'} to CSV.`, 'Close', { duration: 3500 });
  }

  /* ---------------- row helpers ---------------- */

  rowId(contact: ProspectContact): string {
    return contactId(contact);
  }

  rowName(contact: ProspectContact): string {
    return fullNameOf(contact);
  }

  rowInitials(contact: ProspectContact): string {
    const parts = this.rowName(contact).split(/\s+/).filter(Boolean);
    if (!parts.length || this.rowName(contact) === 'Prospect') return '?';
    return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
  }

  rowStatus(contact: ProspectContact): string {
    return statusLabelOf(contact);
  }

  rowTone(contact: ProspectContact): string {
    return statusToneOf(this.rowStatus(contact)).replace('dp-status--', '');
  }

  rowDays(contact: ProspectContact): number {
    return daysSince(contact.updatedAt ?? contact.createdAt);
  }

  rowNeeds(contact: ProspectContact): boolean {
    return needsAttention(contact);
  }

  phoneDisplay(contact: ProspectContact, canViewContact: boolean): string {
    if (!canViewContact || contact.phoneHiddenReason === 'not-direct') return 'Details masked';
    if (contact.phoneHiddenReason === 'no-consent') return 'No consent';
    return contact.prospectPhone || 'No phone';
  }

  emailDisplay(contact: ProspectContact, canViewContact: boolean): string {
    if (!canViewContact || contact.emailHiddenReason === 'not-direct') return 'Details masked';
    if (contact.emailHiddenReason === 'no-consent') return 'No consent';
    return contact.prospectEmail || 'No email';
  }

  sourceLabel(contact: ProspectContact): string {
    return contact.prospectSource || 'Direct';
  }

  touchLabel(contact: ProspectContact): string {
    const days = this.rowDays(contact);
    if (days <= 0) return 'Touched today';
    if (days === 1) return '1 day since touch';
    return `${days} days since touch`;
  }

  lastUpdated(contact: ProspectContact): string {
    const value = contact.updatedAt ?? contact.createdAt;
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  }

  private scrollToSections(): void {
    if (typeof document === 'undefined') return;
    requestAnimationFrame(() => {
      document.getElementById('contact-sections')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  private loadAttentionPreview(owner: string): void {
    this.previewLoading.set(true);
    this.contactsApi.getContactsPage(owner, { sort: 'attention', page: 1, limit: 10 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => {
          this.attentionPreview.set(
            (page.data ?? []).filter((contact) => needsAttention(contact)).slice(0, 4),
          );
          this.previewLoading.set(false);
        },
        error: () => this.previewLoading.set(false),
      });
  }
}
