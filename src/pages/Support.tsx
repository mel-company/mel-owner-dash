import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Code2,
  Download,
  FileText,
  Headphones,
  Link2,
  Mail,
  MessageCircle,
  Paperclip,
  Phone,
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
  DrawerFooter,
  LoadingState,
  DrawerForm,
  ModalCancelButton,
  ModalOverlay,
  PageHeader,
  Pagination,
  PrimaryActionButton,
  StatStrip,
  Spinner,
  StoreLogo,
  TableShell,
  EmptyState,
} from '@/components/dashboard';
import { useModalClose, usePending } from '@/components/dashboard/modal-state';
import { UserAvatar } from '@/components/UserAvatar';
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

const pageSizeOptions = [20, 50, 100];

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
  const [pageSize, setPageSize] = useState(20);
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
    return <LoadingState />;
  }

  return (
    <div className="page-shell text-right" dir="rtl">
      <PageHeader
        title={pageTitle}
        description={
          <>
            عدد التذاكر <span className="font-semibold text-ink">{total.toLocaleString('en-US')}</span> في {pageDescriptionLabel}
          </>
        }
        icon={<PageTitleIcon className="h-5 w-5 sm:h-6 sm:w-6" />}
        action={(
          <PrimaryActionButton onClick={openCreateModal}>
            <Plus className="h-4 w-4" />
            إضافة تذكرة جديدة
          </PrimaryActionButton>
        )}
      />

      {error && (
        <div className="rounded-2xl border border-red-100 bg-red-50 px-4 py-3 text-sm font-semibold text-red-600">
          {error}
        </div>
      )}

      <StatStrip
        cols={3}
        items={[
          { label: 'إجمالي التذاكر', value: typeof ticketStats.all === 'number' ? ticketStats.all.toLocaleString('en-US') : '—' },
          { label: 'المفتوحة وقيد المعالجة', value: typeof ticketStats.open === 'number' ? ticketStats.open.toLocaleString('en-US') : '—' },
          { label: 'المغلقة والمحلولة والملغاة', value: typeof ticketStats.closed === 'number' ? ticketStats.closed.toLocaleString('en-US') : '—' },
        ]}
      />

      <div className="toolbar-row">
        <h2 className="text-sm font-semibold text-ink">
          {activeFilterCount > 0 ? 'نتائج البحث والفلاتر' : listTitle}
        </h2>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:flex-nowrap">
          <button
            type="button"
            onClick={() => {
              setDraftFilters(filters);
              setShowFilters(true);
            }}
            className={cn(
              'view-button h-9 relative inline-flex items-center gap-2',
              activeFilterCount > 0 && 'border-zinc-300 bg-zinc-100 text-ink'
            )}
          >
            الفلاتر
            {activeFilterCount > 0 && (
              <span className="rounded-full bg-zinc-700 px-1.5 text-[10px] leading-4 text-white">+{activeFilterCount}</span>
            )}
            <SlidersHorizontal className="h-4 w-4" />
          </button>
          <div className="relative min-w-0 flex-1 sm:w-72 sm:flex-none">
            <Search className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              value={filters.search}
              onChange={(event) => {
                setPage(1);
                setFilters((current) => ({ ...current, search: event.target.value }));
              }}
              placeholder="ابحث عن التذاكر"
              className="h-9 w-full rounded-xl border border-zinc-200 bg-white pr-9 pl-3 text-[13px] outline-none transition focus:border-zinc-300 focus:ring-4 focus:ring-zinc-100"
            />
          </div>
        </div>
      </div>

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
  <div className="relative grid size-10 place-items-center rounded-xl bg-zinc-100 text-ink">
    {children}
    <span className="absolute -left-1 -top-1 h-3 w-3 rounded-full bg-zinc-100" />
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
      <div className="grid grid-cols-2 gap-2">
        {hasPhone && (
          <button
            type="button"
            disabled={busy}
            onClick={openWhatsApp}
            className="inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-zinc-200 bg-white px-2 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-60"
          >
            <MessageCircle className="size-4 text-emerald-600" strokeWidth={1.75} />
            {busy ? '...' : 'واتساب'}
          </button>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={copyChatLink}
          className={cn("inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-zinc-200 bg-white px-2 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-60", !hasPhone && "col-span-2")}
        >
          <Link2 className="size-4 text-zinc-400" strokeWidth={1.75} />
          {copied ? 'تم النسخ' : 'نسخ الرابط'}
        </button>
      </div>
      {chatUrl && (
        <a
          href={chatUrl}
          target="_blank"
          rel="noreferrer"
          dir="ltr"
          className="block truncate text-left text-[11px] text-zinc-500 underline underline-offset-2"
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
        <button type="button" onClick={onReset} className="h-14 rounded-2xl bg-zinc-100 font-medium text-zinc-600">
          إعادة تعيين
        </button>
        <button type="button" onClick={onApply} className="h-10 rounded-xl bg-ink text-sm font-medium text-white hover:bg-ink/90">
          تطبيق الفلاتر
        </button>
      </div>
    </div>
  </ModalOverlay>
);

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
  return (
    <TableShell
      footer={<Pagination page={page} totalPages={totalPages} pageSize={pageSize} pageSizeOptions={pageSizeOptions} onPageChange={onPageChange} onPageSizeChange={onPageSizeChange} />}
    >
        <table className="w-full">
          <thead>
            <tr className="border-b border-zinc-100 bg-zinc-50/60 text-sm text-zinc-700">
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
          <tbody className="divide-y divide-zinc-100">
            {tickets.map((ticket, index) => {
              const unread = unreadMap[ticket.id] ?? getTicketUnreadCount(ticket);
              return (
              <tr key={ticket.id} className="text-sm text-zinc-700 transition hover:bg-zinc-50/70">
                <td className="px-5 py-4">
                  <div className="flex items-center gap-4">
                    <span className="text-xs text-zinc-500">{String((page - 1) * pageSize + index + 1).padStart(2, '0')}</span>
                    <span className="font-semibold text-ink">#{ticket.id.slice(0, 7)}</span>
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
                    <span className="font-medium text-zinc-900">
                      {ticket.source === TicketSourceEnum.LANDING_PAGE
                        ? ticket.contactName || 'زائر — صفحة الهبوط'
                        : ticket.store?.name || ticket.title}
                    </span>
                    <TicketLogo index={index} />
                  </div>
                </td>
                <td className="max-w-[280px] px-5 py-4">
                  <p className="font-medium text-zinc-900">{ticket.title}</p>
                  <p className="mt-1 truncate text-xs font-medium text-zinc-400">
                    {ticket.lastMessagePreview || ticket.description || '—'}
                  </p>
                </td>
                <td className="px-5 py-4 font-medium text-zinc-700">{getDepartmentText(ticket.department)}</td>
                <td className="px-5 py-4 text-zinc-600">
                  <p className="font-medium">{formatDate(ticket.lastMessageAt || ticket.updatedAt || ticket.createdAt)}</p>
                  <p className="text-xs text-zinc-400">{formatTime(ticket.lastMessageAt || ticket.updatedAt || ticket.createdAt)}</p>
                </td>
                <td className="px-5 py-4"><PriorityMeter priority={ticket.priority} /></td>
                <td className="px-5 py-4"><StatusBadge status={ticket.status} /></td>
                <td className="px-5 py-4">
                  <div className="flex items-center gap-3">
                    <button onClick={() => onDelete(ticket)} className="text-red-400 transition hover:text-red-600" aria-label="حذف">
                      <Trash2 className="h-4 w-4" />
                    </button>
                    <button onClick={() => onView(ticket)} className="relative text-zinc-400 transition hover:text-ink" aria-label="فتح التذكرة">
                      <MessageCircle className="h-4 w-4" />
                      {unread > 0 && <span className="absolute -left-1 -top-1 h-2.5 w-2.5 rounded-full bg-red-500" />}
                    </button>
                  </div>
                </td>
              </tr>
            )})}
            {tickets.length === 0 && (
              <tr>
                <td colSpan={8} className="p-0"><EmptyState title="لا توجد تذاكر" /></td>
              </tr>
            )}
          </tbody>
        </table>
    </TableShell>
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

  const storeLogo = ticket.store?.logo ?? null;
  const departmentLabel = departmentOptions.find((option) => option.value === ticket.department)?.label || '—';
  const threadRef = useRef<HTMLDivElement>(null);

  // Open on the latest message, and follow new ones.
  useEffect(() => {
    const node = threadRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages.length]);

  return (
    <ModalOverlay onClose={onClose} className="bg-zinc-900/30 backdrop-blur-[2px]">
      <div role="dialog" aria-modal="true" className="drawer-panel-side fixed inset-y-0 left-0 z-10000 flex w-full max-w-5xl flex-col overflow-hidden bg-white shadow-2xl sm:inset-y-3 sm:left-3 sm:w-[calc(100%-1.5rem)] sm:rounded-3xl sm:ring-1 sm:ring-zinc-200/70">
        {/* Header: what the ticket is, and its state at a glance. */}
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-zinc-100 px-6 py-5">
          <div className="min-w-0 text-right">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-lg font-semibold text-ink">{ticket.title || ticket.contactName || 'تذكرة دعم'}</h2>
              <span className="shrink-0 rounded-md bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] text-zinc-500" dir="ltr">#{ticket.id.slice(0, 8)}</span>
            </div>
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-xs">
              <MetaChip><StatusBadge status={ticket.status} /></MetaChip>
              <MetaChip><PriorityMeter priority={ticket.priority} /></MetaChip>
              <MetaChip>{departmentLabel}</MetaChip>
              {ticket.createdAt && <MetaChip><span className="tabular-nums">{formatDate(ticket.createdAt)}</span></MetaChip>}
            </div>
          </div>
          <ModalCloseX onClose={onClose} />
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-[minmax(0,1fr)_300px] lg:overflow-hidden">
          {/* Conversation: the main column. */}
          <section className="flex min-h-[60dvh] flex-col lg:min-h-0">
            <div ref={threadRef} className="chat-wallpaper flex-1 overflow-y-auto px-6 py-6 [scrollbar-width:thin]">
              {messages.map((message, index) => {
                const isStoreSide = message.senderType === 'STORE_USER' || message.senderType === 'CUSTOMER' || message.senderType === 'USER';
                const senderName = getMessageSenderName(message);
                const text = message.content || message.message || '';
                const messageAttachments = message.attachments || [];
                const previous = messages[index - 1];
                const senderKey = (m: SupportMessage) => `${m.senderType}:${m.senderId ?? m.storeUserId ?? ''}`;
                const sameRun = previous && senderKey(previous) === senderKey(message)
                  && new Date(message.createdAt).getTime() - new Date(previous.createdAt).getTime() < 5 * 60_000;
                const newDay = !previous || new Date(previous.createdAt).toDateString() !== new Date(message.createdAt).toDateString();
                const avatarSeed = message.senderId || message.storeUserId || ticket.contactEmail || ticket.id;

                return (
                  <div key={message.id} className={cn(sameRun && !newDay ? 'mt-1' : 'mt-5 first:mt-0')}>
                    {newDay && (
                      <div className="mb-5 flex justify-center">
                        <span className="rounded-full bg-white px-3 py-1 text-[11px] text-zinc-500 ring-1 ring-zinc-200/80">{formatDay(message.createdAt)}</span>
                      </div>
                    )}
                    <div className={cn('flex items-end gap-2.5', isStoreSide ? 'flex-row-reverse' : 'flex-row')}>
                      <div className="w-8 shrink-0">
                        {!(sameRun && !newDay) && (
                          <UserAvatar seed={avatarSeed} team={!isStoreSide} className="size-8 ring-2 ring-white" />
                        )}
                      </div>
                      <div className={cn('flex max-w-[72%] flex-col gap-1', isStoreSide ? 'items-end' : 'items-start')}>
                        {!(sameRun && !newDay) && (
                          <div className="flex items-center gap-2 px-1 text-[11px] text-zinc-400">
                            {senderName && <span className="font-medium text-zinc-600">{senderName}</span>}
                            <span className="tabular-nums">{formatTime(message.createdAt)}</span>
                          </div>
                        )}
                        <div
                          className={cn(
                            'w-fit max-w-full rounded-2xl px-4 py-2.5 text-[13px] leading-6 shadow-[0_1px_2px_rgba(24,24,27,0.04)]',
                            isStoreSide ? 'rounded-bl-md bg-white text-zinc-800 ring-1 ring-zinc-200/80' : 'rounded-br-md bg-zinc-100 text-zinc-900 ring-1 ring-zinc-200',
                          )}
                        >
                          {text ? <p className="whitespace-pre-wrap break-words">{text.replace(/\n{3,}/g, '\n\n').trim()}</p> : null}
                          {messageAttachments.length > 0 && (
                            <div className={cn('space-y-2', text && 'mt-3')}>
                              {messageAttachments.map((attachment) => {
                                const url = getAttachmentUrl(attachment);
                                const name = decodeAttachmentName(attachment.fileName || attachment.name || 'Attachment');
                                const available = isAttachmentAvailable(attachment);

                                if (!available || !url) {
                                  return (
                                    <div key={attachment.id} className="rounded-xl bg-red-50 px-3 py-2 text-xs text-red-600">
                                      مرفق غير متوفر: {name}
                                    </div>
                                  );
                                }

                                if (isImageAttachment(attachment)) {
                                  return (
                                    <a key={attachment.id} href={url} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-xl">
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
                                    className="inline-flex items-center gap-2 rounded-xl bg-white/80 px-3 py-2 text-xs text-zinc-700 ring-1 ring-zinc-200"
                                  >
                                    <FileText className="size-3.5" strokeWidth={1.75} />
                                    {name}
                                  </a>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
              {messages.length === 0 && (
                <div className="grid h-full place-items-center">
                  <EmptyState compact kind="chat" icon={MessageCircle} title="لا توجد رسائل بعد" />
                </div>
              )}
            </div>

            {/* Composer */}
            <div className="shrink-0 space-y-2 border-t border-zinc-100 bg-white px-6 py-4">
              {replyError && (
                <p className="rounded-xl bg-red-50 px-3 py-2 text-xs text-red-600">{replyError}</p>
              )}
              {customerNotify && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
                  <span>تم إرسال الرد للزبون عبر واتساب / SMS</span>
                  <div className="flex items-center gap-3">
                    {customerNotify.whatsappUrl && (
                      <a href={customerNotify.whatsappUrl} target="_blank" rel="noreferrer" className="font-medium underline underline-offset-2">
                        إعادة الإرسال يدوياً
                      </a>
                    )}
                    <a href={customerNotify.chatUrl} target="_blank" rel="noreferrer" className="font-medium underline underline-offset-2">
                      رابط محادثة الزبون
                    </a>
                  </div>
                </div>
              )}
              <div className="flex items-end gap-1.5 rounded-2xl border border-zinc-200 bg-white p-1.5 shadow-[0_1px_2px_rgba(24,24,27,0.04)] transition focus-within:border-zinc-300 focus-within:ring-4 focus-within:ring-zinc-100">
                <label className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-xl text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700" aria-label="إرفاق ملف">
                  <Paperclip className="size-4" strokeWidth={1.75} />
                  <input type="file" multiple className="hidden" onChange={(event) => event.target.files && onUploadAttachments(event.target.files)} />
                </label>
                <textarea
                  value={reply}
                  onChange={(event) => setReply(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && !event.shiftKey) {
                      event.preventDefault();
                      onSendReply();
                    }
                  }}
                  rows={1}
                  placeholder="اكتب ردك…"
                  disabled={replySending}
                  className="max-h-32 min-h-9 flex-1 resize-none bg-transparent px-1 py-2 text-[13px] leading-5 outline-none [field-sizing:content] placeholder:text-zinc-400 disabled:opacity-60"
                />
                <button
                  type="button"
                  disabled={replySending || !reply.trim()}
                  onClick={onSendReply}
                  aria-label="إرسال"
                  className="grid size-9 shrink-0 place-items-center rounded-xl bg-ink text-white transition hover:bg-ink/90 disabled:bg-zinc-100 disabled:text-zinc-400"
                >
                  {replySending ? <Spinner className="size-4" /> : <Send className="size-4 -scale-x-100" strokeWidth={1.75} />}
                </button>
              </div>
              <p className="px-1 text-[11px] text-zinc-400">Enter للإرسال · Shift + Enter لسطر جديد</p>
            </div>
          </section>

          {/* Side column: who, where, and the files. */}
          <aside className="space-y-3 border-zinc-100 bg-zinc-50/60 p-4 lg:overflow-y-auto lg:border-r [scrollbar-width:thin]">
            {/* A contact-form visitor has no account and never sees this
                thread — a reply reaches them by WhatsApp or email, so the
                address has to be one click away. */}
            {ticket.contactEmail && (
              <SideCard>
                <div className="flex items-center gap-3">
                  <UserAvatar seed={ticket.contactEmail} className="size-10" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-zinc-900">{ticket.contactName || '—'}</p>
                    <p className="text-[11px] text-zinc-400">من صفحة الهبوط</p>
                  </div>
                </div>
                <div className="mt-4 space-y-2 text-[13px]">
                  <a href={`mailto:${ticket.contactEmail}`} className="flex min-w-0 items-center gap-2.5 text-zinc-600 hover:text-zinc-900">
                    <Mail className="size-4 shrink-0 text-zinc-400" strokeWidth={1.75} />
                    <span dir="ltr" className="truncate">{ticket.contactEmail}</span>
                  </a>
                  {ticket.contactPhone && (
                    <a href={`tel:${ticket.contactPhone}`} className="flex items-center gap-2.5 text-zinc-600 hover:text-zinc-900">
                      <Phone className="size-4 text-zinc-400" strokeWidth={1.75} />
                      <span dir="ltr" className="tabular-nums">{ticket.contactPhone}</span>
                    </a>
                  )}
                </div>
                <LandingContactActions ticketId={ticket.id} hasPhone={Boolean(ticket.contactPhone)} />
              </SideCard>
            )}

            <SideCard title="التفاصيل">
              <dl className="space-y-3 text-[13px]">
                <DetailRow label="المتجر">
                  {ticket.storeId || ticket.store ? (
                    <span className="flex min-w-0 items-center gap-2">
                      <StoreLogo logo={storeLogo} className="size-6" />
                      <span className="truncate">{storeName}</span>
                    </span>
                  ) : <span className="text-zinc-400">بدون متجر</span>}
                </DetailRow>
                <DetailRow label="القسم">{departmentLabel}</DetailRow>
                {ticket.createdAt && <DetailRow label="أُنشئت"><span className="tabular-nums">{formatDate(ticket.createdAt)} · {formatTime(ticket.createdAt)}</span></DetailRow>}
                <DetailRow label="الرسائل"><span className="tabular-nums">{messages.length}</span></DetailRow>
              </dl>
            </SideCard>

            <SideCard
              title={`المرفقات${attachments.length > 0 ? ` · ${attachments.length}` : ''}`}
              action={hasUnavailableAttachments ? (
                <button type="button" onClick={onRepairAttachments} className="text-xs font-medium text-amber-700 hover:underline">
                  إصلاح
                </button>
              ) : undefined}
            >
              <div className="space-y-2">
                {attachments.map((attachment) => {
                  const available = isAttachmentAvailable(attachment);
                  const fileUrl = getAttachmentUrl(attachment);
                  const fileName = decodeAttachmentName(attachment.fileName || attachment.name || 'Attachment');
                  const isImage = isImageAttachment(attachment);

                  return (
                    <div key={attachment.id} className="group flex items-center gap-3 rounded-xl p-1.5 transition hover:bg-zinc-50">
                      {available && isImage && fileUrl ? (
                        <img src={fileUrl} alt="" className="size-9 shrink-0 rounded-lg object-cover" />
                      ) : (
                        <span className={cn('grid size-9 shrink-0 place-items-center rounded-lg', available ? 'bg-zinc-100 text-zinc-500' : 'bg-red-50 text-red-400')}>
                          <FileText className="size-4" strokeWidth={1.6} />
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] text-zinc-800" dir="auto">{fileName}</p>
                        <p className={cn('text-[11px]', available ? 'text-zinc-400' : 'text-red-500')}>
                          {available ? formatFileSize(attachment.size) : 'غير متوفر في التخزين'}
                        </p>
                      </div>
                      <div className="flex items-center opacity-60 transition group-hover:opacity-100">
                        {available && fileUrl && (
                          <a href={fileUrl} target="_blank" rel="noreferrer" aria-label={`تنزيل ${fileName}`} className="grid size-7 place-items-center rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800">
                            <Download className="size-4" strokeWidth={1.75} />
                          </a>
                        )}
                        <button type="button" onClick={() => onDeleteAttachment(attachment.id)} aria-label={`حذف ${fileName}`} className="grid size-7 place-items-center rounded-lg text-zinc-500 hover:bg-red-50 hover:text-red-500">
                          <Trash2 className="size-4" strokeWidth={1.75} />
                        </button>
                      </div>
                    </div>
                  );
                })}
                {attachments.length === 0 && <EmptyState compact kind="files" icon={Paperclip} title="لا توجد مرفقات" />}
                <label className="flex h-9 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-300 text-xs font-medium text-zinc-500 transition hover:border-zinc-400 hover:bg-zinc-50 hover:text-zinc-700">
                  <Paperclip className="size-3.5" strokeWidth={1.75} />
                  رفع مرفق
                  <input type="file" multiple className="hidden" onChange={(event) => event.target.files && onUploadAttachments(event.target.files)} />
                </label>
              </div>
            </SideCard>
          </aside>
        </div>
      </div>
    </ModalOverlay>
  );
};

const SideCard = ({ title, action, children }: { title?: string; action?: ReactNode; children: ReactNode }) => (
  <section className="rounded-2xl bg-white p-4 ring-1 ring-zinc-200/70">
    {title && (
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="text-xs font-medium text-zinc-500">{title}</h3>
        {action}
      </div>
    )}
    {children}
  </section>
);

const MetaChip = ({ children }: { children: ReactNode }) => (
  <span className="inline-flex h-7 items-center rounded-full bg-zinc-100/80 px-2.5 text-zinc-600">{children}</span>
);

const formatDay = (date: string) => {
  const d = new Date(date);
  const today = new Date();
  const yesterday = new Date(Date.now() - 86_400_000);
  if (d.toDateString() === today.toDateString()) return 'اليوم';
  if (d.toDateString() === yesterday.toDateString()) return 'أمس';
  return d.toLocaleDateString('ar-IQ-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' });
};

const DetailRow = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex items-center justify-between gap-3">
    <dt className="shrink-0 text-zinc-400">{label}</dt>
    <dd className="flex min-w-0 justify-end text-zinc-800">{children}</dd>
  </div>
);

const ModalCloseX = ({ onClose }: { onClose: () => void }) => {
  const close = useModalClose();
  return (
    <button type="button" aria-label="إغلاق" onClick={() => (close ? close() : onClose())} className="grid size-9 shrink-0 place-items-center rounded-xl text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700">
      <X className="size-5" strokeWidth={1.75} />
    </button>
  );
};

const DeleteTicketModal = ({ ticket, onClose, onConfirm }: { ticket: SupportTicket; onClose: () => void; onConfirm: () => unknown }) => {
  const [busy, run] = usePending();

  return (
  <ModalOverlay onClose={onClose} locked={busy} className="grid place-items-center bg-black/70 p-6">
    <div role="alertdialog" aria-modal="true" className="modal-panel w-full max-w-4xl rounded-2xl bg-white p-8 text-center shadow-2xl">
      <div className="mx-auto mb-8 flex min-h-72 max-w-3xl items-center justify-center rounded-2xl bg-red-50">
        <div className="rounded-3xl bg-white p-6 shadow-sm">
          <div className="mb-4 flex items-center justify-center gap-4">
            <TicketLogo index={2} />
            <div>
              <p className="text-sm text-zinc-500">تاريخ الإنشاء {formatDate(ticket.createdAt)}</p>
              <h3 className="text-xl font-semibold text-zinc-950">{ticket.title}</h3>
            </div>
          </div>
          <PriorityMeter priority={ticket.priority} />
          <div className="mt-5 rounded-2xl bg-zinc-50 p-4">
            <p className="font-semibold text-zinc-900">{ticket.title}</p>
            <p className="mt-1 text-sm text-zinc-500">{ticket.description}</p>
          </div>
        </div>
      </div>
      <h2 className="text-4xl font-semibold text-red-600">هل انت متأكد من حذف طلب الدعم</h2>
      <p className="mx-auto mt-6 max-w-3xl text-xl font-medium leading-9 text-zinc-600">
        سوف تقوم بحذف طلب الدعم من النظام ولن تستطيع إعادته مرة أخرى؛ لتأكيد العملية يرجى التأكد من التذكرة قبل الحذف.
      </p>
      <div className="mt-8 grid grid-cols-[1fr_2fr] gap-6">
        <ModalCancelButton disabled={busy} className="h-16 rounded-2xl bg-zinc-100 text-xl font-medium text-zinc-600 disabled:opacity-60" />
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
        <h2 className="text-3xl font-semibold text-ink">{title}</h2>
        {subtitle && <p className="mt-1 text-xl font-semibold text-ink">{subtitle}</p>}
      </div>
      <PageIcon>
        <MessageCircle className="h-6 w-6" />
      </PageIcon>
    </div>
    <button type="button" aria-label="إغلاق" onClick={() => (close ? close() : onClose())} className="grid h-10 w-10 place-items-center rounded-full bg-zinc-50 text-zinc-400">
      <X className="h-5 w-5" />
    </button>
  </div>
  );
};

const TextField = ({ label, value, placeholder, onChange }: { label: string; value: string; placeholder?: string; onChange: (value: string) => void }) => (
  <div className="mt-5">
    <label className="mb-2 block text-sm font-medium text-zinc-700">{label}</label>
    <input
      value={value}
      placeholder={placeholder}
      onChange={(event) => onChange(event.target.value)}
      className="h-10 w-full rounded-xl border border-zinc-200 bg-white px-4 text-sm outline-none placeholder:text-zinc-400 focus:border-zinc-300 focus:ring-4 focus:ring-zinc-100"
    />
  </div>
);

const TextAreaField = ({ label, value, placeholder, onChange }: { label: string; value: string; placeholder?: string; onChange: (value: string) => void }) => (
  <div className="mt-5">
    <label className="mb-2 block text-sm font-medium text-zinc-700">{label}</label>
    <textarea
      value={value}
      placeholder={placeholder}
      onChange={(event) => onChange(event.target.value)}
      rows={6}
      className="w-full resize-none rounded-2xl border border-zinc-200 bg-white p-4 text-sm outline-none placeholder:text-zinc-400 focus:border-zinc-300 focus:ring-4 focus:ring-zinc-100"
    />
  </div>
);

const SelectField = ({ label, value, options, placeholder, onChange, disabled }: { label: string; value: string; options: Array<{ value: string; label: string }>; placeholder?: string; onChange?: (value: string) => void; disabled?: boolean }) => (
  <div>
    <label className="mb-2 block text-sm font-medium text-zinc-700">{label}</label>
    <div className="relative">
      <select
        value={value}
        disabled={disabled}
        onChange={(event) => onChange?.(event.target.value)}
        className="h-10 w-full appearance-none rounded-xl border border-zinc-200 bg-white px-4 text-sm text-zinc-600 outline-none disabled:bg-zinc-50 disabled:text-zinc-500"
      >
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </div>
  </div>
);

const AttachmentBox = ({ selectedFiles, onFilesChange }: { selectedFiles: File[]; onFilesChange: (files: FileList) => void }) => (
  <div className="mt-8">
    <h3 className="mb-3 text-lg font-semibold text-zinc-800">أضافة مرفقات للدعم</h3>
    <div className="grid min-h-72 place-items-center rounded-3xl bg-zinc-50">
      <label className="grid h-40 w-64 cursor-pointer place-items-center rounded-3xl border-2 border-dashed border-teal-300 bg-white/50 text-center">
        <div>
          <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-zinc-100 text-zinc-700">
            <Plus className="h-6 w-6" />
          </div>
          <p className="font-medium text-zinc-700">أضافة صورة للغة</p>
          <span className="mt-3 inline-flex rounded-full bg-zinc-100 px-3 py-1 text-xs font-semibold text-ink">PNG, JPG, PDF</span>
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
  void index;
  return (
    <div className="grid size-8 shrink-0 place-items-center rounded-lg bg-zinc-100 text-zinc-400">
      <MessageCircle className="h-4 w-4" strokeWidth={1.6} />
    </div>
  );
};

const StatusBadge = ({ status }: { status?: TicketStatusEnum }) => (
  <span className="inline-flex h-5 items-center gap-1.5 whitespace-nowrap text-xs font-medium text-zinc-600">
    <span aria-hidden className={cn('size-1.5 rounded-full', getStatusColor(status))} />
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
    priority === TicketPriorityEnum.HIGH || priority === TicketPriorityEnum.CRITICAL ? 'bg-red-400'
      : priority === TicketPriorityEnum.MEDIUM ? 'bg-amber-400'
        : 'bg-zinc-400';
  return (
    <div className="flex items-center justify-end gap-2">
      <span className="text-zinc-700">{getPriorityText(priority)}</span>
      <div className="flex gap-1" dir="ltr">
        {Array.from({ length: 4 }).map((_, index) => (
          <span key={index} className={cn('h-1 w-3 rounded-full', index < active ? color : 'bg-zinc-200')} />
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

/** The status dot's colour (Warid ops: dot plus word, no filled pill). */
const getStatusColor = (status: string | undefined) => {
  const colors: { [key: string]: string } = {
    [TicketStatusEnum.OPEN]: 'bg-brand-500',
    [TicketStatusEnum.IN_PROGRESS]: 'bg-amber-500',
    [TicketStatusEnum.ON_HOLD]: 'bg-amber-500',
    [TicketStatusEnum.RESOLVED]: 'bg-emerald-500',
    [TicketStatusEnum.CLOSED]: 'bg-zinc-300',
    [TicketStatusEnum.CANCELLED]: 'bg-red-500',
  };
  return status ? colors[status] || 'bg-zinc-300' : 'bg-zinc-300';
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
