import { ChangeDetectionStrategy, Component, Input, output } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import {
  CampaignAnalytics,
  GrowthCampaign,
  PlacedPartner,
} from '../../../core/campaigns/campaigns.models';
import { MyCompensation } from '../../../core/compensation/compensation.models';

export interface RoiTotals {
  spent: number;
  signups: number;
  activated: number;
  commission: number;
  payback: number | null;
  costPerActivated: number | null;
  activationRate: number | null;
  retentionRate: number | null;
}

/**
 * Desktop portfolio, ROI and placement workspaces. Presentational only;
 * the campaigns page owns data and actions.
 */
@Component({
  selector: 'async-campaign-workspaces',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, DecimalPipe, MatButtonModule, MatIconModule, MatMenuModule],
  templateUrl: './campaigns-workspaces.component.html',
  styleUrls: ['./campaigns-workspaces.component.scss'],
})
export class CampaignWorkspacesComponent {
  @Input() tab: 'campaigns' | 'roi' | 'placement' = 'campaigns';
  @Input() campaigns: GrowthCampaign[] = [];
  @Input() placedPartners: PlacedPartner[] = [];
  @Input() roi: Record<string, CampaignAnalytics> = {};
  @Input() roiTotals: RoiTotals = {
    spent: 0,
    signups: 0,
    activated: 0,
    commission: 0,
    payback: null,
    costPerActivated: null,
    activationRate: null,
    retentionRate: null,
  };
  @Input() compensation: MyCompensation | null = null;
  @Input() roiLoading = false;
  @Input() busy = false;
  @Input() copiedCampaignId: string | null = null;

  readonly newCampaign = output<void>();
  readonly analytics = output<GrowthCampaign>();
  readonly copyLink = output<GrowthCampaign>();
  readonly pauseCampaign = output<GrowthCampaign>();
  readonly resumeCampaign = output<GrowthCampaign>();
  readonly cancelCampaign = output<GrowthCampaign>();

  protected statusTone(status: GrowthCampaign['status']): string {
    switch (status) {
      case 'Active': return 'active';
      case 'Pending': return 'pending';
      case 'Paused': return 'paused';
      case 'Ended': return 'ended';
      default: return 'cancelled';
    }
  }

  protected budgetPercent(campaign: GrowthCampaign): number {
    const total = Number(campaign.budget.total ?? 0);
    return total > 0 ? Math.min(100, Math.round((Number(campaign.budget.spent ?? 0) / total) * 100)) : 0;
  }

  protected slotsPercent(campaign: GrowthCampaign): number {
    const total = Number(campaign.capacity.total ?? 0);
    return total > 0 ? Math.min(100, Math.round((Number(campaign.capacity.allocated ?? 0) / total) * 100)) : 0;
  }

  protected statesLabel(campaign: GrowthCampaign): string {
    const values = campaign.targetAudience?.states ?? [];
    if (!values.length) return 'All states';
    if (values.length <= 2) return values.join(' · ');
    return `${values.slice(0, 2).join(' · ')} +${values.length - 2}`;
  }

  protected flightLabel(campaign: GrowthCampaign): string {
    const start = campaign.flight.startAt ? new Date(campaign.flight.startAt) : null;
    const end = campaign.flight.endAt ? new Date(campaign.flight.endAt) : null;
    const format = (date: Date) => date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
    if (!start) return 'Starts when funded';
    return end ? `${format(start)} – ${format(end)}` : `${format(start)} · continuous`;
  }

  protected roiFor(campaignId: string): CampaignAnalytics | null {
    return this.roi[campaignId] ?? null;
  }

  protected activationLabel(campaign: GrowthCampaign): string {
    const value = this.roiFor(campaign.id)?.summary.activationRate;
    return value === null || value === undefined ? '—' : `${value}%`;
  }

  protected retentionLabel(campaign: GrowthCampaign): string {
    const value = this.roiFor(campaign.id)?.summary.retentionRate;
    return value === null || value === undefined ? '—' : `${value}%`;
  }

  protected costPerActivated(campaign: GrowthCampaign): number | null {
    const analytics = this.roiFor(campaign.id);
    const activated = Number(analytics?.summary.activated ?? 0);
    if (activated <= 0) return null;
    return Math.round(Number(campaign.budget.spent ?? 0) / activated);
  }

  protected campaignEarnings(campaignId: string): number {
    const compensation = this.compensation;
    if (!compensation) return 0;
    const partnerIds = new Set(
      this.placedPartners
        .filter((placement) => placement.campaign?.id === campaignId)
        .map((placement) => placement.partner?.id)
        .filter((id): id is string => !!id),
    );
    if (partnerIds.size === 0) return 0;
    return compensation.entries
      .filter((entry) => !!entry.buyer?.id && partnerIds.has(entry.buyer.id))
      .reduce((sum, entry) => sum + Number(entry.amount ?? 0), 0);
  }

  protected payback(campaign: GrowthCampaign): number | null {
    const spent = Number(campaign.budget.spent ?? 0);
    if (spent <= 0) return null;
    return Math.round((this.campaignEarnings(campaign.id) / spent) * 100);
  }

  protected roiSignal(campaign: GrowthCampaign): { label: string; tone: 'strong' | 'watch' | 'weak' | 'early' } {
    const analytics = this.roiFor(campaign.id);
    if (!analytics || Number(analytics.summary.signups ?? 0) === 0) return { label: 'Collecting', tone: 'early' };
    const activation = Number(analytics.summary.activationRate ?? 0);
    const retention = analytics.summary.retentionRate;
    if (activation >= 50 && (retention === null || retention >= 60)) return { label: 'Strong', tone: 'strong' };
    if (activation >= 25) return { label: 'Watch', tone: 'watch' };
    return { label: 'Weak', tone: 'weak' };
  }

  protected initials(name: string | undefined): string {
    return String(name ?? '').split(/\s+/).filter(Boolean).slice(0, 2)
      .map((part) => part[0]?.toUpperCase()).join('') || 'P';
  }
}
