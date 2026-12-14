import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { LogOut, MessagesSquare, RefreshCw, Settings2 } from 'lucide-react';
import {
  AlertMessage,
  DrawerFooter,
  DrawerForm,
  EmptyState,
  FormField,
  PageHeader,
  PrimaryActionButton,
  SecondaryActionButton,
  SideDrawer,
  Spinner,
  TableSkeleton,
} from '@/components/dashboard';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/contexts/AuthContext';
import { UserAvatar } from '@/components/UserAvatar';
import { waridInboxService, waridRedirectUri, type WaridInboxStatus, type WaridSeat } from '../services/waridInboxService';

/**
 * «صندوق الرسائل»: Mel's Warid inbox (WhatsApp and the other channels Warid
 * holds) inside the admin, so the team answers customers without leaving it.
 *
 * Warid shows its own inbox in an iframe, signed in as the person who
 * connected the app. The owner saves the Warid app once from here (client id
 * and secret); then each team member presses «ربط حسابي» with their own Warid
 * seat, so replies carry their name. Each visit asks the server for a fresh
 * one-time link.
 */

const WARID_ORIGIN = 'https://warid.chat';

const errorMessage = (err: unknown, fallback: string) => {
  const message = (err as { response?: { data?: { message?: string | string[] } } })?.response?.data?.message;
  if (Array.isArray(message)) return message[0] ?? fallback;
  return message || fallback;
};

const serverError: Record<string, string> = {
  'Warid is not connected': 'وارد غير مربوط. اربطه من الإعدادات.',
  'Warid is not answering right now': 'وارد لا يستجيب الآن. حاول بعد قليل.',
  'Warid refused the sign-in. Try connecting again.': 'رفض وارد تسجيل الدخول. حاول الربط مرة أخرى.',
  'This Warid sign-in has expired. Try connecting again.': 'انتهت مهلة الربط. حاول مرة أخرى.',
  'Save the Warid app first': 'احفظ بيانات تطبيق وارد أولاً.',
};
const arabic = (err: unknown, fallback: string) => {
  const msg = errorMessage(err, fallback);
  return serverError[msg] ?? msg;
};

const InboxFrameSkeleton = () => (
  <div className="flex min-h-0 flex-1 overflow-hidden rounded-2xl border border-zinc-200/80 bg-white" aria-busy="true">
    <div className="hidden w-72 shrink-0 space-y-4 border-l border-zinc-100 p-4 md:block">
      <Skeleton className="h-9 w-full rounded-xl" />
      {Array.from({ length: 7 }).map((_, i) => (
        <div key={i} className="flex items-center gap-3">
          <Skeleton className="size-9 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-2.5 w-40 max-w-full" />
          </div>
        </div>
      ))}
    </div>
    <div className="flex flex-1 flex-col justify-end gap-3 p-5">
      <Skeleton className="h-9 w-48 rounded-2xl" />
      <Skeleton className="ms-auto h-9 w-56 rounded-2xl" />
      <Skeleton className="h-9 w-40 rounded-2xl" />
      <Skeleton className="mt-4 h-10 w-full rounded-xl" />
    </div>
  </div>
);

const Inbox = () => {
  const { user } = useAuth();
  const canSetUp = user?.role === 'owner' || user?.role === 'admin' || user?.role === 'developer';

  const [status, setStatus] = useState<WaridInboxStatus | null>(null);
  const [error, setError] = useState('');
  const [url, setUrl] = useState<string | null>(null);
  const [frameReady, setFrameReady] = useState(false);
  const [sessionError, setSessionError] = useState('');
  const [connecting, setConnecting] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const handledCallback = useRef(false);
  const connectedRef = useRef(false);

  const loadSession = useCallback(async () => {
    setSessionError('');
    setFrameReady(false);
    setUrl(null);
    try {
      const res = await waridInboxService.session();
      setUrl(res.url);
    } catch (err) {
      setSessionError(arabic(err, 'تعذر فتح صندوق الرسائل'));
      // The connection may have ended on Warid's side.
      waridInboxService
        .status()
        .then((next) => {
          setStatus(next);
          connectedRef.current = next.connected;
        })
        .catch(() => undefined);
    }
  }, []);

  /** A new status; opens the inbox when it has just become connected. */
  const applyStatus = useCallback(
    (next: WaridInboxStatus) => {
      setStatus(next);
      const wasConnected = connectedRef.current;
      connectedRef.current = next.connected;
      if (next.connected && !wasConnected) void loadSession();
    },
    [loadSession],
  );

  // Back from Warid's consent page with ?code&state, or a normal visit.
  useEffect(() => {
    if (handledCallback.current) return;
    handledCallback.current = true;
    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    const state = params.get('state');
    const denied = params.get('error');
    if (code || state || denied) window.history.replaceState(null, '', '/dashboard/inbox');
    const loadStatus = () =>
      waridInboxService
        .status()
        .then(applyStatus)
        .catch((err) => setError(arabic(err, 'تعذر تحميل حالة وارد')));
    if (code && state) {
      waridInboxService
        .finishConnect(code, state)
        .then(applyStatus)
        .catch((err) => {
          setError(arabic(err, 'تعذر ربط وارد'));
          void loadStatus();
        });
      return;
    }
    void loadStatus().then(() => {
      if (denied) setError('أُلغي الربط من صفحة وارد.');
    });
  }, [applyStatus]);

  // Warid tells the page when its 12-hour session ends.
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== WARID_ORIGIN || e.data?.source !== 'warid') return;
      if (e.data.type === 'ready') setFrameReady(true);
      if (e.data.type === 'session_expired') void loadSession();
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [loadSession]);

  const connect = async () => {
    setConnecting(true);
    setError('');
    try {
      window.location.assign(await waridInboxService.connectUrl());
    } catch (err) {
      setError(arabic(err, 'تعذر بدء الربط'));
      setConnecting(false);
    }
  };

  const disconnectMine = async () => {
    setError('');
    try {
      const next = await waridInboxService.disconnect();
      connectedRef.current = false;
      setUrl(null);
      setStatus(next);
    } catch (err) {
      setError(arabic(err, 'تعذر فصل الحساب'));
    }
  };

  const loading = status === null && !error;

  return (
    <div className="flex min-h-[calc(100dvh-7rem)] flex-col gap-5 md:min-h-[calc(100dvh-8.5rem)]" dir="rtl">
      <PageHeader
        title="صندوق الرسائل"
        description="محادثات العملاء على واتساب عبر وارد، والرد عليها من هنا."
        icon={<MessagesSquare />}
        action={
          status?.connected ? (
            <>
              <SecondaryActionButton onClick={() => void loadSession()}>
                <RefreshCw strokeWidth={1.75} />
                تحديث
              </SecondaryActionButton>
              {canSetUp ? (
                <SecondaryActionButton onClick={() => setShowSettings(true)}>
                  <Settings2 strokeWidth={1.75} />
                  إعدادات وارد
                </SecondaryActionButton>
              ) : (
                <SecondaryActionButton onClick={() => void disconnectMine()}>
                  <LogOut strokeWidth={1.75} />
                  فصل حسابي
                </SecondaryActionButton>
              )}
            </>
          ) : undefined
        }
      />

      {error && <AlertMessage>{error}</AlertMessage>}

      {loading && <InboxFrameSkeleton />}

      {status && !status.connected && (
        <div className="flex flex-1 items-center justify-center rounded-2xl border border-zinc-200/80 bg-white">
          {!status.hasApp && !canSetUp ? (
            <EmptyState kind="chat" title="صندوق الرسائل غير جاهز بعد" hint="يُعدّه مالك المنصة من هذه الصفحة أولاً." />
          ) : !status.hasApp ? (
            <EmptyState
              kind="chat"
              title="اربط وارد لعرض محادثات العملاء هنا"
              hint="أدخل بيانات تطبيق وارد أولاً، ثم يربط كل عضو حسابه."
              action={
                <PrimaryActionButton onClick={() => setShowSettings(true)}>
                  <Settings2 strokeWidth={1.75} />
                  إعداد تطبيق وارد
                </PrimaryActionButton>
              }
            />
          ) : (
            <EmptyState
              kind="chat"
              title="اربط حسابك في وارد"
              hint="ادخل بحسابك في فريق وارد، فتظهر ردودك على العملاء باسمك."
              action={
                <div className="flex gap-2">
                  {canSetUp && (
                    <SecondaryActionButton onClick={() => setShowSettings(true)}>
                      <Settings2 strokeWidth={1.75} />
                      الإعدادات
                    </SecondaryActionButton>
                  )}
                  <PrimaryActionButton onClick={() => void connect()}>
                    {connecting ? <Spinner className="size-3.5" /> : <MessagesSquare strokeWidth={1.75} />}
                    ربط حسابي
                  </PrimaryActionButton>
                </div>
              }
            />
          )}
        </div>
      )}

      {status?.connected && sessionError && (
        <div className="flex flex-1 items-center justify-center rounded-2xl border border-zinc-200/80 bg-white">
          <EmptyState
            kind="chat"
            title={sessionError}
            action={
              <SecondaryActionButton onClick={() => void loadSession()}>
                <RefreshCw strokeWidth={1.75} />
                إعادة المحاولة
              </SecondaryActionButton>
            }
          />
        </div>
      )}

      {status?.connected && !sessionError && (
        <div className="relative flex min-h-[560px] flex-1 flex-col">
          {!frameReady && (
            <div className="absolute inset-0 flex">
              <InboxFrameSkeleton />
            </div>
          )}
          {url && (
            <iframe
              key={url}
              src={url}
              title="صندوق رسائل وارد"
              allow="clipboard-write"
              onLoad={() => setTimeout(() => setFrameReady(true), 400)}
              className="min-h-[560px] w-full flex-1 rounded-2xl border border-zinc-200/80 bg-white"
            />
          )}
        </div>
      )}

      {showSettings && status && (
        <WaridSettingsDrawer
          status={status}
          onClose={() => setShowSettings(false)}
          onSaved={applyStatus}
          onConnect={() => void connect()}
          onDisconnectMine={disconnectMine}
        />
      )}
    </div>
  );
};

const WaridSettingsDrawer = ({
  status,
  onClose,
  onSaved,
  onConnect,
  onDisconnectMine,
}: {
  status: WaridInboxStatus;
  onClose: () => void;
  onSaved: (s: WaridInboxStatus) => void;
  onConnect: () => void;
  onDisconnectMine: () => Promise<void>;
}) => {
  const { user } = useAuth();
  const [clientId, setClientId] = useState(status.clientId);
  const [clientSecret, setClientSecret] = useState('');
  const [error, setError] = useState('');
  const [seats, setSeats] = useState<WaridSeat[] | null>(status.hasApp ? null : []);
  const [removing, setRemoving] = useState<string | null>(null);

  useEffect(() => {
    if (!status.hasApp) return;
    waridInboxService
      .seats()
      .then(setSeats)
      .catch(() => setSeats([]));
  }, [status.hasApp]);

  const submit = async () => {
    setError('');
    if (!clientId.trim()) return setError('أدخل معرّف التطبيق');
    if (!status.hasApp && !clientSecret.trim()) return setError('أدخل المفتاح السري');
    if (status.hasApp && clientId.trim() !== status.clientId && !clientSecret.trim())
      return setError('تطبيق جديد يحتاج مفتاحه السري');
    try {
      const next = await waridInboxService.saveApp({ clientId: clientId.trim(), clientSecret: clientSecret.trim() || undefined });
      onSaved(next);
      onClose();
    } catch (err) {
      setError(arabic(err, 'تعذر الحفظ'));
    }
  };

  const remove = async (seat: WaridSeat) => {
    setRemoving(seat.memberId);
    setError('');
    try {
      if (seat.memberId === user?.id) {
        await onDisconnectMine();
        setSeats((current) => current?.filter((s) => s.memberId !== seat.memberId) ?? null);
      } else {
        setSeats(await waridInboxService.removeSeat(seat.memberId));
      }
    } catch (err) {
      setError(arabic(err, 'تعذر فصل الحساب'));
    } finally {
      setRemoving(null);
    }
  };

  return (
    <DrawerForm
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        return submit();
      }}
    >
      <SideDrawer
        title="إعدادات وارد"
        subtitle="تطبيق وارد وحسابات الفريق المربوطة"
        icon={<Settings2 />}
        onClose={onClose}
        maxWidth="max-w-lg"
        footer={<DrawerFooter onCancel={onClose} />}
      >
        <div className="space-y-6">
          {error && <AlertMessage>{error}</AlertMessage>}

          {status.hasApp && (
            <section>
              <div className="mb-2 flex items-center justify-between gap-3">
                <h3 className="text-[13px] font-medium text-zinc-700">حسابات الفريق في وارد</h3>
                {!status.connected && (
                  <button type="button" onClick={onConnect} className="text-xs font-medium text-ink hover:underline">
                    ربط حسابي
                  </button>
                )}
              </div>
              <div className="overflow-hidden rounded-2xl border border-zinc-200/80">
                {seats === null ? (
                  <div className="p-3">
                    <TableSkeleton rows={2} bare />
                  </div>
                ) : seats.length === 0 ? (
                  <EmptyState compact kind="people" title="لم يربط أحد حسابه بعد" />
                ) : (
                  <ul className="divide-y divide-zinc-100">
                    {seats.map((seat) => (
                      <li key={seat.memberId} className="flex items-center gap-3 px-4 py-3">
                        <UserAvatar seed={seat.memberId} team className="size-8" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13px] font-medium text-zinc-700">{seat.memberName || 'عضو'}</p>
                          <p className="truncate text-xs text-zinc-400" dir="auto">
                            {[seat.waridName, seat.waridEmail].filter(Boolean).join(' · ') || 'حساب وارد'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void remove(seat)}
                          disabled={removing === seat.memberId}
                          className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-red-600 hover:underline disabled:opacity-60"
                        >
                          {removing === seat.memberId && <Spinner className="size-3.5" />}
                          فصل
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <p className="mt-2 text-xs text-zinc-400">كل عضو يربط حسابه من صفحة صندوق الرسائل، ويحتاج مقعداً في فريق وارد.</p>
            </section>
          )}

          <section className="space-y-5">
            <h3 className="text-[13px] font-medium text-zinc-700">تطبيق وارد</h3>
            <FormField label="معرّف التطبيق (Client ID)" value={clientId} onChange={setClientId} required />
            <FormField
              label="المفتاح السري (Client secret)"
              type="password"
              value={clientSecret}
              onChange={setClientSecret}
              placeholder={status.hasApp ? 'محفوظ. اتركه فارغاً للإبقاء عليه' : ''}
            />
            <div className="rounded-2xl bg-zinc-50 px-4 py-3 text-xs leading-6 text-zinc-500">
              <p>في وارد: المطورون ← تطبيقاتك ← إنشاء تطبيق، بصلاحية dashboard:open.</p>
              <p>
                رابط العودة: <span dir="ltr" className="font-mono text-zinc-700">{waridRedirectUri()}</span>
              </p>
              <p>
                وفي «التضمين في تطبيقك» أضف الموقع: <span dir="ltr" className="font-mono text-zinc-700">{window.location.origin}</span>
              </p>
              <p>تغيير التطبيق يفصل حسابات الجميع.</p>
            </div>
          </section>
        </div>
      </SideDrawer>
    </DrawerForm>
  );
};

export default Inbox;
