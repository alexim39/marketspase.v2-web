
export type NavItem = {
  label: string;
  link?: string;
  external?: string;
  title?: string;
  permission?: string;
  icon?: string;
  /** Match the route exactly instead of treating it as a section prefix. */
  exact?: boolean;
  /** Nested submenu items. Depth is intentionally unlimited in the data model. */
  children?: NavItem[];
};

/** Backwards-compatible alias for leaf-like callers. */
export type NavLeaf = NavItem;

export type NavPrimary = NavItem & {
  key: string;
  icon: string;
  description?: string;
  section?: 'workspace' | 'connect' | 'account';
};

/**
 * Partner navigation — grouped by the jobs a partner actually does.
 *
 * The primary label is the hub link; the chevron opens the smaller set of
 * child destinations. Any child can declare its own `children` for a nested
 * submenu; the shell renders those recursively. Secondary tools and reports
 * live on each hub page rather than bloating the rail.
 */
export const NEW_NAV_PRIMARY: NavPrimary[] = [
  {
    key: 'home',
    label: 'Home',
    icon: 'home',
    link: '/dashboard',
    description: "Today's priorities",
    section: 'workspace',
    title: 'Home - what should I do today?',
    children: [
      { label: 'Getting started', link: '/dashboard/path', title: 'Your guided route to first earnings' },
    ],
  },
  {
    key: 'products',
    label: 'Products',
    icon: 'storefront',
    description: 'Shop, resell & supply',
    section: 'workspace',
    title: 'Shop, resell, supply products and manage your storefront',
    link: '/dashboard/products',
    children: [
      { label: 'Browse marketplace', link: '/dashboard/products', exact: true, title: 'Shop products for personal use or resale' },
      { label: 'Find products to resell', link: '/dashboard/products/resell', title: 'Choose approved products for your storefront and keep the margin' },
      { label: 'My store', link: '/dashboard/products/my-store', title: 'Performance, products and settings for your public shop' },
      { label: 'Store orders', link: '/dashboard/products/store-orders', title: 'Fulfil customer orders and track escrow' },
      { label: 'Store customers', link: '/dashboard/prospects/customer-leads', title: 'Customers who checked out in your store' },
      { label: 'My purchases', link: '/dashboard/products/order-history', title: 'Orders you placed, delivery and reorder' },
      {
        label: 'Products I supply',
        title: 'Products you own, upload and supply to other partners',
        children: [
          { label: 'List a new product', link: '/dashboard/products/sell', title: 'Upload a product for admin approval' },
          { label: 'Manage supplied products', link: '/dashboard/products/manage', title: 'Stock, sales and approvals for products you supply' },
        ],
      },
      { label: 'Buying & selling guides', link: '/dashboard/products/guides', title: 'How buying, resale, delivery and payouts work' },
    ],
  },
  {
    key: 'pipeline',
    label: 'Prospects',
    icon: 'person_search',
    description: 'Prospects & customers',
    section: 'workspace',
    title: 'Prospects, follow-ups and store customers',
    link: '/dashboard/pipeline',
    children: [
      { label: 'All prospects', link: '/dashboard/prospects/pipeline', title: 'Every prospect and their current stage' },
      { label: 'Follow-up reminders', link: '/dashboard/prospects/reminders', title: 'Follow-up promises due' },
      { label: 'Deal board', link: '/dashboard/prospects/board', title: 'Move deals forward' },
    ],
  },
  {
    key: 'team',
    label: 'Team',
    icon: 'groups',
    description: 'Partners & coaching',
    section: 'workspace',
    title: 'Your people and coaching',
    link: '/dashboard/team',
    children: [
      { label: 'Welcome new partners', link: '/dashboard/team/handoffs', title: 'Welcome every new partner' },
      { label: 'Activation queue', link: '/dashboard/mentorship/team/activation', title: 'Who needs you next' },
      { label: 'My partners', link: '/dashboard/mentorship/partners/my-partners', title: 'Your partners' },
      { label: 'Network tree', link: '/dashboard/network/tree', title: 'See who sits where in your team' },
    ],
  },
  {
    key: 'promote',
    label: 'Marketing',
    icon: 'campaign',
    description: 'Page, content & campaigns',
    section: 'workspace',
    title: 'Promote your page, content, campaigns and outreach',
    link: '/dashboard/promote',
    children: [
      { label: 'My public page', link: '/dashboard/settings/landing-page', title: 'Set up and share your public lead page' },
      { label: 'Content library', link: '/dashboard/resources/ads-contents', title: 'Texts and images to share' },
      { label: 'Prospecting guides', link: '/dashboard/resources/prospecting-contents', title: 'Scripts and frameworks' },
      { label: 'SMS Center', link: '/dashboard/messages/sms', title: 'Send and manage direct SMS' },
      { label: 'Partner campaigns', link: '/dashboard/campaigns', title: 'Fund central acquisition and receive activated partners' },
    ],
  },
  {
    key: 'wallet',
    label: 'Wallet',
    icon: 'payments',
    description: 'Money & commissions',
    section: 'workspace',
    title: 'Money and commissions',
    link: '/dashboard/wallet',
    children: [
      { label: 'Commissions & bonus', link: '/dashboard/compensation', title: 'Commissions and mentor bonus' },
      { label: 'Wallet history', link: '/dashboard/wallet/history', title: 'Every wallet credit and debit' },
      { label: 'Withdrawals & payout accounts', link: '/dashboard/settings/billing', title: 'Bank account, payouts and withdrawals' },
    ],
  },
  {
    key: 'learn',
    label: 'Learn',
    icon: 'school',
    description: 'Academy & progress',
    section: 'workspace',
    title: 'Academy and progress',
    link: '/dashboard/learn',
    children: [
      {
        label: 'Academy',
        title: 'Courses, tutorials and weekly lessons',
        children: [
          { label: 'Video of the week', link: '/dashboard/learn/video-of-the-week', title: 'Weekly briefing and reflection' },
          { label: 'Courses', link: '/dashboard/training/courses', title: 'Courses, bookmarks and recent learning' },
          { label: 'Tutorials', link: '/dashboard/training/tutorials', title: 'How-tos' },
        ],
      },
      { label: 'My progress', link: '/dashboard/progress', title: 'Your level journey' },
      { label: 'My goals', link: '/dashboard/goals', title: 'Your goals' },
    ],
  },
  {
    key: 'community',
    label: 'Community',
    icon: 'forum',
    description: 'Feed & events',
    section: 'connect',
    title: 'Talk, events and messages',
    link: '/dashboard/community',
    children: [
      { label: 'Community feed', link: '/dashboard/community/feed', title: 'Feed and recognition' },
      { label: 'Events', link: '/dashboard/community/events', title: 'Events' },
      { label: 'Messages', link: '/dashboard/messages', title: 'Messages' },
    ],
  },
  {
    key: 'more',
    label: 'Settings & support',
    icon: 'more_horiz',
    description: 'Account, trust & help',
    section: 'account',
    title: 'Account settings, verification, insights and help',
    link: '/dashboard/more',
    children: [
      {
        label: 'Profile & account',
        title: 'Your profile and appearance',
        children: [
          { label: 'Profile settings', link: '/dashboard/settings/profiles', title: 'Profile, contact details and security' },
          { label: 'Appearance', link: '/dashboard/settings/appearance', title: 'Light, dark or system theme' },
        ],
      },
      { label: 'Identity verification', link: '/dashboard/settings/verification', title: 'Identity status and verification' },
      { label: 'Compliance & data', link: '/dashboard/settings/trust', title: 'Identity, consent, statements and data controls' },
      { label: 'Notifications', link: '/dashboard/notifications/center', title: 'Alerts and notification settings' },
      { label: 'Insights', link: '/dashboard/insights', title: 'Your business insights' },
      { label: 'Help & support', link: '/dashboard/support/ticket', title: 'Support and about' },
    ],
  },
];
