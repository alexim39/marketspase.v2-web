import { A11yModule } from '@angular/cdk/a11y';
import { DOCUMENT } from '@angular/common';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  HostListener,
  OnDestroy,
  OnInit,
  effect,
  inject,
  signal,
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { LeadCaptureFormComponent } from '../lead-capture-form.component';
import { LeadPageFacade } from '../lead-page.facade';

/**
 * Native-style mobile lead page. The page itself stays lightweight and
 * scrollable; the form opens in a focused bottom sheet so the first screen is
 * an introduction, not a wall of fields.
 */
@Component({
  selector: 'async-personal-lead-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [A11yModule, MatIconModule, RouterModule, LeadCaptureFormComponent],
  providers: [LeadPageFacade],
  templateUrl: './personal-lead-page.component.html',
  styleUrls: ['./personal-lead-page.component.scss'],
})
export class PersonalLeadPageMobileComponent implements OnInit, AfterViewInit, OnDestroy {
  protected readonly facade = inject(LeadPageFacade);
  protected readonly sheetOpen = signal(false);
  protected readonly shareNotice = signal('');
  protected readonly showCta = signal(true);
  private readonly document = inject(DOCUMENT);
  private readonly hashHandled = signal(false);
  private previousOverflow = '';
  private footerObserver?: IntersectionObserver;

  constructor() {
    effect(() => {
      if (this.facade.hashWantsForm() && !this.hashHandled()) {
        this.hashHandled.set(true);
        queueMicrotask(() => this.openLeadSheet());
      }
    });
  }

  ngOnInit(): void {
    this.facade.load();
  }

  ngAfterViewInit(): void {
    if (typeof IntersectionObserver === 'undefined') return;
    const footer = this.document.getElementById('footer');
    if (!footer) return;
    this.footerObserver = new IntersectionObserver(
      ([entry]) => this.showCta.set(!entry.isIntersecting),
      { rootMargin: '0px 0px -48px 0px', threshold: 0 },
    );
    this.footerObserver.observe(footer);
  }

  protected openLeadSheet(): void {
    if (this.sheetOpen()) return;
    this.previousOverflow = this.document.body.style.overflow;
    this.document.body.style.overflow = 'hidden';
    this.sheetOpen.set(true);
  }

  protected closeLeadSheet(): void {
    if (!this.sheetOpen()) return;
    this.sheetOpen.set(false);
    this.document.body.style.overflow = this.previousOverflow;
  }

  protected async sharePage(): Promise<void> {
    const result = await this.facade.share();
    this.shareNotice.set(
      result === 'shared' ? 'Shared' : result === 'copied' ? 'Link copied' : 'Could not share',
    );
    setTimeout(() => this.shareNotice.set(''), 2400);
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    this.closeLeadSheet();
  }

  ngOnDestroy(): void {
    this.footerObserver?.disconnect();
    if (this.sheetOpen()) {
      this.document.body.style.overflow = this.previousOverflow;
    }
  }
}
