import { computed, DestroyRef, effect, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatBottomSheet } from '@angular/material/bottom-sheet';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router } from '@angular/router';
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
import { ContactsFilterSheetComponent } from './contacts-filter-sheet.component';
import { ContactsStageSheetComponent } from './contacts-stage-sheet.component';
import {
  CONTACT_SORT_LABEL,
  ContactAttentionFilter,
  ContactChannel,
  ContactSortMode,
  ContactTab,
  ContactsFilterData,
} from '../contacts-workspace.types';

const MOBILE_PAGE_SIZE = 10;

const SEGMENT_LABEL: Record<ContactAttentionFilter, string> = {
  all: 'All',
  attention: 'Needs you',
  unworked: 'New',
  hot: 'Hot',
  converted: 'Won',
  archived: 'Archived',
};

export interface ActiveFilterChip {
  key: 'status' | 'channel' | 'sort';
  label: string;
}

/**
 * Shared UI state for the native mobile partner prospect workspace.
 *
 * Server data stays in the page inputs/context; this service only owns
 * interaction state (filters, selection, paging) and the commands that act
 * on it, so the four section children stay in sync without mirroring data
 * signals inside an effect.
 */
@Injectable()
export class ContactsMobileFacade {
  private readonly router = inject(Router);
  private readonly contactsApi = inject(ContactsService);
  private readonly sheet = inject(MatBottomSheet);
  private readonly snack = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);

  readonly ownerId = signal('');
  readonly tab = signal<ContactTab>('overview');
  readonly query = signal('');
  readonly status = signal('');
  readonly attention = signal<ContactAttentionFilter>('all');
  readonly channel = signal<ContactChannel>('all');
  readonly sort = signal<ContactSortMode>('attention');
  readonly pageIndex = signal(0);
  readonly selectionMode = signal(false);
  readonly selection = signal<Set<string>>(new Set());
  readonly exporting = signal(false);
  readonly bulkBusy = signal(false);
  readonly previewLoading = signal(false);
  readonly attentionPreview = signal<ProspectContact[]>([]);

  readonly queryRequests = new Subject<ContactListQuery>();
  readonly refreshRequests = new Subject<void>();
  readonly retryRequests = new Subject<void>();

  readonly selectionCount = computed(() => this.selection().size);
  readonly sortLabel = computed(() => CONTACT_SORT_LABEL[this.sort()]);
  readonly hasSheetFilters = computed(
    () => !!this.status() || this.channel() !== 'all' || this.sort() !== 'attention',
  );
  readonly filterChips = computed<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];
    if (this.status()) chips.push({ key: 'status', label: this.status() });
    if (this.channel() !== 'all') {
      chips.push({ key: 'channel', label: this.channel() === 'link' ? 'From link' : 'Other source' });
    }
    if (this.sort() !== 'attention') chips.push({ key: 'sort', label: this.sortLabel() });
    return chips;
  });
  readonly listLabel = computed(() => {
    const segment = SEGMENT_LABEL[this.attention()];
    return this.status() ? `${segment} · ${this.status()}` : segment;
  });
  readonly previewCandidates = computed(() => this.attentionPreview().slice(0, 3));

  readonly stagePath = [
    'New Prospect', 'Contacted', 'Engaged', 'Interested', 'Closing', 'Member',
  ];

  private lastEmitKey = '';
  private previewOwner = '';
  private selectionOwner = '';

  constructor() {
    // Server paging: any filter/page change re-queries after a short typing pause.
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

    // Owner switch → reset queue state and refetch the "needs you" preview.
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
      this.selectionMode.set(false);
      this.pageIndex.set(0);
    });
  }

  setOwner(ownerId: string): void {
    this.ownerId.set(String(ownerId ?? ''));
  }

  /* ---------------- navigation + page actions ---------------- */

  setTab(tab: ContactTab): void {
    this.tab.set(tab);
    this.scrollToSections();
  }

  openProspectBook(): void {
    this.setTab('prospects');
  }

  focusSegment(segment: ContactAttentionFilter): void {
    this.attention.set(segment);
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

  /* ---------------- query ---------------- */

  onSearch(value: string): void {
    this.query.set(value);
    this.pageIndex.set(0);
  }

  clearSearch(): void {
    this.onSearch('');
  }

  setAttention(value: ContactAttentionFilter): void {
    this.attention.set(value);
    this.pageIndex.set(0);
  }

  setStatus(value: string): void {
    this.status.set(value);
    if (value.trim().toLowerCase() === 'new prospect') this.attention.set('all');
    this.pageIndex.set(0);
  }

  clearAllFilters(): void {
    this.query.set('');
    this.status.set('');
    this.attention.set('all');
    this.channel.set('all');
    this.sort.set('attention');
    this.pageIndex.set(0);
  }

  clearFilterChip(key: ActiveFilterChip['key']): void {
    if (key === 'status') this.status.set('');
    if (key === 'channel') this.channel.set('all');
    if (key === 'sort') this.sort.set('attention');
    this.pageIndex.set(0);
  }

  openFilterSheet(): void {
    const ref = this.sheet.open<ContactsFilterSheetComponent, ContactsFilterData, ContactsFilterData>(
      ContactsFilterSheetComponent,
      {
        data: { status: this.status(), channel: this.channel(), sort: this.sort() },
        panelClass: 'ms-contacts-sheet-panel',
        autoFocus: 'dialog',
        restoreFocus: true,
      },
    );
    ref.afterDismissed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((result) => {
        if (!result) return;
        this.setStatus(result.status);
        this.channel.set(result.channel);
        this.sort.set(result.sort);
        this.pageIndex.set(0);
      });
  }

  pageCount(total: number): number {
    return Math.max(1, Math.ceil(total / MOBILE_PAGE_SIZE));
  }

  pageStart(total: number): number {
    return total === 0 ? 0 : this.pageIndex() * MOBILE_PAGE_SIZE + 1;
  }

  pageEnd(total: number): number {
    return Math.min(total, (this.pageIndex() + 1) * MOBILE_PAGE_SIZE);
  }

  prevPage(): void {
    if (this.pageIndex() > 0) this.pageIndex.update((page) => page - 1);
  }

  nextPage(total: number): void {
    if (this.pageIndex() + 1 < this.pageCount(total)) this.pageIndex.update((page) => page + 1);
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
      limit: MOBILE_PAGE_SIZE,
    };
  }

  /* ---------------- selection + bulk coaching ---------------- */

  toggleSelectionMode(): void {
    const next = !this.selectionMode();
    this.selectionMode.set(next);
    if (!next) this.clearSelection();
    else this.setTab('prospects');
  }

  toggleOne(contact: ProspectContact): void {
    const id = contactId(contact);
    if (!id) return;
    const next = new Set(this.selection());
    if (next.has(id)) next.delete(id);
    else next.add(id);
    this.selection.set(next);
    this.selectionMode.set(true);
  }

  isSelected(contact: ProspectContact): boolean {
    return this.selection().has(contactId(contact));
  }

  onCardTap(contact: ProspectContact, ownerId: string): void {
    if (this.selectionMode()) this.toggleOne(contact);
    else this.openProspect(contact, ownerId);
  }

  allPageSelected(items: ProspectContact[]): boolean {
    const ids = items.map((contact) => contactId(contact)).filter(Boolean);
    if (!ids.length) return false;
    const selected = this.selection();
    return ids.every((id) => selected.has(id));
  }

  togglePageSelection(items: ProspectContact[]): void {
    const ids = items.map((contact) => contactId(contact)).filter(Boolean);
    const next = new Set(this.selection());
    if (this.allPageSelected(items)) {
      for (const id of ids) next.delete(id);
    } else {
      for (const id of ids) next.add(id);
      this.selectionMode.set(true);
    }
    this.selection.set(next);
  }

  clearSelection(): void {
    this.selection.set(new Set());
    this.selectionMode.set(false);
  }

  openStagePicker(): void {
    const count = this.selectionCount();
    if (!count) {
      this.snack.open('Select at least one prospect to move.', 'Close', { duration: 3000 });
      return;
    }
    const ref = this.sheet.open<ContactsStageSheetComponent, { count: number }, string>(
      ContactsStageSheetComponent,
      {
        data: { count },
        panelClass: 'ms-contacts-sheet-panel',
        autoFocus: 'dialog',
        restoreFocus: true,
      },
    );
    ref.afterDismissed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((stage) => {
        if (typeof stage === 'string' && stage) this.applyBulkStage(stage);
      });
  }

  private applyBulkStage(stage: string): void {
    const ids = [...this.selection()];
    if (!ids.length || this.bulkBusy()) return;
    this.bulkBusy.set(true);
    this.contactsApi.updateManyStatuses(ids, stage)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          const moved = result.data?.updated ?? ids;
          const skipped = result.data?.skipped ?? [];
          this.bulkBusy.set(false);
          this.clearSelection();
          this.snack.open(
            skipped.length
              ? `Moved ${moved.length} prospect${moved.length === 1 ? '' : 's'} to ${stage} — ${skipped.length} skipped (no access).`
              : `Moved ${moved.length} prospect${moved.length === 1 ? '' : 's'} to ${stage}.`,
            'Close',
            { duration: 4000 },
          );
          this.refreshRequests.next();
          const owner = this.ownerId();
          if (owner) this.loadAttentionPreview(owner);
        },
        error: (error: unknown) => {
          this.bulkBusy.set(false);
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

  private scrollToSections(): void {
    if (typeof document === 'undefined') return;
    requestAnimationFrame(() => {
      document.getElementById('contact-sections')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  private loadAttentionPreview(owner: string): void {
    this.previewLoading.set(true);
    // The attention-only query is not supported by older API builds; sort the
    // working page by attention and filter locally so the overview stays quiet.
    this.contactsApi.getContactsPage(owner, { sort: 'attention', page: 1, limit: 10 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => {
          this.attentionPreview.set(
            (page.data ?? []).filter((contact) => needsAttention(contact)).slice(0, 3),
          );
          this.previewLoading.set(false);
        },
        error: () => this.previewLoading.set(false),
      });
  }
}
