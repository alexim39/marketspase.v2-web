import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, OnInit } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { RouterModule } from '@angular/router';
import { ErrorStateComponent } from '@marketspase/shared/ui/error-state/error-state.component';
import { MobilePageShellComponent } from '@marketspase/shared/ui/mobile-page-shell/mobile-page-shell.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { AvatarComponent } from '../../../../../_common/avatar.component';
import { LeadPipelineFacade } from '../state/lead-pipeline.facade';

/** Native mobile lead pipeline. */
@Component({
  selector: 'async-lead-pipeline-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    MatIconModule,
    MatMenuModule,
    RouterModule,
    ErrorStateComponent,
    MobilePageShellComponent,
    PageSkeletonComponent,
    AvatarComponent,
  ],
  templateUrl: './lead-pipeline.component.html',
  styleUrls: ['./lead-pipeline.component.scss'],
})
export class LeadPipelineMobileComponent implements OnInit {
  private readonly facade = inject(LeadPipelineFacade);

  protected readonly loading = this.facade.loading;
  protected readonly error = this.facade.error;
  protected readonly total = this.facade.total;
  protected readonly search = this.facade.search;
  protected readonly stageFilter = this.facade.stageFilter;
  protected readonly stuckOnly = this.facade.stuckOnly;
  protected readonly pageSize = this.facade.pageSize;
  protected readonly pageIndex = this.facade.pageIndex;
  protected readonly signupRows = this.facade.signupRows;
  protected readonly actingId = this.facade.actingId;
  protected readonly confirmId = this.facade.confirmId;
  protected readonly convertedNotice = this.facade.convertedNotice;
  protected readonly deleteConfirmId = this.facade.deleteConfirmId;
  protected readonly stageCounts = this.facade.stageCounts;
  protected readonly filtered = this.facade.filtered;
  protected readonly stuckCount = this.facade.stuckCount;
  protected readonly stuckDuration = this.facade.stuckDuration;

  protected readonly openCount = computed(() => this.stageCounts()
    .filter((entry) => entry.stage !== 'Converted' && entry.stage !== 'Closed')
    .reduce((sum, entry) => sum + entry.count, 0));

  protected readonly convertedCount = computed(() =>
    this.stageCounts().find((entry) => entry.stage === 'Converted')?.count ?? 0);

  protected readonly hasFilters = computed(() =>
    !!this.search().trim() || !!this.stageFilter() || this.stuckOnly());

  protected readonly pageCount = computed(() =>
    Math.max(1, Math.ceil(this.total() / this.pageSize())));

  protected readonly pageStart = computed(() =>
    this.total() === 0 ? 0 : this.pageIndex() * this.pageSize() + 1);

  protected readonly pageEnd = computed(() =>
    Math.min(this.total(), (this.pageIndex() + 1) * this.pageSize()));

  ngOnInit(): void { this.facade.ensureLoaded(); }

  protected reload(): void { this.facade.reload(); }
  protected toggleStuckOnly(): void { this.facade.toggleStuckOnly(); }
  protected onSearch(value: string): void { this.facade.onSearch(value); }
  protected clearSearch(): void { this.facade.onSearch(''); }
  protected clearFilters(): void { this.facade.resetFilters(); }
  protected toggleStageFilter(stage: Parameters<LeadPipelineFacade['toggleStageFilter']>[0]): void {
    this.facade.toggleStageFilter(stage);
  }

  protected showAllStages(): void {
    const active = this.stageFilter();
    if (active) this.facade.toggleStageFilter(active);
  }

  protected prevPage(): void {
    if (this.pageIndex() > 0) this.facade.onPage(this.pageSize(), this.pageIndex() - 1);
  }

  protected nextPage(): void {
    if (this.pageIndex() + 1 < this.pageCount()) {
      this.facade.onPage(this.pageSize(), this.pageIndex() + 1);
    }
  }

  protected remove(lead: Parameters<LeadPipelineFacade['remove']>[0]): void { this.facade.remove(lead); }
  protected stuckOf(lead: Parameters<LeadPipelineFacade['stuckOf']>[0]) { return this.facade.stuckOf(lead); }
  protected names(lead: Parameters<LeadPipelineFacade['names']>[0]): string { return this.facade.names(lead); }

  protected initials(lead: Parameters<LeadPipelineFacade['names']>[0]): string {
    const parts = this.facade.names(lead).trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return '?';
    return parts.slice(0, 2).map((part) => part.charAt(0).toUpperCase()).join('');
  }

  protected stageTone(lead: Parameters<LeadPipelineFacade['stageTone']>[0]): string { return this.facade.stageTone(lead); }
  protected stageLabel(lead: Parameters<LeadPipelineFacade['stageLabel']>[0]): string { return this.facade.stageLabel(lead); }
  protected interest(lead: Parameters<LeadPipelineFacade['interest']>[0]): string { return this.facade.interest(lead); }
  protected nextOf(lead: Parameters<LeadPipelineFacade['nextOf']>[0]) { return this.facade.nextOf(lead); }
  protected canConvert(lead: Parameters<LeadPipelineFacade['canConvert']>[0]): boolean { return this.facade.canConvert(lead); }
  protected isConverted(lead: Parameters<LeadPipelineFacade['isConverted']>[0]): boolean { return this.facade.isConverted(lead); }
  protected advance(lead: Parameters<LeadPipelineFacade['advance']>[0], stage: Parameters<LeadPipelineFacade['advance']>[1]): void { this.facade.advance(lead, stage); }
  protected convert(lead: Parameters<LeadPipelineFacade['convert']>[0]): void { this.facade.convert(lead); }
  protected copyLeadPageLink(): void { this.facade.copyLeadPageLink(); }
  protected memberInitial(member: Parameters<LeadPipelineFacade['memberInitial']>[0]): string { return this.facade.memberInitial(member); }
  protected memberPhoto(member: Parameters<LeadPipelineFacade['memberPhoto']>[0]): string | null { return this.facade.memberPhoto(member); }
  protected memberPresence(member: Parameters<LeadPipelineFacade['memberPresence']>[0]) { return this.facade.memberPresence(member); }
  protected leadPhoto(lead: Parameters<LeadPipelineFacade['leadPhoto']>[0]): string | null { return this.facade.leadPhoto(lead); }
  protected leadPresence(lead: Parameters<LeadPipelineFacade['leadPresence']>[0]) { return this.facade.leadPresence(lead); }
  protected copyReferralLink(): void { this.facade.copyReferralLink(); }
  protected copyConversionLink(leadId: string): void { this.facade.copyConversionLink(leadId); }
  protected shareConversionOnWhatsApp(lead: Parameters<LeadPipelineFacade['shareConversionOnWhatsApp']>[0]): void { this.facade.shareConversionOnWhatsApp(lead); }
  protected shareConvertedOnWhatsApp(leadId: string, name: string): void { this.facade.shareConvertedOnWhatsApp(leadId, name); }
}
