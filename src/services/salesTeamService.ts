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
  /** Percent of the plan price when an account creates its store (trial included). */
  signupPercent: number;
  /** Percent of the plan price on the account's first paid renewal. */
  renewalPercent: number;
  /** Fixed pay per month, IQD. */
  monthlySalary: number;
  /** Where their pay is sent. */
  payoutAccount: string | null;
  createdAt: string;
  stats: SalesStats;
}

export interface SalesPayout {
  id: string;
  month: string;
  salary: number;
  commission: number;
  /** IQD actually transferred. */
  amount: number;
  note: string | null;
  hasInvoice: boolean;
  paidAt: string;
}

export interface SalesPayRow {
  member: Pick<
    SalesMember,
    'id' | 'name' | 'code' | 'active' | 'signupPercent' | 'renewalPercent' | 'monthlySalary' | 'payoutAccount'
  >;
  /** Stores created this month by their accounts. */
  signups: number;
  /** First paid renewals this month. */
  renewals: number;
  /** Plan prices the commission was taken of, IQD. */
  sales: number;
  salary: number;
  commission: number;
  total: number;
  /** Set once the month is marked paid; its figures are then frozen. */
  payout: SalesPayout | null;
}

export interface CommissionLine {
  id: string;
  kind: 'SIGNUP' | 'RENEWAL';
  accountName: string | null;
  storeName: string | null;
  planName: string | null;
  at: string;
  /** The plan price the percent is taken of. */
  base: number;
  percent: number;
  commission: number;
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
  signupPercent?: number;
  renewalPercent?: number;
  monthlySalary?: number;
  payoutAccount?: string;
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

  async payMonth(month: string): Promise<{ month: string; data: SalesPayRow[] }> {
    return unwrap(await axiosInstance.get(`${BASE}/pay`, { params: { month } }));
  },

  async payLines(memberId: string, month: string): Promise<CommissionLine[]> {
    const result = unwrap<{ data: CommissionLine[] }>(
      await axiosInstance.get(`${BASE}/pay/${memberId}/lines`, { params: { month } }),
    );
    return result.data ?? [];
  },

  /** Mark a month paid. Multipart so the receipt can ride along. */
  async createPayout(input: { memberId: string; month: string; amount?: number; note?: string; invoice?: File | null }): Promise<SalesPayout> {
    const body = new FormData();
    body.append('memberId', input.memberId);
    body.append('month', input.month);
    if (input.amount !== undefined) body.append('amount', String(input.amount));
    if (input.note) body.append('note', input.note);
    if (input.invoice) body.append('invoice', input.invoice);
    return unwrap(await axiosInstance.post(`${BASE}/payouts`, body));
  },

  async deletePayout(id: string): Promise<void> {
    await axiosInstance.delete(`${BASE}/payouts/${id}`);
  },

  async payoutInvoice(id: string): Promise<{ url: string; name: string | null }> {
    return unwrap(await axiosInstance.get(`${BASE}/payouts/${id}/invoice`));
  },
};
