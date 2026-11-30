import { ChangeDetectionStrategy, Component, inject, OnInit } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { AvatarComponent } from '../../../_common/avatar.component';
import { HomeFacade } from '../state/home.facade';

/**
 * @title Home — daily operating centre.
 *
 * Priority order: what to do today, what's happening, where I stand on the
 * ladder, then business numbers. Journey + community ride along with the
 * overview call but fail soft so the page never blanks on them.
 */
@Component({
  selector: 'async-home-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvatarComponent, DatePipe, DecimalPipe, MatIconModule, RouterModule, PageSkeletonComponent],
  templateUrl: './home.component.html',
  styleUrls: ['./home.component.scss'],
})
export class HomeDesktopComponent implements OnInit {
  private readonly facade = inject(HomeFacade);

  protected readonly loading = this.facade.loading;
  protected readonly error = this.facade.error;
  protected readonly overview = this.facade.overview;
  protected readonly compensation = this.facade.compensation;
  protected readonly communityPosts = this.facade.communityPosts;
  protected readonly bannerDismissed = this.facade.bannerDismissed;
  protected readonly tutorialsDismissed = this.facade.tutorialsDismissed;
  protected readonly bonus = this.facade.bonus;
  protected readonly claimingBonus = this.facade.claimingBonus;
  protected readonly bonusNotice = this.facade.bonusNotice;
  protected readonly growthLoaded = this.facade.growthLoaded;
  protected readonly weeklyVideo = this.facade.weeklyVideo;
  protected readonly activity = this.facade.activity;
  protected readonly today = this.facade.today;

  ngOnInit(): void {
    this.facade.ensureLoaded();
  }

  protected activationNeeded(): boolean {
    return this.facade.activationNeeded();
  }

  protected profileIncomplete(): boolean {
    return this.facade.profileIncomplete();
  }

  protected growthState(): 'member' | 'kyc' | 'queued' | 'placed' | 'active' {
    return this.facade.growthState();
  }

  protected growthStateLabel(): string {
    return this.facade.growthStateLabel();
  }

  protected growthHeadline(): string {
    return this.facade.growthHeadline();
  }

  protected growthDetail(): string {
    return this.facade.growthDetail();
  }

  protected kycLabel(): string {
    return this.facade.kycLabel();
  }

  protected queueLabel(): string {
    return this.facade.queueLabel();
  }

  protected activeCampaigns(): number {
    return this.facade.activeCampaigns();
  }

  protected walletBalance(): number {
    return this.facade.walletBalance();
  }

  protected rankLabel(): string {
    return this.facade.rankLabel();
  }

  protected trainingSummary(): string {
    return this.facade.trainingSummary();
  }

  protected trainingPercent(): number {
    return this.facade.trainingPercent();
  }

  protected nextAction() {
    return this.facade.nextAction();
  }

  protected pendingCommissions(): number {
    return this.facade.pendingCommissions();
  }

  protected releasedCommissions(): number {
    return this.facade.releasedCommissions();
  }

  protected campaignSpend(): number {
    return this.facade.campaignSpend();
  }

  protected campaignRemaining(): number {
    return this.facade.campaignRemaining();
  }

  protected storeActionCount(): number {
    return this.facade.storeActionCount();
  }

  protected storePendingEarnings(): number {
    return this.facade.storePendingEarnings();
  }

  protected storeReleasedEarnings(): number {
    return this.facade.storeReleasedEarnings();
  }

  protected followUpsDue(): number {
    return this.facade.followUpsDue();
  }

  protected greeting(): string {
    return this.facade.greeting();
  }

  protected firstName(): string {
    return this.facade.firstName();
  }

  protected topActions() {
    return this.facade.topActions();
  }

  protected headline(): string {
    return this.facade.headline();
  }

  protected previewText(body: string): string {
    return this.facade.previewText(body);
  }

  protected starterItems() {
    return this.facade.starterItems();
  }

  protected showStarter(): boolean {
    return this.facade.showStarter();
  }

  protected starterDone(): number {
    return this.facade.starterDone();
  }

  protected roleFocus(): string | null {
    return this.facade.roleFocus();
  }

  protected presenceOf(authorId: string | null | undefined) {
    return this.facade.presenceOf(authorId);
  }

  protected claimBonus(): void {
    this.facade.claimBonus();
  }

  protected reload(): void {
    this.facade.reload();
  }
}
