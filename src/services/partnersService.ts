import axiosInstance from '../utils/AxiosInstance';

/**
 * MEL Partners (admin): the commission ledger, month-end statements and
 * payouts, alerts and the commission policy. Members themselves (name, phone,
 * link code) are still added on «فريق المبيعات».
 */

const BASE = '/partners/admin';
const unwrap = <T,>(response: unknown) => response as T;

export type PartnerType = 'FIELD_REP' | 'AFFILIATE' | 'INFLUENCER' | 'BUSINESS_PARTNER' | 'AGENCY' | 'REGIONAL_MANAGER';
export type PartnerStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'ACTIVE' | 'SUSPENDED' | 'TERMINATED';
export type CommissionStatus = 'PENDING' | 'UNDER_REVIEW' | 'APPROVED' | 'AVAILABLE' | 'PROCESSING' | 'PAID' | 'REJECTED' | 'REVERSED';
export type CommissionKind = 'SIGNUP' | 'SUBSCRIPTION' | 'ADJUSTMENT_UP' | 'ADJUSTMENT_DOWN' | 'REFUND_REVERSAL' | 'BONUS' | 'SALARY' | 'ADMIN_ADJUSTMENT';
export type StatementStatus = 'DRAFT' | 'APPROVED' | 'PROCESSING' | 'PAID' | 'FAILED' | 'CARRIED_OVER';

export interface Overview {
  month: string;
  partners: number;
  merchants: { registered: number; activated: number; paid: number };
  money: Partial<Record<CommissionStatus, number>>;
  openAlerts: number;
  statementsToHandle: number;
  /** Join page requests waiting for review. */
  joinRequests?: number;
}

export interface Partner {
  id: string;
  publicId: string | null;
  name: string;
  phone: string | null;
  code: string;
  link: string;
  note: string | null;
  type: PartnerType;
  status: PartnerStatus;
  homeGovernorate: string | null;
  workArea: string | null;
  payoutMethod: string | null;
  payoutAccount: string | null;
  monthlySalary: number;
  contractStart: string | null;
  contractEnd: string | null;
  trialDays: number | null;
  policyId: string | null;
  identityVerifiedAt: string | null;
  /** When they were added, or applied on the join page. */
  createdAt?: string;
  merchants: number;
  pending: number;
  approved: number;
  paid: number;
}

export type PartnerPatch = Partial<Pick<Partner, 'name' | 'phone' | 'note' | 'code' | 'type' | 'status' | 'homeGovernorate' | 'workArea' | 'payoutMethod' | 'payoutAccount' | 'monthlySalary' | 'contractStart' | 'contractEnd' | 'trialDays' | 'policyId'>>;

export interface MerchantRow {
  id: string;
  userId: string;
  how: string;
  codeUsed: string | null;
  registeredAt: string;
  eligibilityEndsAt: string;
  trialEndsAt: string | null;
  activatedAt: string | null;
  firstPaidAt: string | null;
  signupSettledAt: string | null;
  fraudConfirmedAt: string | null;
  activationException: boolean;
  policy: string;
  user: { id: string; name: string | null; phone: string | null };
  owner: { id: string; name: string; publicId: string | null };
  store: { name: string | null; subdomain: string | null; subscription: { plan: { name: string } | null; end_at: string } | null } | null;
  commission: Partial<Record<CommissionStatus, number>>;
}

export interface Entry {
  id: string;
  partnerId: string;
  merchantUserId: string | null;
  kind: CommissionKind;
  amount: number;
  status: CommissionStatus;
  effectiveAt: string;
  note: string | null;
  adminDecision: string | null;
  statementId: string | null;
  snapshot: Record<string, unknown>;
  partner: { name: string; publicId: string | null };
}

export interface Statement {
  id: string;
  partnerId: string;
  month: string;
  carriedIn: number;
  salary: number;
  signup: number;
  subscription: number;
  adjustmentsUp: number;
  adjustmentsDown: number;
  refunds: number;
  bonuses: number;
  adminAdjustments: number;
  total: number;
  paid: number;
  carriedOut: number;
  lateCount: number;
  status: StatementStatus;
  final: boolean;
  method: string | null;
  reference: string | null;
  invoiceKey: string | null;
  failureNote: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  paidAt: string | null;
  payoutDay: string;
  partner: { id: string; name: string; publicId: string | null; payoutMethod: string | null; payoutAccount: string | null; identityVerifiedAt: string | null };
}

export interface Alert {
  id: string;
  partnerId: string;
  merchantUserId: string | null;
  rule: string;
  details: Record<string, unknown>;
  status: 'OPEN' | 'CLEARED' | 'CONFIRMED';
  reason: string | null;
  objection: string | null;
  createdAt: string;
  partner: { id: string; name: string; publicId: string | null };
}

export interface PolicyValues {
  legacy: boolean;
  signupPercent: number;
  monthlyPercent: number;
  quarterlyPercent: number;
  yearlyPercent: number;
  renewalPercent: number;
  legacySubscriptionPercent: number;
  unpaidSignupAmount: number;
  eligibilityDays: number;
  trialDays: number;
  trialExtensionLimit: number;
  activation: { minProducts: number; requireStoreName: boolean; requireLogo: boolean; requireDelivery: boolean; requirePublished: boolean };
  payoutMinimum: number;
  holidays: string[];
  fraud: { dailySignups: number; sharedDeviceDays: number; refundsIn30Days: number; largeStatement: number };
}

export interface Policy {
  id: string;
  code: string;
  name: string;
  current: { id: string; version: number; effectiveFrom: string; values: PolicyValues } | null;
  versions: { id: string; version: number; effectiveFrom: string; createdBy: string | null; reason: string | null }[];
}

export interface AuditRow {
  id: string;
  adminName: string | null;
  adminId: string | null;
  action: string;
  entity: string;
  entityId: string | null;
  reason: string | null;
  createdAt: string;
}

/** Why an invitation did not go out on WhatsApp by itself. */
export type PartnerInviteReason =
  | 'not_set_up'
  | 'no_phone'
  | 'template_missing'
  | 'template_pending'
  | 'template_rejected'
  | 'no_credit'
  | 'no_permission'
  | 'failed';
export interface PartnerInviteResult {
  sent: boolean;
  reason?: PartnerInviteReason;
}

/** An Iraqi number as digits with the country code (9647…), or '' when unusable. */
export const iqPhoneDigits = (phone?: string | null) => {
  const digits = (phone ?? '').replace(/\D/g, '');
  const national = digits.startsWith('964') ? digits.slice(3) : digits.startsWith('0') ? digits.slice(1) : digits;
  return national.length >= 10 ? `964${national}` : '';
};

export const partnersService = {
  async overview(month?: string) {
    return unwrap<Overview>(await axiosInstance.get(`${BASE}/overview`, { params: { month } }));
  },
  async partners() {
    return unwrap<Partner[]>(await axiosInstance.get(`${BASE}/partners`));
  },
  /** Approving a join request (PENDING → ACTIVE) also sends their link on WhatsApp: see `whatsapp`. */
  async updatePartner(id: string, patch: PartnerPatch) {
    return unwrap<Partner & { whatsapp?: PartnerInviteResult }>(await axiosInstance.patch(`${BASE}/partners/${id}`, patch));
  },
  async createPartner(body: PartnerPatch & { name: string; type: PartnerType; sendInvite?: boolean }) {
    return unwrap<Partner & { whatsapp?: PartnerInviteResult }>(await axiosInstance.post(`${BASE}/partners`, body));
  },
  /** Sends the partner their link on WhatsApp from Mel's number (Warid). */
  async invite(id: string) {
    return unwrap<PartnerInviteResult>(await axiosInstance.post(`${BASE}/partners/${id}/invite`));
  },
  /** Whether invites go out on WhatsApp now (template on Warid and approved). */
  async inviteReadiness() {
    return unwrap<{ ready: boolean; reason?: PartnerInviteReason }>(await axiosInstance.get(`${BASE}/invite-whatsapp`));
  },
  async createPolicy(name: string, copyFrom?: string) {
    return unwrap<{ id: string; name: string }>(await axiosInstance.post(`${BASE}/policies`, { name, copyFrom }));
  },
  async verifyIdentity(id: string, verified: boolean, note: string) {
    await axiosInstance.post(`${BASE}/partners/${id}/identity`, { verified, note });
  },
  async adjust(id: string, body: { amount: number; kind: 'BONUS' | 'ADMIN_ADJUSTMENT'; reason: string }) {
    await axiosInstance.post(`${BASE}/partners/${id}/adjust`, body);
  },
  async merchants(partnerId?: string) {
    return unwrap<MerchantRow[]>(await axiosInstance.get(`${BASE}/merchants`, { params: { partnerId, take: 500 } }));
  },
  async moveMerchant(userId: string, partnerId: string, reason: string) {
    await axiosInstance.post(`${BASE}/merchants/${userId}/move`, { partnerId, reason });
  },
  async extendWindow(userId: string, until: string, reason: string) {
    await axiosInstance.post(`${BASE}/merchants/${userId}/extend-window`, { until, reason });
  },
  async activationException(userId: string, on: boolean, reason: string) {
    await axiosInstance.post(`${BASE}/merchants/${userId}/activation-exception`, { on, reason });
  },
  async reconcile(userId: string) {
    await axiosInstance.post(`${BASE}/merchants/${userId}/reconcile`);
  },
  async entries(params: { partnerId?: string; merchantUserId?: string; status?: CommissionStatus }) {
    return unwrap<Entry[]>(await axiosInstance.get(`${BASE}/entries`, { params: { ...params, take: 300 } }));
  },
  async decideEntry(id: string, decision: 'APPROVED' | 'REJECTED', reason: string) {
    await axiosInstance.post(`${BASE}/entries/${id}/decide`, { decision, reason });
  },
  async statements(month?: string) {
    return unwrap<Statement[]>(await axiosInstance.get(`${BASE}/statements`, { params: { month } }));
  },
  async closeMonth(month: string) {
    return unwrap<{ month: string; statements: number }>(await axiosInstance.post(`${BASE}/statements/close`, { month }));
  },
  async approveStatement(id: string) {
    await axiosInstance.post(`${BASE}/statements/${id}/approve`);
  },
  async payStatement(id: string, input: { method: string; reference: string; receipt?: File | null }) {
    const body = new FormData();
    body.append('method', input.method);
    body.append('reference', input.reference);
    if (input.receipt) body.append('receipt', input.receipt);
    await axiosInstance.post(`${BASE}/statements/${id}/pay`, body);
  },
  async failStatement(id: string, note: string) {
    await axiosInstance.post(`${BASE}/statements/${id}/fail`, { note });
  },
  async receipt(id: string) {
    return unwrap<{ url: string; name: string | null }>(await axiosInstance.get(`${BASE}/statements/${id}/receipt`));
  },
  async alerts(status?: Alert['status']) {
    return unwrap<Alert[]>(await axiosInstance.get(`${BASE}/alerts`, { params: { status } }));
  },
  async clearAlert(id: string, reason: string) {
    await axiosInstance.post(`${BASE}/alerts/${id}/clear`, { reason });
  },
  async confirmAlert(id: string, reason: string) {
    await axiosInstance.post(`${BASE}/alerts/${id}/confirm`, { reason });
  },
  async policies() {
    return unwrap<Policy[]>(await axiosInstance.get(`${BASE}/policies`));
  },
  async savePolicy(id: string, values: Partial<PolicyValues>, reason: string) {
    await axiosInstance.post(`${BASE}/policies/${id}/versions`, { values, reason });
  },
  async audit() {
    return unwrap<AuditRow[]>(await axiosInstance.get(`${BASE}/audit`, { params: { take: 200 } }));
  },
  async legacyImport(dryRun: boolean) {
    return unwrap<Record<string, unknown>>(await axiosInstance.post(`${BASE}/legacy-import`, { dryRun }));
  },
};

// ── Labels ───────────────────────────────────────────────────────────────

export const money = (n: number) => `${Math.round(n).toLocaleString('en-US')} د.ع`;
export const fmt = (n: number) => n.toLocaleString('en-US');

export const STATUS_LABEL: Record<CommissionStatus, string> = {
  PENDING: 'معلّقة',
  UNDER_REVIEW: 'قيد المراجعة',
  APPROVED: 'معتمدة',
  AVAILABLE: 'في كشف',
  PROCESSING: 'قيد الدفع',
  PAID: 'مدفوعة',
  REJECTED: 'مرفوضة',
  REVERSED: 'معكوسة',
};

export const KIND_LABEL: Record<CommissionKind, string> = {
  SIGNUP: 'تسجيل',
  SUBSCRIPTION: 'أول اشتراك',
  ADJUSTMENT_UP: 'تسوية +',
  ADJUSTMENT_DOWN: 'تسوية −',
  REFUND_REVERSAL: 'استرداد',
  BONUS: 'مكافأة',
  SALARY: 'راتب',
  ADMIN_ADJUSTMENT: 'تعديل إداري',
};

export const STATEMENT_LABEL: Record<StatementStatus, string> = {
  DRAFT: 'بانتظار الاعتماد',
  APPROVED: 'معتمد للدفع',
  PROCESSING: 'قيد الدفع',
  PAID: 'مدفوع',
  FAILED: 'فشل التحويل',
  CARRIED_OVER: 'مرحّل',
};

export const PARTNER_STATUS_LABEL: Record<PartnerStatus, string> = {
  PENDING: 'بانتظار',
  APPROVED: 'مقبول',
  REJECTED: 'مرفوض',
  ACTIVE: 'فعّال',
  SUSPENDED: 'موقوف',
  TERMINATED: 'منتهي',
};

export const PARTNER_TYPE_LABEL: Record<PartnerType, string> = {
  FIELD_REP: 'مندوب مبيعات',
  AFFILIATE: 'مسوّق',
  INFLUENCER: 'مؤثر',
  BUSINESS_PARTNER: 'شريك أعمال',
  AGENCY: 'وكالة',
  REGIONAL_MANAGER: 'مدير منطقة',
};

export const ALERT_LABEL: Record<string, string> = {
  SELF_REFERRAL: 'سجّل رقمه بنفسه',
  SHARED_DEVICE: 'نفس الجهاز لتاجر آخر',
  PLACEHOLDER_CATALOGUE: 'منتجات بصورة واحدة',
  UNUSUAL_PACE: 'تسجيلات كثيرة اليوم',
  REFUND_PATTERN: 'استردادات متكررة',
  LARGE_STATEMENT: 'كشف كبير',
};

export const errorMessage = (err: unknown, fallback: string) => {
  const message = (err as { response?: { data?: { message?: string | string[] } } })?.response?.data?.message;
  if (Array.isArray(message)) return message[0] ?? fallback;
  return message || fallback;
};

/** Current Baghdad month, `YYYY-MM`. */
export const thisMonth = () => new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 7);
export const shiftMonth = (month: string, by: number) => {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7);
};
const MONTHS = ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'];
export const monthLabel = (month: string) => {
  const [y, m] = month.split('-').map(Number);
  return `${MONTHS[m - 1]} ${y}`;
};
export const day = (iso: string | null | undefined) =>
  iso ? new Date(new Date(iso).getTime() + 3 * 3600_000).toISOString().slice(0, 10) : '—';

/** A policy in one short line: its name and the rates new merchants earn under it. */
export const policyLine = (p: Policy | undefined) => {
  if (!p) return 'القياسية';
  const v = p.current?.values;
  if (!v) return p.name;
  if (v.legacy) return `${p.name} · ${v.signupPercent}% + ${v.legacySubscriptionPercent}%`;
  return `${p.name} · ${v.signupPercent}% + ${v.monthlyPercent}/${v.quarterlyPercent}/${v.yearlyPercent}%`;
};
