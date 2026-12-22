import { useState } from 'react';
import { Copy, Send, X } from 'lucide-react';
import { ModalOverlay, Spinner } from '@/components/dashboard';
import { useModalClose } from '@/components/dashboard/modal-state';
import { UserAvatar } from '@/components/UserAvatar';
import { cn } from '@/lib/utils';
import { iqPhoneDigits, type Partner, type PartnerInviteResult, type PartnerInviteReason } from '@/services/partnersService';

const REASONS: Record<PartnerInviteReason, string> = {
  not_set_up: 'الإرسال من رقم ميل غير مفعّل: أضف مفتاح وارد في «حسابات المتسوقين». أرسل الدعوة بنفسك هذه المرة.',
  no_phone: 'لم تُرسل لأن رقم الهاتف غير صالح. أضف رقمه من «تعديل».',
  template_missing: 'رسالة الدعوة غير موجودة في وارد بعد، لذا لم تُرسل من رقم ميل. أرسلها بنفسك هذه المرة.',
  template_pending: 'رسالة الدعوة بانتظار موافقة ميتا، ويمكن إرسالها من رقم ميل بعدها. أرسلها بنفسك هذه المرة.',
  template_rejected: 'رفضت ميتا رسالة الدعوة، لذا لم تُرسل. أرسلها بنفسك.',
  no_credit: 'نفد رصيد وارد، لذا لم تُرسل الرسالة. أرسلها بنفسك.',
  no_permission: 'مفتاح وارد المحفوظ لا يسمح بالقوالب أو الرسائل. أرسل الدعوة بنفسك.',
  failed: 'تعذّر الإرسال على واتساب الآن. أرسل الدعوة بنفسك.',
};

const CloseButton = () => {
  const close = useModalClose();
  return (
    <button
      type="button"
      onClick={() => close?.()}
      aria-label="إغلاق"
      className="ms-auto grid size-8 shrink-0 place-items-center self-start rounded-xl text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-600"
    >
      <X className="h-4 w-4" />
    </button>
  );
};

/**
 * The partner's invitation: sent on WhatsApp from Mel's number through Warid
 * when it can be; copying the message or opening the owner's own WhatsApp
 * stay as a backup. `result` is null while it is being sent.
 */
export const PartnerInviteDialog = ({
  partner,
  isNew,
  heading,
  result,
  onClose,
}: {
  partner: Partner;
  isNew: boolean;
  /** Replaces the default title, e.g. after approving a join request. */
  heading?: string;
  result: PartnerInviteResult | null;
  onClose: () => void;
}) => {
  const [copied, setCopied] = useState(false);
  const sending = result === null;
  const sent = Boolean(result?.sent);
  const message =
    `أهلاً ${partner.name}، تم تفعيل حسابك في برنامج شركاء ميل.\n` +
    `رابطك الخاص لتسجيل التجار:\n${partner.link}\n` +
    'تجد تجارك وعمولاتك في صفحة الشركاء على موقع ميل: mel.iq/partners';
  const digits = iqPhoneDigits(partner.phone);
  const whatsappUrl = `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <ModalOverlay onClose={onClose} className="grid place-items-end bg-zinc-900/30 p-3 backdrop-blur-[2px] sm:place-items-center sm:p-6">
      <div role="dialog" aria-modal="true" aria-label="دعوة الشريك" className="modal-panel w-full max-w-md rounded-3xl bg-white p-6 text-right shadow-xl sm:p-8" dir="rtl">
        <div className="flex items-center gap-3">
          <UserAvatar seed={partner.id} className="size-10 shrink-0" />
          <div className="min-w-0">
            <h2 className="truncate text-lg font-semibold tracking-tight text-ink">
              {heading ?? (isNew ? `تمت إضافة ${partner.name}` : `دعوة ${partner.name}`)}
            </h2>
            <p className="text-xs text-zinc-500">
              {sending ? 'جارٍ الإرسال على واتساب…' : sent ? 'وصلته الدعوة ورابطه الخاص على واتساب.' : 'أرسل له الدعوة ورابطه الخاص.'}
            </p>
          </div>
          <CloseButton />
        </div>

        <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-zinc-200 px-3 py-2.5 text-xs leading-5 text-zinc-600">
          {sending ? (
            <Spinner className="mt-0.5 size-3.5 shrink-0 text-zinc-400" />
          ) : (
            <span className={cn('mt-[7px] size-1.5 shrink-0 rounded-full', sent ? 'bg-emerald-500' : 'bg-amber-500')} />
          )}
          <span>
            {sending ? (
              'يُرسل من رقم ميل عبر وارد.'
            ) : sent ? (
              <>
                أُرسلت على واتساب من رقم ميل إلى{' '}
                <span dir="ltr" className="font-medium text-zinc-800">+{digits}</span>
              </>
            ) : (
              REASONS[result.reason ?? 'failed'] ?? REASONS.failed
            )}
          </span>
        </div>

        <div className="mt-3 whitespace-pre-line rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-xs leading-5 text-zinc-600">{message}</div>

        <div className="mt-6 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => void copy()}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50 active:scale-[0.97]"
          >
            <Copy className="h-4 w-4" strokeWidth={1.75} />
            {copied ? 'تم النسخ' : 'نسخ الرسالة'}
          </button>
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noreferrer"
            className={cn(
              'inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-sm font-medium transition active:scale-[0.97]',
              sent || sending ? 'border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50' : 'bg-ink text-white hover:bg-ink/90',
            )}
          >
            <Send className="h-4 w-4 rtl:-scale-x-100" strokeWidth={1.75} />
            من واتساب الخاص بي
          </a>
        </div>
      </div>
    </ModalOverlay>
  );
};
