import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { MessagesSquare, RefreshCw, Settings2 } from 'lucide-react';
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
  StatusDot,
} from '@/components/dashboard';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/contexts/AuthContext';
import { waridInboxService, waridRedirectUri, type WaridInboxStatus } from '../services/waridInboxService';

/**
 * «صندوق الرسائل»: Mel's Warid inbox (WhatsApp and the other channels Warid
 * holds) inside the admin, so the team answers customers without leaving it.
 *
 * Warid shows its own inbox in an iframe, signed in as the person who
 * connected the app. The owner sets the Warid app up once from here (client
 * id and secret, then "ربط وارد"); everyone with access then just sees the
 * inbox. Each visit asks the server for a fresh one-time link.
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
  const canSetUp = user?.role === 'owner' || user?.role === 'developer';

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
              {canSetUp && (
                <SecondaryActionButton onClick={() => setShowSettings(true)}>
                  <Settings2 strokeWidth={1.75} />
                  إعدادات وارد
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
          {!canSetUp ? (
            <EmptyState kind="chat" title="صندوق الرسائل غير مربوط بعد" hint="يربطه مالك المنصة من هذه الصفحة." />
          ) : !status.hasApp ? (
            <EmptyState
              kind="chat"
              title="اربط وارد لعرض محادثات العملاء هنا"
              hint="أدخل بيانات تطبيق وارد أولاً، ثم اربطه بمساحة عمل ميل."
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
              title="بقي ربط مساحة عمل وارد"
              hint="ستنتقل إلى وارد للموافقة، ثم تعود إلى هذه الصفحة."
              action={
                <div className="flex gap-2">
                  <SecondaryActionButton onClick={() => setShowSettings(true)}>
                    <Settings2 strokeWidth={1.75} />
                    الإعدادات
                  </SecondaryActionButton>
                  <PrimaryActionButton onClick={() => void connect()}>
                    {connecting ? <Spinner className="size-3.5" /> : <MessagesSquare strokeWidth={1.75} />}
                    ربط وارد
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
}: {
  status: WaridInboxStatus;
  onClose: () => void;
  onSaved: (s: WaridInboxStatus) => void;
  onConnect: () => void;
}) => {
  const [clientId, setClientId] = useState(status.clientId);
  const [clientSecret, setClientSecret] = useState('');
  const [error, setError] = useState('');
  const [disconnecting, setDisconnecting] = useState(false);

  const submit = async () => {
    setError('');
    if (!clientId.trim()) return setError('أدخل معرّف التطبيق');
    if (!status.hasApp && !clientSecret.trim()) return setError('أدخل المفتاح السري');
    try {
      const next = await waridInboxService.saveApp({ clientId: clientId.trim(), clientSecret: clientSecret.trim() || undefined });
      onSaved(next);
      onClose();
    } catch (err) {
      setError(arabic(err, 'تعذر الحفظ'));
    }
  };

  const disconnect = async () => {
    setDisconnecting(true);
    setError('');
    try {
      onSaved(await waridInboxService.disconnect());
      onClose();
    } catch (err) {
      setError(arabic(err, 'تعذر فصل وارد'));
      setDisconnecting(false);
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
        subtitle="تطبيق وارد الذي يعرض صندوق الرسائل"
        icon={<Settings2 />}
        onClose={onClose}
        maxWidth="max-w-lg"
        footer={<DrawerFooter onCancel={onClose} />}
      >
        <div className="space-y-5">
          {error && <AlertMessage>{error}</AlertMessage>}

          <div className="flex items-center justify-between gap-3 rounded-2xl border border-zinc-200/80 px-4 py-3">
            <div className="min-w-0">
              <p className="text-[13px] font-medium text-zinc-700">الحالة</p>
              <p className="mt-0.5 truncate text-xs text-zinc-400">
                {status.connected
                  ? [status.workspaceName, status.connectedBy && `ربطه ${status.connectedBy}`].filter(Boolean).join(' · ') || 'مساحة عمل وارد'
                  : status.hasApp
                    ? 'التطبيق محفوظ، بقي الربط'
                    : 'أدخل بيانات التطبيق ثم احفظ'}
              </p>
            </div>
            {status.connected ? (
              <StatusDot tone="good">مربوط</StatusDot>
            ) : status.hasApp ? (
              <PrimaryActionButton onClick={onConnect}>ربط وارد</PrimaryActionButton>
            ) : (
              <StatusDot tone="idle">غير مربوط</StatusDot>
            )}
          </div>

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
          </div>

          {status.connected && (
            <button
              type="button"
              onClick={() => void disconnect()}
              disabled={disconnecting}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-red-600 hover:underline disabled:opacity-60"
            >
              {disconnecting && <Spinner className="size-3.5" />}
              فصل وارد
            </button>
          )}
        </div>
      </SideDrawer>
    </DrawerForm>
  );
};

export default Inbox;
