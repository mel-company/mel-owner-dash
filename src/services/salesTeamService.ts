import axiosInstance from '../utils/AxiosInstance';

/**
 * Sales team invite links.
 *
 * Each member has a link `mel.iq/?ref=<code>`. The landing page remembers the
 * code, and the account that signs up through it (or a store-less account
 * that signs in through it) is credited to that member. First link wins.
 */
export const SALES_LINK_BASE = 'https://mel.iq/?ref=';

export const salesLink = (code: string) => `${SALES_LINK_BASE}${code}`;

export interface SalesStats {
  /** Browsers that opened the link (one per day each). */
  visitors: number;
  /** Accounts credited to the member. */
  accounts: number;
  /** …of which own a store. */
  withStore: number;
  /** …of which published their store. */
  published: number;
  /** …of which have a store on a plan that has not run out. */
  onPlan: number;
  /** …of which paid Mel at least once. */
  paid: number;
  /** IQD paid to Mel by those accounts, net of refunds. */
  revenue: number;
}

export interface SalesMember {
  id: string;
  name: string;
  phone: string | null;
  code: string;
  note: string | null;
  active: boolean;
  createdAt: string;
  stats: SalesStats;
}

export interface SalesAccount {
  id: string;
  name: string | null;
  phone: string | null;
  createdAt: string;
  attributedAt: string | null;
  member: { id: string; name: string; code: string } | null;
  paid: number;
  lastPaidAt: string | null;
  stores: Array<{
    id: string;
    name: string | null;
    subdomain: string | null;
    createdAt: string;
    published: boolean;
    plan: string | null;
    subscriptionStatus: 'ACTIVE' | 'INACTIVE' | 'EXPIRED' | 'CANCELLED' | null;
    subscriptionEndsAt: string | null;
  }>;
}

export interface SalesRange {
  from?: string;
  to?: string;
}

export interface SalesMemberInput {
  name?: string;
  phone?: string;
  code?: string;
  note?: string;
  active?: boolean;
}

const BASE = '/sales';

// The axios interceptor already unwraps `response.data`.
const unwrap = <T,>(response: unknown) => response as T;

export const salesTeamService = {
  async members(range: SalesRange): Promise<{ data: SalesMember[]; totals: SalesStats }> {
    return unwrap(await axiosInstance.get(`${BASE}/members`, { params: range }));
  },

  async accounts(params: SalesRange & { memberId?: string; page: number; pageSize: number }): Promise<{
    data: SalesAccount[];
    total: number;
    page: number;
    pageSize: number;
  }> {
    return unwrap(await axiosInstance.get(`${BASE}/accounts`, { params }));
  },

  async create(input: SalesMemberInput): Promise<SalesMember> {
    return unwrap(await axiosInstance.post(`${BASE}/members`, input));
  },

  async update(id: string, input: SalesMemberInput): Promise<void> {
    await axiosInstance.patch(`${BASE}/members/${id}`, input);
  },

  async remove(id: string): Promise<void> {
    await axiosInstance.delete(`${BASE}/members/${id}`);
  },

  /** Move an account to another member, or `null` to take it off the sales team. */
  async assign(userId: string, salesMemberId: string | null): Promise<void> {
    await axiosInstance.patch(`${BASE}/accounts/${userId}`, { salesMemberId });
  },
};
