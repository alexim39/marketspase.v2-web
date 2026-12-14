import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { StoreQuestion, StoreReview } from '../../../../../core/store/store.models';
import { MyStoreFacade } from '../state/my-store.facade';

/** Partner feedback desk: product questions and review replies in one place. */
@Component({
  selector: 'async-store-feedback',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, MatButtonModule, MatIconModule],
  templateUrl: './store-feedback.component.html',
  styleUrls: ['./store-feedback.component.scss'],
})
export class StoreFeedbackComponent {
  private readonly facade = inject(MyStoreFacade);

  protected readonly questions = this.facade.questions;
  protected readonly reviews = this.facade.reviews;
  protected readonly pendingQuestionCount = this.facade.pendingQuestionCount;
  protected readonly replyBusyId = this.facade.replyBusyId;
  protected readonly questionBusyId = this.facade.questionBusyId;

  protected replyFor(review: StoreReview): string { return this.facade.replyFor(review); }
  protected setReplyDraft(review: StoreReview, value: unknown): void { this.facade.setReplyDraft(review.id, value); }
  protected saveReply(review: StoreReview): void { this.facade.saveReply(review); }

  protected questionDraftFor(question: StoreQuestion): string { return this.facade.questionDraftFor(question); }
  protected setQuestionDraft(question: StoreQuestion, value: unknown): void {
    this.facade.setQuestionDraft(question.id, value);
  }
  protected saveQuestionAnswer(question: StoreQuestion): void { this.facade.saveQuestionAnswer(question); }
  protected setQuestionStatus(question: StoreQuestion, status: 'pending' | 'hidden'): void {
    this.facade.setQuestionStatus(question, status);
  }

  protected imageUrl(image: string): string { return this.facade.imageUrl(image); }

  protected questionStatusLabel(question: StoreQuestion): string {
    if (question.status === 'hidden') return 'Hidden';
    if (question.status === 'answered') return 'Answered';
    return 'Waiting';
  }
}
