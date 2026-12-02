import { ChangeDetectionStrategy, Component, computed, Input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { LandingPageDraft } from './landing-page.base';

/** Live, non-interactive preview of the public personal lead page. */
@Component({
  selector: 'async-landing-page-preview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <div class="lp-preview" [class.is-compact]="compact">
      <div class="lp-browser">
        <span class="lp-dots" aria-hidden="true"><i></i><i></i><i></i></span>
        <span class="lp-address">{{ url || 'marketspase.com/lead/you' }}</span>
      </div>

      <div class="lp-page">
        <header class="lp-hero">
          <div class="lp-brand-row">
            <span class="lp-brand">MarketSpase</span>
            <span class="lp-badge">{{ draft?.heroBadge || 'MarketSpase Partner' }}</span>
          </div>
          <div class="lp-hero-main">
            <span class="lp-avatar" aria-hidden="true">
              @if (photo) {
                <img [src]="photo" alt="" />
              } @else {
                {{ initials() }}
              }
            </span>
            <h1>{{ draft?.headline || 'Build income with a mentor you trust' }}</h1>
            <p>{{ draft?.subHeadline || 'I help everyday people start a flexible online business with mentorship, training and products people reorder.' }}</p>
            <div class="lp-hero-actions">
              <span class="lp-primary">{{ draft?.whatsappCtaText || 'Chat with me on WhatsApp' }}</span>
              <span class="lp-secondary">Join my team</span>
            </div>
            <span class="lp-meta">{{ draft?.jobTitle || 'Entrepreneur & mentor' }}<span aria-hidden="true">·</span>{{ draft?.locationDisplay || 'Nigeria' }}</span>
          </div>
        </header>

        <section class="lp-story">
          <span class="lp-eyebrow">Meet your mentor</span>
          <h2>{{ name }}</h2>
          <p>{{ draft?.bio || draft?.aboutStory || 'Share where you started, what changed and how you help people now.' }}</p>
          @if (draft?.achievements) {
            <p class="lp-achievements"><mat-icon aria-hidden="true">workspace_premium</mat-icon>{{ draft?.achievements }}</p>
          }
        </section>

        <section class="lp-benefits">
          <span class="lp-eyebrow">The opportunity</span>
          <h2>What you get with me</h2>
          @if (points().length > 0) {
            <ul>
              @for (point of points(); track point) {
                <li><mat-icon aria-hidden="true">check_circle</mat-icon><span>{{ point }}</span></li>
              }
            </ul>
          } @else {
            <ul class="lp-placeholder-list">
              <li><mat-icon aria-hidden="true">check_circle</mat-icon><span>Personal mentorship on WhatsApp</span></li>
              <li><mat-icon aria-hidden="true">check_circle</mat-icon><span>Weekly online business showcase</span></li>
              <li><mat-icon aria-hidden="true">check_circle</mat-icon><span>Products people reorder</span></li>
            </ul>
          }
        </section>

        @if (draft?.testimonial) {
          <section class="lp-quote">
            <mat-icon aria-hidden="true">format_quote</mat-icon>
            <p>{{ draft?.testimonial }}</p>
            <span>{{ name }} · MarketSpase partner</span>
          </section>
        }

        <section class="lp-cta">
          <span class="lp-eyebrow">Ready when you are</span>
          <h2>Let’s build your next step together.</h2>
          <p>{{ draft?.inviteNote || 'Mention my name on the form so I can personally welcome you.' }}</p>
          <span class="lp-primary lp-primary--full">Start the conversation</span>
        </section>
      </div>
    </div>
  `,
  styles: [`
    :host { display: block; min-width: 0; }
    .lp-preview { overflow: hidden; border: 1px solid var(--ms-line); border-radius: 16px; background: var(--ms-surface); box-shadow: var(--ms-shadow-md); }
    .lp-browser { display: flex; min-height: 34px; align-items: center; gap: 8px; padding: 0 10px; border-bottom: 1px solid var(--ms-line); background: var(--ms-canvas); }
    .lp-dots { display: inline-flex; gap: 3px; flex: none; }
    .lp-dots i { width: 6px; height: 6px; border-radius: 50%; background: var(--ms-line-strong); }
    .lp-dots i:first-child { background: color-mix(in srgb, var(--ms-error) 60%, var(--ms-line)); }
    .lp-dots i:nth-child(2) { background: color-mix(in srgb, var(--ms-warning) 60%, var(--ms-line)); }
    .lp-dots i:nth-child(3) { background: color-mix(in srgb, var(--ms-success) 55%, var(--ms-line)); }
    .lp-address { min-width: 0; flex: 1; overflow: hidden; padding: 2px 8px; border-radius: 999px; background: var(--ms-surface); color: var(--ms-text-muted); font-size: 0.6rem; text-overflow: ellipsis; white-space: nowrap; }
    .lp-page { max-height: 740px; overflow-y: auto; background: #fff; color: #171628; scrollbar-width: thin; }
    .is-compact .lp-page { max-height: 52dvh; }
    .lp-hero { padding: 15px; background: radial-gradient(circle at 92% 2%, rgba(45, 212, 191, 0.25), transparent 34%), radial-gradient(circle at 0% 100%, rgba(129, 140, 248, 0.3), transparent 40%), linear-gradient(140deg, #0b0a1c, #211d49 70%, #2b2763); color: #fff; }
    .lp-brand-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 16px; }
    .lp-brand { color: rgba(255, 255, 255, 0.9); font-size: 0.66rem; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; }
    .lp-badge { max-width: 55%; overflow: hidden; padding: 3px 7px; border: 1px solid rgba(255, 255, 255, 0.18); border-radius: 999px; background: rgba(255, 255, 255, 0.1); color: #e0e7ff; font-size: 0.6rem; font-weight: 700; text-overflow: ellipsis; white-space: nowrap; }
    .lp-hero-main { display: flex; align-items: flex-start; flex-direction: column; gap: 6px; }
    .lp-avatar { display: inline-grid; width: 38px; height: 38px; place-items: center; overflow: hidden; border: 2px solid rgba(255, 255, 255, 0.38); border-radius: 50%; background: #fff; color: #2b2763; font-size: 0.74rem; font-weight: 800; }
    .lp-avatar img { width: 100%; height: 100%; object-fit: cover; }
.lp-hero h1 { max-width: 20ch; margin: 2px 0 0; color: #fff; font-family: var(--ms-font-display); font-size: clamp(1.85rem, 3.4vw, 2.55rem); font-weight: 800; letter-spacing: -0.04em; line-height: 1.06; }
    .lp-hero-main > p { display: -webkit-box; overflow: hidden; max-width: 38ch; margin: 0; color: rgba(255, 255, 255, 0.65); font-size: 0.74rem; line-height: 1.48; -webkit-box-orient: vertical; -webkit-line-clamp: 3; }
    .lp-hero-actions { display: flex; gap: 5px; flex-wrap: wrap; margin-top: 2px; }
    .lp-primary, .lp-secondary { display: inline-flex; min-height: 28px; align-items: center; justify-content: center; box-sizing: border-box; padding: 0 9px; border-radius: 7px; font-size: 0.62rem; font-weight: 800; }
    .lp-primary { background: #fff; color: #211d49; }
    .lp-secondary { border: 1px solid rgba(255, 255, 255, 0.3); color: rgba(255, 255, 255, 0.85); }
    .lp-primary--full { width: 100%; min-height: 36px; margin-top: 3px; }
    .lp-meta { display: inline-flex; align-items: center; gap: 4px; color: rgba(255, 255, 255, 0.52); font-size: 0.62rem; }
    .lp-story, .lp-cta { display: flex; flex-direction: column; gap: 5px; padding: 15px; }
    .lp-eyebrow { color: #6366f1; font-size: 0.6rem; font-weight: 800; letter-spacing: 0.1em; text-transform: uppercase; }
    .lp-story h2, .lp-benefits h2, .lp-cta h2 { margin: 0; color: #1a1834; font-family: var(--ms-font-display); font-size: 1.04rem; font-weight: 800; letter-spacing: -0.025em; }
    .lp-story p { margin: 0; color: #68647d; font-size: 0.72rem; line-height: 1.5; }
    .lp-achievements { display: flex; align-items: flex-start; gap: 4px; padding: 7px 8px; border-radius: 7px; background: #eef2ff; color: #4338ca !important; font-weight: 650; }
    .lp-achievements mat-icon { width: 12px; height: 12px; flex: none; margin-top: 1px; font-size: 12px; }
    .lp-benefits { display: flex; flex-direction: column; gap: 7px; padding: 15px; background: #f6f6fb; }
    .lp-benefits ul { display: flex; flex-direction: column; gap: 6px; margin: 0; padding: 0; list-style: none; }
    .lp-benefits li { display: flex; align-items: flex-start; gap: 5px; color: #514d68; font-size: 0.72rem; line-height: 1.4; }
    .lp-benefits li mat-icon { width: 13px; height: 13px; flex: none; margin-top: 1px; color: #10b981; font-size: 13px; }
    .lp-quote { display: flex; flex-direction: column; gap: 4px; margin: 13px 15px; padding: 10px 11px; border-left: 3px solid #6366f1; border-radius: 0 9px 9px 0; background: #eef2ff; }
    .lp-quote mat-icon { width: 16px; height: 16px; color: #6366f1; font-size: 16px; }
    .lp-quote p { margin: 0; color: #38345a; font-size: 0.72rem; font-style: italic; line-height: 1.45; }
    .lp-quote span { color: #6b6685; font-size: 0.6rem; font-weight: 700; }
    .lp-cta { border-top: 1px solid #ecebf3; }
    .lp-cta p { margin: 0; color: #68647d; font-size: 0.72rem; line-height: 1.45; }
    @media (prefers-reduced-motion: reduce) { .lp-page { scroll-behavior: auto; } }
  `],
})
export class LandingPagePreviewComponent {
  @Input() draft: LandingPageDraft | null = null;
  @Input() name = 'Your name';
  @Input() photo: string | null = null;
  @Input() url: string | null = null;
  @Input() compact = false;

  protected readonly initials = computed(() => {
    const parts = this.name.split(/\s+/).filter(Boolean);
    return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || 'MS';
  });

  protected readonly points = computed(() => {
    return String(this.draft?.opportunityPointsText ?? '')
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, 8);
  });
}
