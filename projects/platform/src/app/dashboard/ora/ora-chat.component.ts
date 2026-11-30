import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, OnInit, effect, inject,
  input, output, signal, viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { OraService } from '../../core/ora/ora.service';
import { OraAction, OraContext, OraConversationSummary, OraMessage, OraUsage, actionPlanItems } from '../../core/ora/ora.models';
import { ApiError } from '../../core/http/api-error';

/** Minimal safe markdown: escape first, then bold/code/bullets/breaks. */
const renderMarkdown = (raw: string): string => {
  const escaped = String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  const inline = escaped
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  const lines = inline.split('\n');
  let html = '';
  let inList = false;
  for (const line of lines) {
    const bullet = line.match(/^\s*[-*]\s+(.*)$/);
    if (bullet) {
      if (!inList) { html += '<ul>'; inList = true; }
      html += `<li>${bullet[1]}</li>`;
    } else {
      if (inList) { html += '</ul>'; inList = false; }
      if (line.trim()) html += `<p>${line}</p>`;
    }
  }
  if (inList) html += '</ul>';
  return html || '<p></p>';
};

interface ChatMsg extends OraMessage {
  actions?: OraAction[];
}

/**
 * @title Ora chat — reusable conversation surface.
 *
 * Owns the whole chat experience (context boot, messages, starters,
 * action cards, history with search + pin, composer). The floating
 * widget and the full Ora page both embed this — one implementation.
 * OnPush + signals, fully typed.
 */
@Component({
  selector: 'async-ora-chat',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, MatIconModule, PageSkeletonComponent, RouterModule],
  template: `    <div class="ora-chat">
      <header class="oc-head">
        <span class="oc-avatar" aria-hidden="true">
          <mat-icon>auto_awesome</mat-icon>
        </span>
        <span class="oc-identity">
          <strong>Ora</strong>
          <small>{{ context()?.levelLabel ? 'AI business partner · ' + context()?.levelLabel : 'AI business partner' }}</small>
        </span>
        <span class="oc-live"><i aria-hidden="true"></i>Ready</span>
        <span class="spacer"></span>
        <div class="oc-head-actions">
          <button type="button" class="oc-icon-btn" (click)="toggleHistory()" [attr.aria-label]="view() === 'history' ? 'Back to chat' : 'Conversation history'" [title]="view() === 'history' ? 'Back to chat' : 'Conversation history'">
            <mat-icon>{{ view() === 'history' ? 'chat_bubble_outline' : 'history' }}</mat-icon>
          </button>
          <button type="button" class="oc-icon-btn" (click)="newChat()" aria-label="New conversation" title="New conversation">
            <mat-icon>add_comment</mat-icon>
          </button>
          @if (showWorkspaceButton()) {
            <button type="button" class="oc-icon-btn" (click)="workspace.emit()" aria-label="Open Ora workspace" title="Plan, approvals and insights">
              <mat-icon>dashboard_customize</mat-icon>
            </button>
          }
          @if (showFullPageLink()) {
            <a class="oc-icon-btn" routerLink="/dashboard/ora" aria-label="Open full Ora page" title="Open full Ora page">
              <mat-icon>open_in_full</mat-icon>
            </a>
          }
          @if (showClose()) {
            <button type="button" class="oc-icon-btn" (click)="closed.emit()" aria-label="Close Ora">
              <mat-icon>close</mat-icon>
            </button>
          }
        </div>
      </header>

      @if (booting()) {
        <async-page-skeleton layout="inbox" [rows]="5" label="Ora" [showHeader]="false" />
      }

      @if (view() === 'history') {
        <div class="oc-history-head">
          <div><span class="eyebrow">Conversations</span><h2>Your chats with Ora</h2></div>
          <button type="button" class="oc-new-btn" (click)="newChat()"><mat-icon aria-hidden="true">add</mat-icon>New</button>
        </div>
        <form class="oc-search" (ngSubmit)="search()">
          <mat-icon aria-hidden="true">search</mat-icon>
          <input
            name="ora-search"
            [(ngModel)]="searchDraft"
            placeholder="Search conversations…"
            aria-label="Search conversations"
            maxlength="80"
            autocomplete="off"
          />
          @if (searchDraft().trim()) {
            <button type="button" class="oc-icon-btn" (click)="clearSearch()" aria-label="Clear search">
              <mat-icon>close</mat-icon>
            </button>
          }
          <button type="submit" class="oc-icon-btn" aria-label="Search">
            <mat-icon>search</mat-icon>
          </button>
        </form>
        <div class="oc-history">
          @if (history().length > 0) {
            <ul>
              @for (c of history(); track c.id) {
                <li>
                  <button type="button" class="oc-history-row" (click)="openConversation(c.id)">
                    <span class="oc-history-avatar" aria-hidden="true"><mat-icon>{{ c.pinned ? 'bookmark' : 'chat_bubble_outline' }}</mat-icon></span>
                    <span class="oc-history-copy">
                      <strong>{{ c.title }}</strong>
                      <small>{{ c.pinned ? 'Pinned conversation' : 'Conversation' }}</small>
                    </span>
                    <mat-icon class="oc-chevron" aria-hidden="true">chevron_right</mat-icon>
                  </button>
                  <button type="button" class="oc-icon-btn" (click)="togglePin(c)" [attr.aria-label]="c.pinned ? 'Unpin conversation' : 'Pin conversation'" [title]="c.pinned ? 'Unpin' : 'Pin'">
                    <mat-icon>{{ c.pinned ? 'bookmark' : 'bookmark_border' }}</mat-icon>
                  </button>
                  <button type="button" class="oc-icon-btn oc-icon-btn--danger" (click)="removeConversation(c.id)" aria-label="Delete conversation">
                    <mat-icon>delete_outline</mat-icon>
                  </button>
                </li>
              }
            </ul>
          } @else {
            <div class="oc-history-empty">
              <mat-icon aria-hidden="true">history</mat-icon>
              <strong>{{ searchDraft().trim() ? 'No conversations match' : 'No past conversations yet' }}</strong>
              <p>{{ searchDraft().trim() ? 'Try a different phrase or clear the search.' : 'Start a chat and it will be saved here automatically.' }}</p>
            </div>
          }
        </div>
      } @else {
        <div class="oc-messages" #scroll>
          @if (context(); as ctx) {
            @if (messages().length === 0) {
              <section class="oc-intro">
                <span class="oc-intro-avatar" aria-hidden="true"><mat-icon>auto_awesome</mat-icon></span>
                <div>
                  <span class="eyebrow">Your AI business partner</span>
                  <h2>Let’s move the business forward, {{ ctx.displayName }}.</h2>
                  <div class="oc-greeting" [innerHTML]="render(ctx.greeting)"></div>
                </div>
              </section>
              <div class="oc-starters" aria-label="Suggested prompts">
                @for (starter of ctx.starters; track starter) {
                  <button type="button" class="oc-starter" (click)="ask(starter)">
                    <span>{{ starter }}</span>
                    <mat-icon aria-hidden="true">arrow_forward</mat-icon>
                  </button>
                }
              </div>
            }
          }
          @for (m of messages(); track $index) {
            <div class="oc-message" [class.is-user]="m.role === 'user'" [class.is-assistant]="m.role === 'assistant'">
              @if (m.role === 'assistant') {
                <span class="oc-mini-avatar" aria-hidden="true"><mat-icon>auto_awesome</mat-icon></span>
              }
              <div class="oc-bubble" [class.is-user]="m.role === 'user'">
                <div class="oc-markdown" [innerHTML]="render(m.content)"></div>
                @if (m.actions?.length) {
                  <div class="oc-actions">
                    @for (a of m.actions; track a.id ?? a.link ?? a.label) {
                      @if (a.requiresApproval) {
                        <div class="oc-action" [class.done]="a.status === 'executed'" [class.failed]="a.status === 'failed'">
                          <div class="oc-action-copy">
                            <span class="eyebrow">Needs your approval</span>
                            <strong>{{ a.label }}</strong>
                            @if (a.payload?.subject) {
                              <small class="oc-draft-subject">{{ a.payload?.subject }}</small>
                            }
                            @if (a.type === 'send_followup' && a.payload?.channel) {
                              <small class="oc-channel">Send via {{ a.payload?.channel === 'sms' ? 'SMS' : 'email' }} after approval</small>
                            }
                            @if (a.payload?.body) {
                              <small class="oc-draft">{{ a.payload?.body }}</small>
                            }
                            @if (a.type === 'save_daily_plan' && planItems(a).length) {
                              <small class="oc-draft oc-plan-preview">
                                @for (item of planItems(a); track item.title) {
                                  <span class="oc-plan-item"><strong>{{ item.title }}</strong>@if (item.detail) { — {{ item.detail }} }</span>
                                }
                              </small>
                            }
                            <small class="oc-action-note">{{ actionNote(a) }}</small>
                          </div>
                          <div class="oc-action-buttons">
                            @if (!a.status || a.status === 'proposed') {
                              <button type="button" class="oc-primary-btn" (click)="approveAction(a)" [disabled]="actingId() === a.id">
                                {{ actingId() === a.id ? 'Working…' : 'Approve' }}
                              </button>
                              <button type="button" class="oc-secondary-btn" (click)="skipAction(a)" [disabled]="actingId() === a.id">Skip</button>
                            }
                            @if (a.link) {
                              <a class="oc-ghost-btn" [routerLink]="a.link">Open</a>
                            }
                          </div>
                        </div>
                      } @else if (a.link) {
                        <a class="oc-action-link" [routerLink]="a.link">
                          {{ a.label }}
                          <mat-icon aria-hidden="true">arrow_forward</mat-icon>
                        </a>
                      }
                    }
                  </div>
                }
              </div>
            </div>
          }
          @if (sending()) {
            <div class="oc-message is-assistant">
              <span class="oc-mini-avatar" aria-hidden="true"><mat-icon>auto_awesome</mat-icon></span>
              <div class="oc-bubble oc-thinking" aria-live="polite">
                <span></span><span></span><span></span>
              </div>
            </div>
          }
          @if (error(); as err) {
            <div class="oc-error" role="alert">
              <mat-icon aria-hidden="true">error_outline</mat-icon>
              <span>{{ err }}</span>
              @if (canRetry()) {
                <button type="button" (click)="retry()">Retry</button>
              }
            </div>
          }
        </div>

        @if (usage(); as u) {
          <div class="oc-usage" [class.is-limit]="u.remaining === 0">
            <div class="oc-usage-copy">
              <span><strong>{{ u.used }}</strong> of {{ u.limit }} messages today</span>
              <span>{{ u.remaining === 0 ? resetLabel(u) : u.remaining + ' left' }}</span>
            </div>
            <div class="oc-usage-bar" role="progressbar" [attr.aria-valuenow]="u.used" aria-valuemin="0" [attr.aria-valuemax]="u.limit" aria-label="Ora 24-hour usage">
              <span [style.width.%]="usagePercent(u)"></span>
            </div>
          </div>
        }

        <form class="oc-composer" (ngSubmit)="send()">
          <textarea
            name="ora-input"
            [(ngModel)]="draft"
            [placeholder]="usage()?.remaining === 0 ? '24-hour limit reached — try again when the window resets' : 'Ask Ora about your business…'"
            aria-label="Message Ora"
            rows="1"
            maxlength="2000"
            autocomplete="off"
            [disabled]="usage()?.remaining === 0"
            (keydown.enter)="onComposerEnter($event)"
          ></textarea>
          <button type="submit" class="oc-send" [disabled]="!draft().trim() || sending() || usage()?.remaining === 0" aria-label="Send message">
            <mat-icon [class.is-spinning]="sending()" aria-hidden="true">{{ sending() ? 'more_horiz' : 'arrow_upward' }}</mat-icon>
          </button>
        </form>
        <p class="oc-composer-hint">Enter to send · Shift + Enter for a new line · You approve every action.</p>
      }
    </div>
`,
  styles: [`    .ora-chat { display: flex; flex-direction: column; height: 100%; min-height: 0; background: var(--ms-surface); container-type: inline-size; }
    .oc-head { display: flex; min-height: 58px; flex: none; align-items: center; gap: 8px; padding: 7px 9px; background: radial-gradient(circle at 92% 0%, rgba(45, 212, 191, 0.22), transparent 38%), linear-gradient(135deg, #0b0a1c, #211d49 70%, #2b2763); color: #fff; }
    .oc-avatar { display: inline-grid; width: 38px; height: 38px; flex: none; place-items: center; border: 1px solid rgba(255, 255, 255, 0.22); border-radius: 12px; background: linear-gradient(135deg, #34d399, #818cf8); color: #0b0a1c; box-shadow: 0 6px 16px rgba(0, 0, 0, 0.24); }
    .oc-avatar mat-icon { width: 21px; height: 21px; font-size: 21px; }
    .oc-identity { display: flex; min-width: 0; flex-direction: column; gap: 0; }
    .oc-identity strong { color: #fff; font-family: var(--ms-font-display); font-size: 0.78rem; font-weight: 800; letter-spacing: -0.01em; }
    .oc-identity small { overflow: hidden; color: rgba(255, 255, 255, 0.58); font-size: 0.5rem; text-overflow: ellipsis; white-space: nowrap; }
    .oc-live { display: inline-flex; align-items: center; gap: 4px; margin-left: 2px; padding: 2px 6px; border: 1px solid rgba(255, 255, 255, 0.16); border-radius: 999px; background: rgba(255, 255, 255, 0.08); color: rgba(255, 255, 255, 0.72); font-size: 0.46rem; font-weight: 750; white-space: nowrap; }
    .oc-live i { width: 5px; height: 5px; border-radius: 50%; background: #34d399; }
    .spacer { flex: 1; }
    .oc-head-actions { display: flex; align-items: center; gap: 1px; }
    .oc-icon-btn { display: inline-grid; width: 34px; height: 34px; place-items: center; padding: 0; border: 0; border-radius: 9px; background: transparent; color: rgba(255, 255, 255, 0.72); text-decoration: none; cursor: pointer; }
    .oc-icon-btn:hover { background: rgba(255, 255, 255, 0.1); color: #fff; }
    .oc-icon-btn mat-icon { width: 18px; height: 18px; font-size: 18px; }
    .oc-icon-btn--danger:hover { background: rgba(248, 113, 113, 0.16); color: #fecaca; }

    .oc-history-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; padding: 11px 12px 6px; border-bottom: 1px solid var(--ms-line); }
    .eyebrow { display: inline-block; color: var(--ms-primary-strong); font-size: 0.48rem; font-weight: 800; letter-spacing: 0.09em; text-transform: uppercase; }
    .oc-history-head h2 { margin: 1px 0 0; color: var(--ms-text); font-family: var(--ms-font-display); font-size: 0.9rem; font-weight: 800; letter-spacing: -0.02em; }
    .oc-new-btn { display: inline-flex; min-height: 30px; align-items: center; gap: 2px; padding: 0 8px; border: 1px solid var(--ms-line); border-radius: 8px; background: var(--ms-surface); color: var(--ms-text); font: inherit; font-size: 0.52rem; font-weight: 750; cursor: pointer; }
    .oc-new-btn mat-icon { width: 13px; height: 13px; font-size: 13px; }
    .oc-search { display: flex; align-items: center; gap: 3px; padding: 7px 10px; border-bottom: 1px solid var(--ms-line); color: var(--ms-text-muted); }
    .oc-search > mat-icon { width: 15px; height: 15px; flex: none; font-size: 15px; }
    .oc-search input { min-height: 36px; flex: 1; min-width: 0; padding: 0 9px; border: 1px solid var(--ms-line); border-radius: 9px; background: var(--ms-canvas); color: var(--ms-text); font: inherit; font-size: 0.62rem; outline: none; }
    .oc-search input:focus { border-color: var(--ms-primary); }
    .oc-search .oc-icon-btn { color: var(--ms-text-muted); }
    .oc-search .oc-icon-btn:hover { background: var(--ms-canvas); color: var(--ms-primary-strong); }
    .oc-history { flex: 1; overflow-y: auto; padding: 6px; min-height: 0; }
    .oc-history ul { display: flex; flex-direction: column; gap: 2px; margin: 0; padding: 0; list-style: none; }
    .oc-history li { display: flex; align-items: center; gap: 1px; border-radius: 9px; }
    .oc-history li:hover { background: var(--ms-canvas); }
    .oc-history-row { display: flex; min-width: 0; flex: 1; align-items: center; gap: 7px; padding: 6px; border: 0; border-radius: 9px; background: transparent; color: var(--ms-text); font: inherit; text-align: left; cursor: pointer; }
    .oc-history-avatar { display: inline-grid; width: 29px; height: 29px; flex: none; place-items: center; border-radius: 8px; background: var(--ms-primary-soft); color: var(--ms-primary-strong); }
    .oc-history-avatar mat-icon { width: 15px; height: 15px; font-size: 15px; }
    .oc-history-copy { display: flex; min-width: 0; flex: 1; flex-direction: column; }
    .oc-history-copy strong { overflow: hidden; color: var(--ms-text); font-size: 0.62rem; font-weight: 700; text-overflow: ellipsis; white-space: nowrap; }
    .oc-history-copy small { color: var(--ms-text-muted); font-size: 0.49rem; }
    .oc-chevron { width: 14px; height: 14px; color: var(--ms-text-muted); font-size: 14px; }
    .oc-history .oc-icon-btn { width: 29px; height: 29px; flex: none; color: var(--ms-text-muted); }
    .oc-history .oc-icon-btn mat-icon { width: 15px; height: 15px; font-size: 15px; }
    .oc-history-empty { display: flex; align-items: center; flex-direction: column; gap: 4px; padding: 28px 14px; text-align: center; }
    .oc-history-empty > mat-icon { width: 30px; height: 30px; color: var(--ms-text-muted); font-size: 30px; opacity: 0.6; }
    .oc-history-empty strong { color: var(--ms-text); font-size: 0.68rem; }
    .oc-history-empty p { max-width: 24em; margin: 0; color: var(--ms-text-muted); font-size: 0.56rem; line-height: 1.45; }

    .oc-messages { display: flex; min-height: 0; flex: 1; flex-direction: column; gap: 7px; overflow-y: auto; padding: 12px; background: radial-gradient(circle at 100% 0%, color-mix(in srgb, var(--ms-primary-soft) 26%, transparent), transparent 40%), var(--ms-canvas); scroll-behavior: smooth; }
    .oc-intro { display: flex; align-items: flex-start; gap: 9px; padding: 12px; border: 1px solid color-mix(in srgb, var(--ms-primary) 20%, var(--ms-line)); border-radius: 15px; background: linear-gradient(135deg, color-mix(in srgb, var(--ms-primary-soft) 52%, var(--ms-surface)), var(--ms-surface)); }
    .oc-intro-avatar { display: inline-grid; width: 38px; height: 38px; flex: none; place-items: center; border-radius: 12px; background: linear-gradient(135deg, #34d399, #818cf8); color: #0b0a1c; }
    .oc-intro-avatar mat-icon { width: 21px; height: 21px; font-size: 21px; }
    .oc-intro h2 { max-width: 32ch; margin: 2px 0 4px; color: var(--ms-text); font-family: var(--ms-font-display); font-size: 0.94rem; font-weight: 800; letter-spacing: -0.025em; line-height: 1.2; }
    .oc-greeting { color: var(--ms-text-muted); font-size: 0.61rem; line-height: 1.5; }
    .oc-greeting p { margin: 0 0 4px; }
    .oc-greeting p:last-child { margin-bottom: 0; }
    .oc-starters { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px; }
    .oc-starter { display: flex; min-height: 42px; align-items: center; justify-content: space-between; gap: 5px; padding: 7px 9px; border: 1px solid var(--ms-line); border-radius: 10px; background: var(--ms-surface); color: var(--ms-text); font: inherit; font-size: 0.55rem; font-weight: 650; text-align: left; cursor: pointer; }
    .oc-starter:hover { border-color: var(--ms-primary); background: var(--ms-primary-soft); color: var(--ms-primary-strong); }
    .oc-starter span { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
    .oc-starter mat-icon { width: 13px; height: 13px; flex: none; color: var(--ms-primary-strong); font-size: 13px; }

    .oc-message { display: flex; align-items: flex-start; gap: 6px; }
    .oc-message.is-user { justify-content: flex-end; }
    .oc-mini-avatar { display: inline-grid; width: 25px; height: 25px; flex: none; place-items: center; margin-top: 2px; border-radius: 8px; background: linear-gradient(135deg, #34d399, #818cf8); color: #0b0a1c; }
    .oc-mini-avatar mat-icon { width: 14px; height: 14px; font-size: 14px; }
    .oc-bubble { max-width: 82%; padding: 8px 10px; border: 1px solid var(--ms-line); border-radius: 14px 14px 14px 4px; background: var(--ms-surface); box-shadow: var(--ms-shadow-sm); }
    .oc-bubble.is-user { border: 0; border-radius: 14px 14px 4px 14px; background: linear-gradient(135deg, var(--ms-primary-strong), var(--ms-primary)); color: #fff; }
    .oc-markdown { color: var(--ms-text); font-size: 0.68rem; line-height: 1.5; }
    .oc-bubble.is-user .oc-markdown { color: #fff; }
    .oc-markdown p { margin: 0 0 4px; }
    .oc-markdown p:last-child { margin-bottom: 0; }
    .oc-markdown ul { margin: 0 0 4px; padding-left: 1.1em; }
    .oc-markdown code { padding: 0 3px; border-radius: 4px; background: var(--ms-primary-soft); color: var(--ms-primary-strong); font-size: 0.92em; }
    .oc-bubble.is-user .oc-markdown code { background: rgba(255, 255, 255, 0.16); color: #fff; }
    .oc-thinking { display: inline-flex; min-height: 32px; align-items: center; gap: 3px; padding: 9px 12px; }
    .oc-thinking span { width: 5px; height: 5px; border-radius: 50%; background: var(--ms-text-muted); animation: oc-bounce 1.2s infinite; }
    .oc-thinking span:nth-child(2) { animation-delay: 0.15s; }
    .oc-thinking span:nth-child(3) { animation-delay: 0.3s; }
    @keyframes oc-bounce { 0%, 60%, 100% { transform: none; opacity: 0.4; } 30% { transform: translateY(-3px); opacity: 1; } }

    .oc-actions { display: flex; flex-direction: column; gap: 4px; margin-top: 6px; }
    .oc-action { display: flex; flex-direction: column; gap: 6px; padding: 8px; border: 1px solid color-mix(in srgb, var(--ms-primary) 30%, var(--ms-line)); border-radius: 10px; background: var(--ms-primary-soft); }
    .oc-action.done { border-color: var(--ms-success); }
    .oc-action.failed { border-color: var(--ms-error); background: var(--ms-error-soft); }
    .oc-action-copy { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
    .oc-action-copy strong { color: var(--ms-text); font-size: 0.63rem; font-weight: 750; }
    .oc-action-copy small { color: var(--ms-text-muted); font-size: 0.51rem; line-height: 1.35; }
    .oc-action-copy .oc-draft-subject { color: var(--ms-text); font-weight: 700; }
    .oc-channel { display: inline-block; width: fit-content; padding: 1px 5px; border-radius: 999px; background: var(--ms-surface); color: var(--ms-primary-strong) !important; font-size: 0.44rem !important; font-weight: 800; letter-spacing: 0.03em; text-transform: uppercase; }
    .oc-draft { max-height: 6.5em; overflow-y: auto; padding: 4px 6px; border-left: 2px solid var(--ms-primary); border-radius: 0 4px 4px 0; background: var(--ms-surface); color: var(--ms-text) !important; white-space: pre-wrap; }
    .oc-plan-preview { display: flex; flex-direction: column; gap: 2px; }
    .oc-plan-item { display: block; }
    .oc-action-note { color: var(--ms-text-muted); }
    .oc-action-buttons { display: flex; gap: 4px; flex-wrap: wrap; }
    .oc-primary-btn, .oc-secondary-btn, .oc-ghost-btn { display: inline-flex; min-height: 32px; align-items: center; justify-content: center; padding: 0 9px; border-radius: 8px; font: inherit; font-size: 0.54rem; font-weight: 750; text-decoration: none; cursor: pointer; }
    .oc-primary-btn { border: 1px solid var(--ms-primary); background: var(--ms-primary); color: var(--ms-ink-text); }
    .oc-secondary-btn { border: 1px solid var(--ms-line); background: var(--ms-surface); color: var(--ms-text); }
    .oc-ghost-btn { border: 0; background: transparent; color: var(--ms-primary-strong); }
    .oc-action-link { display: inline-flex; min-height: 32px; align-items: center; align-self: flex-start; gap: 2px; padding: 0 8px; border: 1px solid var(--ms-line); border-radius: 8px; background: var(--ms-surface); color: var(--ms-primary-strong); font-size: 0.53rem; font-weight: 750; text-decoration: none; }
    .oc-action-link mat-icon { width: 12px; height: 12px; font-size: 12px; }

    .oc-error { display: flex; align-items: center; gap: 5px; padding: 8px 9px; border: 1px solid color-mix(in srgb, var(--ms-error) 26%, var(--ms-line)); border-radius: 9px; background: var(--ms-error-soft); color: var(--ms-error); font-size: 0.57rem; }
    .oc-error span { flex: 1; }
    .oc-error mat-icon { width: 14px; height: 14px; flex: none; font-size: 14px; }
    .oc-error button { padding: 2px 6px; border: 1px solid var(--ms-error); border-radius: 6px; background: transparent; color: inherit; font: inherit; font-size: 0.5rem; font-weight: 800; cursor: pointer; }

    .oc-usage { flex: none; padding: 5px 10px 0; border-top: 1px solid var(--ms-line); background: var(--ms-surface); }
    .oc-usage-copy { display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 3px; color: var(--ms-text-muted); font-size: 0.48rem; }
    .oc-usage-copy strong { color: var(--ms-text); font-weight: 800; }
    .oc-usage-bar { height: 3px; overflow: hidden; border-radius: 999px; background: var(--ms-line); }
    .oc-usage-bar span { display: block; height: 100%; border-radius: inherit; background: linear-gradient(90deg, var(--ms-primary-strong), var(--ms-primary)); transition: width 180ms ease; }
    .oc-usage.is-limit .oc-usage-copy { color: var(--ms-error); }
    .oc-usage.is-limit .oc-usage-bar span { background: var(--ms-error); }
    .oc-composer { display: flex; flex: none; align-items: flex-end; gap: 5px; padding: 8px 10px 4px; background: var(--ms-surface); }
    .oc-composer textarea { min-height: 42px; max-height: 110px; flex: 1; min-width: 0; padding: 10px 12px; border: 1px solid var(--ms-line); border-radius: 20px; background: var(--ms-canvas); color: var(--ms-text); font: inherit; font-size: 0.7rem; line-height: 1.35; outline: none; resize: none; }
    .oc-composer textarea:focus { border-color: var(--ms-primary); box-shadow: 0 0 0 3px var(--ms-primary-soft); }
    .oc-send { display: inline-grid; width: 42px; height: 42px; flex: none; place-items: center; padding: 0; border: 0; border-radius: 50%; background: var(--ms-primary); color: var(--ms-ink-text); cursor: pointer; }
    .oc-send:hover { background: var(--ms-primary-strong); }
    .oc-send:disabled { opacity: 0.42; cursor: default; }
    .oc-send mat-icon { width: 19px; height: 19px; font-size: 19px; }
    .oc-send .is-spinning { animation: oc-spin 0.9s linear infinite; }
    @keyframes oc-spin { to { transform: rotate(360deg); } }
    .oc-composer-hint { flex: none; margin: 0; padding: 0 12px 7px; color: var(--ms-text-muted); font-size: 0.44rem; text-align: center; }

    @container (max-width: 560px) {
      .oc-live { display: none; }
      .oc-head { min-height: 54px; padding: 6px 7px; }
      .oc-avatar { width: 34px; height: 34px; border-radius: 10px; }
      .oc-head-actions { gap: 0; }
      .oc-icon-btn { width: 32px; height: 32px; }
      .oc-messages { padding: 10px 9px; }
      .oc-intro { padding: 10px; }
      .oc-intro h2 { font-size: 0.86rem; }
      .oc-starters { grid-template-columns: minmax(0, 1fr); }
      .oc-starter { min-height: 38px; }
      .oc-bubble { max-width: 88%; }
      .oc-composer textarea { font-size: 0.78rem; }
      .oc-composer-hint { display: none; }
    }
    @media (prefers-reduced-motion: reduce) {
      .oc-thinking span, .oc-send .is-spinning { animation: none; }
      .oc-usage-bar span { transition: none; }
      .oc-messages { scroll-behavior: auto; }
    }
`],
})
export class OraChatComponent implements OnInit {
  private readonly ora = inject(OraService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly scrollBox = viewChild<ElementRef<HTMLElement>>('scroll');

  readonly showClose = input(false);
  readonly showFullPageLink = input(true);
  readonly showWorkspaceButton = input(false);
  readonly closed = output<void>();
  readonly workspace = output<void>();
  readonly actionChanged = output<void>();

  protected readonly view = signal<'chat' | 'history'>('chat');
  protected readonly booting = signal(false);
  protected readonly context = signal<OraContext | null>(null);
  protected readonly messages = signal<ChatMsg[]>([]);
  protected readonly conversationId = signal<string | null>(null);
  protected readonly history = signal<OraConversationSummary[]>([]);
  protected readonly searchDraft = signal('');
  protected readonly draft = signal('');
  protected readonly sending = signal(false);
  protected readonly actingId = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly canRetry = signal(false);
  protected readonly usage = signal<OraUsage | null>(null);
  protected readonly planItems = actionPlanItems;

  private lastFailed: string | null = null;

  constructor() {
    effect(() => {
      this.messages();
      this.sending();
      queueMicrotask(() => {
        const el = this.scrollBox()?.nativeElement;
        if (el) el.scrollTop = el.scrollHeight;
      });
    });
  }

  ngOnInit(): void {
    this.boot();
  }

  protected render(text: string): string {
    return renderMarkdown(text);
  }

  protected usagePercent(u: OraUsage): number {
    if (!u || u.limit <= 0) return 100;
    return Math.min(100, Math.max(0, Math.round((u.used / u.limit) * 100)));
  }

  protected resetLabel(u: OraUsage): string {
    const at = new Date(u.resetsAt);
    if (Number.isNaN(at.getTime())) return 'Resets soon';
    return `Resets ${at.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  }

  protected newChat(): void {
    this.conversationId.set(null);
    this.messages.set([]);
    this.error.set(null);
    this.canRetry.set(false);
    this.lastFailed = null;
    this.view.set('chat');
  }

  protected toggleHistory(): void {
    if (this.view() === 'history') {
      this.view.set('chat');
      return;
    }
    this.view.set('history');
    this.loadHistory();
  }

  protected search(): void {
    this.loadHistory(this.searchDraft().trim());
  }

  protected clearSearch(): void {
    this.searchDraft.set('');
    this.loadHistory();
  }

  protected togglePin(c: OraConversationSummary): void {
    this.ora
      .pinConversation(c.id, !c.pinned)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.loadHistory(this.searchDraft().trim()),
        error: (err: ApiError) => this.error.set(err.message),
      });
  }

  protected openConversation(id: string): void {
    this.ora
      .conversation(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.conversationId.set(res.data?.id ?? id);
          this.messages.set((res.data?.messages ?? []).map((m) => ({ ...m })));
          this.error.set(null);
          this.view.set('chat');
        },
        error: (err: ApiError) => this.error.set(err.message),
      });
  }

  protected removeConversation(id: string): void {
    this.ora
      .deleteConversation(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.history.set(this.history().filter((c) => c.id !== id));
          if (this.conversationId() === id) this.newChat();
        },
        error: (err: ApiError) => this.error.set(err.message),
      });
  }

  protected ask(prompt: string): void {
    this.draft.set(prompt);
    this.send();
  }

  protected actionNote(a: OraAction): string {
    if (a.status === 'proposed' || !a.status) {
      const base = a.summary || 'Waiting for your approval.';
      return base;
    }
    if (a.status === 'executing') return 'Working…';
    if (a.status === 'skipped') return 'Skipped.';
    if (a.status === 'failed') return a.error || 'Could not complete this action.';
    if (a.status === 'executed') {
      const result = (a.result ?? {}) as Record<string, unknown>;
      if (result['channel']) return `Sent via ${result['channel'] === 'sms' ? 'SMS' : 'email'}.`;
      if (result['sent'] !== undefined) return `Sent ${result['sent']} of ${result['total']}.`;
      if (result['target'] === 'mentor') return 'Your mentor has been asked to reach out.';
      if (result['target'] === 'support') return 'Support has your request and will follow up.';
      if (result['dateKey']) return 'Plan saved.';
      if (result['followUpDate']) return 'Follow-up scheduled.';
      if (result['stage']) return `Moved to ${result['stage']}.`;
      return 'Done.';
    }
    return a.summary || '';
  }

  protected approveAction(a: OraAction): void {
    if (!a.id || this.actingId()) return;
    this.actingId.set(a.id);
    this.ora
      .approveAction(a.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.patchAction(a.id as string, res.data ?? { status: 'executed' });
          this.actingId.set(null);
          this.actionChanged.emit();
        },
        error: (err: ApiError) => {
          this.patchAction(a.id as string, { status: 'failed', error: err.message });
          this.actingId.set(null);
        },
      });
  }

  protected skipAction(a: OraAction): void {
    if (!a.id || this.actingId()) return;
    this.actingId.set(a.id);
    this.ora
      .skipAction(a.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.patchAction(a.id as string, res.data ?? { status: 'skipped' });
          this.actingId.set(null);
          this.actionChanged.emit();
        },
        error: (err: ApiError) => {
          this.patchAction(a.id as string, { status: 'failed', error: err.message });
          this.actingId.set(null);
        },
      });
  }

  private patchAction(id: string, patch: Partial<OraAction>): void {
    this.messages.update((messages) => messages.map((message) => (
      message.actions
        ? { ...message, actions: message.actions.map((action) => (action.id === id ? { ...action, ...patch } : action)) }
        : message
    )));
  }

  protected onComposerEnter(event: Event): void {
    const keyboard = event as KeyboardEvent;
    if (keyboard.shiftKey) return;
    keyboard.preventDefault();
    this.send();
  }

  protected retry(): void {
    if (this.lastFailed) {
      this.draft.set(this.lastFailed);
      this.send();
    }
  }

  protected send(): void {
    const text = this.draft().trim();
    if (!text || this.sending()) return;
    if (this.usage()?.remaining === 0) {
      this.error.set('24-hour Ora limit reached - try again when your window resets.');
      return;
    }
    this.draft.set('');
    this.error.set(null);
    this.canRetry.set(false);
    this.lastFailed = text;
    this.messages.set([...this.messages(), { role: 'user', content: text, at: null }]);
    this.sending.set(true);
    this.ora
      .chat(text, this.conversationId() ?? undefined)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.conversationId.set(res.data?.conversationId ?? this.conversationId());
          this.messages.set([
            ...this.messages(),
            { role: 'assistant', content: res.data?.reply ?? '', at: null, actions: res.data?.actions ?? [] },
          ]);
          if (res.data?.usage) this.usage.set(res.data.usage);
          else this.loadUsage();
          if (res.data?.actions?.length) this.actionChanged.emit();
          this.sending.set(false);
          this.lastFailed = null;
        },
        error: (err: ApiError) => {
          this.sending.set(false);
          this.error.set(err.message);
          const limitUsage = (err.details as { usage?: OraUsage } | undefined)?.usage;
          if (limitUsage) this.usage.set(limitUsage);
          else if (err.code === 'ORA_RATE_LIMITED') this.loadUsage();
          this.canRetry.set(err.code !== 'ORA_RATE_LIMITED');
        },
      });
  }

  private loadUsage(): void {
    this.ora
      .usage()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => this.usage.set(res.data ?? null),
        error: () => { /* the indicator is optional; never block the chat */ },
      });
  }

  private loadHistory(q = ''): void {
    this.ora
      .conversations(20, q)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => this.history.set(res.data?.items ?? []),
        error: () => this.history.set([]),
      });
  }

  private boot(): void {
    this.booting.set(true);
    this.loadUsage();
    this.ora
      .context()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.context.set(res.data ?? null);
          this.booting.set(false);
        },
        error: (err: ApiError) => {
          this.error.set(err.message);
          this.booting.set(false);
        },
      });
  }
}
