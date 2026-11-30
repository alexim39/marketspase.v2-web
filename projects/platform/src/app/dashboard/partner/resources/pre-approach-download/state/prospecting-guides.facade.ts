import { computed, inject, Injectable, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../../../../core/auth/auth.service';

export type GuidesTab = 'overview' | 'guides' | 'talk' | 'practice';

export interface GuideDoc {
  id: string;
  title: string;
  eyebrow: string;
  icon: string;
  when: string;
  about: string;
  file: string;
  download: string;
  topics: string[];
}

export interface GuidePracticeStep {
  id: string;
  label: string;
  hint: string;
}

export interface GuideNextStep {
  kind: 'guide' | 'practice' | 'done';
  title: string;
  description: string;
  cta: string;
  icon: string;
  guideId?: string;
}

export interface TalkStep {
  title: string;
  prompt: string;
  caption: string;
}

export interface ProspectMoment {
  title: string;
  principle: string;
  icon: string;
}

const GUIDES: GuideDoc[] = [
  {
    id: 'pre-approach',
    title: 'Pre-approach Document',
    eyebrow: 'Start here',
    icon: 'menu_book',
    when: 'Read before your first contact with any prospect.',
    about: 'A plain-English introduction to MarketSpase: how it works, what it costs, how people earn and what is expected of you.',
    file: 'docs/MarketSpase-Pre-Approach-Document.pdf',
    download: 'MarketSpase-Pre-Approach-Document.pdf',
    topics: ['How the business works', 'What it costs', 'How partners earn', 'What is expected of you'],
  },
  {
    id: 'chat-responses',
    title: 'Sample Prospect Chat Responses',
    eyebrow: 'Keep open',
    icon: 'forum',
    when: 'Keep open while chatting — answers to the questions prospects actually ask.',
    about: 'Tried replies to common objections and questions, so you never stall mid-conversation.',
    file: 'docs/MarketSpase-Prospect-Chat-Responses.pdf',
    download: 'MarketSpase-Prospect-Chat-Responses.pdf',
    topics: ['Common questions', 'Objection replies', 'Tone and wording', 'Moving to the next step'],
  },
];

const PRACTICE: GuidePracticeStep[] = [
  { id: 'read-core', label: 'Read the pre-approach guide', hint: 'Know the business before you describe it.' },
  { id: 'one-line', label: 'Write your one-line', hint: 'What you do and who it helps, in one sentence.' },
  { id: 'three-people', label: 'List three real people', hint: 'People you could have an honest conversation with.' },
  { id: 'one-question', label: 'Practise one common question', hint: 'Use the chat responses guide for the words.' },
  { id: 'first-prospect', label: 'Log your first prospect', hint: 'Put the conversation into your pipeline.' },
];

const TALK_STEPS: TalkStep[] = [
  {
    title: 'Read the business',
    prompt: 'Know the product, the activation and what a partner actually does before you bring it up.',
    caption: 'Confidence starts with facts, not a script.',
  },
  {
    title: 'Make it one line',
    prompt: '“I help people start a simple online business with real products and a mentor who answers.”',
    caption: 'Short enough to remember. Specific enough to invite a question.',
  },
  {
    title: 'Ask before you tell',
    prompt: 'Ask what made them curious about earning online, then listen for the real constraint.',
    caption: 'Permission beats a pitch.',
  },
  {
    title: 'Send the page',
    prompt: 'Let your personal page carry the details, the offer and the next step.',
    caption: 'One link keeps the conversation clean.',
  },
  {
    title: 'Agree what happens next',
    prompt: 'End with a time, a question or a call — never “let me know”.',
    caption: 'A clear next step is respectful, not pushy.',
  },
];

const MOMENTS: ProspectMoment[] = [
  { title: '“What does it cost?”', principle: 'Be direct about the activation and what it includes. Hidden costs destroy trust.', icon: 'payments' },
  { title: '“I’m busy.”', principle: 'Ask when to continue. Do not force a conversation they did not ask for.', icon: 'schedule' },
  { title: '“Is this one of those schemes?”', principle: 'Acknowledge the concern. Show the product, the work and the terms. Invite questions.', icon: 'verified_user' },
  { title: '“I don’t have a network.”', principle: 'Start with one honest conversation, not a list of everyone they know.', icon: 'diversity_3' },
];

const TONE_RULES = [
  'Plain words, no hype.',
  'Never promise income.',
  'One clear next step.',
  'Respect a no the first time.',
];

const TAB_VALUES: GuidesTab[] = ['overview', 'guides', 'talk', 'practice'];

/**
 * Prospecting guides workspace.
 *
 * Guide reading and practice progress are device-local per partner — the same
 * storage contract as the original guides page, extended with a practice
 * checklist and conversation readiness.
 */
@Injectable()
export class ProspectingGuidesFacade {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly guides = GUIDES;
  readonly practice = PRACTICE;
  readonly talkSteps = TALK_STEPS;
  readonly moments = MOMENTS;
  readonly toneRules = TONE_RULES;

  readonly tab = signal<GuidesTab>(this.readTabParam());
  readonly readIds = signal<Set<string>>(this.loadSet(this.guideKey()));
  readonly practiceIds = signal<Set<string>>(this.loadSet(this.practiceKey()));

  readonly readCount = computed(() => this.guides.filter((guide) => this.readIds().has(guide.id)).length);
  readonly practiceCount = computed(() => this.practice.filter((step) => this.practiceIds().has(step.id)).length);
  readonly pendingPractice = computed(() => this.practice.filter((step) => !this.practiceIds().has(step.id)));
  readonly completedCount = computed(() => this.readCount() + this.practiceCount());
  readonly totalSteps = this.guides.length + this.practice.length;
  readonly progress = computed(() => Math.round((this.completedCount() / this.totalSteps) * 100));

  readonly nextStep = computed<GuideNextStep>(() => {
    const unread = this.guides.find((guide) => !this.readIds().has(guide.id));
    if (unread) {
      return {
        kind: 'guide',
        title: `Read: ${unread.title}`,
        description: unread.when,
        cta: 'Open guide',
        icon: unread.icon,
        guideId: unread.id,
      };
    }

    const nextPractice = this.practice.find((step) => !this.practiceIds().has(step.id));
    if (nextPractice) {
      return {
        kind: 'practice',
        title: nextPractice.label,
        description: nextPractice.hint,
        cta: 'Open practice',
        icon: 'checklist',
      };
    }

    return {
      kind: 'done',
      title: 'You are ready for the conversation',
      description: 'Both guides read and your practice steps complete. Keep the chat guide open and go talk to one real person.',
      cta: 'Open talk track',
      icon: 'task_alt',
    };
  });

  setTab(tab: GuidesTab): void {
    this.tab.set(tab);
    this.syncUrl();
    this.scrollToSections();
  }

  isRead(id: string): boolean {
    return this.readIds().has(id);
  }

  isPracticeDone(id: string): boolean {
    return this.practiceIds().has(id);
  }

  toggleRead(id: string): void {
    const currentlyRead = this.isRead(id);
    this.readIds.update((set) => {
      const next = new Set(set);
      if (currentlyRead) next.delete(id);
      else next.add(id);
      return next;
    });
    this.persistSet(this.guideKey(), this.readIds());
  }

  togglePractice(id: string): void {
    const currentlyDone = this.isPracticeDone(id);
    this.practiceIds.update((set) => {
      const next = new Set(set);
      if (currentlyDone) next.delete(id);
      else next.add(id);
      return next;
    });
    this.persistSet(this.practiceKey(), this.practiceIds());
  }

  openGuide(guide: GuideDoc): void {
    if (typeof window === 'undefined') return;
    window.open(this.assetUrl(guide.file), '_blank', 'noopener');
  }

  openGuideById(id: string): void {
    const guide = this.guides.find((item) => item.id === id);
    if (guide) this.openGuide(guide);
  }

  download(guide: GuideDoc): void {
    if (typeof document === 'undefined') return;
    const link = document.createElement('a');
    link.href = this.assetUrl(guide.file);
    link.download = guide.download;
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  openNext(): void {
    const next = this.nextStep();
    if (next.kind === 'guide' && next.guideId) {
      this.openGuideById(next.guideId);
      return;
    }
    this.setTab(next.kind === 'done' ? 'talk' : 'practice');
  }

  private assetUrl(file: string): string {
    return `/${file.replace(/^\/+/, '')}`;
  }

  private partnerKey(): string {
    const user = this.auth.currentUser() as { id?: string; _id?: string } | null;
    return String(user?.id ?? user?._id ?? 'anon');
  }

  private guideKey(): string {
    return `dp-guides-read:${this.partnerKey()}`;
  }

  private practiceKey(): string {
    return `dp-guides-practice:${this.partnerKey()}`;
  }

  private loadSet(key: string): Set<string> {
    try {
      const raw = localStorage.getItem(key);
      const values = raw ? (JSON.parse(raw) as unknown) : [];
      return new Set(Array.isArray(values) ? values.map(String) : []);
    } catch {
      return new Set();
    }
  }

  private persistSet(key: string, values: Set<string>): void {
    try {
      localStorage.setItem(key, JSON.stringify([...values]));
    } catch {
      // Private mode or a full storage quota: progress remains in memory.
    }
  }

  private readTabParam(): GuidesTab {
    const value = String(this.route.snapshot.queryParamMap.get('view') ?? '').toLowerCase();
    return TAB_VALUES.includes(value as GuidesTab) ? value as GuidesTab : 'overview';
  }

  private syncUrl(): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { view: this.tab() === 'overview' ? null : this.tab() },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    }).catch(() => undefined);
  }

  private scrollToSections(): void {
    if (typeof document === 'undefined') return;
    requestAnimationFrame(() => {
      document.getElementById('guides-sections')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }
}
