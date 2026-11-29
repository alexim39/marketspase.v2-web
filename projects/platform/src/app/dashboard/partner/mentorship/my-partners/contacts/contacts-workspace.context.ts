import { PartnerInterface } from '../../../../../_common/services/partner.service';
import { ContactListStats, ProspectContact } from './contacts.service';
import { ContactAttentionFilter } from './contacts-workspace.types';

export type ContactTone = 'neutral' | 'warn' | 'info' | 'hot' | 'ok' | 'muted';

export interface QuickSegment {
  id: ContactAttentionFilter;
  label: string;
  count: number;
}

export interface PipelineSegment {
  id: ContactAttentionFilter;
  label: string;
  count: number;
  icon: string;
  tone: ContactTone;
  hint: string;
}

export interface ContactsWorkspaceData {
  myPartner: PartnerInterface | null;
  ownerId: string;
  canViewContact: boolean;
  loading: boolean;
  loadingList: boolean;
  error: string | null;
  listError: string | null;
  contactsReady: boolean;
  responded: boolean;
  stats: ContactListStats;
  total: number;
  items: ProspectContact[];
}

/** Server-fed display model shared by every partner prospect view. */
export interface ContactsWorkspaceContext {
  myPartner: PartnerInterface | null;
  ownerId: string;
  ownerName: string;
  ownerHandle: string;
  ownerRank: string;
  ownerInitials: string;
  backLink: string;
  canViewContact: boolean;
  loading: boolean;
  loadingList: boolean;
  error: string | null;
  listError: string | null;
  contactsReady: boolean;
  responded: boolean;
  stats: ContactListStats;
  total: number;
  items: ProspectContact[];
  activeCount: number;
  healthyCount: number;
  healthPercent: number;
  healthTone: ContactTone;
  healthHeadline: string;
  healthDetail: string;
  quickSegments: QuickSegment[];
  pipelineSegments: PipelineSegment[];
}

export function buildContactsWorkspaceContext(data: ContactsWorkspaceData): ContactsWorkspaceContext {
  const owner = data.myPartner;
  const stats = data.stats;
  const ownerName = owner
    ? `${owner.name ?? ''} ${owner.surname ?? ''}`.trim() || owner.username || 'Partner'
    : 'Prospect book';
  const ownerHandle = owner?.username ? `@${owner.username}` : 'Partner prospect book';
  const ownerParts = ownerName.split(/\s+/).filter(Boolean);
  const ownerInitials = ownerParts.length
    ? (ownerParts[0][0] + (ownerParts.length > 1 ? ownerParts[ownerParts.length - 1][0] : '')).toUpperCase()
    : '?';

  const activeCount = Math.max(0, stats.total - stats.converted - stats.archived);
  const healthyCount = Math.max(0, activeCount - stats.attention);
  const healthPercent = activeCount ? Math.round((healthyCount / activeCount) * 100) : 0;
  const healthTone: ContactTone = stats.attention > 0 ? 'warn' : 'ok';
  const healthHeadline = !stats.total
    ? 'No prospects in this book yet'
    : !activeCount
      ? 'No active prospects to coach'
      : !stats.attention
        ? 'Every active prospect is on track'
        : `${healthyCount} of ${activeCount} active prospects on track`;
  const healthDetail = !stats.total
    ? 'Share the partner lead page or open the prospect book once contacts arrive.'
    : !activeCount
      ? 'Converted and archived contacts stay here as a record of the work.'
      : !stats.attention
        ? 'Nothing has gone quiet. Keep the next follow-up booked.'
        : `${stats.attention} prospect${stats.attention === 1 ? '' : 's'} need a next step. Start with the ones waiting longest.`;

  const quickSegments: QuickSegment[] = [
    { id: 'all', label: 'All', count: stats.total },
    { id: 'attention', label: 'Needs you', count: stats.attention },
    { id: 'unworked', label: 'New', count: stats.unworked },
    { id: 'hot', label: 'Hot', count: stats.hot },
    { id: 'converted', label: 'Won', count: stats.converted },
    { id: 'archived', label: 'Archived', count: stats.archived },
  ];

  const pipelineSegments: PipelineSegment[] = [
    { id: 'all', label: 'All prospects', count: stats.total, icon: 'groups', tone: 'neutral', hint: 'Everyone in the book' },
    { id: 'attention', label: 'Needs attention', count: stats.attention, icon: 'notification_important', tone: 'warn', hint: 'Quiet 7+ days or new 2+ days' },
    { id: 'unworked', label: 'Unworked', count: stats.unworked, icon: 'fiber_new', tone: 'info', hint: 'Still sitting at New Prospect' },
    { id: 'hot', label: 'Hot', count: stats.hot, icon: 'local_fire_department', tone: 'hot', hint: 'Interested, closing or booked' },
    { id: 'converted', label: 'Converted', count: stats.converted, icon: 'verified', tone: 'ok', hint: 'Members and partners won' },
    { id: 'archived', label: 'Archived', count: stats.archived, icon: 'inventory_2', tone: 'muted', hint: 'Not interested or inactive' },
  ];

  return {
    myPartner: owner,
    ownerId: data.ownerId || String(owner?._id ?? ''),
    ownerName,
    ownerHandle,
    ownerRank: owner?.commissionRank || 'Partner',
    ownerInitials,
    backLink: data.ownerId
      ? `/dashboard/mentorship/partners/my-partners/detail/${data.ownerId}`
      : '/dashboard/mentorship/partners/my-partners',
    canViewContact: data.canViewContact,
    loading: data.loading,
    loadingList: data.loadingList,
    error: data.error,
    listError: data.listError,
    contactsReady: data.contactsReady,
    responded: data.responded,
    stats,
    total: data.total,
    items: data.items,
    activeCount,
    healthyCount,
    healthPercent,
    healthTone,
    healthHeadline,
    healthDetail,
    quickSegments,
    pipelineSegments,
  };
}
