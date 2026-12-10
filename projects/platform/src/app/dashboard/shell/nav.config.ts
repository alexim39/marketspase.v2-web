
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
      { label: 'My launch path', link: '/dashboard/path', title: 'Your guided route to first earnings' },
    ],
  },
  {
    key: 'products',
    label: 'Products',
    icon: 'storefront',
    description: 'Shop, sell & store',
    section: 'workspace',
    title: 'Shop products, sell your own and manage your store',
    link: '/dashboard/products',
    children: [
      { label: 'Browse products', link: '/dashboard/products', exact: true, title: 'Shop products for personal use or resale' },
      {
        label: 'My products',
        title: 'Products you sell on MarketSpase',
        children: [
          { label: 'Sell a product', link: '/dashboard/products/sell', title: 'Upload a product for admin approval' },
          { label: 'Manage products', link: '/dashboard/products/manage', title: 'Stock, sales and inventory for products you uploaded' },
        ],
      },
      {
        label: 'My store',
        title: 'Your public storefront and customer orders',
        children: [
          { label: 'Storefront', link: '/dashboard/products/my-store', title: 'Publish and manage your public shop' },
          { label: 'Store orders', link: '/dashboard/products/store-orders', title: 'Fulfil customer orders and track escrow' },
        ],
      },
      { label: 'Resell products', link: '/dashboard/products/resell', title: 'Partner pricing and resale margin' },
      { label: 'My purchases', link: '/dashboard/products/order-history', title: 'Orders you placed, delivery and reorder' },
      { label: 'Product guides', link: '/dashboard/products/guides', title: 'Buying, delivery and product care' },
    ],
  },
  {
    key: 'pipeline',
    label: 'Pipeline',
    icon: 'person_search',
    description: 'Leads & follow-ups',
    section: 'workspace',
    title: 'Follow-ups, deals and leads',
    link: '/dashboard/pipeline',
    children: [
      { label: 'Lead pipeline', link: '/dashboard/prospects/pipeline', title: 'Lead pipeline list' },
      { label: 'Reminders', link: '/dashboard/prospects/reminders', title: 'Follow-up promises due' },
      { label: 'Deal board', link: '/dashboard/prospects/board', title: 'Move deals forward' },
    ],
  },
  {
    key: 'customer-leads',
    label: 'Customer leads',
    icon: 'groups',
    description: 'Store customers',
    section: 'workspace',
    title: 'Customers who checked out in your store',
    link: '/dashboard/prospects/customer-leads',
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
      { label: 'New member tasks', link: '/dashboard/team/handoffs', title: 'Welcome every new partner' },
      { label: 'Activation', link: '/dashboard/mentorship/team/activation', title: 'Who needs you next' },
      { label: 'Partner acquisition', link: '/dashboard/campaigns', title: 'Fund central acquisition and receive activated partners' },
      { label: 'My partners', link: '/dashboard/mentorship/partners/my-partners', title: 'Your partners' },
      { label: 'Team tree', link: '/dashboard/network/tree', title: 'Tree view' },
    ],
  },
  {
    key: 'promote',
    label: 'Promote',
    icon: 'campaign',
    description: 'Page & outreach',
    section: 'workspace',
    title: 'Promote your page, content and outreach',
    link: '/dashboard/promote',
    children: [
      { label: 'Content library', link: '/dashboard/resources/ads-contents', title: 'Texts and images to share' },
      { label: 'Prospecting guides', link: '/dashboard/resources/prospecting-contents', title: 'Scripts and frameworks' },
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
      { label: 'Compensation', link: '/dashboard/compensation', title: 'Commissions and mentor bonus' },
      { label: 'Transactions', link: '/dashboard/wallet/history', title: 'Ledger' },
      { label: 'Billing & withdrawals', link: '/dashboard/settings/billing', title: 'Bank account, payouts and withdrawals' },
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
      { label: 'Progress', link: '/dashboard/progress', title: 'Level journey' },
      { label: 'Goals', link: '/dashboard/goals', title: 'Goals' },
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
      { label: 'Feed', link: '/dashboard/community/feed', title: 'Feed and recognition' },
      { label: 'Events', link: '/dashboard/community/events', title: 'Events' },
      { label: 'Messages', link: '/dashboard/messages', title: 'Messages' },
    ],
  },
  {
    key: 'more',
    label: 'More',
    icon: 'more_horiz',
    description: 'Settings & support',
    section: 'account',
    title: 'Account settings, communication, insights and help',
    link: '/dashboard/more',
    children: [
      {
        label: 'Account & profile',
        title: 'Your profile, appearance and public page',
        children: [
          { label: 'Profile settings', link: '/dashboard/settings/profiles', title: 'Profile, contact details and security' },
          { label: 'Appearance', link: '/dashboard/settings/appearance', title: 'Light, dark or system theme' },
          { label: 'Personal page', link: '/dashboard/settings/landing-page', title: 'Set up your public lead page' },
        ],
      },
      {
        label: 'Identity & trust',
        title: 'Verification and compliance',
        children: [
          { label: 'Verification & KYC', link: '/dashboard/settings/verification', title: 'Identity status and verification' },
          { label: 'Trust & compliance', link: '/dashboard/settings/trust', title: 'Identity, consent, statements and data controls' },
        ],
      },
      {
        label: 'Communication',
        title: 'Notifications and direct messages',
        children: [
          { label: 'Notifications', link: '/dashboard/notifications/center', title: 'Alerts and notification settings' },
          { label: 'SMS Center', link: '/dashboard/messages/sms', title: 'Send and manage direct SMS' },
        ],
      },
      { label: 'Insights', link: '/dashboard/insights', title: 'Your business insights' },
      { label: 'Help & support', link: '/dashboard/support/ticket', title: 'Support and about' },
    ],
  },
];
