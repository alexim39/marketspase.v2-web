import { ChangeDetectionStrategy, Component, afterNextRender, computed, DestroyRef, ElementRef, inject, OnInit, signal, viewChild } from '@angular/core';
import { DatePipe } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { AuthService } from '../../../../core/auth/auth.service';
import { CompensationService } from '../../../../core/compensation/compensation.service';
import { CommissionRank, CompensationPlan } from '../../../../core/compensation/compensation.models';
import { ThemeTogglerService } from '../../../../_common/services/theme-toggler.service';
import { ApiError } from '../../../../core/http/api-error';
import { PresenceService, PresenceStatus } from '../../../../core/presence/presence.service';
import { API_BASE_URL } from '../../../../core/config/api-tokens';
import { NetworkService } from '../network.service';
import { AvatarComponent } from '../../../../_common/avatar.component';
import {
  NetworkChain, NetworkNode, NetworkTreeMeta, PositionedNode, TreeEdge,
} from '../network.models';

const NODE_W = 168;
const NODE_H = 74;
const X_GAP = 196;
const Y_GAP = 128;
const ZOOM_MIN = 0.4;
const ZOOM_MAX = 2.5;
const ZOOM_STEP = 0.25;

/** Node fills per theme — keyed by commission rank, not account role. */
const RANK_FILL: Record<string, Record<string, string>> = {
  light: { Partner: '#e8eaf6', Builder: '#bbdefb', Leader: '#c8e6c9', Ambassador: '#ffe0b2' },
  dark: { Partner: '#2c3140', Builder: '#274b6b', Leader: '#1f4a2a', Ambassador: '#5d4222' },
};

/** Extra left space for the commission-level band labels. */
const LABEL_GUTTER = 184;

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
 * @title Network tree — downline visualization.
 *
 * Dependency-free SVG tidy-tree (no D3): post-order x-assignment, parents
 * centered over children. Click toggles collapse, details panel focuses a
 * subtree, breadcrumb walks the upline chain. OnPush + signals throughout.
 */
@Component({
  selector: 'async-network-tree-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AvatarComponent, DatePipe, MatIconModule, PageSkeletonComponent, RouterModule,
  ],
  templateUrl: './tree.component.html',
  styleUrls: ['./tree.component.scss'],

})
export class NetworkTreeDesktopComponent implements OnInit {
  private readonly network = inject(NetworkService);
  private readonly auth = inject(AuthService);
  private readonly compensation = inject(CompensationService);
  private readonly themes = inject(ThemeTogglerService);
  private readonly presence = inject(PresenceService);
  private readonly baseUrl = inject(API_BASE_URL);
  private readonly destroyRef = inject(DestroyRef);
  private readonly canvasWrap = viewChild<ElementRef<HTMLDivElement>>('canvasWrap');

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly tree = signal<NetworkNode | null>(null);
  protected readonly meta = signal<NetworkTreeMeta | null>(null);
  protected readonly upline = signal<NetworkNode[]>([]);
  protected readonly uplineReady = signal(false);
  protected readonly immediateUpline = computed<NetworkNode | null>(() => {
    const chain = this.upline();
    return chain.length > 0 ? chain[chain.length - 1] : null;
  });
  protected readonly rootId = signal<string | null>(null);
  protected readonly depth = signal(5);
  protected readonly chain = signal<NetworkChain>('all');
  protected readonly plan = signal<CompensationPlan | null>(null);
  protected readonly search = signal('');
  protected readonly collapsed = signal<ReadonlySet<string>>(new Set());
  protected readonly selectedId = signal<string | null>(null);
  /** memberId → lastSeenAt (null = offline/stranger); drives avatar dots. */
  protected readonly presenceMap = signal<Record<string, string | null>>({});
  protected readonly zoom = signal(1);
  protected readonly panX = signal(0);
  protected readonly panY = signal(0);
  protected readonly matchIdx = signal(0);

  protected readonly ZOOM_MIN = ZOOM_MIN;
  protected readonly ZOOM_MAX = ZOOM_MAX;
  protected readonly LABEL_GUTTER = LABEL_GUTTER;

  protected readonly depthOptions = [2, 3, 4, 5, 6, 8, 10];
  protected readonly nodeWidth = NODE_W;
  protected readonly nodeHeight = NODE_H;
  protected readonly rankLegend = [
    { rank: 'Partner', depth: 1 },
    { rank: 'Builder', depth: 2 },
    { rank: 'Leader', depth: 3 },
    { rank: 'Ambassador', depth: 5 },
  ] as const;

  protected readonly searching = computed(() => this.search().trim().length > 0);
  protected readonly ranks = computed(() => this.plan()?.ranks ?? FALLBACK_PLAN.ranks);
  protected readonly viewerRank = computed<CommissionRank>(() =>
    (this.auth.currentUser()?.commissionRank as CommissionRank | undefined) ?? 'Partner',
  );
  protected readonly viewerDepth = computed(() =>
    this.ranks().find((r) => r.rank === this.viewerRank())?.depth ?? 1,
  );
  protected readonly isSelf = computed(() => {
    const me = String(this.auth.currentUser()?.id ?? '');
    const root = String(this.rootId() ?? '');
    return me.length > 0 && root === me;
  });
  protected readonly rootRank = computed<CommissionRank>(() =>
    this.tree()?.commissionRank ?? this.viewerRank(),
  );
  protected readonly rootDepth = computed(() =>
    this.tree()?.commissionDepth ?? this.viewerDepth(),
  );
  protected readonly rootName = computed(() => {
    const root = this.tree();
    return root ? this.names(root) : 'This member';
  });
  protected readonly nextRank = computed(() => {
    const ranks = this.ranks();
    const index = ranks.findIndex((r) => r.rank === this.rootRank());
    return index >= 0 ? ranks[index + 1] ?? null : null;
  });

  protected readonly ladder = computed<LadderStep[]>(() => {
    const rates = [...(this.plan() ?? FALLBACK_PLAN).rates]
      .filter((rate) => rate.level >= 1 && rate.level <= 5)
      .sort((a, b) => a.level - b.level);
    const depth = this.rootDepth();
    return rates.map((rate) => ({
      level: rate.level,
      percent: rate.percent,
      state: (rate.level <= depth ? 'earning' : 'locked') as 'earning' | 'locked',
      unlock: this.unlockRank(rate.level),
    }));
  });

  protected readonly generations = computed(() => Math.max(0, (this.meta()?.perLevel?.length ?? 1) - 1));
  protected readonly visibleMembers = computed(() => Math.max(0, (this.layout()?.nodes.length ?? 1) - 1));

  protected readonly chainSubtitle = computed(() =>
    'One team network — every member has one upline. Campaign history stays on the node, not in a second tree.',
  );

  protected readonly chainHint = computed(() =>
    'One upline tree. Rank depth controls commission levels; earnings stop at Level 5.',
  );

  protected readonly depthHint = computed(() =>
    `Rows show your team. Node badges are each member's own rank; the row rate is what this member earns. Earnings stop at Level ${this.rootDepth()} now and never exceed Level 5.`,
  );

  protected readonly summary = computed(() => {
    const nodes = this.layout()?.nodes ?? [];
    const earning: number[] = [];
    let locked = 0;
    let viewOnly = 0;
    for (const node of nodes) {
      if (node.depth === 0) continue;
      if (node.depth > 5) viewOnly += 1;
      else if (node.depth <= this.rootDepth()) earning.push(node.depth);
      else locked += 1;
    }
    return { total: nodes.length, earning: earning.length, locked, viewOnly };
  });

  protected readonly bands = computed(() => {
    const generations = Math.max(0, (this.meta()?.perLevel?.length ?? 1) - 1);
    const bands: Array<{
      level: number; y: number; height: number; labelY: number;
      title: string; subtitle: string; state: 'root' | 'active' | 'locked' | 'info';
    }> = [{
      level: 0,
      y: 8,
      height: Y_GAP - 8,
      labelY: 57,
      title: this.isSelf() ? 'You' : 'Focused',
      subtitle: `${this.rootRank()} · earns ${this.depthLabel(this.rootDepth())}`,
      state: 'root',
    }];
    for (let level = 1; level <= Math.min(5, generations); level += 1) {
      const state = level <= this.rootDepth() ? 'active' as const : 'locked' as const;
      bands.push({
        level,
        y: level * Y_GAP + 8,
        height: Y_GAP - 8,
        labelY: level * Y_GAP + 57,
        title: `Level ${level} · ${this.rateFor(level)}%`,
        subtitle: state === 'active' ? 'Active — earns this level' : `Locked · ${this.unlockRank(level)}`,
        state,
      });
    }
    return bands;
  });

  protected readonly viewOnlyBand = computed(() => {
    const generations = Math.max(0, (this.meta()?.perLevel?.length ?? 1) - 1);
    if (generations <= 5) return null;
    return {
      y: 6 * Y_GAP + 8,
      height: (generations - 5) * Y_GAP,
      labelY: 6 * Y_GAP + 57,
    };
  });

  protected rateFor(level: number): number {
    const rate = (this.plan() ?? FALLBACK_PLAN).rates.find((r) => r.level === level);
    return rate?.percent ?? 0;
  }

  protected unlockRank(level: number): string {
    return this.ranks().find((r) => r.depth >= level)?.rank ?? 'a higher rank';
  }

  protected depthLabel(depth: number): string {
    return depth <= 1 ? 'Level 1' : `Levels 1–${depth}`;
  }

  protected levelRange(from: number, to: number): string {
    return from >= to ? `Level ${from}` : `Levels ${from}–${to}`;
  }

  /** Tidy-tree layout over the visible (uncollapsed, or all when searching) nodes. */
  protected readonly layout = computed(() => {
    const root = this.tree();
    if (!root) return null;
    const collapsed = this.searching() ? new Set<string>() : this.collapsed();
    const nodes: PositionedNode[] = [];
    const edges: TreeEdge[] = [];
    let leaf = 0;
    const walk = (node: NetworkNode, depthLevel: number, parent: PositionedNode | null): PositionedNode => {
      const positioned: PositionedNode = { ...node, x: 0, y: depthLevel * Y_GAP + 20, depth: depthLevel };
      const kids = collapsed.has(node.id) ? [] : (node.children ?? []);
      if (kids.length === 0) {
        positioned.x = leaf * X_GAP + 20 + LABEL_GUTTER;
        leaf += 1;
      } else {
        const placed = kids.map((k) => walk(k, depthLevel + 1, positioned));
        positioned.x = (placed[0].x + placed[placed.length - 1].x) / 2;
        for (const child of placed) {
          const px = positioned.x + NODE_W / 2;
          const py = positioned.y + NODE_H;
          const cx = child.x + NODE_W / 2;
          const cy = child.y;
          const my = (py + cy) / 2;
          edges.push({
            d: `M ${px} ${py} L ${px} ${my} L ${cx} ${my} L ${cx} ${cy}`,
            relationType: child.relationType,
          });
        }
      }
      nodes.push(positioned);
      return positioned;
    };
    walk(root, 0, null);
    const width = Math.max(leaf * X_GAP + 40 + LABEL_GUTTER, NODE_W + 40 + LABEL_GUTTER);
    const maxY = nodes.reduce((m, n) => Math.max(m, n.y), 0);
    return { nodes, edges, width, height: maxY + NODE_H + 40 };
  });

  protected readonly selected = computed(() => {
    const id = this.selectedId();
    if (!id) return null;
    return this.layout()?.nodes.find((n) => n.id === id) ?? null;
  });

  protected readonly matches = computed(() => {
    if (!this.searching()) return [];
    return (this.layout()?.nodes ?? []).filter((n) => this.isMatch(n));
  });

  protected readonly zoomLabel = computed(() => `${Math.round(this.zoom() * 100)}%`);

  /** Set after each data load — the next render fits the tree to the
   * visible width, so wide teams land scrollbar-free. Zooming in afterwards
   * still pans via the wrap (explicit exploration, not the default). */
  private needsFit = false;

  constructor() {
    afterNextRender(() => {
      if (this.needsFit) {
        this.needsFit = false;
        this.initialView();
      }
    });
  }

  protected rootLabel(): { name: string; surname: string; username: string } {
    return this.tree() ?? { username: '', name: '', surname: '' };
  }

  ngOnInit(): void {
    this.loadPlan();
    const me = this.auth.currentUser()?.id;
    if (me) {
      this.rootId.set(me);
      this.reload();
    } else {
      this.error.set('Session expired. Please sign in again.');
      this.loading.set(false);
    }
  }

  private loadPlan(): void {
    this.compensation.plan().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (res) => this.plan.set(res.data ?? null),
      error: () => this.plan.set(null),
    });
  }

  protected reload(): void {
    const root = this.rootId();
    if (!root) return;
    this.loading.set(true);
    this.error.set(null);
    this.network
      .tree(root, this.depth(), this.chain())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.tree.set(res.data.tree);
          this.meta.set(res.data.meta);
          this.collapsed.set(new Set());
          this.selectedId.set(null);
          this.matchIdx.set(0);
          this.panX.set(0);
          this.panY.set(0);
          this.needsFit = true;
          this.loading.set(false);
          this.refreshPresence(res.data.tree);
          window.setTimeout(() => {
            if (this.needsFit) {
              this.needsFit = false;
              this.initialView();
            }
          }, 0);
        },
        error: (err: ApiError) => {
          this.error.set(err.message);
          this.loading.set(false);
        },
      });
    this.uplineReady.set(false);
    this.network
      .upline(root, this.chain())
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
    this.selectedId.set(null);
    this.search.set('');
    this.matchIdx.set(0);
    this.resetView();
    this.reload();
  }

  protected back(): void {
    const parent = this.immediateUpline();
    if (parent) this.focus(parent.id);
  }

  protected backToMyTree(): void {
    const me = this.auth.currentUser()?.id;
    if (me) this.focus(me);
  }

  protected clearSelection(): void {
    this.selectedId.set(null);
  }

  protected select(node: PositionedNode): void {
    this.selectedId.set(node.id);
  }

  protected toggle(node: PositionedNode): void {
    if (node.children.length === 0) return;
    const next = new Set(this.collapsed());
    if (next.has(node.id)) {
      next.delete(node.id);
    } else {
      next.add(node.id);
    }
    this.collapsed.set(next);
  }

  protected isCollapsed(id: string): boolean {
    return !this.searching() && this.collapsed().has(id);
  }

  protected isMatch(node: PositionedNode): boolean {
    const q = this.search().trim().toLowerCase();
    if (!q) return false;
    return `${node.username} ${node.name} ${node.surname}`.toLowerCase().includes(q);
  }

  protected onSearch(value: string): void {
    this.search.set(value);
    this.matchIdx.set(0);
  }

  protected zoomIn(): void {
    this.zoom.set(Math.min(ZOOM_MAX, Math.round((this.zoom() + ZOOM_STEP) * 100) / 100));
  }

  protected zoomOut(): void {
    this.zoom.set(Math.max(ZOOM_MIN, Math.round((this.zoom() - ZOOM_STEP) * 100) / 100));
  }

  protected resetView(): void {
    this.zoom.set(1);
    this.panX.set(0);
    this.panY.set(0);
  }

  /** Scale the tree to the visible width. */
  /** Scale the tree to the visible width — a true overview. */
  protected fit(): void {
    const el = this.canvasWrap()?.nativeElement;
    const layout = this.layout();
    if (!el || !layout || layout.width <= 0) return;
    this.zoom.set(Math.min(1.5, Math.max(ZOOM_MIN, el.clientWidth / layout.width)));
    this.panX.set(0);
    this.panY.set(0);
  }

  /** Readable arrival view: keep nodes legible and centre narrow trees. */
  private initialView(): void {
    const el = this.canvasWrap()?.nativeElement;
    const layout = this.layout();
    if (!el || !layout || layout.width <= 0) return;
    const widthFit = el.clientWidth / layout.width;
    const zoom = Math.min(1.1, Math.max(0.78, widthFit));
    this.zoom.set(Math.round(zoom * 100) / 100);
    this.panX.set(0);
    this.panY.set(0);
  }

  /** Center a node in the viewport (transform is translate then scale). */
  protected centerOn(node: PositionedNode): void {
    const el = this.canvasWrap()?.nativeElement;
    if (!el) return;
    const z = Math.max(this.zoom(), 1);
    this.zoom.set(z);
    this.selectedId.set(node.id);
    this.panX.set(el.clientWidth / 2 / z - (node.x + NODE_W / 2));
    this.panY.set(Math.max(0, el.clientHeight / 2 / z - (node.y + NODE_H / 2)));
    el.focus({ preventScroll: true });
  }

  protected stepMatch(dir: 1 | -1): void {
    const list = this.matches();
    if (list.length === 0) return;
    const next = (this.matchIdx() + dir + list.length) % list.length;
    this.matchIdx.set(next);
    const node = list[next];
    if (node) this.centerOn(node);
  }

  protected expandAll(): void {
    this.collapsed.set(new Set());
  }

  protected collapseAll(): void {
    const root = this.tree();
    if (!root) return;
    const ids = new Set<string>();
    const walk = (node: NetworkNode): void => {
      if ((node.children ?? []).length > 0) {
        ids.add(node.id);
        node.children.forEach(walk);
      }
    };
    walk(root);
    this.collapsed.set(ids);
    this.selectedId.set(root.id);
  }

  protected onCanvasKey(event: KeyboardEvent): void {
    if (event.key === '+' || event.key === '=') {
      this.zoomIn();
      event.preventDefault();
    } else if (event.key === '-' || event.key === '_') {
      this.zoomOut();
      event.preventDefault();
    } else if (event.key === '0') {
      this.resetView();
      event.preventDefault();
    } else if (event.key === 'Escape') {
      this.selectedId.set(null);
    }
  }

  protected names(node: { name: string; surname: string; username: string }): string {
    return this.network.displayName(node);
  }

  protected relationLabel(node: PositionedNode | NetworkNode): string {
    if ('depth' in node && node.depth === 0) return 'Root';
    return node.relationType === 'placement' ? 'Campaign placement' : 'Referral';
  }

  protected isNodeLocked(node: PositionedNode): boolean {
    if (node.depth === 0) return false;
    return node.depth > this.rootDepth() && node.depth <= 5;
  }

  protected earningNote(node: PositionedNode): string {
    if (node.depth === 0) {
      return this.isSelf()
        ? 'This is you — the root of your network.'
        : 'This member is the root of the current view.';
    }
    if (node.depth > 5) return 'Beyond Level 5 — view only, no commission.';
    const earner = this.isSelf() ? 'You' : 'This member';
    if (node.depth > this.rootDepth()) {
      return `Locked — ${this.unlockRank(node.depth)} unlocks Level ${node.depth}. ${earner} cannot earn this level yet.`;
    }
    return `${earner} ${this.isSelf() ? 'earn' : 'earns'} Level ${node.depth} · ${this.rateFor(node.depth)}% from this member's purchases.`;
  }

  protected emptyLabel(): string {
    return 'No team yet — invite someone with your referral link or wait for a system-owned campaign placement.';
  }

  protected shortName(node: PositionedNode): string {
    const full = this.names(node);
    return full.length > 15 ? `${full.slice(0, 14)}…` : full;
  }

  protected shortSub(node: PositionedNode): string {
    const suffix = ` · ${node.childCount}`;
    const base = `@${node.username}${suffix}`;
    if (base.length <= 18) return base;
    return `@${node.username.slice(0, Math.max(0, 18 - suffix.length - 2))}…${suffix}`;
  }

  /** Same photo resolution as the shared avatar (absolute or legacy uploads). */
  protected avatarUrl(photo: string | null | undefined): string | null {
    const raw = String(photo ?? '').trim();
    if (!raw) return null;
    if (/^https?:\/\//i.test(raw)) return raw;
    return `${this.baseUrl}/uploads/${raw.replace(/^\/+/, '')}`;
  }

  protected avatarInitial(node: PositionedNode): string {
    const full = this.names(node).trim();
    return full ? full.charAt(0).toUpperCase() : '?';
  }

  /** One bulk presence lookup over every loaded member (cached 60s). */
  protected refreshPresence(root: NetworkNode | null): void {
    if (!root) return;
    const ids: string[] = [];
    const queue: NetworkNode[] = [root];
    while (queue.length > 0) {
      const node = queue.shift()!;
      ids.push(node.id);
      for (const child of node.children ?? []) queue.push(child);
    }
    this.presence
      .lookup(ids)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((map) => this.presenceMap.set({ ...this.presenceMap(), ...map }));
  }

  private refreshPresenceIds(ids: string[]): void {
    if (ids.length === 0) return;
    this.presence
      .lookup(ids)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((map) => this.presenceMap.update((current) => ({ ...current, ...map })));
  }

  protected presenceOf(id: string | null | undefined): PresenceStatus {
    if (!id) return null;
    return this.presence.statusOf(this.presenceMap()[id] ?? null);
  }

  protected presenceFill(status: PresenceStatus): string {
    return status === 'online' ? '#2e7d32' : '#d9a406';
  }

  protected nodeLabel(node: PositionedNode): string {
    const presence = this.presenceOf(node.id);
    const suffix = presence === 'online' ? ', online now' : presence === 'recent' ? ', active recently' : '';
    return `${this.names(node)}, ${node.commissionRank}, earns levels 1 to ${node.commissionDepth}${suffix}`;
  }

  protected rankColor(rank: string): string {
    const palette = RANK_FILL[this.themes.theme()] ?? RANK_FILL['light'] ?? {};
    return palette[rank] ?? palette['Partner'] ?? '#e8eaf6';
  }

  protected fill(node: PositionedNode): string {
    return this.rankColor(node.commissionRank);
  }
}
