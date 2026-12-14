import axiosInstance from '../utils/AxiosInstance';

/**
 * The Warid inbox (warid.chat) shown inside the admin.
 *
 * The owner saves Mel's Warid app once ("Connect with Warid"); then each team
 * member connects their own Warid seat, so their replies carry their name.
 * The app's secret and everyone's tokens stay on the server; this page only
 * ever gets a one-time embed link, good for two minutes, that opens a 12-hour
 * inbox session in an iframe.
 */
export interface WaridInboxStatus {
  hasApp: boolean;
  clientId: string;
  connected: boolean;
  workspaceName: string | null;
  /** The Warid account this member signed in with. */
  waridName: string | null;
  connectedAt: string | null;
}

export interface WaridSeat {
  memberId: string;
  memberName: string | null;
  waridName: string | null;
  waridEmail: string | null;
  connectedAt: string | null;
}

const BASE = '/warid-inbox/admin';

/** Where Warid sends the owner back after the consent screen. */
export const waridRedirectUri = () => `${window.location.origin}/dashboard/inbox`;

// The axios interceptor already unwraps `response.data`.
const unwrap = <T,>(res: unknown) => res as T;

export const waridInboxService = {
  async status() {
    return unwrap<WaridInboxStatus>(await axiosInstance.get(`${BASE}/status`));
  },

  async saveApp(input: { clientId: string; clientSecret?: string }) {
    return unwrap<WaridInboxStatus>(await axiosInstance.put(`${BASE}/app`, input));
  },

  /** The Warid consent page to send the owner to. */
  async connectUrl() {
    const res = unwrap<{ url: string }>(await axiosInstance.post(`${BASE}/connect`, { redirectUri: waridRedirectUri() }));
    return res.url;
  },

  async finishConnect(code: string, state: string) {
    return unwrap<WaridInboxStatus>(await axiosInstance.post(`${BASE}/callback`, { code, state }));
  },

  async disconnect() {
    return unwrap<WaridInboxStatus>(await axiosInstance.delete(`${BASE}/connection`));
  },

  /** Everyone's seats (owner and developers). */
  async seats() {
    return unwrap<WaridSeat[]>(await axiosInstance.get(`${BASE}/seats`));
  },

  async removeSeat(memberId: string) {
    return unwrap<WaridSeat[]>(await axiosInstance.delete(`${BASE}/seats/${memberId}`));
  },

  /** A one-time embed link; load it straight away. */
  async session(conversationId?: string) {
    return unwrap<{ url: string; expiresAt: string }>(
      await axiosInstance.post(`${BASE}/session`, conversationId ? { conversationId } : {}),
    );
  },
};
