/**
 * Shared tutorial-area vocabulary.
 *
 * The partner library and the admin desk must speak the same eleven areas so
 * a video published from admin lands in the exact shelf members browse.
 */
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

export const TUTORIAL_AREAS: TutorialArea[] = [
  'Start',
  'Products',
  'Customers',
  'Prospects',
  'Wallet',
  'Team',
  'Promote',
  'Academy',
  'Community',
  'Account',
  'Ora',
];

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

export const tutorialAreaIcon = (area: TutorialArea): string =>
  TUTORIAL_AREA_META[area]?.icon ?? 'play_circle';

export const tutorialAreaBlurb = (area: TutorialArea): string =>
  TUTORIAL_AREA_META[area]?.blurb ?? '';
