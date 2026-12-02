import { ChangeDetectionStrategy, Component, OnInit, effect, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { scrollToSection } from '../../_common/utils/scroll-to-section';
import { LeadCaptureFormComponent } from './lead-capture-form.component';
import { LeadPageFacade } from './lead-page.facade';

/**
 * Desktop presentation of the public personal lead page. It is laid out as a
 * compact workspace: partner introduction, proof and expectations on the left,
 * a sticky conversation card on the right.
 */
@Component({
  selector: 'async-personal-lead-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, RouterModule, LeadCaptureFormComponent],
  providers: [LeadPageFacade],
  templateUrl: './personal-lead-page.component.html',
  styleUrls: ['./personal-lead-page.component.scss'],
})
export class PersonalLeadPageComponent implements OnInit {
  protected readonly facade = inject(LeadPageFacade);
  protected readonly shareNotice = signal('');
  private readonly hashHandled = signal(false);

  constructor() {
    effect(() => {
      if (this.facade.hashWantsForm() && !this.hashHandled()) {
        this.hashHandled.set(true);
        setTimeout(() => scrollToSection(null, 'lead-form', 'instant'), 0);
      }
    });
  }

  ngOnInit(): void {
    this.facade.load();
  }

  protected startConversation(event: Event): void {
    scrollToSection(event, 'lead-form');
  }

  protected async sharePage(): Promise<void> {
    const result = await this.facade.share();
    this.shareNotice.set(
      result === 'shared' ? 'Shared' : result === 'copied' ? 'Link copied' : 'Could not share',
    );
    setTimeout(() => this.shareNotice.set(''), 2400);
  }
}
