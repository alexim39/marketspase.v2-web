import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { UiFeedbackService } from '../../../../../core/ui/ui-feedback.service';
import type { Guide } from './guide-content';

/** Desktop guide reader with steps, actions, feedback and guide navigation. */
@Component({
  selector: 'async-guide-reader',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule, RouterModule],
  templateUrl: './guide-reader.component.html',
  styleUrls: ['./guide-reader.component.scss'],
})
export class GuideReaderComponent {
  private readonly ui = inject(UiFeedbackService);

  readonly guide = input.required<Guide>();
  readonly previous = input<Guide | null>(null);
  readonly next = input<Guide | null>(null);
  readonly related = input<Guide[]>([]);
  readonly openGuide = output<string>();

  private readonly feedbackState = signal<Record<string, 'yes' | 'no'>>({});

  protected readonly feedback = computed(() => this.feedbackState()[this.guide().id] ?? null);

  protected rate(value: 'yes' | 'no'): void {
    this.feedbackState.update((state) => ({ ...state, [this.guide().id]: value }));
    this.ui.success(value === 'yes'
      ? 'Thanks — glad this guide helped.'
      : 'Thanks — we will improve this guide.');
  }

  protected goPrevious(): void {
    const previous = this.previous();
    if (previous) this.openGuide.emit(previous.id);
  }

  protected goNext(): void {
    const next = this.next();
    if (next) this.openGuide.emit(next.id);
  }
}
