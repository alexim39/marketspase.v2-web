import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClient } from '../http/api-client.service';
import { ApiEnvelope } from '../auth/auth.models';
import { viewsLabel } from '../ui/view-count';

export type TutorialArea =
  | 'Start'
  | 'Products'
  | 'Customers'
  | 'Prospects'
  | 'Wallet'
  | 'Team'
  | 'Promote'
  | 'Academy'
  | 'Community'
  | 'Account'
  | 'Ora';

export interface TutorialAreaMeta {
  icon: string;
  blurb: string;
}

export const TUTORIAL_AREA_META: Record<TutorialArea, TutorialAreaMeta> = {
  Start: { icon: 'rocket_launch', blurb: 'Setup, verification and your first launch' },
  Products: { icon: 'storefront', blurb: 'Catalog, resale, store and orders' },
  Customers: { icon: 'groups', blurb: 'Store customers and repeat buyers' },
  Prospects: { icon: 'person_search', blurb: 'Leads, follow-ups and deals' },
  Wallet: { icon: 'account_balance_wallet', blurb: 'Deposits, transfers and payouts' },
  Team: { icon: 'handshake', blurb: 'Partners, mentorship and activation' },
  Promote: { icon: 'campaign', blurb: 'Campaigns, content and outreach' },
  Academy: { icon: 'school', blurb: 'Courses, weekly video and progress' },
  Community: { icon: 'forum', blurb: 'Feed, events and messages' },
  Account: { icon: 'manage_accounts', blurb: 'Profile, security, KYC and alerts' },
  Ora: { icon: 'smart_toy', blurb: 'Your AI business partner' },
};

export const tutorialAreaIcon = (area: TutorialArea): string => TUTORIAL_AREA_META[area]?.icon ?? 'play_circle';
export const tutorialAreaBlurb = (area: TutorialArea): string => TUTORIAL_AREA_META[area]?.blurb ?? '';

export interface Tutorial {
  id: string;
  title: string;
  description: string;
  youtubeId: string;
  area: TutorialArea;
  order: number;
  /** Unique partner views recorded through the app. */
  viewCount: number;
  active: boolean;
}

export interface TutorialGroup {
  area: TutorialArea;
  items: Tutorial[];
}

export interface TutorialList {
  groups: TutorialGroup[];
  total: number;
}

export interface TutorialListEnvelope extends ApiEnvelope<TutorialList> {
  data: TutorialList;
}

export interface TutorialViewEnvelope extends ApiEnvelope<{ viewCount: number; counted: boolean }> {
  data: { viewCount: number; counted: boolean };
}

/** Backwards-compatible alias for the shared video view label. */
export const tutorialViewsLabel = viewsLabel;

/** Platform how-to library → backend `/v1/tutorials`. Fully typed. */
@Injectable({ providedIn: 'root' })
export class TutorialService {
  private readonly api = inject(ApiClient);

  list(): Observable<TutorialListEnvelope> {
    return this.api.get<TutorialListEnvelope>('v1/tutorials');
  }

  /** Record a play. The server counts one unique view per partner. */
  recordView(id: string): Observable<TutorialViewEnvelope> {
    return this.api.post<TutorialViewEnvelope>(`v1/tutorials/${encodeURIComponent(id)}/view`, {});
  }

  /** Admin desk. */
  adminList(): Observable<{ data: { items: Tutorial[] } }> {
    return this.api.get('v1/admin/tutorials');
  }

  create(payload: { url: string; title: string; description?: string; area?: TutorialArea; order?: number }): Observable<unknown> {
    return this.api.post('v1/admin/tutorials', payload);
  }

  update(id: string, patch: Partial<{ url: string; title: string; description: string; area: TutorialArea; order: number; active: boolean }>): Observable<unknown> {
    return this.api.patch(`v1/admin/tutorials/${id}`, patch);
  }

  remove(id: string): Observable<unknown> {
    return this.api.delete(`v1/admin/tutorials/${id}`);
  }
}
