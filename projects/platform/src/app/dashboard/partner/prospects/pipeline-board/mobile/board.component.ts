import { A11yModule } from '@angular/cdk/a11y';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnInit,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { RouterModule } from '@angular/router';
import { ErrorStateComponent } from '@marketspase/shared/ui/error-state/error-state.component';
import { MobilePageShellComponent } from '@marketspase/shared/ui/mobile-page-shell/mobile-page-shell.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { AvatarComponent } from '../../../../../_common/avatar.component';
import { ProspectLead, ProspectStage, STAGE_META, STAGE_ORDER } from '../../lead-pipeline/lead.models';
import { PipelineBoardFacade } from '../state/pipeline-board.facade';
import { PipelineBoardCardMobileComponent } from './board-card.component';

/** Native mobile prospect board — stage pager, quick moves and touch sheets. */
@Component({
  selector: 'async-pipeline-board-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    A11yModule,
    AvatarComponent,
    ErrorStateComponent,
    MatIconModule,
    MatMenuModule,
    MobilePageShellComponent,
    PageSkeletonComponent,
    PipelineBoardCardMobileComponent,
    RouterModule,
  ],
  templateUrl: './board.component.html',
  styleUrls: ['./board.component.scss'],
})
export class PipelineBoardMobileComponent implements OnInit {
  protected readonly board = inject(PipelineBoardFacade);

  protected readonly stageSteps = [1, 2, 3, 4, 5];
  protected readonly activeStage = signal<ProspectStage>('New');
  protected readonly movingLead = signal<ProspectLead | null>(null);
  private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('searchInput');
  private readonly stageRail = viewChild<ElementRef<HTMLElement>>('stageRail');

  protected readonly focusedCards = computed(
    () => this.board.columns().find((col) => col.stage === this.activeStage())?.cards ?? [],
  );
  protected readonly matchCount = computed(
    () => this.board.columns().reduce((sum, col) => sum + col.cards.length, 0),
  );
  protected readonly matchingStageCount = computed(
    () => this.board.columns().filter((col) => col.cards.length > 0).length,
  );
  protected readonly otherMatchStage = computed<ProspectStage | null>(
    () => this.board.columns().find((col) => col.stage !== this.activeStage() && col.cards.length > 0)?.stage ?? null,
  );
  protected readonly activeStep = computed(() => this.stageStep(this.activeStage()));
  protected readonly activeLabel = computed(() => STAGE_META[this.activeStage()].label);
  protected readonly activeStepLabel = computed(() => {
    const step = this.activeStep();
    return step > 0 ? `Stage ${step} of ${STAGE_ORDER.length}` : 'Closed deals';
  });
  protected readonly stageHint = computed(() => this.hintFor(this.activeStage()));

  private initialStagePicked = false;
  private readonly pickInitialStage = effect(() => {
    if (this.initialStagePicked || this.board.loading()) return;
    this.initialStagePicked = true;
    this.ensureActiveStageHasCards();
  });

  private readonly revealActiveStage = effect(() => {
    const stage = this.activeStage();
    const rail = this.stageRail()?.nativeElement;
    if (!rail) return;
    const tab = rail.querySelector<HTMLElement>(`[data-stage="${stage}"]`);
    if (!tab) return;
    const railRect = rail.getBoundingClientRect();
    const tabRect = tab.getBoundingClientRect();
    const delta = tabRect.left - railRect.left - (rail.clientWidth - tab.clientWidth) / 2;
    if (Math.abs(delta) < 2) return;
    rail.scrollTo({ left: Math.max(0, rail.scrollLeft + delta), behavior: 'smooth' });
  });

  ngOnInit(): void {
    this.board.ensureLoaded();
  }

  protected onSearch(value: string): void {
    this.board.search.set(value);
    if (!value.trim()) return;
    this.ensureActiveStageHasCards();
  }

  protected clearSearch(): void {
    this.board.search.set('');
  }

  protected focusSearch(): void {
    const input = this.searchInput()?.nativeElement;
    if (!input) return;
    input.scrollIntoView({ block: 'center', behavior: 'smooth' });
    input.focus({ preventScroll: true });
  }

  protected toggleStuckOnly(): void {
    this.board.toggleStuckOnly();
    if (this.board.stuckOnly()) this.ensureActiveStageHasCards();
  }

  protected selectStage(stage: ProspectStage): void {
    this.activeStage.set(stage);
  }

  protected openMoveSheet(lead: ProspectLead): void {
    this.movingLead.set(lead);
  }

  protected closeMoveSheet(): void {
    this.movingLead.set(null);
  }

  protected moveTo(lead: ProspectLead, stage: ProspectStage): void {
    this.movingLead.set(null);
    if (stage === this.currentStage(lead)) return;
    if (stage === 'Converted') {
      this.board.pendingConvert.set(lead);
      return;
    }
    this.board.advance(lead, stage);
  }

  protected currentStage(lead: ProspectLead): ProspectStage {
    return this.board.currentStage(lead);
  }

  protected stageStep(stage: ProspectStage): number {
    const index = STAGE_ORDER.indexOf(stage);
    return index < 0 ? 0 : index + 1;
  }

  protected stageDetail(stage: ProspectStage): string {
    return this.board.stageDetail(stage);
  }

  protected stageLabel(stage: ProspectStage): string {
    return this.board.stageLabel(stage);
  }

  private ensureActiveStageHasCards(): void {
    const columns = this.board.columns();
    if ((columns.find((col) => col.stage === this.activeStage())?.cards.length ?? 0) > 0) return;
    const first = columns.find((col) => col.cards.length > 0);
    if (first) this.activeStage.set(first.stage);
  }

  private hintFor(stage: ProspectStage): string {
    if (this.board.hasFilters()) {
      return 'Showing filtered deals in this stage. Tap another stage above to check it.';
    }
    switch (stage) {
      case 'New': return 'Fresh contacts that have not been reached yet. Move one forward when you make contact.';
      case 'Contacted': return 'You have made contact. Keep the conversation moving to Interested.';
      case 'Interested': return 'Warm deals that want more detail. Confirm the offer and move them forward.';
      case 'In Negotiation': return 'Close to a decision. Agree the next step, then convert them.';
      case 'Converted': return 'Enrolment issued. Share their signup link if they have not joined yet.';
      case 'Closed': return 'Deals marked lost. Reopen any that come back to life.';
      default: return 'Keep this deal moving through the funnel.';
    }
  }
}
