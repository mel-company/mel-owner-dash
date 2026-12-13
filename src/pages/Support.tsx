import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useLocation } from 'react-router-dom';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Code2,
  Download,
  FileText,
  Headphones,
  MessageCircle,
  Pencil,
  Plus,
  Search,
  Send,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  supportTicketsService,
  type SupportTicket,
  type CreateTicketRequest,
  type SupportTicketStoreOption,
  type SupportTicketAttachment,
  TicketPriorityEnum,
  TicketStatusEnum,
  TicketTypeEnum,
  DepartmentEnum,
  TicketSourceEnum,
} from '../services/supportTicketsService';
import { supportMessagesService, type SupportMessage } from '../services/supportMessagesService';
import { useSupportUnread } from '../contexts/SupportUnreadContext';
import { markTicketReadLocally } from '../utils/supportUnread';
import {
  CardTable,
  DrawerFooter,
  DrawerForm,
  ModalCancelButton,
  ModalOverlay,
  PageHeader,
  PrimaryActionButton,
  Spinner,
} from '@/components/dashboard';
import { useModalClose, usePending } from '@/components/dashboard/modal-state';
import { cn } from '@/lib/utils';

type TicketFilters = {
  status: string;
  priority: string;
  department: string;
  search: string;
};

type ModalMode = 'create' | 'details' | null;

const defaultTicketForm: CreateTicketRequest = {
  title: '',
  description: '',
  priority: TicketPriorityEnum.HIGH,
  type: TicketTypeEnum.SUPPORT,
  department: DepartmentEnum.IT,
};

const pageSizeOptions = [10, 20, 50];

const Support = () => {
  const location = useLocation();
  const isDeveloperPage = location.pathname.includes('/developer');
  const pageTitle = isDeveloperPage ? 'مطور النظام' : 'الدعم الفني';
  const pageDescriptionLabel = isDeveloperPage ? 'قائمة مطور النظام' : 'قائمة الدعم الفني';
  const listTitle = isDeveloperPage ? 'قائمة تذاكر مطور النظام' : 'قائمة تذاكر الدعم الفني';
  const PageTitleIcon = isDeveloperPage ? Code2 : Headphones;

  const { setUnreadTotal, refreshUnreadTotal } = useSupportUnread();
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>('');
  const [modalMode, setModalMode] = useState<ModalMode>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [selectedTicket, setSelectedTicket] = useState<SupportTicket | null>(null);
  const [ticketToDelete, setTicketToDelete] = useState<SupportTicket | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [attachments, setAttachments] = useState<SupportTicketAttachment[]>([]);
  const [ticketStores, setTicketStores] = useState<SupportTicketStoreOption[]>([]);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [reply, setReply] = useState('');
  const [replySending, setReplySending] = useState(false);
  const [replyError, setReplyError] = useState('');
  const [customerNotify, setCustomerNotify] = useState<{
    chatUrl: string;
    whatsappUrl: string | null;
  } | null>(null);
  const [ticketUnreadMap, setTicketUnreadMap] = useState<Record<string, number>>({});
  const [filters, setFilters] = useState<TicketFilters>({
    status: '',
    priority: '',
    department: '',
    search: '',
  });
  const [draftFilters, setDraftFilters] = useState<TicketFilters>({
    status: '',
    priority: '',
    department: '',
    search: '',
  });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  /** Matches for the current filter, from the server — what the pager counts. */
  const [total, setTotal] = useState(0);
  /**
   * Queue-wide counts from the server, independent of the filter. The cards
   * used to count the first 100 loaded tickets, which went wrong past 100
   * tickets and changed with every filter.
   */
  const [ticketStats, setTicketStats] = useState<{
    all?: number;
    open?: number;
    closed?: number;
  }>({});
  const [formData, setFormData] = useState<CreateTicketRequest>(defaultTicketForm);
  const selectedTicketIdRef = useRef<string | null>(null);
  const lastMessageIdRef = useRef<string | null>(null);

  useEffect(() => {
    fetchTicketStores();
  }, []);

  useEffect(() => {
    selectedTicketIdRef.current = selectedTicket?.id || null;
  }, [selectedTicket?.id]);

  const fetchTickets = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      setError('');
      // Paginated and filtered on the server: the page used to load the
      // first 100 tickets and filter/paginate those, so anything older was
      // unreachable.
      const response = await supportTicketsService.getAllSystemTickets({
        page,
        limit: pageSize,
        status: filters.status || undefined,
        search: filters.search.trim() || undefined,
        priority: filters.priority || undefined,
        department: filters.department || undefined,
      });
      const list = response.data || [];
      setTickets(list);
      setTotal(response.total ?? list.length);
      const sum = (...values: Array<number | undefined>) =>
        values.every((value) => typeof value === 'number')
          ? values.reduce<number>((acc, value) => acc + (value ?? 0), 0)
          : undefined;
      setTicketStats({
        all: response.allTickets,
        open: response.openTickets,
        closed: sum(response.closedTickets, response.resolvedTickets, response.cancelledTickets),
      });
      // Deleting the last ticket on the last page leaves an empty page.
      const lastPage = Math.max(1, Math.ceil((response.total ?? 0) / pageSize));
      if (list.length === 0 && page > lastPage) setPage(lastPage);

      const nextMap: Record<string, number> = {};
      list.forEach((ticket) => {
        nextMap[ticket.id] = getTicketUnreadCount(ticket);
      });
      setTicketUnreadMap(nextMap);

      const apiUnread = await supportMessagesService.getSystemUnreadCount();
      setUnreadTotal(apiUnread);
    } catch (err) {
      setError('فشل في جلب تذاكر الدعم. يرجى المحاولة مرة أخرى.');
      console.error('Error fetching tickets:', err);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [page, pageSize, filters.search, filters.status, filters.priority, filters.department, setUnreadTotal]);

  // Refetch whenever the page or a filter changes; typing in the search box
  // is debounced so each keystroke is not a request.
  useEffect(() => {
    const timer = window.setTimeout(() => fetchTickets(), 300);
    return () => window.clearTimeout(timer);
  }, [fetchTickets]);

  const fetchTicketStores = useCallback(async () => {
    try {
      const response = await supportTicketsService.getSystemTicketStores({ page: 1, limit: 20 });
      setTicketStores(response.data || []);
    } catch (err) {
      console.error('Error fetching ticket stores:', err);
    }
  }, []);

  const clearTicketUnread = useCallback((ticketId: string) => {
    setTicketUnreadMap((current) => ({ ...current, [ticketId]: 0 }));
    setTickets((current) => current.map((ticket) => (
      ticket.id === ticketId
        ? { ...ticket, unreadCount: 0, unreadMessages: 0, unread_count: 0 }
        : ticket
    )));
  }, []);

  const markTicketRead = useCallback(async (ticketId: string) => {
    markTicketReadLocally(ticketId);
    clearTicketUnread(ticketId);
    try {
      const remaining = await supportMessagesService.markSystemTicketRead(ticketId);
      setUnreadTotal(remaining);
      await refreshUnreadTotal();
    } catch (err) {
      console.error('Error marking ticket as read:', err);
      refreshUnreadTotal();
    }
  }, [clearTicketUnread, refreshUnreadTotal, setUnreadTotal]);

  const loadTicketMessages = useCallback(async (ticketId: string) => {
    const messagesResponse = await supportMessagesService.getSystemTicketMessages(ticketId, { limit: 100 });
    const nextMessages = messagesResponse.data || [];
    setMessages(nextMessages);
    lastMessageIdRef.current = nextMessages[nextMessages.length - 1]?.id || null;
    return nextMessages;
  }, []);

  const pollTicketMessages = useCallback(async (ticketId: string) => {
    const afterId = lastMessageIdRef.current || undefined;
    const messagesResponse = await supportMessagesService.getSystemTicketMessages(ticketId, {
      afterId,
      limit: 50,
    });
    const incoming = messagesResponse.data || [];
    if (incoming.length === 0) return [];

    setMessages((current) => {
      const existingIds = new Set(current.map((item) => item.id));
      const unique = incoming.filter((item) => !existingIds.has(item.id));
      if (unique.length === 0) return current;
      const merged = [...current, ...unique];
      lastMessageIdRef.current = merged[merged.length - 1]?.id || lastMessageIdRef.current;
      return merged;
    });

    const hasIncomingStoreMessage = incoming.some((message) => (
      message.senderType === 'STORE_USER' || message.senderType === 'CUSTOMER' || message.senderType === 'USER'
    ));
    if (hasIncomingStoreMessage) {
      await markTicketRead(ticketId);
    }

    return incoming;
  }, [markTicketRead]);

  useEffect(() => {
    if (modalMode !== 'details' || !selectedTicket) return;

    const timer = window.setInterval(async () => {
      try {
        await pollTicketMessages(selectedTicket.id);
      } catch (err) {
        console.error('Error polling ticket messages:', err);
      }
    }, 3000);

    return () => window.clearInterval(timer);
  }, [modalMode, selectedTicket, pollTicketMessages]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (selectedTicketIdRef.current) return;
      fetchTickets(true);
    }, 20000);
    return () => window.clearInterval(timer);
  }, [fetchTickets]);

  const openCreateModal = () => {
    resetForm();
    setSelectedFiles([]);
    setModalMode('create');
  };

  const openTicketDetails = async (ticket: SupportTicket) => {
    setSelectedTicket(ticket);
    setModalMode('details');
    setMessages([]);
    setAttachments([]);
    setReply('');
    setReplyError('');
    setCustomerNotify(null);
    lastMessageIdRef.current = null;

    try {
      await loadTicketMessages(ticket.id);
      await markTicketRead(ticket.id);
    } catch (err) {
      console.error('Error fetching ticket messages:', err);
    }

    try {
      const attachmentsResponse = await supportTicketsService.getTicketAttachments(ticket.id);
      setAttachments(attachmentsResponse || []);
    } catch (err) {
      console.error('Error fetching ticket attachments:', err);
      setAttachments([]);
    }
  };

  const closeDrawer = () => {
    setModalMode(null);
    setSelectedTicket(null);
    setMessages([]);
    setAttachments([]);
    setSelectedFiles([]);
    setReply('');
    lastMessageIdRef.current = null;
  };

  const handleCreateTicket = async (e: FormEvent) => {
    e.preventDefault();
    try {
      setError('');
      const ticket = await supportTicketsService.createSystemTicket(formData);
      if (selectedFiles.length > 0) {
        await supportTicketsService.uploadTicketAttachments(ticket.id, selectedFiles);
      }
      setModalMode(null);
      setSelectedFiles([]);
      resetForm();
      fetchTickets();
    } catch (err) {
      setError('فشل في إنشاء التذكرة. يرجى المحاولة مرة أخرى.');
      console.error('Error creating ticket:', err);
    }
  };

  const handleUploadAttachments = async (files: FileList | File[]) => {
    if (!selectedTicket || files.length === 0) return;
    try {
      const uploaded = await supportTicketsService.uploadTicketAttachments(selectedTicket.id, files);
      setAttachments((current) => [...current, ...uploaded]);
    } catch (err) {
      setError('فشل في رفع المرفقات.');
      console.error('Error uploading attachments:', err);
    }
  };

  const handleRepairAttachments = async () => {
    if (!selectedTicket) return;
    try {
      setError('');
      await supportTicketsService.repairTicketAttachments(selectedTicket.id);
      const attachmentsResponse = await supportTicketsService.getTicketAttachments(selectedTicket.id);
      setAttachments(attachmentsResponse || []);
    } catch (err) {
      setError('فشل في إصلاح المرفقات. قد تحتاج إعادة رفع الملف.');
      console.error('Error repairing attachments:', err);
    }
  };

  const handleDeleteAttachment = async (attachmentId: string) => {
    if (!selectedTicket) return;
    try {
      await supportTicketsService.deleteTicketAttachment(selectedTicket.id, attachmentId);
      setAttachments((current) => current.filter((attachment) => attachment.id !== attachmentId));
    } catch (err) {
      setError('فشل في حذف المرفق.');
      console.error('Error deleting attachment:', err);
    }
  };

  const handleDeleteTicket = async () => {
    if (!ticketToDelete) return;

    try {
      setError('');
      await supportTicketsService.deleteSystemTicket(ticketToDelete.id);
      setTicketToDelete(null);
      fetchTickets();
    } catch (err) {
      setError('فشل في حذف التذكرة.');
      console.error('Error deleting ticket:', err);
    }
  };

  const handleSendReply = async () => {
    if (!selectedTicket || !reply.trim() || replySending) return;

    const text = reply.trim();
    setReplySending(true);
    setReplyError('');
    setCustomerNotify(null);
    try {
      const message = await supportMessagesService.replySystemTicket({
        ticketId: selectedTicket.id,
        message: text,
        content: text,
      });
      const normalized = {
        ...message,
        content: message.content || message.message || text,
        message: message.message || message.content || text,
      };
      setMessages((current) => {
        if (normalized.id && current.some((item) => item.id === normalized.id)) {
          return current;
        }
        return [...current, normalized];
      });
      if (normalized.id) {
        lastMessageIdRef.current = normalized.id;
      }
      setReply('');
      clearTicketUnread(selectedTicket.id);
      markTicketReadLocally(selectedTicket.id);
      refreshUnreadTotal();
      try {
        await loadTicketMessages(selectedTicket.id);
      } catch {
        /* keep optimistic message */
      }

      // Landing-page visitors have no dashboard — push them the reply via WhatsApp link.
      const isLanding =
        selectedTicket.source === TicketSourceEnum.LANDING_PAGE ||
        Boolean(selectedTicket.contactPhone || selectedTicket.contactEmail);
      if (isLanding) {
        try {
          const link = await supportTicketsService.getPublicChatLink(selectedTicket.id, {
            replyText: text,
          });
          setCustomerNotify({
            chatUrl: link.chatUrl,
            whatsappUrl: link.whatsappUrl,
          });
          // OTPIQ delivers automatically; keep WhatsApp link as manual fallback only.
        } catch (linkErr) {
          console.error('Failed to build customer notify link:', linkErr);
        }
      }
    } catch (err) {
      setReplyError('فشل في إرسال الرد. حاول مرة أخرى.');
      setError('فشل في إرسال الرد.');
      console.error('Error sending reply:', err);
    } finally {
      setReplySending(false);
    }
  };

  const resetForm = () => {
    setFormData(defaultTicketForm);
  };

  const activeFilterCount = Object.values(filters).filter(Boolean).length;

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = Math.min(page, totalPages);

  if (loading && tickets.length === 0) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="h-12 w-12 animate-spin rounded-full border-b-2 border-violet-600" />
      </div>
    );
  }

  return (
    <div className="page-shell bg-[#f8fafc] text-right" dir="rtl">
      <PageHeader
        title={pageTitle}
        description={
          <>
            هناك <span className="font-semibold text-violet-600">{total.toLocaleString('en-US')} بطاقة</span> في {pageDescriptionLabel}
          </>
        }
        icon={<PageTitleIcon className="h-5 w-5 sm:h-6 sm:w-6" />}
        action={(
          <PrimaryActionButton onClick={openCreateModal}>
            إضافة تذكرة جديدة
            <span className="grid h-7 w-7 place-items-center rounded-full bg-white/20">
              <Plus className="h-4 w-4" />
            </span>
          </PrimaryActionButton>
        )}
      />

      {error && (
        <div className="rounded-2xl border border-red-100 bg-red-50 px-4 py-3 text-sm font-semibold text-red-600">
          {error}
        </div>
      )}

      <div className="grid grid-cols-2 max-md:[&>*:last-child:nth-child(odd)]:col-span-2 gap-4 md:grid-cols-3">
        <StatCard title="إجمالي التذاكر" value={ticketStats.all} tone="cyan" icon={<MessageCircle className="h-6 w-6" />} />
        <StatCard title="المفتوحة وقيد المعالجة" value={ticketStats.open} tone="amber" icon={<Headphones className="h-6 w-6" />} />
        <StatCard title="المغلقة والمحلولة والملغاة" value={ticketStats.closed} tone="rose" icon={<X className="h-6 w-6" />} />
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setDraftFilters(filters);
              setShowFilters(true);
            }}
            className={cn(
              'inline-flex h-12 items-center gap-2 rounded-2xl border border-slate-100 bg-white px-5 text-sm font-medium text-slate-600 shadow-sm',
              activeFilterCount > 0 && 'border-violet-300 bg-violet-600 text-white'
            )}
          >
            الفلاتر
            {activeFilterCount > 0 && (
              <span className="rounded-full bg-red-500 px-2 py-0.5 text-[10px] text-white">+{activeFilterCount}</span>
            )}
            <SlidersHorizontal className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
          <button type="button" className="h-12 rounded-2xl bg-cyan-50 px-6 text-sm font-medium text-cyan-500">البحث</button>
          <div className="relative min-w-[220px] max-w-md flex-1">
            <Search className="absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={filters.search}
              onChange={(event) => {
                setPage(1);
                setFilters((current) => ({ ...current, search: event.target.value }));
              }}
              placeholder="ابحث عن التذاكر"
              className="h-12 w-full rounded-2xl border border-slate-100 bg-white pr-11 pl-4 text-sm font-semibold outline-none transition focus:border-cyan-300 focus:ring-4 focus:ring-cyan-100"
            />
          </div>
        </div>
      </div>

      <h2 className="text-xl font-semibold text-slate-900 sm:text-2xl">
        {activeFilterCount > 0 ? 'نتائج البحث والفلاتر' : listTitle}
      </h2>

      <TicketTable
        tickets={tickets}
        unreadMap={ticketUnreadMap}
        page={currentPage}
        pageSize={pageSize}
        totalPages={totalPages}
        onPageChange={setPage}
        onPageSizeChange={(value) => {
          setPageSize(value);
          setPage(1);
        }}
        onView={openTicketDetails}
        onDelete={setTicketToDelete}
      />

      {showFilters && (
        <FiltersDrawer
          filters={draftFilters}
          setFilters={setDraftFilters}
          onClose={() => setShowFilters(false)}
          onApply={() => {
            setFilters(draftFilters);
            setPage(1);
            setShowFilters(false);
          }}
          onReset={() => {
            const empty = { status: '', priority: '', department: '', search: '' };
            setDraftFilters(empty);
            setFilters(empty);
            setPage(1);
            setShowFilters(false);
          }}
        />
      )}

      {modalMode === 'create' && (
        <CreateTicketDrawer
          formData={formData}
          setFormData={setFormData}
          stores={ticketStores}
          selectedFiles={selectedFiles}
          setSelectedFiles={setSelectedFiles}
          onSubmit={handleCreateTicket}
          onClose={closeDrawer}
        />
      )}

      {modalMode === 'details' && selectedTicket && (
        <TicketDetailsDrawer
          ticket={selectedTicket}
          messages={messages}
          attachments={attachments}
          stores={ticketStores}
          reply={reply}
          setReply={setReply}
          replySending={replySending}
          replyError={replyError}
          customerNotify={customerNotify}
          onSendReply={handleSendReply}
          onUploadAttachments={handleUploadAttachments}
          onDeleteAttachment={handleDeleteAttachment}
          onRepairAttachments={handleRepairAttachments}
          onClose={closeDrawer}
        />
      )}

      {ticketToDelete && (
        <DeleteTicketModal
          ticket={ticketToDelete}
          onClose={() => setTicketToDelete(null)}
          onConfirm={handleDeleteTicket}
        />
      )}
    </div>
  );
};

const PageIcon = ({ children }: { children: React.ReactNode }) => (
  <div className="relative grid h-12 w-12 place-items-center rounded-2xl bg-violet-50 text-violet-600">
    {children}
    <span className="absolute -left-1 -top-1 h-3 w-3 rounded-full bg-violet-200" />
  </div>
);

const LandingContactActions = ({ ticketId, hasPhone }: { ticketId: string; hasPhone: boolean }) => {
  const [busy, setBusy] = useState(false);
  const [chatUrl, setChatUrl] = useState('');
  const [copied, setCopied] = useState(false);

  const loadLink = async () => {
    setBusy(true);
    try {
      const result = await supportTicketsService.getPublicChatLink(ticketId);
      setChatUrl(result.chatUrl);
      return result;
    } catch (error) {
      console.error('Failed to load public chat link:', error);
      return null;
    } finally {
      setBusy(false);
    }
  };

  const openWhatsApp = async () => {
    const result = await loadLink();
    if (result?.whatsappUrl) {
      window.open(result.whatsappUrl, '_blank', 'noopener,noreferrer');
    }
  };

  const copyChatLink = async () => {
    const result = chatUrl
      ? { chatUrl }
      : await loadLink();
    if (!result?.chatUrl) return;
    try {
      await navigator.clipboard.writeText(result.chatUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      console.error('Failed to copy chat link:', error);
    }
  };

  return (
    <div className="mt-4 space-y-2">
      <div className="flex flex-wrap items-center justify-end gap-2">
        {hasPhone && (
          <button
            type="button"
            disabled={busy}
            onClick={openWhatsApp}
            className="rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-600 disabled:opacity-60"
          >
            {busy ? '...' : 'واتساب + رابط التذكرة'}
          </button>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={copyChatLink}
          className="rounded-xl bg-violet-100 px-3 py-1.5 text-xs font-semibold text-violet-700 disabled:opacity-60"
        >
          {copied ? 'تم النسخ' : 'نسخ رابط المحادثة'}
        </button>
      </div>
      {chatUrl && (
        <a
          href={chatUrl}
          target="_blank"
          rel="noreferrer"
          dir="ltr"
          className="block truncate text-left text-[11px] font-medium text-violet-500 underline"
        >
          {chatUrl}
        </a>
      )}
    </div>
  );
};

const FiltersDrawer = ({
  filters,
  setFilters,
  onClose,
  onApply,
  onReset,
}: {
  filters: TicketFilters;
  setFilters: React.Dispatch<React.SetStateAction<TicketFilters>>;
  onClose: () => void;
  onApply: () => void;
  onReset: () => void;
}) => (
  <ModalOverlay onClose={onClose} className="bg-black/35">
    <div
      role="dialog"
      aria-modal="true"
      className="drawer-panel-side fixed inset-y-0 left-0 z-10000 flex h-dvh w-full max-w-xl flex-col overflow-hidden bg-white px-6 py-8 shadow-2xl sm:px-8"
    >
      <DrawerHeader title="الفلاتر" onClose={onClose} />
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <SelectField
          label="الحالة"
          value={filters.status}
          placeholder="كل الحالات"
          options={[{ value: '', label: 'كل الحالات' }, ...statusOptions]}
          onChange={(value) => setFilters((current) => ({ ...current, status: value }))}
        />
        <SelectField
          label="الأولوية"
          value={filters.priority}
          placeholder="كل الأولويات"
          options={[{ value: '', label: 'كل الأولويات' }, ...priorityOptions]}
          onChange={(value) => setFilters((current) => ({ ...current, priority: value }))}
        />
        <SelectField
          label="القسم"
          value={filters.department}
          placeholder="كل الأقسام"
          options={[{ value: '', label: 'كل الأقسام' }, ...departmentOptions]}
          onChange={(value) => setFilters((current) => ({ ...current, department: value }))}
        />
      </div>
      <div className="grid shrink-0 grid-cols-2 gap-4 pt-7">
        <button type="button" onClick={onReset} className="h-14 rounded-2xl bg-slate-100 font-semibold text-slate-600">
          إعادة تعيين
        </button>
        <button type="button" onClick={onApply} className="h-14 rounded-2xl bg-violet-600 font-semibold text-white">
          تطبيق الفلاتر
        </button>
      </div>
    </div>
  </ModalOverlay>
);

/** `value` is undefined when the server did not send the count: shown as «—». */
const StatCard = ({ title, value, tone, icon }: { title: string; value?: number; tone: 'cyan' | 'amber' | 'rose'; icon: React.ReactNode }) => {
  const tones = {
    cyan: 'bg-cyan-50 text-cyan-500',
    amber: 'bg-amber-50 text-amber-500',
    rose: 'bg-red-50 text-red-500',
  };

  return (
    <div className="flex min-h-[78px] items-center justify-between rounded-[1.45rem] bg-white px-5 py-4 shadow-sm ring-1 ring-slate-100">
      <div className={cn('grid h-12 w-12 place-items-center rounded-2xl', tones[tone])}>{icon}</div>
      <div>
        <p className="text-sm font-semibold text-slate-700">{title}</p>
        <div className="mt-1 flex items-center gap-2" dir="ltr">
          <span className="text-2xl font-semibold text-slate-950">{typeof value === 'number' ? value.toLocaleString('en-US') : '—'}</span>
        </div>
      </div>
    </div>
  );
};

const TicketTable = ({
  tickets,
  unreadMap,
  page,
  pageSize,
  totalPages,
  onPageChange,
  onPageSizeChange,
  onView,
  onDelete,
}: {
  tickets: SupportTicket[];
  unreadMap: Record<string, number>;
  page: number;
  pageSize: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  onView: (ticket: SupportTicket) => void;
  onDelete: (ticket: SupportTicket) => void;
}) => {
  const pages = getVisiblePages(page, totalPages);

  return (
    <div className="overflow-hidden rounded-[2rem] bg-white shadow-sm ring-1 ring-slate-100 max-md:overflow-visible max-md:rounded-none max-md:bg-transparent max-md:shadow-none max-md:ring-0">
      <CardTable className="overflow-x-auto">
        <table className="w-full min-w-[1050px]">
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50/60 text-sm text-slate-700">
              <th className="px-5 py-5 text-right">رقم التذكرة</th>
              <th className="px-5 py-5 text-right">المتجر</th>
              <th className="px-5 py-5 text-right">العنوان</th>
              <th className="px-5 py-5 text-right">القسم</th>
              <th className="px-5 py-5 text-right">التاريخ</th>
              <th className="px-5 py-5 text-right">الأولوية</th>
              <th className="px-5 py-5 text-right">الحالة</th>
              <th className="px-5 py-5 text-right">العمليات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {tickets.map((ticket, index) => {
              const unread = unreadMap[ticket.id] ?? getTicketUnreadCount(ticket);
              return (
              <tr key={ticket.id} className="text-sm text-slate-700 transition hover:bg-slate-50/70">
                <td className="px-5 py-4">
                  <div className="flex items-center gap-4">
                    <span className="text-xs font-semibold text-slate-500">{String((page - 1) * pageSize + index + 1).padStart(2, '0')}</span>
                    <span className="font-semibold text-indigo-900">#{ticket.id.slice(0, 7)}</span>
                    {ticket.source === TicketSourceEnum.LANDING_PAGE && (
                      <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-600">
                        صفحة الهبوط
                      </span>
                    )}
                  </div>
                </td>
                <td className="px-5 py-4">
                  <div className="flex items-center justify-end gap-3">
                    {/* The column header says المتجر, so show the store — the
                        list endpoint has returned it all along. A contact-form
                        ticket has no store, so it shows the visitor instead;
                        falling back to the title here rendered the subject
                        twice, once under a header claiming it was a store. */}
                    <span className="font-medium text-slate-900">
                      {ticket.source === TicketSourceEnum.LANDING_PAGE
                        ? ticket.contactName || 'زائر — صفحة الهبوط'
                        : ticket.store?.name || ticket.title}
                    </span>
                    <TicketLogo index={index} />
                  </div>
                </td>
                <td className="max-w-[280px] px-5 py-4">
                  <p className="font-medium text-slate-900">{ticket.title}</p>
                  <p className="mt-1 truncate text-xs font-medium text-slate-400">
                    {ticket.lastMessagePreview || ticket.description || '—'}
                  </p>
                </td>
                <td className="px-5 py-4 font-semibold text-slate-700">{getDepartmentText(ticket.department)}</td>
                <td className="px-5 py-4 text-slate-600">
                  <p className="font-medium">{formatDate(ticket.lastMessageAt || ticket.updatedAt || ticket.createdAt)}</p>
                  <p className="text-xs text-slate-400">{formatTime(ticket.lastMessageAt || ticket.updatedAt || ticket.createdAt)}</p>
                </td>
                <td className="px-5 py-4"><PriorityMeter priority={ticket.priority} /></td>
                <td className="px-5 py-4"><StatusBadge status={ticket.status} /></td>
                <td className="px-5 py-4">
                  <div className="flex items-center gap-3">
                    <button onClick={() => onDelete(ticket)} className="text-red-400 transition hover:text-red-600" aria-label="حذف">
                      <Trash2 className="h-4 w-4" />
                    </button>
                    <button className="text-slate-400 transition hover:text-blue-500" aria-label="تعديل">
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button onClick={() => onView(ticket)} className="relative text-slate-400 transition hover:text-violet-600" aria-label="تفاصيل">
                      <MessageCircle className="h-4 w-4" />
                      {unread > 0 && <span className="absolute -left-1 -top-1 h-2.5 w-2.5 rounded-full bg-red-500" />}
                    </button>
                    <button className="text-slate-400 transition hover:text-amber-500" aria-label="مرفقات">
                      <FileText className="h-4 w-4" />
                    </button>
                  </div>
                </td>
              </tr>
            )})}
            {tickets.length === 0 && (
              <tr>
                <td colSpan={8} className="px-5 py-12 text-center text-sm font-medium text-slate-400">لا توجد تذاكر</td>
              </tr>
            )}
          </tbody>
        </table>
      </CardTable>

      <div className="flex flex-row-reverse items-center justify-between border-t border-slate-100 px-5 py-4 text-xs text-slate-500">
        <label className="flex items-center gap-2 font-medium text-slate-600">
          العناصر لكل صفحة
          <select
            value={pageSize}
            onChange={(event) => onPageSizeChange(Number(event.target.value))}
            className="h-8 rounded-xl border border-violet-200 bg-white px-3 font-medium text-violet-600 outline-none"
          >
            {pageSizeOptions.map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
        </label>
        <div className="flex flex-row-reverse items-center gap-2">
          {totalPages > 1 && (
            <button
              onClick={() => onPageChange(Math.max(1, page - 1))}
              disabled={page === 1}
              className="grid h-8 w-8 place-items-center rounded-xl bg-slate-50 text-slate-500 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          )}
          {pages.map((item) => item === 'ellipsis' ? (
            <span key={item} className="grid h-8 w-8 place-items-center rounded-xl bg-slate-50">...</span>
          ) : (
            <button
              key={item}
              onClick={() => onPageChange(item)}
              className={cn('grid h-8 w-8 place-items-center rounded-xl font-medium', item === page ? 'bg-violet-600 text-white' : 'bg-slate-50 text-slate-500')}
            >
              {item}
            </button>
          ))}
          {totalPages > 1 && (
            <button
              onClick={() => onPageChange(Math.min(totalPages, page + 1))}
              disabled={page === totalPages}
              className="grid h-8 w-8 place-items-center rounded-xl bg-slate-50 text-slate-500 disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

const CreateTicketDrawer = ({
  formData,
  setFormData,
  stores,
  selectedFiles,
  setSelectedFiles,
  onSubmit,
  onClose,
}: {
  formData: CreateTicketRequest;
  setFormData: React.Dispatch<React.SetStateAction<CreateTicketRequest>>;
  stores: SupportTicketStoreOption[];
  selectedFiles: File[];
  setSelectedFiles: React.Dispatch<React.SetStateAction<File[]>>;
  onSubmit: (event: FormEvent) => unknown;
  onClose: () => void;
}) => (
  <ModalOverlay onClose={onClose} className="bg-black/35">
    <DrawerForm onSubmit={onSubmit} className="drawer-panel-side fixed inset-y-0 left-0 z-10000 flex h-dvh w-full max-w-3xl flex-col overflow-hidden bg-white px-6 py-8 shadow-2xl sm:px-8">
      <DrawerHeader title="إضافة تذكرة جديدة" onClose={onClose} />
      <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <SelectField
            label="اسم المتجر"
            value={formData.storeId || ''}
            placeholder="اختيار المتجر"
            options={stores.map((store) => ({ value: store.id, label: store.name }))}
            onChange={(value) => setFormData((current) => ({ ...current, storeId: value }))}
          />
          <SelectField
            label="الأولوية"
            value={formData.priority || TicketPriorityEnum.HIGH}
            options={priorityOptions}
            onChange={(value) => setFormData((current) => ({ ...current, priority: value as TicketPriorityEnum }))}
          />
          <SelectField
            label="القسم"
            value={formData.department || DepartmentEnum.IT}
            options={departmentOptions}
            onChange={(value) => setFormData((current) => ({ ...current, department: value as DepartmentEnum }))}
          />
          <SelectField
            label="الحالة"
            value={formData.type || TicketTypeEnum.SUPPORT}
            options={typeOptions}
            onChange={(value) => setFormData((current) => ({ ...current, type: value as TicketTypeEnum }))}
          />
        </div>
        <TextField
          label="عنوان التذكرة"
          value={formData.title}
          placeholder="اكتب عنوان موضح ابرز التفاصيل للتذكرة"
          onChange={(value) => setFormData((current) => ({ ...current, title: value }))}
        />
        <TextAreaField
          label="تفاصيل الوصف"
          value={formData.description}
          placeholder="اكتب وصف مفصل لكل تفاصيل التذكرة"
          onChange={(value) => setFormData((current) => ({ ...current, description: value }))}
        />
        <AttachmentBox
          selectedFiles={selectedFiles}
          onFilesChange={(files) => setSelectedFiles(Array.from(files))}
        />
      </div>
      <div className="shrink-0 pt-7">
        <DrawerFooter onCancel={onClose} submitLabel="إضافة التذكرة" />
      </div>
    </DrawerForm>
  </ModalOverlay>
);

const TicketDetailsDrawer = ({
  ticket,
  messages,
  attachments,
  stores,
  reply,
  setReply,
  replySending,
  replyError,
  customerNotify,
  onSendReply,
  onUploadAttachments,
  onDeleteAttachment,
  onRepairAttachments,
  onClose,
}: {
  ticket: SupportTicket;
  messages: SupportMessage[];
  attachments: SupportTicketAttachment[];
  stores: SupportTicketStoreOption[];
  reply: string;
  setReply: (value: string) => void;
  replySending: boolean;
  replyError: string;
  customerNotify: { chatUrl: string; whatsappUrl: string | null } | null;
  onSendReply: () => void;
  onUploadAttachments: (files: FileList | File[]) => void;
  onDeleteAttachment: (attachmentId: string) => void;
  onRepairAttachments: () => void;
  onClose: () => void;
}) => {
  const storeName =
    stores.find((store) => store.id === ticket.storeId)?.name ||
    ticket.store?.name ||
    '—';
  const hasUnavailableAttachments = attachments.some((attachment) => !isAttachmentAvailable(attachment));

  return (
    <ModalOverlay onClose={onClose} className="bg-black/35">
      <div role="dialog" aria-modal="true" className="drawer-panel-side fixed inset-y-0 left-0 z-10000 flex h-dvh w-full max-w-5xl flex-col overflow-hidden bg-white px-6 py-8 shadow-2xl sm:px-8">
        <DrawerHeader title="تفاصيل التذكرة" subtitle={`#${ticket.id.slice(0, 8)}`} onClose={onClose} />
        {/* Below lg the two columns stack, so the whole body scrolls as one
            page; squeezing both into the drawer's height made the fields
            spill over the conversation. Only side by side do the columns
            share the height and scroll their own lists. */}
        <div className="grid min-h-0 flex-1 grid-cols-1 content-start gap-5 overflow-y-auto [scrollbar-width:none] lg:grid-cols-[360px_1fr] lg:content-stretch lg:overflow-hidden [&::-webkit-scrollbar]:hidden">
          <div className="flex flex-col lg:min-h-0">
            {/* A contact-form visitor has no account and never sees this
                thread — a reply reaches them by email or WhatsApp, so the
                address has to be one click away, not buried in the body. */}
            {ticket.contactEmail && (
              <div className="mb-4 rounded-3xl bg-violet-50/60 p-4 text-right ring-1 ring-violet-100">
                <p className="text-[11px] font-semibold text-violet-600">وارد من صفحة الهبوط</p>
                <p className="mt-2 font-semibold text-slate-800">{ticket.contactName || '—'}</p>
                <a
                  href={`mailto:${ticket.contactEmail}`}
                  dir="ltr"
                  className="mt-1 block text-sm font-medium text-violet-600 underline"
                >
                  {ticket.contactEmail}
                </a>
                {ticket.contactPhone && (
                  <div className="mt-3 flex items-center justify-end gap-3">
                    <a href={`tel:${ticket.contactPhone}`} dir="ltr" className="text-sm font-medium text-slate-600">
                      {ticket.contactPhone}
                    </a>
                  </div>
                )}
                <LandingContactActions ticketId={ticket.id} hasPhone={Boolean(ticket.contactPhone)} />
              </div>
            )}

            <div className="grid grid-cols-1 gap-4">
              <SelectField label="الأولوية" value={ticket.priority || ''} options={priorityOptions} disabled />
              <SelectField label="اسم المتجر" value={ticket.storeId || ''} placeholder={storeName} options={stores.map((store) => ({ value: store.id, label: store.name }))} disabled />
              <SelectField label="الحالة" value={ticket.status} options={statusOptions} disabled />
              <SelectField label="القسم" value={ticket.department || ''} options={departmentOptions} disabled />
            </div>
            <div className="mb-3 mt-8 flex items-center justify-between gap-3">
              <h3 className="text-lg font-semibold text-slate-800">المرفقات</h3>
              {hasUnavailableAttachments && (
                <button
                  type="button"
                  onClick={onRepairAttachments}
                  className="rounded-xl bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-600"
                >
                  إصلاح المرفقات
                </button>
              )}
            </div>
            <div className="max-h-80 space-y-3 overflow-y-auto rounded-3xl bg-slate-50 p-4 [scrollbar-width:none] lg:max-h-none lg:min-h-0 lg:flex-1 [&::-webkit-scrollbar]:hidden">
              {attachments.map((attachment) => {
                const available = isAttachmentAvailable(attachment);
                const fileUrl = getAttachmentUrl(attachment);
                const fileName = decodeAttachmentName(attachment.fileName || attachment.name || 'Attachment');
                const isImage = isImageAttachment(attachment);

                return (
                  <div key={attachment.id} className="rounded-2xl bg-white p-3 shadow-sm">
                    {!available ? (
                      <div className="mb-3 grid h-28 place-items-center rounded-2xl bg-red-50 px-4 text-center">
                        <p className="text-sm font-semibold text-red-500">الملف غير متوفر في التخزين</p>
                        <p className="mt-1 text-xs font-semibold text-red-400">جرّب إصلاح المرفقات أو أعد رفع الملف</p>
                      </div>
                    ) : isImage && fileUrl ? (
                      <AttachmentImagePreview url={fileUrl} alt={fileName} />
                    ) : null}
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <button type="button" onClick={() => onDeleteAttachment(attachment.id)} className="text-red-400"><Trash2 className="h-4 w-4" /></button>
                        {available && fileUrl ? (
                          <a href={fileUrl} target="_blank" rel="noreferrer" className="text-slate-400"><Download className="h-4 w-4" /></a>
                        ) : (
                          <span className="text-slate-300"><Download className="h-4 w-4" /></span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1 text-right">
                        <p className="truncate font-semibold text-slate-800">{fileName}</p>
                        <p className="text-xs font-semibold text-slate-400">
                          {formatFileSize(attachment.size)} . {attachment.createdAt ? formatDate(attachment.createdAt) : '-'}
                          {!available ? ' . غير متوفر' : ''}
                        </p>
                      </div>
                      <span className={cn('rounded px-2 py-1 text-[10px] font-semibold', available ? 'bg-violet-50 text-violet-600' : 'bg-red-50 text-red-500')}>
                        {available ? getAttachmentType(attachment) : 'MISSING'}
                      </span>
                    </div>
                  </div>
                );
              })}
              {attachments.length === 0 && (
                <p className="py-8 text-center text-sm font-medium text-slate-400">لا توجد مرفقات</p>
              )}
            </div>
            <label className="mt-5 grid h-14 cursor-pointer place-items-center rounded-2xl bg-violet-600 font-semibold text-white">
              رفع مرفقات
              <input type="file" multiple className="hidden" onChange={(event) => event.target.files && onUploadAttachments(event.target.files)} />
            </label>
            <button onClick={onClose} className="mt-3 h-14 rounded-2xl bg-slate-100 font-semibold text-slate-600">إلغاء</button>
          </div>

          <div className="flex flex-col lg:min-h-0">
            <h3 className="mb-3 text-lg font-semibold text-slate-800">المحادثة</h3>
            <div className="h-[60dvh] space-y-4 overflow-y-auto rounded-3xl bg-slate-50 p-5 [scrollbar-width:none] lg:h-auto lg:min-h-0 lg:flex-1 [&::-webkit-scrollbar]:hidden">
              {messages.map((message) => {
                const isStoreSide = message.senderType === 'STORE_USER' || message.senderType === 'CUSTOMER' || message.senderType === 'USER';
                const senderName = getMessageSenderName(message);
                const text = message.content || message.message || '';
                const messageAttachments = message.attachments || [];

                return (
                  <div
                    key={message.id}
                    className={cn(
                      'max-w-[80%] rounded-3xl px-5 py-4 text-sm font-semibold shadow-sm',
                      isStoreSide ? 'mr-auto bg-white text-slate-700' : 'ml-auto bg-violet-600 text-white'
                    )}
                  >
                    {senderName && (
                      <p className={cn('mb-2 text-[11px] font-semibold', isStoreSide ? 'text-violet-600' : 'text-white/80')}>
                        {senderName}
                      </p>
                    )}
                    {text ? <p className="whitespace-pre-wrap">{text}</p> : null}
                    {messageAttachments.length > 0 && (
                      <div className={cn('space-y-2', text && 'mt-3')}>
                        {messageAttachments.map((attachment) => {
                          const url = getAttachmentUrl(attachment);
                          const name = decodeAttachmentName(attachment.fileName || attachment.name || 'Attachment');
                          const available = isAttachmentAvailable(attachment);

                          if (!available || !url) {
                            return (
                              <div key={attachment.id} className={cn('rounded-2xl px-3 py-2 text-xs font-medium', isStoreSide ? 'bg-red-50 text-red-500' : 'bg-white/15 text-white')}>
                                مرفق غير متوفر: {name}
                              </div>
                            );
                          }

                          if (isImageAttachment(attachment)) {
                            return (
                              <a key={attachment.id} href={url} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-2xl">
                                <img src={url} alt={name} className="max-h-56 w-full object-cover" />
                              </a>
                            );
                          }

                          return (
                            <a
                              key={attachment.id}
                              href={url}
                              target="_blank"
                              rel="noreferrer"
                              className={cn('inline-flex items-center gap-2 rounded-2xl px-3 py-2 text-xs font-semibold', isStoreSide ? 'bg-slate-100 text-slate-700' : 'bg-white/15 text-white')}
                            >
                              <Download className="h-3.5 w-3.5" />
                              {name}
                            </a>
                          );
                        })}
                      </div>
                    )}
                    <p className={cn('mt-2 text-[10px]', isStoreSide ? 'text-slate-300' : 'text-white/70')}>{formatTime(message.createdAt)}</p>
                  </div>
                );
              })}
              {messages.length === 0 && (
                <p className="py-10 text-center text-sm font-medium text-slate-400">لا توجد رسائل بعد</p>
              )}
            </div>
            <div className="mt-4 space-y-2">
              {replyError && (
                <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-600">{replyError}</p>
              )}
              {customerNotify && (
                <div className="rounded-2xl bg-emerald-50 px-3 py-3 text-right ring-1 ring-emerald-100">
                  <p className="text-xs font-semibold text-emerald-700">
                    تم حفظ الرد وإرساله للزبون عبر OTP IQ (واتساب / SMS)
                  </p>
                  <div className="mt-2 flex flex-wrap items-center justify-end gap-2">
                    {customerNotify.whatsappUrl && (
                      <a
                        href={customerNotify.whatsappUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        إعادة إرسال يدوياً واتساب
                      </a>
                    )}
                    <a
                      href={customerNotify.chatUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200"
                    >
                      رابط محادثة الزبون
                    </a>
                  </div>
                </div>
              )}
              <div className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-white p-2">
                <button
                  type="button"
                  disabled={replySending || !reply.trim()}
                  onClick={onSendReply}
                  className="h-10 rounded-xl bg-cyan-50 px-5 text-sm font-medium text-cyan-500 disabled:opacity-50"
                >
                  {replySending ? '...' : 'إرسال'}
                </button>
                <input
                  value={reply}
                  onChange={(event) => setReply(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && !event.shiftKey) {
                      event.preventDefault();
                      onSendReply();
                    }
                  }}
                  placeholder="كتابة الرسالة"
                  disabled={replySending}
                  className="h-10 flex-1 bg-transparent px-3 text-sm outline-none disabled:opacity-60"
                />
                <Send className="h-4 w-4 text-slate-300" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </ModalOverlay>
  );
};

const DeleteTicketModal = ({ ticket, onClose, onConfirm }: { ticket: SupportTicket; onClose: () => void; onConfirm: () => unknown }) => {
  const [busy, run] = usePending();

  return (
  <ModalOverlay onClose={onClose} locked={busy} className="grid place-items-center bg-black/70 p-6">
    <div role="alertdialog" aria-modal="true" className="modal-panel w-full max-w-4xl rounded-[2rem] bg-white p-8 text-center shadow-2xl">
      <div className="mx-auto mb-8 flex min-h-72 max-w-3xl items-center justify-center rounded-[2rem] bg-red-50">
        <div className="rounded-3xl bg-white p-6 shadow-sm">
          <div className="mb-4 flex items-center justify-center gap-4">
            <TicketLogo index={2} />
            <div>
              <p className="text-sm text-slate-500">تاريخ الإنشاء {formatDate(ticket.createdAt)}</p>
              <h3 className="text-xl font-semibold text-slate-950">{ticket.title}</h3>
            </div>
          </div>
          <PriorityMeter priority={ticket.priority} />
          <div className="mt-5 rounded-2xl bg-slate-50 p-4">
            <p className="font-semibold text-slate-900">{ticket.title}</p>
            <p className="mt-1 text-sm text-slate-500">{ticket.description}</p>
          </div>
        </div>
      </div>
      <h2 className="text-4xl font-semibold text-red-600">هل انت متأكد من حذف طلب الدعم</h2>
      <p className="mx-auto mt-6 max-w-3xl text-xl font-semibold leading-9 text-slate-600">
        سوف تقوم بحذف طلب الدعم من النظام ولن تستطيع إعادته مرة أخرى؛ لتأكيد العملية يرجى التأكد من التذكرة قبل الحذف.
      </p>
      <div className="mt-8 grid grid-cols-[1fr_2fr] gap-6">
        <ModalCancelButton disabled={busy} className="h-16 rounded-2xl bg-slate-100 text-xl font-semibold text-slate-600 disabled:opacity-60" />
        <button
          type="button"
          disabled={busy}
          onClick={() => void run(onConfirm)}
          className="inline-flex h-16 items-center justify-center gap-2 rounded-2xl bg-red-600 text-xl font-semibold text-white disabled:opacity-80"
        >
          {busy && <Spinner className="h-5 w-5" />}
          حذف التذكرة
        </button>
      </div>
    </div>
  </ModalOverlay>
  );
};

const DrawerHeader = ({ title, subtitle, onClose }: { title: string; subtitle?: string; onClose: () => void }) => {
  const close = useModalClose();

  return (
  <div className="mb-8 flex shrink-0 items-start justify-between">
    <div className="flex items-center gap-4">
      <div className="text-right">
        <h2 className="text-3xl font-semibold text-violet-700">{title}</h2>
        {subtitle && <p className="mt-1 text-xl font-semibold text-violet-600">{subtitle}</p>}
      </div>
      <PageIcon>
        <MessageCircle className="h-6 w-6" />
      </PageIcon>
    </div>
    <button type="button" aria-label="إغلاق" onClick={() => (close ? close() : onClose())} className="grid h-10 w-10 place-items-center rounded-full bg-slate-50 text-slate-400">
      <X className="h-5 w-5" />
    </button>
  </div>
  );
};

const TextField = ({ label, value, placeholder, onChange }: { label: string; value: string; placeholder?: string; onChange: (value: string) => void }) => (
  <div className="mt-5">
    <label className="mb-2 block text-sm font-medium text-slate-700">{label}</label>
    <input
      value={value}
      placeholder={placeholder}
      onChange={(event) => onChange(event.target.value)}
      className="h-12 w-full rounded-2xl border border-slate-200 bg-white px-4 text-sm font-semibold outline-none placeholder:text-slate-400 focus:border-cyan-300 focus:ring-4 focus:ring-cyan-100"
    />
  </div>
);

const TextAreaField = ({ label, value, placeholder, onChange }: { label: string; value: string; placeholder?: string; onChange: (value: string) => void }) => (
  <div className="mt-5">
    <label className="mb-2 block text-sm font-medium text-slate-700">{label}</label>
    <textarea
      value={value}
      placeholder={placeholder}
      onChange={(event) => onChange(event.target.value)}
      rows={6}
      className="w-full resize-none rounded-2xl border border-slate-200 bg-white p-4 text-sm font-semibold outline-none placeholder:text-slate-400 focus:border-cyan-300 focus:ring-4 focus:ring-cyan-100"
    />
  </div>
);

const SelectField = ({ label, value, options, placeholder, onChange, disabled }: { label: string; value: string; options: Array<{ value: string; label: string }>; placeholder?: string; onChange?: (value: string) => void; disabled?: boolean }) => (
  <div>
    <label className="mb-2 block text-sm font-medium text-slate-700">{label}</label>
    <div className="relative">
      <select
        value={value}
        disabled={disabled}
        onChange={(event) => onChange?.(event.target.value)}
        className="h-12 w-full appearance-none rounded-2xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-600 outline-none disabled:bg-slate-50 disabled:text-slate-500"
      >
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
      <ChevronDown className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
    </div>
  </div>
);

const AttachmentBox = ({ selectedFiles, onFilesChange }: { selectedFiles: File[]; onFilesChange: (files: FileList) => void }) => (
  <div className="mt-8">
    <h3 className="mb-3 text-lg font-semibold text-slate-800">أضافة مرفقات للدعم</h3>
    <div className="grid min-h-72 place-items-center rounded-3xl bg-slate-50">
      <label className="grid h-40 w-64 cursor-pointer place-items-center rounded-3xl border-2 border-dashed border-teal-300 bg-white/50 text-center">
        <div>
          <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-slate-100 text-sky-700">
            <Plus className="h-6 w-6" />
          </div>
          <p className="font-semibold text-sky-700">أضافة صورة للغة</p>
          <span className="mt-3 inline-flex rounded-full bg-violet-50 px-3 py-1 text-xs font-semibold text-violet-500">PNG, JPG, PDF</span>
          {selectedFiles.length > 0 && (
            <p className="mt-3 text-xs font-semibold text-emerald-500">{selectedFiles.length} مرفق محدد</p>
          )}
        </div>
        <input type="file" multiple className="hidden" onChange={(event) => event.target.files && onFilesChange(event.target.files)} />
      </label>
    </div>
  </div>
);

const TicketLogo = ({ index }: { index: number }) => {
  const colors = ['bg-blue-50 text-blue-600', 'bg-slate-50 text-slate-700', 'bg-violet-600 text-white', 'bg-emerald-400 text-white', 'bg-pink-500 text-white', 'bg-orange-400 text-white'];
  return (
    <div className={cn('grid h-11 w-11 place-items-center rounded-2xl text-sm font-semibold', colors[index % colors.length])}>
      {index % 3 === 1 ? 'Logo' : <MessageCircle className="h-5 w-5" />}
    </div>
  );
};

const StatusBadge = ({ status }: { status?: TicketStatusEnum }) => (
  <span className={cn('inline-flex rounded-full px-3 py-1 text-xs font-semibold', getStatusColor(status))}>
    {getStatusText(status)}
  </span>
);

/**
 * One bar per level, and the colour rises with it: LOW is calm teal, MEDIUM
 * amber, HIGH and CRITICAL red. The colours used to be inverted (LOW red,
 * HIGH teal).
 */
const PriorityMeter = ({ priority }: { priority?: TicketPriorityEnum }) => {
  const active =
    priority === TicketPriorityEnum.CRITICAL ? 4
      : priority === TicketPriorityEnum.HIGH ? 3
        : priority === TicketPriorityEnum.MEDIUM ? 2
          : 1;
  const color =
    priority === TicketPriorityEnum.HIGH || priority === TicketPriorityEnum.CRITICAL ? 'bg-red-500'
      : priority === TicketPriorityEnum.MEDIUM ? 'bg-orange-400'
        : 'bg-teal-500';
  return (
    <div className="flex items-center justify-end gap-3">
      <span className="font-semibold text-slate-700">{getPriorityText(priority)}</span>
      <div className="flex gap-1" dir="ltr">
        {Array.from({ length: 4 }).map((_, index) => (
          <span key={index} className={cn('h-1.5 w-8 rounded-full', index < active ? color : 'bg-slate-100')} />
        ))}
      </div>
    </div>
  );
};

const priorityOptions = [
  { value: TicketPriorityEnum.LOW, label: 'ضعيفة' },
  { value: TicketPriorityEnum.MEDIUM, label: 'متوسطة' },
  { value: TicketPriorityEnum.HIGH, label: 'أولوية عالية' },
  { value: TicketPriorityEnum.CRITICAL, label: 'حرجة' },
];

const statusOptions = [
  { value: TicketStatusEnum.OPEN, label: 'مفتوح' },
  { value: TicketStatusEnum.IN_PROGRESS, label: 'قيد المعالجة' },
  { value: TicketStatusEnum.ON_HOLD, label: 'تمت الإحالة' },
  { value: TicketStatusEnum.RESOLVED, label: 'تم حل التذكرة' },
  { value: TicketStatusEnum.CLOSED, label: 'تم الغلق' },
  { value: TicketStatusEnum.CANCELLED, label: 'تم إلغاء' },
];

const departmentOptions = [
  { value: DepartmentEnum.IT, label: 'البرمجيات' },
  { value: DepartmentEnum.CUSTOMER_SERVICE, label: 'خدمة العملاء' },
  { value: DepartmentEnum.FINANCE, label: 'المالية' },
  { value: DepartmentEnum.MARKETING, label: 'التسويق' },
  { value: DepartmentEnum.SALES, label: 'المبيعات' },
  { value: DepartmentEnum.OTHER, label: 'ملاحظات' },
];

const typeOptions = [
  { value: TicketTypeEnum.SUPPORT, label: 'أولوية عالية' },
  { value: TicketTypeEnum.BUG, label: 'مشكلة تقنية' },
  { value: TicketTypeEnum.QUESTION, label: 'استفسار' },
  { value: TicketTypeEnum.FEEDBACK, label: 'ملاحظات' },
  { value: TicketTypeEnum.OTHER, label: 'أخرى' },
];

const getVisiblePages = (page: number, totalPages: number): Array<number | 'ellipsis'> => {
  if (totalPages <= 5) return Array.from({ length: totalPages }, (_, index) => index + 1);
  const start = Math.max(2, Math.min(page - 1, totalPages - 3));
  const middle = Array.from({ length: 3 }, (_, index) => start + index);

  return [1, ...(start > 2 ? ['ellipsis' as const] : []), ...middle, ...(start + 2 < totalPages - 1 ? ['ellipsis' as const] : []), totalPages];
};

const formatDate = (date: string) => new Date(date).toLocaleDateString('en-GB');
const formatTime = (date: string) => new Date(date).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
const getTicketUnreadCount = (ticket: SupportTicket) => (
  ticket.unreadCount ?? ticket.unreadMessages ?? ticket.unread_count ?? 0
);
const formatFileSize = (size?: number) => {
  if (!size) return '-';
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
};

const AttachmentImagePreview = ({ url, alt }: { url: string; alt: string }) => {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div className="mb-3 grid h-28 place-items-center rounded-2xl bg-red-50 px-4 text-center">
        <p className="text-sm font-semibold text-red-500">تعذر تحميل الملف من التخزين</p>
        <p className="mt-1 text-xs font-semibold text-red-400">المفتاح غير موجود أو رابط التوقيع غير صحيح</p>
      </div>
    );
  }

  return (
    <a href={url} target="_blank" rel="noreferrer" className="mb-3 block overflow-hidden rounded-2xl bg-slate-50">
      <img src={url} alt={alt} className="h-40 w-full object-cover" onError={() => setFailed(true)} />
    </a>
  );
};

const getAttachmentUrl = (attachment: SupportTicketAttachment) => attachment.url || attachment.fileUrl || null;
const isAttachmentAvailable = (attachment: SupportTicketAttachment) => {
  if (attachment.available === false) return false;
  return Boolean(attachment.url || attachment.fileUrl);
};
const getMessageSenderName = (message: SupportMessage) => {
  if (message.storeUser?.user?.name) return message.storeUser.user.name;
  if (message.sender?.name) return message.sender.name;
  if (message.senderType === 'SYSTEM_USER') return 'فريق الدعم';
  if (message.senderType === 'STORE_USER') return 'مستخدم المتجر';
  // The contact form. No account behind it, so no name comes back on the row.
  if (message.senderType === 'USER') return 'زائر الموقع';
  return '';
};
const getAttachmentType = (attachment: SupportTicketAttachment) => {
  if (attachment.mimeType?.includes('/')) return attachment.mimeType.split('/')[1].toUpperCase();
  const source = attachment.fileName || attachment.name || '';
  const type = source.split('.').pop();
  return type ? type.toUpperCase() : 'FILE';
};
const isImageAttachment = (attachment: SupportTicketAttachment) => {
  if (attachment.mimeType?.startsWith('image/')) return true;
  return /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(attachment.fileName || attachment.name || '');
};
const decodeAttachmentName = (value: string) => {
  try {
    if (/[ØÙÃÂ]/.test(value)) {
      return decodeURIComponent(escape(value));
    }
  } catch {
    // keep original name if decoding fails
  }
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

const getPriorityText = (priority: string | undefined) => {
  const priorityMap: { [key: string]: string } = {
    [TicketPriorityEnum.CRITICAL]: 'أولوية عالية',
    [TicketPriorityEnum.HIGH]: 'أولوية عالية',
    [TicketPriorityEnum.MEDIUM]: 'متوسطة',
    [TicketPriorityEnum.LOW]: 'ضعيفة',
  };
  return priority ? priorityMap[priority] || priority : 'غير محدد';
};

const getStatusText = (status: string | undefined) => {
  const statusMap: { [key: string]: string } = {
    [TicketStatusEnum.OPEN]: 'مفتوح',
    [TicketStatusEnum.IN_PROGRESS]: 'قيد المعالجة',
    [TicketStatusEnum.ON_HOLD]: 'تمت الإحالة',
    [TicketStatusEnum.RESOLVED]: 'تم حل التذكرة',
    [TicketStatusEnum.CLOSED]: 'تم الغلق',
    [TicketStatusEnum.CANCELLED]: 'تم إلغاء',
  };
  return status ? statusMap[status] || status : 'غير محدد';
};

const getStatusColor = (status: string | undefined) => {
  const colors: { [key: string]: string } = {
    [TicketStatusEnum.OPEN]: 'bg-violet-50 text-violet-700',
    [TicketStatusEnum.IN_PROGRESS]: 'bg-cyan-50 text-cyan-600',
    [TicketStatusEnum.ON_HOLD]: 'bg-orange-50 text-orange-500',
    [TicketStatusEnum.RESOLVED]: 'bg-emerald-50 text-emerald-500',
    [TicketStatusEnum.CLOSED]: 'bg-slate-100 text-slate-600',
    [TicketStatusEnum.CANCELLED]: 'bg-red-50 text-red-500',
  };
  return status ? colors[status] || 'bg-slate-100 text-slate-600' : 'bg-slate-100 text-slate-600';
};

const getDepartmentText = (department: string | undefined) => {
  const deptMap: { [key: string]: string } = {
    [DepartmentEnum.FINANCE]: 'المالية',
    [DepartmentEnum.MARKETING]: 'التسويق',
    [DepartmentEnum.SALES]: 'المبيعات',
    [DepartmentEnum.CUSTOMER_SERVICE]: 'خدمة العملاء',
    [DepartmentEnum.IT]: 'البرمجيات',
    [DepartmentEnum.OTHER]: 'ملاحظات',
  };
  return department ? deptMap[department] || department : 'غير محدد';
};

export default Support;
