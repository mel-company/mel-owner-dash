import axiosInstance from '../utils/AxiosInstance';

/**
 * «رسائل واتساب»: the WhatsApp templates on Mel's Warid channel and test
 * sends of them. Templates are made and edited on Warid, never here.
 */
export type WhatsAppReason =
  | 'not_set_up'
  | 'no_permission'
  | 'template_missing'
  | 'template_not_approved'
  | 'bad_params'
  | 'no_credit'
  | 'failed';

export interface WhatsAppTemplate {
  id: string | null;
  name: string;
  language: string;
  /** MARKETING, UTILITY or AUTHENTICATION. */
  category: string;
  /** APPROVED, PENDING, REJECTED, PAUSED or DISABLED. */
  status: string;
  rejectedReason: string | null;
  header: string | null;
  body: string;
  footer: string | null;
  /** One per value a send needs, in order: body, then header, then buttons. */
  vars: Array<{ key: string; part: string; example: string | null }>;
  buttons: Array<{ type: string; text: string; url?: string | null }>;
}

export interface WhatsAppChannel {
  id: string;
  name: string | null;
  /** Meta's messaging tier, e.g. TIER_250. */
  limit: string | null;
  /** GREEN, YELLOW or RED. */
  quality: string | null;
  canSend: string | null;
}

export interface WhatsAppTemplates {
  ready: boolean;
  reason: WhatsAppReason | null;
  channel: WhatsAppChannel | null;
  templates: WhatsAppTemplate[];
}

/** What made Mel send the message. */
export type WhatsAppKind = 'test' | 'shopper_code' | 'team_invite' | 'partner_invite' | 'login_code';

/** One WhatsApp message Mel sent (or tried to) from its number. */
export interface WhatsAppMessage {
  id: string;
  createdAt: string;
  kind: WhatsAppKind | string;
  template: string | null;
  language: string | null;
  to: string;
  /** Only kept for tests: other messages can carry links or codes. */
  params: string[];
  sent: boolean;
  reason: string | null;
  /** A sign-in code whose delivery can be asked live. */
  trackable?: boolean;
  /** The team member who sent it (tests and invites). */
  by: { id: string | null; name: string | null; avatar: string | null } | null;
}

export interface WhatsAppMessages {
  total: number;
  last24h: { sent: number; failed: number };
  items: WhatsAppMessage[];
}

/** Credit left: Warid in USD, OTPIQ in IQD; null when it can't be read. */
export interface WhatsAppBalances {
  warid: { creditUsd: number; low: boolean } | null;
  /** Why Warid's credit is missing (backend from 12-17 on). */
  waridError?: 'no_key' | 'key_refused' | 'unreachable' | 'no_credit' | null;
  otpiq: { creditIqd: number } | null;
}

/** Where a sign-in code is now. */
export interface WhatsAppDelivery {
  status: string | null;
  channel: string | null;
  cost: number | null;
}

/** A sign-in code as Warid recorded it (never the code itself). */
export interface WaridOtpCode {
  id: string;
  to: string | null;
  via: 'whatsapp' | 'sms' | null;
  from: 'own' | 'warid' | null;
  state: 'pending' | 'verified' | 'expired' | 'failed' | null;
  whatsappStatus: string | null;
  whatsappError: string | null;
  smsStatus: string | null;
  attempts: number | null;
  verifiedAt: string | null;
  createdAt: string | null;
}

/** One top-up (+) or charge (-) on Warid credit. */
export interface WaridCreditEntry {
  id: string;
  kind: string | null;
  amountUsd: number;
  balanceAfterUsd: number | null;
  count: number | null;
  note: string | null;
  createdAt: string | null;
}

/** Whether Warid's key is saved: only its last 4 characters come back. */
export interface WaridKeyState {
  saved: boolean;
  keyEnd: string | null;
  channelId: string | null;
}

export interface WaridPage<T> {
  items: T[];
  nextCursor: string | number | null;
}

// The axios interceptor already unwraps `response.data`.
const unwrap = <T,>(res: unknown) => res as T;

export const whatsappService = {
  async templates() {
    return unwrap<WhatsAppTemplates>(await axiosInstance.get('/whatsapp-admin/templates'));
  },

  async sendTest(input: { name: string; language: string; phone: string; params: string[] }) {
    return unwrap<{ sent: boolean; reason: WhatsAppReason | null; to: string }>(
      await axiosInstance.post('/whatsapp-admin/templates/test', input),
    );
  },

  async waridKey() {
    return unwrap<WaridKeyState>(await axiosInstance.get('/whatsapp-admin/warid-key'));
  },

  async saveWaridKey(input: { apiKey: string; channelId?: string }) {
    return unwrap<WaridKeyState>(await axiosInstance.put('/whatsapp-admin/warid-key', input));
  },

  async waridOtp(params: { filter?: string; to?: string; before?: string }) {
    return unwrap<WaridPage<WaridOtpCode>>(await axiosInstance.get('/whatsapp-admin/warid/otp', { params }));
  },

  async waridCreditHistory(params: { before?: string }) {
    return unwrap<WaridPage<WaridCreditEntry>>(await axiosInstance.get('/whatsapp-admin/warid/credit-history', { params }));
  },

  async balances() {
    return unwrap<WhatsAppBalances>(await axiosInstance.get('/whatsapp-admin/balances'));
  },

  async delivery(id: string) {
    return unwrap<WhatsAppDelivery>(await axiosInstance.get(`/whatsapp-admin/messages/${id}/delivery`));
  },

  async messages(params: { kind?: string; status?: string; search?: string; take: number; skip: number }) {
    return unwrap<WhatsAppMessages>(await axiosInstance.get('/whatsapp-admin/messages', { params }));
  },
};
