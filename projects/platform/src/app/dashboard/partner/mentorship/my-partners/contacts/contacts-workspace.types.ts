/** Shared partner contact-book workspace state. */
export type ContactTab = 'overview' | 'prospects' | 'pipeline' | 'tools';

export type ContactAttentionFilter =
  | 'all'
  | 'attention'
  | 'unworked'
  | 'hot'
  | 'converted'
  | 'archived';

export type ContactSortMode = 'attention' | 'newest' | 'oldest' | 'stuck' | 'name';

export type ContactChannel = 'all' | 'link' | 'other';

export interface ContactsFilterData {
  status: string;
  channel: ContactChannel;
  sort: ContactSortMode;
}

export interface ContactSortOption {
  id: ContactSortMode;
  label: string;
  icon: string;
}

export const CONTACT_SORT_OPTIONS: ContactSortOption[] = [
  { id: 'attention', label: 'Needs attention first', icon: 'notification_important' },
  { id: 'stuck', label: 'Waiting longest', icon: 'schedule' },
  { id: 'newest', label: 'Newest first', icon: 'new_releases' },
  { id: 'oldest', label: 'Oldest first', icon: 'history' },
  { id: 'name', label: 'Name A–Z', icon: 'sort_by_alpha' },
];

export const CONTACT_SORT_LABEL: Record<ContactSortMode, string> = {
  attention: 'Needs attention first',
  stuck: 'Waiting longest',
  newest: 'Newest first',
  oldest: 'Oldest first',
  name: 'Name A–Z',
};
