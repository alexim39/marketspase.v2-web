import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterModule } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, Observable } from 'rxjs';
import { EmptyStateComponent } from '@marketspase/shared/ui/empty-state/empty-state.component';
import { ErrorStateComponent } from '@marketspase/shared/ui/error-state/error-state.component';
import { PageHeaderComponent } from '@marketspase/shared/ui/page-header/page-header.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { AdminProductsService, AdminProduct, AdminProductStatus } from './admin-products.service';
import { AdminProductWizardComponent } from './product-wizard.component';
import { ApiError, userError } from '../../../core/http/api-error';

type ProductActionKind = 'publish' | 'delete';
type StatusFilter = 'all' | AdminProductStatus;
type SourceFilter = 'all' | 'platform' | 'partner';
type HealthFilter = 'all' | 'healthy' | 'attention';

interface ProductActionTarget {
  kind: ProductActionKind;
  row: AdminProduct;
}

/**
 * Product catalog and launch desk. The catalog list owns search, status/source
 * filters, pricing-health signals and the explicit publish/delete confirmations.
 * The wizard remains the single create/edit surface.
 */
@Component({
  selector: 'async-admin-products',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    DecimalPipe,
    EmptyStateComponent,
    ErrorStateComponent,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatProgressBarModule,
    MatSelectModule,
    MatTableModule,
    MatTooltipModule,
    PageHeaderComponent,
    PageSkeletonComponent,
    RouterModule,
    AdminProductWizardComponent,
  ],
  templateUrl: './admin-products.component.html',
  styleUrls: ['./admin-products.component.scss'],
})
export class AdminProductsComponent implements OnInit {
  private readonly products = inject(AdminProductsService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly rows = signal<AdminProduct[]>([]);
  protected readonly wizardOpen = signal(false);
  protected readonly editingProduct = signal<AdminProduct | null>(null);
  protected readonly busyId = signal<string | null>(null);
  protected readonly actionTarget = signal<ProductActionTarget | null>(null);

  protected readonly searchText = signal('');
  protected readonly statusFilter = signal<StatusFilter>('all');
  protected readonly sourceFilter = signal<SourceFilter>('all');
  protected readonly healthFilter = signal<HealthFilter>('all');

  protected readonly displayedColumns = ['name', 'price', 'margin', 'stock', 'commission', 'status', 'action'];

  protected readonly statusOptions: ReadonlyArray<{ label: string; value: StatusFilter }> = [
    { label: 'All statuses', value: 'all' },
    { label: 'Active', value: 'active' },
    { label: 'Draft', value: 'draft' },
    { label: 'Inactive', value: 'inactive' },
    { label: 'Archived', value: 'archived' },
  ];

  protected readonly sourceOptions: ReadonlyArray<{ label: string; value: SourceFilter }> = [
    { label: 'All sources', value: 'all' },
    { label: 'Platform', value: 'platform' },
    { label: 'Partner', value: 'partner' },
  ];

  protected readonly healthOptions: ReadonlyArray<{ label: string; value: HealthFilter }> = [
    { label: 'All health', value: 'all' },
    { label: 'Healthy', value: 'healthy' },
    { label: 'Needs attention', value: 'attention' },
  ];

  protected readonly publishedCount = computed(
    () => this.rows().filter((row) => row.status === 'active').length,
  );

  protected readonly draftCount = computed(
    () => this.rows().filter((row) => row.status === 'draft').length,
  );

  protected readonly partnerCount = computed(
    () => this.rows().filter((row) => this.isPartner(row)).length,
  );

  protected readonly attentionRows = computed(
    () => this.rows().filter((row) => this.needsAttention(row)),
  );

  protected readonly attentionCount = computed(() => this.attentionRows().length);

  protected readonly attentionSummary = computed(() => {
    const rows = this.rows().filter((row) => row.status !== 'archived');
    const pricingIssues = rows.filter((row) => (
      !row.pricing || row.pricing.status === 'blocked' || row.pricing.status === 'incomplete'
    )).length;
    const thinMargins = rows.filter((row) => row.pricing?.status === 'thin').length;
    const missingMedia = rows.filter((row) => this.mediaCount(row) === 0).length;
    const parts: string[] = [];
    if (pricingIssues) {
      parts.push(`${pricingIssues} pricing ${pricingIssues === 1 ? 'issue' : 'issues'}`);
    }
    if (thinMargins) {
      parts.push(`${thinMargins} thin ${thinMargins === 1 ? 'margin' : 'margins'}`);
    }
    if (missingMedia) {
      parts.push(`${missingMedia} missing media`);
    }
    return parts.join(' · ');
  });

  protected readonly filteredRows = computed(() => {
    const term = this.searchText().trim().toLowerCase();
    const status = this.statusFilter();
    const source = this.sourceFilter();
    const health = this.healthFilter();

    return this.rows().filter((row) => {
      if (status !== 'all' && (row.status ?? 'active') !== status) return false;
      if (source !== 'all' && this.sourceValue(row) !== source) return false;
      if (health === 'healthy' && this.needsAttention(row)) return false;
      if (health === 'attention' && !this.needsAttention(row)) return false;
      if (term) {
        const haystack = [
          row.name,
          row.sku,
          row.category,
          row.supplierName,
          row.shortDesc,
        ].filter(Boolean).join(' ').toLowerCase();
        if (!haystack.includes(term)) return false;
      }
      return true;
    });
  });

  protected readonly hasFilters = computed(
    () => this.searchText().trim() !== ''
      || this.statusFilter() !== 'all'
      || this.sourceFilter() !== 'all'
      || this.healthFilter() !== 'all',
  );

  protected readonly refreshing = computed(() => this.loading() || !!this.busyId());

  private loadRequest = 0;

  ngOnInit(): void {
    this.load();
  }

  protected reload(): void {
    this.load();
  }

  protected onSearch(event: Event): void {
    this.searchText.set((event.target as HTMLInputElement).value);
    this.cancelAction();
  }

  protected clearSearch(): void {
    this.searchText.set('');
    this.cancelAction();
  }

  protected setStatusFilter(value: string): void {
    this.statusFilter.set(value as StatusFilter);
    this.cancelAction();
  }

  protected setSourceFilter(value: string): void {
    this.sourceFilter.set(value as SourceFilter);
    this.cancelAction();
  }

  protected setHealthFilter(value: string): void {
    this.healthFilter.set(value as HealthFilter);
    this.cancelAction();
  }

  protected clearFilters(): void {
    this.searchText.set('');
    this.statusFilter.set('all');
    this.sourceFilter.set('all');
    this.healthFilter.set('all');
    this.cancelAction();
  }

  protected reviewAttention(): void {
    this.searchText.set('');
    this.statusFilter.set('all');
    this.sourceFilter.set('all');
    this.healthFilter.set('attention');
    this.cancelAction();
  }

  protected openNew(): void {
    if (this.busyId()) return;
    this.editingProduct.set(null);
    this.wizardOpen.set(true);
    this.notice.set(null);
    this.actionError.set(null);
    this.cancelAction();
  }

  protected openEdit(row: AdminProduct): void {
    if (this.busyId()) return;
    this.editingProduct.set(row);
    this.wizardOpen.set(true);
    this.notice.set(null);
    this.actionError.set(null);
    this.cancelAction();
  }

  protected closeWizard(): void {
    this.wizardOpen.set(false);
    this.editingProduct.set(null);
    this.load();
  }

  protected onSaved(product: AdminProduct): void {
    const existing = !!this.editingProduct();
    const name = product.name ?? 'Product';
    const status = product.status ?? 'draft';
    const message = status === 'active'
      ? (existing ? `${name} saved and remains live.` : `${name} published.`)
      : `${name} saved as ${status}.`;
    this.notice.set(message);
    this.closeWizard();
  }

  protected startAction(row: AdminProduct, kind: ProductActionKind): void {
    if (this.busyId()) return;
    if (kind === 'publish' && !this.canPublish(row)) return;
    this.actionTarget.set({ row, kind });
    this.actionError.set(null);
    this.scrollTo('product-action');
  }

  protected cancelAction(): void {
    this.actionTarget.set(null);
  }

  protected confirmAction(): void {
    const target = this.actionTarget();
    if (!target || this.busyId()) return;
    const id = String(target.row._id ?? target.row.id ?? '');
    if (!id) {
      this.actionError.set('This product is missing an identifier. Reload and try again.');
      return;
    }

    this.busyId.set(id);
    this.actionError.set(null);
    const request: Observable<{ message?: string }> = target.kind === 'delete'
      ? this.products.deleteProduct(id)
      : this.products.publish(id);

    request
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.busyId.set(null)),
      )
      .subscribe({
        next: (response) => {
          const name = target.row.name ?? 'Product';
          const fallback = target.kind === 'delete' ? `${name} deleted.` : `${name} published.`;
          this.notice.set(response.message ?? fallback);
          this.cancelAction();
          this.load();
        },
        error: (err: ApiError) => {
          this.actionError.set(userError(err));
        },
      });
  }

  protected publishActionCopy(row: AdminProduct): string {
    const media = this.mediaCount(row);
    const pricing = row.pricing?.status === 'healthy'
      ? 'healthy'
      : `marked ${this.pricingLabel(row).toLowerCase()}`;
    const mediaLabel = `${media} media item${media === 1 ? '' : 's'}`;
    return `Publish this product with ${mediaLabel}. Pricing is ${pricing}. It can be edited or unpublished later.`;
  }

  protected canPublish(row: AdminProduct): boolean {
    return row.pricing?.canPublish === true && this.mediaCount(row) > 0;
  }

  protected publishBlockReason(row: AdminProduct): string {
    if (this.isPartner(row)) return 'Partner products are reviewed from the partner submissions queue.';
    if (!row.pricing) return 'Pricing has not been calculated. Open the editor to complete landed costs.';
    if (!row.pricing.canPublish) {
      return row.pricing.reasons?.[0] || 'The pricing gate blocks publication.';
    }
    if (this.mediaCount(row) === 0) return 'Add at least one image or video before publishing.';
    return 'Publish product';
  }

  protected pricingTone(row: AdminProduct): string {
    return row.pricing?.status ?? 'missing';
  }

  protected pricingLabel(row: AdminProduct): string {
    switch (row.pricing?.status) {
      case 'healthy': return 'Healthy';
      case 'thin': return 'Thin margin';
      case 'blocked': return 'Blocked';
      case 'incomplete': return 'Incomplete';
      default: return 'Not calculated';
    }
  }

  protected pricingHint(row: AdminProduct): string {
    if (!row.pricing) return 'Pricing has not been calculated. Complete landed costs in the editor.';
    const hint = row.pricing.warnings?.[0] ?? row.pricing.reasons?.[0];
    if (hint) return hint;
    if (row.pricing.status === 'healthy') return 'Pricing clears the margin gate.';
    return 'Review the pricing gate in the editor.';
  }

  protected statusTone(row: AdminProduct): string {
    const status = row.status ?? 'active';
    if (status === 'active') return 'ok';
    if (status === 'draft') return 'warn';
    return 'neutral';
  }

  protected sourceLabel(row: AdminProduct): string {
    return this.isPartner(row) ? 'Partner' : 'Platform';
  }

  protected isPartner(row: AdminProduct): boolean {
    return row.supplierType === 'partner';
  }

  protected productsLabel(count: number): string {
    return `${count} product${count === 1 ? '' : 's'}`;
  }

  protected mediaCount(row: AdminProduct): number {
    return (row.media?.length ?? 0) || this.legacyMediaCount(row);
  }

  protected cover(row: AdminProduct): string {
    const first = [...(row.media ?? [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))[0];
    if (first) return first.type === 'video' ? (first.thumbnailUrl || row.img || '') : first.url;
    return row.img ?? '';
  }

  protected legacyMediaCount(row: AdminProduct): number {
    return [row.img, ...(row.gallery ?? [])].filter(Boolean).length;
  }

  protected money(value: number | undefined | null): string {
    if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return '—';
    return `₦${value.toLocaleString('en-NG', { maximumFractionDigits: 0 })}`;
  }

  private sourceValue(row: AdminProduct): SourceFilter {
    return this.isPartner(row) ? 'partner' : 'platform';
  }

  private needsAttention(row: AdminProduct): boolean {
    if (row.status === 'archived') return false;
    const mediaGap = this.mediaCount(row) === 0;
    const pricingStatus = row.pricing?.status;
    const pricingIssue = !row.pricing
      || pricingStatus === 'thin'
      || pricingStatus === 'blocked'
      || pricingStatus === 'incomplete';
    const launchBlocked = row.status === 'draft' && !this.canPublish(row);
    return mediaGap || pricingIssue || launchBlocked;
  }

  private load(): void {
    const request = ++this.loadRequest;
    this.loading.set(true);
    this.error.set(null);
    this.actionError.set(null);
    this.cancelAction();
    this.products
      .list()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          if (request !== this.loadRequest) return;
          this.rows.set(res.data ?? []);
          this.loading.set(false);
        },
        error: (err: ApiError) => {
          if (request !== this.loadRequest) return;
          this.error.set(userError(err));
          this.loading.set(false);
        },
      });
  }

  private scrollTo(id: string): void {
    setTimeout(() => {
      if (typeof document === 'undefined') return;
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 0);
  }
}
