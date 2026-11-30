import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { RouterModule } from '@angular/router';
import { MobilePageShellComponent } from '@marketspase/shared/ui/mobile-page-shell/mobile-page-shell.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { AuthService } from '../../../../core/auth/auth.service';
import { CompensationService } from '../../../../core/compensation/compensation.service';
import { CommissionRank, CompensationPlan } from '../../../../core/compensation/compensation.models';
import { ApiError } from '../../../../core/http/api-error';
import { PresenceService, PresenceStatus } from '../../../../core/presence/presence.service';
import { API_BASE_URL } from '../../../../core/config/api-tokens';
import { AvatarComponent } from '../../../../_common/avatar.component';
import { NetworkService } from '../network.service';
import { NetworkChain, NetworkNode, NetworkTreeMeta } from '../network.models';
import {
  NetworkLevelTone,
  NetworkRankTone,
  NetworkTreeNodeCardComponent,
} from './node-card.component';

const FALLBACK_PLAN: CompensationPlan = {
  rates: [
    { level: 1, rate: 0.09, percent: 9 },
    { level: 2, rate: 0.045, percent: 4.5 },
    { level: 3, rate: 0.025, percent: 2.5 },
    { level: 4, rate: 0.015, percent: 1.5 },
    { level: 5, rate: 0.01, percent: 1 },
  ],
  ranks: [
    { rank: 'Partner', depth: 1 },
    { rank: 'Builder', depth: 2 },
    { rank: 'Leader', depth: 3 },
    { rank: 'Ambassador', depth: 5 },
  ],
  mentorBonus: { amount: 1000, daysAfterActivation: 0 },
};

interface LadderStep {
  level: number;
  percent: number;
  state: 'earning' | 'locked';
  unlock: string;
}

/**
 * Mobile network tree.
 *
 * The desktop canvas is a wide SVG tidy-tree. A phone cannot show that canvas
 * without pinching and panning, so the same hierarchy becomes a vertical,
 * indented branch tree: one root card, per-level connector rails, expandable
 * branches and the same rank/commission context. Search expands every branch
 * and highlights matches; focusing any node makes it the new root.
 */
@Component({
  selector: 'async-network-tree-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AvatarComponent, MatIconModule, MatMenuModule, MobilePageShellComponent,
    NetworkTreeNodeCardComponent, NgTemplateOutlet, PageSkeletonComponent, RouterModule,
  ],
  templateUrl: './tree.component.html',
  styleUrls: ['./tree.component.scss'],

})
export class NetworkTreeMobileComponent implements OnInit {
  private readonly network = inject(NetworkService);
  private readonly auth = inject(AuthService);
  private readonly compensation = inject(CompensationService);
  private readonly presence = inject(PresenceService);
  private readonly baseUrl = inject(API_BASE_URL);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly tree = signal<NetworkNode | null>(null);
  protected readonly meta = signal<NetworkTreeMeta | null>(null);
  protected readonly upline = signal<NetworkNode[]>([]);
  protected readonly uplineReady = signal(false);
  protected readonly rootId = signal<string | null>(null);
  protected readonly depth = signal(5);
  protected readonly plan = signal<CompensationPlan | null>(null);
  protected readonly search = signal('');
  protected readonly expanded = signal<ReadonlySet<string>>(new Set());
  protected readonly matchIdx = signal(0);
  protected readonly presenceMap = signal<Record<string, string | null>>({});
  protected readonly depthOptions = [2, 3, 4, 5, 6, 8, 10];

  protected readonly searching = computed(() => this.search().trim().length > 0);
  protected readonly immediateUpline = computed<NetworkNode | null>(() => {
    const chain = this.upline();
    return chain.length > 0 ? chain[chain.length - 1] : null;
  });
  protected readonly ranks = computed(() => this.plan()?.ranks ?? FALLBACK_PLAN.ranks);
  protected readonly viewerRank = computed<CommissionRank>(() =>
    (this.auth.currentUser()?.commissionRank as CommissionRank | undefined) ?? 'Partner');
  protected readonly viewerDepth = computed(() =>
    this.ranks().find((r) => r.rank === this.viewerRank())?.depth ?? 1);
  protected readonly isSelf = computed(() => {
    const me = String(this.auth.currentUser()?.id ?? '');
    const root = String(this.rootId() ?? '');
    return me.length > 0 && root === me;
  });
  protected readonly rootRank = computed<CommissionRank>(() =>
    this.tree()?.commissionRank ?? this.viewerRank());
  protected readonly rootDepth = computed(() =>
    this.tree()?.commissionDepth ?? this.viewerDepth());
  protected readonly nextRank = computed(() => {
    const ranks = this.ranks();
    const index = ranks.findIndex((r) => r.rank === this.rootRank());
    return index >= 0 ? ranks[index + 1] ?? null : null;
  });
  protected readonly parentId = computed(() => {
    const chain = this.upline();
    return chain.length > 0 ? chain[chain.length - 1].id : null;
  });
  protected readonly rootName = computed(() => {
    const root = this.tree();
    return root ? this.names(root) : (this.isSelf() ? 'You' : 'this member');
  });
  protected readonly pageTitle = computed(() => this.isSelf() ? 'Your tree' : 'Network tree');
  protected readonly heroLede = computed(() => this.isSelf()
    ? 'See how your team branches from you. Expand a branch to go deeper, or focus a partner to walk their tree.'
    : `Viewing ${this.rootName()}’s downline. Use Up or My tree to move through the network.`);

  protected readonly ladder = computed<LadderStep[]>(() => {
    const rates = [...(this.plan() ?? FALLBACK_PLAN).rates]
      .filter((r) => r.level >= 1 && r.level <= 5)
      .sort((a, b) => a.level - b.level);
    const depth = this.rootDepth();
    return rates.map((rate) => ({
      level: rate.level,
      percent: rate.percent,
      state: (rate.level <= depth ? 'earning' : 'locked') as 'earning' | 'locked',
      unlock: this.unlockRank(rate.level),
    }));
  });

  protected readonly summary = computed(() => {
    const root = this.tree();
    if (!root) return { earning: 0, locked: 0, viewOnly: 0 };
    let earning = 0;
    let locked = 0;
    let viewOnly = 0;
    const walk = (node: NetworkNode, depth: number): void => {
      if (depth > 0) {
        if (depth > 5) viewOnly += 1;
        else if (depth <= this.rootDepth()) earning += 1;
        else locked += 1;
      }
      for (const child of node.children ?? []) walk(child, depth + 1);
    };
    walk(root, 0);
    return { earning, locked, viewOnly };
  });

  protected readonly generations = computed(() => Math.max(0, (this.meta()?.perLevel?.length ?? 1) - 1));

  protected readonly visibleCount = computed(() => {
    const root = this.tree();
    if (!root) return 0;
    let count = 1;
    const walk = (node: NetworkNode): void => {
      if (!this.hasChildren(node) || !this.isExpanded(node)) return;
      for (const child of node.children) {
        count += 1;
        walk(child);
      }
    };
    walk(root);
    return count;
  });
  protected readonly visibleMembers = computed(() => Math.max(0, this.visibleCount() - 1));

  protected readonly matches = computed<NetworkNode[]>(() => {
    const root = this.tree();
    if (!root || !this.searching()) return [];
    const found: NetworkNode[] = [];
    const walk = (node: NetworkNode): void => {
      if (this.isMatch(node)) found.push(node);
      for (const child of node.children ?? []) walk(child);
    };
    walk(root);
    return found;
  });

  protected readonly canExpand = computed(() => {
    const root = this.tree();
    if (!root || this.searching()) return false;
    let expandable = false;
    const walk = (node: NetworkNode): void => {
      if (this.hasChildren(node) && node.id !== root.id && !this.expanded().has(node.id)) expandable = true;
      for (const child of node.children ?? []) walk(child);
    };
    walk(root);
    return expandable;
  });

  protected readonly canCollapse = computed(() => {
    if (this.searching()) return false;
    const rootId = this.tree()?.id;
    return Array.from(this.expanded()).some((id) => id !== rootId);
  });

  ngOnInit(): void {
    this.compensation.plan().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (res) => this.plan.set(res.data ?? null),
      error: () => this.plan.set(null),
    });
    const me = this.auth.currentUser()?.id;
    if (!me) {
      this.error.set('Session expired. Please sign in again.');
      this.loading.set(false);
      return;
    }
    this.rootId.set(me);
    this.reload();
  }

  protected reload(): void {
    const root = this.rootId();
    if (!root) return;
    this.loading.set(true);
    this.error.set(null);
    this.network.tree(root, this.depth(), 'all' as NetworkChain)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.tree.set(res.data.tree);
          this.meta.set(res.data.meta);
          this.expanded.set(new Set());
          this.matchIdx.set(0);
          this.loading.set(false);
          this.refreshPresence(res.data.tree);
        },
        error: (err: ApiError) => {
          this.error.set(err.message);
          this.loading.set(false);
        },
      });
    this.uplineReady.set(false);
    this.network.upline(root, 'all' as NetworkChain)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          const chain = [...(res.data.chain ?? [])].reverse();
          this.upline.set(chain);
          this.uplineReady.set(true);
          const immediate = chain[chain.length - 1];
          if (immediate) this.refreshPresenceIds([immediate.id]);
        },
        error: () => {
          this.upline.set([]);
          this.uplineReady.set(true);
        },
      });
  }

  protected focus(partnerId: string): void {
    this.rootId.set(partnerId);
    this.tree.set(null);
    this.meta.set(null);
    this.upline.set([]);
    this.expanded.set(new Set());
    this.search.set('');
    this.matchIdx.set(0);
    this.reload();
  }

  protected back(): void {
    const id = this.parentId();
    if (id) this.focus(id);
  }

  protected backToMyTree(): void {
    const me = this.auth.currentUser()?.id;
    if (me) this.focus(me);
  }

  protected setDepth(value: number): void {
    if (!Number.isFinite(value)) return;
    this.depth.set(value);
    this.reload();
  }

  protected onSearch(value: string): void {
    this.search.set(value);
    this.matchIdx.set(0);
  }

  protected clearSearch(): void {
    this.search.set('');
    this.matchIdx.set(0);
  }

  protected stepMatch(dir: 1 | -1): void {
    const list = this.matches();
    if (list.length === 0) return;
    const next = (this.matchIdx() + dir + list.length) % list.length;
    this.matchIdx.set(next);
    if (typeof document === 'undefined') return;
    const target = document.getElementById(`network-node-${list[next].id}`);
    const behavior: ScrollBehavior = typeof matchMedia !== 'undefined'
      && matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    target?.scrollIntoView({ behavior, block: 'center' });
  }

  protected toggle(node: NetworkNode): void {
    if (!this.hasChildren(node) || this.searching()) return;
    const next = new Set(this.expanded());
    if (next.has(node.id)) next.delete(node.id);
    else next.add(node.id);
    this.expanded.set(next);
  }

  protected expandAll(): void {
    const root = this.tree();
    if (!root) return;
    const ids = new Set<string>();
    const walk = (node: NetworkNode): void => {
      if (this.hasChildren(node)) {
        ids.add(node.id);
        for (const child of node.children) walk(child);
      }
    };
    walk(root);
    this.expanded.set(ids);
  }

  protected collapseBranches(): void {
    this.expanded.set(new Set());
  }

  protected hasChildren(node: NetworkNode): boolean {
    return (node.children?.length ?? 0) > 0;
  }

  protected isExpanded(node: NetworkNode): boolean {
    if (this.searching()) return true;
    if (node.id === this.tree()?.id) return true;
    return this.expanded().has(node.id);
  }

  protected isMatch(node: NetworkNode): boolean {
    const q = this.search().trim().toLowerCase().replace(/^@/, '');
    if (!q) return false;
    return `${node.username} ${node.name} ${node.surname}`.toLowerCase().includes(q);
  }

  protected rankTone(rank: string): NetworkRankTone {
    switch (rank) {
      case 'Builder': return 'builder';
      case 'Leader': return 'leader';
      case 'Ambassador': return 'ambassador';
      default: return 'partner';
    }
  }

  protected levelState(depth: number): NetworkLevelTone {
    if (depth > 5) return 'view';
    return depth <= this.rootDepth() ? 'earning' : 'locked';
  }

  protected levelLabel(depth: number): string {
    if (depth > 5) return `L${depth} · view only`;
    const rate = this.rateFor(depth);
    return depth <= this.rootDepth() ? `L${depth} · ${rate}%` : `L${depth} · locked`;
  }

  protected earningNote(depth: number): string {
    if (depth > 5) return `Generation ${depth} is beyond Level 5 — view only, no commission.`;
    if (depth <= this.rootDepth()) return `Earns ${this.rateFor(depth)}% at Level ${depth}.`;
    return `Locked. ${this.unlockRank(depth)} unlocks Level ${depth}.`;
  }

  protected rateFor(level: number): number {
    return (this.plan() ?? FALLBACK_PLAN).rates.find((r) => r.level === level)?.percent ?? 0;
  }

  protected unlockRank(level: number): string {
    return this.ranks().find((r) => r.depth >= level)?.rank ?? 'A higher rank';
  }

  protected levelRange(from: number, to: number): string {
    return from >= to ? `Level ${from}` : `Levels ${from}–${to}`;
  }

  protected depthLabel(depth: number): string {
    return depth <= 1 ? 'Level 1' : `Levels 1–${depth}`;
  }

  protected relationLabel(node: Pick<NetworkNode, 'relationType'>): string {
    return node.relationType === 'placement' ? 'Campaign placement' : 'Referral';
  }

  protected names(node: { name: string; surname: string; username: string }): string {
    return this.network.displayName(node);
  }

  protected shortName(node: NetworkNode): string {
    const full = this.names(node);
    return full.length > 18 ? `${full.slice(0, 17)}…` : full;
  }

  protected avatarUrl(photo: string | null | undefined): string | null {
    const raw = String(photo ?? '').trim();
    if (!raw) return null;
    if (/^https?:\/\//i.test(raw)) return raw;
    return `${this.baseUrl}/uploads/${raw.replace(/^\/+/, '')}`;
  }

  protected presenceOf(id: string | null | undefined): PresenceStatus {
    if (!id) return null;
    return this.presence.statusOf(this.presenceMap()[id] ?? null);
  }

  private refreshPresence(root: NetworkNode | null): void {
    if (!root) return;
    const ids: string[] = [];
    const queue: NetworkNode[] = [root];
    while (queue.length > 0) {
      const node = queue.shift()!;
      ids.push(node.id);
      for (const child of node.children ?? []) queue.push(child);
    }
    this.presence.lookup(ids)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((map) => this.presenceMap.update((current) => ({ ...current, ...map })));
  }

  private refreshPresenceIds(ids: string[]): void {
    if (ids.length === 0) return;
    this.presence.lookup(ids)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((map) => this.presenceMap.update((current) => ({ ...current, ...map })));
  }
}
