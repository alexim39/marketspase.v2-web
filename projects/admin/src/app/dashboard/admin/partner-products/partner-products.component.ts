import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTableModule } from '@angular/material/table';
import { RouterModule } from '@angular/router';
import { AdminProduct, AdminProductsService } from '../products/admin-products.service';
import { ApiError } from '../../../core/http/api-error';

/** Admin approval queue for products uploaded by partners. */
@Component({
  selector: 'async-admin-partner-products',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, MatButtonModule, MatIconModule, MatProgressBarModule, MatTableModule, RouterModule],
  template: `
    <section class="breadcrumb-wrapper">
      <div class="breadcrumb">
        <a routerLink="/dashboard">Dashboard</a> &gt;
        <a>Admin</a> &gt;
        <span>Partner products</span>
      </div>
    </section>

    <section class="queue-page">
      <div class="page-head">
        <div>
          <p class="eyebrow">Marketplace supply</p>
          <h2>Partner product approvals</h2>
          <p class="subtitle">Review products uploaded by partners. Approve the ones that are ready for the catalog; reject anything that is incomplete or unsafe.</p>
        </div>
        <div class="head-actions">
          <button mat-stroked-button type="button" (click)="load('pending')" [class.active]="status() === 'pending'">Pending</button>
          <button mat-stroked-button type="button" (click)="load('approved')" [class.active]="status() === 'approved'">Approved</button>
          <button mat-stroked-button type="button" (click)="load('rejected')" [class.active]="status() === 'rejected'">Rejected</button>
          <button mat-stroked-button type="button" (click)="load('all')" [class.active]="status() === 'all'">All</button>
        </div>
      </div>

      @if (notice(); as note) {
        <p class="notice" role="status"><mat-icon>check_circle</mat-icon>{{ note }}</p>
      }
      @if (error(); as err) {
        <p class="error" role="alert"><mat-icon>error_outline</mat-icon>{{ err }}</p>
      }
      @if (loading()) {
        <mat-progress-bar mode="indeterminate" aria-label="Loading partner products" />
      }

      <div class="stats">
        <div><span>Showing</span><strong>{{ rows().length }}</strong></div>
        <div><span>Pending</span><strong>{{ pendingCount() }}</strong></div>
        <div><span>Approved</span><strong>{{ approvedCount() }}</strong></div>
        <div><span>Rejected</span><strong>{{ rejectedCount() }}</strong></div>
      </div>

      @if (rows().length > 0) {
        <div class="table-wrap">
          <table mat-table [dataSource]="rows()" class="mat-elevation-z2">
            <ng-container matColumnDef="product">
              <th mat-header-cell *matHeaderCellDef>Product</th>
              <td mat-cell *matCellDef="let row">
                <div class="product-cell">
                  <span class="product-thumb">
                    @if (cover(row); as image) {
                      <img [src]="image" [alt]="row.name" loading="lazy" />
                    } @else {
                      <mat-icon>inventory_2</mat-icon>
                    }
                  </span>
                  <span>
                    <strong>{{ row.name ?? '—' }}</strong>
                    <small>{{ row.category || 'Essentials' }} · {{ row.media?.length || legacyMediaCount(row) }} media</small>
                  </span>
                </div>
              </td>
            </ng-container>

            <ng-container matColumnDef="supplier">
              <th mat-header-cell *matHeaderCellDef>Supplier</th>
              <td mat-cell *matCellDef="let row">
                <strong>{{ row.supplierName || 'Partner' }}</strong>
                <small>{{ row.location?.city }}{{ row.location?.city && row.location?.state ? ', ' : '' }}{{ row.location?.state }}</small>
              </td>
            </ng-container>

            <ng-container matColumnDef="prices">
              <th mat-header-cell *matHeaderCellDef>Prices</th>
              <td mat-cell *matCellDef="let row">
                <div class="price-cell">
                  <span>Supplier <strong>{{ money(row.supplierNetPrice) }}</strong></span>
                  <span>Wholesale <strong>{{ money(row.price) }}</strong></span>
                  <span>Retail <strong>{{ money(row.retailPrice) }}</strong></span>
                </div>
              </td>
            </ng-container>

            <ng-container matColumnDef="margin">
              <th mat-header-cell *matHeaderCellDef>Pricing check</th>
              <td mat-cell *matCellDef="let row">
                @if (row.supplierPricing; as pricing) {
                  <span class="pricing-status" [class.bad]="pricing['status'] === 'blocked' || pricing['status'] === 'incomplete'">
                    {{ pricing['status'] }}
                  </span>
                  <small class="margin-line">Reseller margin {{ money(pricing['resellerMargin']) }}</small>
                } @else {
                  <span class="muted">Not calculated</span>
                }
              </td>
            </ng-container>

            <ng-container matColumnDef="status">
              <th mat-header-cell *matHeaderCellDef>Status</th>
              <td mat-cell *matCellDef="let row">
                <span [class]="'status-chip status-chip--' + (row.approvalStatus ?? 'draft')">{{ row.approvalStatus ?? 'draft' }}</span>
                @if (row.submittedAt) { <small class="submitted">{{ row.submittedAt | date:'mediumDate' }}</small> }
              </td>
            </ng-container>

            <ng-container matColumnDef="action">
              <th mat-header-cell *matHeaderCellDef>Action</th>
              <td mat-cell *matCellDef="let row">
                <div class="row-actions">
                  @if (row.approvalStatus === 'pending' || row.approvalStatus === 'rejected') {
                    <button mat-flat-button color="primary" type="button" (click)="approve(row)" [disabled]="busyId() === row._id">Approve</button>
                    <button mat-stroked-button type="button" (click)="startReject(row)" [disabled]="busyId() === row._id">Reject</button>
                  }
                  @if (row.approvalStatus === 'approved') {
                    <button mat-stroked-button type="button" (click)="suspend(row)" [disabled]="busyId() === row._id">Suspend</button>
                  }
                  <button mat-stroked-button color="warn" type="button" (click)="remove(row)" [disabled]="busyId() === row._id">
                    {{ busyId() === row._id ? 'Deleting…' : 'Delete' }}
                  </button>
                </div>
              </td>
            </ng-container>

            <tr mat-header-row *matHeaderRowDef="columns"></tr>
            <tr mat-row *matRowDef="let row; columns: columns"></tr>
          </table>
        </div>
      } @else if (!loading()) {
        <div class="state-card">
          <mat-icon>inventory_2</mat-icon>
          <h3>No partner products here</h3>
          <p>Partner submissions will appear in this queue.</p>
        </div>
      }

      @if (rejecting(); as row) {
        <section class="reject-card">
          <header>
            <div>
              <p class="eyebrow">Reject submission</p>
              <h3>{{ row.name }}</h3>
            </div>
            <button mat-icon-button type="button" aria-label="Close" (click)="cancelReject()"><mat-icon>close</mat-icon></button>
          </header>
          <label class="reject-field">
            <span>Reason for rejection</span>
            <textarea rows="3" [value]="rejectReason()" (input)="rejectReason.set($any($event.target).value)" placeholder="What should the partner fix before resubmitting?"></textarea>
          </label>
          <div class="reject-actions">
            <button mat-stroked-button type="button" (click)="cancelReject()">Cancel</button>
            <button mat-flat-button color="warn" type="button" (click)="reject()" [disabled]="busyId() === row._id || rejectReason().trim().length < 3">Reject product</button>
          </div>
        </section>
      }
    </section>
  `,
  styles: [`
    .breadcrumb-wrapper { margin-bottom: 1em; }
    .breadcrumb a { text-decoration: none; }
    .queue-page { display: flex; flex-direction: column; gap: 1em; padding-bottom: 2em; }
    .page-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; flex-wrap: wrap; }
    .page-head h2 { margin: 2px 0 4px; }
    .eyebrow { margin: 0; text-transform: uppercase; letter-spacing: .08em; font-size: .68rem; font-weight: 700; color: var(--ms-primary-strong); }
    .subtitle { margin: .25em 0 0; color: var(--ms-text-muted); max-width: 58em; line-height: 1.5; }
    .head-actions { display: flex; gap: 6px; flex-wrap: wrap; }
    .head-actions button.active { border-color: var(--ms-primary); color: var(--ms-primary-strong); }
    .notice, .error { display: flex; gap: 8px; align-items: center; margin: 0; }
    .notice { color: var(--ms-success, #157347); }
    .error { color: var(--ms-error, #b42318); }
    .notice mat-icon, .error mat-icon { font-size: 18px; width: 18px; height: 18px; }
    .stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
    .stats > div { border: 1px solid var(--ms-line); border-radius: 12px; background: var(--ms-surface); padding: 12px 14px; }
    .stats span { display: block; color: var(--ms-text-muted); font-size: .74rem; text-transform: uppercase; letter-spacing: .05em; }
    .stats strong { display: block; margin-top: 3px; font-size: 1.35rem; }
    .table-wrap { overflow-x: auto; border-radius: 12px; border: 1px solid var(--ms-line); background: var(--ms-surface); }
    table { width: 100%; }
    .product-cell { display: flex; align-items: center; gap: 10px; min-width: 220px; padding: 6px 0; }
    .product-thumb { width: 44px; height: 44px; border-radius: 9px; overflow: hidden; background: var(--ms-surface-3); display: grid; place-items: center; flex: 0 0 44px; }
    .product-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .product-thumb mat-icon { font-size: 22px; width: 22px; height: 22px; color: var(--ms-text-muted); }
    .product-cell strong { display: block; }
    .product-cell small, td small { color: var(--ms-text-muted); font-size: .72rem; display: block; }
    .price-cell { display: grid; gap: 2px; font-size: .74rem; white-space: nowrap; }
    .price-cell span { display: flex; justify-content: space-between; gap: 10px; color: var(--ms-text-muted); }
    .price-cell strong { color: var(--ms-text); }
    .pricing-status { display: inline-block; text-transform: capitalize; font-weight: 700; }
    .pricing-status.bad { color: var(--ms-error, #b42318); }
    .margin-line { margin-top: 3px; }
    .status-chip { text-transform: capitalize; font-size: .72rem; font-weight: 700; padding: 3px 8px; border-radius: 999px; background: var(--ms-surface-3); }
    .status-chip--approved { background: var(--ms-primary-soft, #e9f6ef); color: var(--ms-primary-strong, #155e3a); }
    .status-chip--pending { background: #fff7e6; color: #8a5a00; }
    .status-chip--rejected, .status-chip--suspended { background: #fdecec; color: #b42318; }
    .submitted { margin-top: 3px; }
    .row-actions { display: flex; align-items: center; gap: 4px; white-space: nowrap; }
    .muted { color: var(--ms-text-muted); }
    .state-card { display: grid; place-items: center; gap: 8px; padding: 48px 20px; text-align: center; border: 1px dashed var(--ms-line); border-radius: 14px; }
    .state-card mat-icon { font-size: 38px; width: 38px; height: 38px; color: var(--ms-text-muted); }
    .state-card h3, .state-card p { margin: 0; }
    .reject-card { border: 1px solid var(--ms-line); border-radius: 14px; padding: 16px; background: var(--ms-surface); display: flex; flex-direction: column; gap: 12px; }
    .reject-card header { display: flex; justify-content: space-between; align-items: flex-start; }
    .reject-card h3 { margin: 2px 0 0; }
    .reject-field { display: flex; flex-direction: column; gap: 6px; }
    .reject-field span { font-size: .74rem; font-weight: 700; color: var(--ms-text-muted); text-transform: uppercase; letter-spacing: .05em; }
    textarea { width: 100%; padding: 10px 12px; border: 1px solid var(--ms-line); border-radius: 10px; font: inherit; }
    .reject-actions { display: flex; justify-content: flex-end; gap: 8px; }
    button { min-height: 42px; }
    @media (max-width: 900px) {
      .stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
  `],
})
export class AdminPartnerProductsComponent implements OnInit {
  private readonly products = inject(AdminProductsService);

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly rows = signal<AdminProduct[]>([]);
  protected readonly status = signal('pending');
  protected readonly busyId = signal<string | null>(null);
  protected readonly rejecting = signal<AdminProduct | null>(null);
  protected readonly rejectReason = signal('');

  protected readonly columns = ['product', 'supplier', 'prices', 'margin', 'status', 'action'];
  protected readonly pendingCount = computed(() => this.rows().filter((row) => row.approvalStatus === 'pending').length);
  protected readonly approvedCount = computed(() => this.rows().filter((row) => row.approvalStatus === 'approved').length);
  protected readonly rejectedCount = computed(() => this.rows().filter((row) => row.approvalStatus === 'rejected').length);

  ngOnInit(): void {
    this.load('pending');
  }

  protected load(status: string): void {
    this.status.set(status);
    this.loading.set(true);
    this.error.set(null);
    this.products.partnerSubmissions(status).subscribe({
      next: (res) => {
        this.rows.set(res.data ?? []);
        this.loading.set(false);
      },
      error: (err: ApiError) => {
        this.error.set(err.message);
        this.loading.set(false);
      },
    });
  }

  protected approve(row: AdminProduct): void {
    const id = String(row._id ?? row.id ?? '');
    if (!id) return;
    this.busyId.set(id);
    this.error.set(null);
    this.products.approvePartner(id).subscribe({
      next: () => {
        this.busyId.set(null);
        this.notice.set(`${row.name ?? 'Product'} approved and live.`);
        this.load(this.status());
      },
      error: (err: ApiError) => {
        this.busyId.set(null);
        this.error.set(err.message);
      },
    });
  }

  protected startReject(row: AdminProduct): void {
    this.rejecting.set(row);
    this.rejectReason.set('');
  }

  protected cancelReject(): void {
    this.rejecting.set(null);
    this.rejectReason.set('');
  }

  protected reject(): void {
    const row = this.rejecting();
    const reason = this.rejectReason().trim();
    const id = String(row?._id ?? row?.id ?? '');
    if (!row || !id || reason.length < 3) return;
    this.busyId.set(id);
    this.products.rejectPartner(id, reason).subscribe({
      next: () => {
        this.busyId.set(null);
        this.notice.set(`${row.name ?? 'Product'} rejected. The partner can fix it and resubmit.`);
        this.cancelReject();
        this.load(this.status());
      },
      error: (err: ApiError) => {
        this.busyId.set(null);
        this.error.set(err.message);
      },
    });
  }

  protected remove(row: AdminProduct): void {
    const id = String(row._id ?? row.id ?? '');
    if (!id || this.busyId()) return;
    const confirmed = typeof window === 'undefined'
      ? true
      : window.confirm(`Delete "${row.name ?? 'this product'}"? Store listings and available stock will be removed. If order history exists, the product is archived and its media is retained. Active orders or partner-held stock block deletion.`);
    if (!confirmed) return;
    this.busyId.set(id);
    this.products.deleteProduct(id).subscribe({
      next: (response) => {
        this.busyId.set(null);
        this.notice.set(response.message ?? `${row.name ?? 'Product'} deleted.`);
        this.load(this.status());
      },
      error: (err: ApiError) => {
        this.busyId.set(null);
        this.error.set(err.message);
      },
    });
  }

  protected suspend(row: AdminProduct): void {
    const id = String(row._id ?? row.id ?? '');
    if (!id) return;
    this.busyId.set(id);
    this.products.suspendPartner(id).subscribe({
      next: () => {
        this.busyId.set(null);
        this.notice.set(`${row.name ?? 'Product'} suspended.`);
        this.load(this.status());
      },
      error: (err: ApiError) => {
        this.busyId.set(null);
        this.error.set(err.message);
      },
    });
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
}
