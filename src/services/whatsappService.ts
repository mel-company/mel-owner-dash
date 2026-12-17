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
export type WhatsAppKind = 'test' | 'shopper_code' | 'team_invite' | 'partner_invite';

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
  /** The team member who sent it (tests and invites). */
  by: { id: string | null; name: string | null; avatar: string | null } | null;
}

export interface WhatsAppMessages {
  total: number;
  last24h: { sent: number; failed: number };
  items: WhatsAppMessage[];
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

  async messages(params: { kind?: string; status?: string; search?: string; take: number; skip: number }) {
    return unwrap<WhatsAppMessages>(await axiosInstance.get('/whatsapp-admin/messages', { params }));
  },
};
