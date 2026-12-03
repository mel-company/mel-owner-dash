import axiosInstance from '../utils/AxiosInstance';

export type AccountingTransactionType =
  | 'SUBSCRIPTION'
  | 'PAYMENT'
  | 'CREDITS'
  | 'INITIAL_SUBSCRIPTION'
  | 'RENEWAL'
  | 'CHANGE_PLAN'
  | 'DOMAIN_REGISTRATION'
  | string;

export type AccountingTransactionStatus =
  | 'PENDING'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'FAILED'
  | 'ACTIVE'
  | 'INACTIVE'
  | 'EXPIRED'
  | 'PAID'
  | 'REFUNDED'
  | 'PARTIALLY_REFUNDED'
  | string;

export interface AccountingTransaction {
  id: string;
  type: AccountingTransactionType;
  store?: {
    id: string;
    name: string | null;
  } | null;
  amount: number;
  date: string;
  status: AccountingTransactionStatus;
  method?: string | null;
  plan?: {
    id: string;
    name: string;
  } | null;
  provider?: string | null;
  /**
   * `bank | card | wallet`, decided by the server.
   *
   * Optional only so a client built against a newer server than it is talking
   * to does not crash; `describePaymentMethod` falls back to `bank`. The page
   * must not re-derive this — `method` and `provider` carry the *same* value,
   * so sniffing them was one signal counted twice.
   */
  methodCategory?: 'bank' | 'card' | 'wallet';
  /** The card network the gateway reported. `null` when it reported none. */
  paymentSystem?: string | null;
  maskedPan?: string | null;
  refundedAmount?: number;
  canRefund?: boolean;
  /** Set on a payment an operator recorded while renewing by hand. */
  manualRenewal?: {
    id: string;
    reason: string;
    note: string | null;
    hasInvoice: boolean;
  } | null;
}

export interface AccountingTransactionsResponse {
  data: AccountingTransaction[];
  total: number;
  page?: number;
  limit?: number;
}

export interface AccountingTransactionsParams {
  page?: number;
  limit?: number;
  search?: string;
  type?: string;
  status?: string;
  from?: string;
  to?: string;
  /**
   * Sent to the server, not applied here.
   *
   * These two used to be filtered on the client, over the one page it was
   * holding, while `total` and the pager counted the unfiltered table — so a
   * filter emptied page one and still offered five more.
   */
  method?: 'bank' | 'card' | 'wallet' | '';
  amount?: string;
}

export interface AccountingStats {
  /** Settled payments net of refunds — money that actually arrived. */
  totalRevenue: number;
  /** Unsettled checkouts opened in the last 72 hours. */
  pendingAmount: number;
  /** Counted over the whole table by the server, not over the current page. */
  pendingTransactions: number;
  /** Settled payments since 00:00 Baghdad on the 1st. */
  monthlyTransactions: number;
  averageTransaction: number;
  /**
   * List-price value of active/expired subscriptions no payment backs. Not
   * revenue; shown beside it. Optional for an older server.
   */
  unpaidSubscriptionsEstimate?: number;
  unpaidSubscriptionsCount?: number;
}

export type AccountingExportFormat = 'xlsx' | 'pdf';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export const accountingService = {
  getTransactions: async (params?: AccountingTransactionsParams): Promise<AccountingTransactionsResponse> => {
    const response = await axiosInstance.get<AccountingTransactionsResponse>('/accounting/transactions', { params });
    return response as unknown as AccountingTransactionsResponse;
  },

  getStats: async (): Promise<AccountingStats> => {
    const response = await axiosInstance.get<AccountingStats>('/accounting/stats');
    return response as unknown as AccountingStats;
  },

  /** Takes the same filters as the list, so the file matches the view. */
  exportTransactions: async (
    format: AccountingExportFormat,
    params?: Omit<AccountingTransactionsParams, 'page' | 'limit'>,
  ): Promise<void> => {
    const blob = (await axiosInstance.get('/accounting/transactions/export', {
      params: { ...params, format },
      responseType: 'blob',
    })) as unknown as Blob;

    const stamp = new Date().toISOString().slice(0, 10);
    const filename =
      format === 'pdf'
        ? `accounting-transactions-${stamp}.pdf`
        : `accounting-transactions-${stamp}.xlsx`;
    triggerDownload(blob, filename);
  },
};
