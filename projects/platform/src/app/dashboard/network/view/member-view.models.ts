/** Read-only member 360 shapes returned by `/v1/network/:id/member360`. */
export interface MemberIdentity {
  id: string;
  name: string;
  username: string | null;
  email: string | null;
  phone: string | null;
  state: string | null;
  role: string;
  commissionRank: string;
  commissionDepth: number;
  suspended: boolean;
  suspendReason: string | null;
  createdAt: string | null;
}

export interface MemberLogin {
  lastLoginAt: string | null;
  daysSinceLogin: number | null;
  neverSeen: boolean;
  loginCount: number;
  lastIp: string | null;
  lastAgent: string | null;
  dormant30: boolean;
}

export interface MemberTransaction {
  amount: number;
  kind: string;
  method: string;
  status: string;
  at: string | null;
}

export interface MemberMoney {
  balance: number;
  in30d: number | null;
  txCount: number | null;
  recent: MemberTransaction[];
}

export interface MemberGrowth {
  activeLeads: number | null;
  deposits: number | null;
}

export interface MemberJourney {
  level: string | null;
  rankAt: string | null;
}

export interface MemberUpline {
  id: string;
  name: string;
  username: string | null;
}

export interface MemberRisk {
  tone: 'warn' | 'bad' | string;
  label: string;
}

export interface Member360 {
  identity: MemberIdentity;
  login: MemberLogin;
  money: MemberMoney;
  growth: MemberGrowth;
  journey: MemberJourney;
  upline: MemberUpline | null;
  risks: MemberRisk[];
}
