import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { CompensationFacade } from '../state/compensation.facade';

type EarningSource = {
  key: string;
  label: string;
  color: string;
  released: number;
  pending: number;
  percent: number;
};

type DonutSegment = EarningSource & {
  dash: string;
  offset: string;
};

/**
 * Visual answer to "where does my money come from?" — released earnings by
 * source, with pending amounts and a direct route into Ora for a next step.
 */
@Component({
  selector: 'async-compensation-map',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DecimalPipe, MatIconModule, RouterModule],
  templateUrl: './compensation-map.component.html',
  styleUrls: ['./compensation-map.component.scss'],
})
export class CompensationMapComponent {
  protected readonly vm = inject(CompensationFacade);

  protected readonly mix = computed<EarningSource[]>(() => {
    const me = this.vm.data();
    const scheduledMentor = (me?.mentorBonuses ?? [])
      .filter((bonus) => bonus.status === 'scheduled')
      .reduce((sum, bonus) => sum + Number(bonus.amount ?? 0), 0);
    const rows = [
      { key: 'product', label: 'Product commissions', color: '#667eea', released: this.vm.productReleased(), pending: this.vm.productPending() },
      { key: 'activation', label: 'Activation commissions', color: '#a78bfa', released: this.vm.activationReleased(), pending: this.vm.activationPending() },
      { key: 'mentor', label: 'Mentor bonus', color: '#f59e0b', released: Number(me?.summary.mentorPaid ?? 0), pending: scheduledMentor },
      { key: 'store', label: 'Store & resale', color: '#10b981', released: Number(this.vm.storeEarnings()?.released ?? 0), pending: Number(this.vm.storeEarnings()?.pending ?? 0) },
    ];
    const total = rows.reduce((sum, row) => sum + row.released, 0);
    return rows.map((row) => ({
      ...row,
      percent: total > 0 ? (row.released / total) * 100 : 0,
    }));
  });

  protected readonly releasedTotal = computed(() =>
    this.mix().reduce((sum, item) => sum + item.released, 0));

  protected readonly pendingTotal = computed(() =>
    this.mix().reduce((sum, item) => sum + item.pending, 0));

  protected readonly segments = computed<DonutSegment[]>(() => {
    let offset = 0;
    return this.mix()
      .filter((item) => item.released > 0)
      .map((item) => {
        const segment = {
          ...item,
          dash: `${item.percent} ${100 - item.percent}`,
          offset: String(-offset),
        };
        offset += item.percent;
        return segment;
      });
  });

  protected readonly topStream = computed(() => {
    const rows = this.mix().filter((item) => item.released > 0);
    if (rows.length === 0) return null;
    return rows.reduce((top, item) => (item.released > top.released ? item : top));
  });

  protected chartLabel(): string {
    const parts = this.mix()
      .filter((item) => item.released > 0)
      .map((item) => `${item.label}: ${this.vm.money(item.released)}`);
    return parts.length > 0
      ? `Released earnings by source — ${parts.join(', ')}`
      : 'No released earnings yet';
  }
}
