import { useCallback, useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import { AlertMessage, ConfirmDeleteModal, EmptyState, Spinner, TableShell, TableSkeleton } from '@/components/dashboard';
import { UserAvatar } from '@/components/UserAvatar';
import {
  day,
  errorMessage,
  PARTNER_TYPE_LABEL,
  partnersService,
  type Partner,
  type PartnerInviteResult,
} from '@/services/partnersService';
import { PartnerInviteDialog } from './PartnerInviteDialog';
import { HeadRow, Td, Th } from './shared';
import { useCanManagePartners } from './useCanManagePartners';

/** A page or channel link someone typed on the join page, made openable. */
const linkOf = (text: string | null) => {
  if (!text) return null;
  const t = text.trim();
  if (/^https?:\/\//i.test(t)) return t;
  if (/^[\w.-]+\.[a-z]{2,}\/\S*$/i.test(t)) return `https://${t}`;
  return null;
};

/**
 * Requests from the public join page (mel.iq/partners/join). Each applicant
 * proved their phone with a WhatsApp code and is a PENDING partner: their link
 * credits nobody until approved. Approving sends them their link on WhatsApp
 * (or shows the message to send by hand); rejecting stops that phone applying
 * again.
 */
export const JoinRequestsTab = ({ onChanged }: { onChanged: () => void }) => {
  const canManage = useCanManagePartners();
  const [rows, setRows] = useState<Partner[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<Partner | null>(null);
  const [invite, setInvite] = useState<{ partner: Partner; result: PartnerInviteResult | null } | null>(null);

  const load = useCallback(async () => {
    try {
      const all = await partnersService.partners();
      setRows(all.filter((p) => p.status === 'PENDING').sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? '')));
    } catch (err) {
      setError(errorMessage(err, 'تعذر تحميل الطلبات'));
      setRows([]);
    }
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const approve = async (p: Partner) => {
    setBusy(p.id);
    setError('');
    try {
      const after = await partnersService.updatePartner(p.id, { status: 'ACTIVE' });
      setInvite({ partner: { ...p, ...after }, result: after.whatsapp ?? { sent: false, reason: 'failed' } });
      await load();
      onChanged();
    } catch (err) {
      setError(errorMessage(err, 'تعذر القبول'));
    } finally {
      setBusy(null);
    }
  };

  if (!rows) return <TableSkeleton />;

  return (
    <div className="space-y-4">
      {error && <AlertMessage>{error}</AlertMessage>}
      <p className="text-[13px] text-zinc-500">
        من صفحة الانضمام العامة <span dir="ltr">mel.iq/partners/join</span>. رقم كل متقدم مؤكد برمز واتساب، ورابطه لا يحتسب أي تاجر قبل القبول.
      </p>
      <TableShell>
        {rows.length === 0 ? (
          <EmptyState kind="people" title="لا توجد طلبات انضمام جديدة" hint="تظهر هنا طلبات من يسجّل في صفحة الانضمام لتقبلها أو ترفضها." />
        ) : (
          <table className="w-full table-fixed text-[13px]">
            <colgroup>
              <col />
              <col className="w-[120px]" />
              <col className="w-[200px]" />
              <col className="w-[220px]" />
              <col className="w-[100px]" />
              <col className="w-[170px]" />
            </colgroup>
            <HeadRow>
              <Th>المتقدم</Th>
              <Th>النوع</Th>
              <Th>المكان</Th>
              <Th>عن خبرته</Th>
              <Th>التاريخ</Th>
              <Th />
            </HeadRow>
            <tbody className="divide-y divide-zinc-100">
              {rows.map((p) => {
                const href = linkOf(p.workArea);
                return (
                  <tr key={p.id} className="text-zinc-700 hover:bg-zinc-50/70">
                    <Td>
                      <span className="flex min-w-0 items-center gap-3" data-card="title">
                        <UserAvatar seed={p.id} className="size-8 shrink-0" />
                        <span className="min-w-0">
                          <span className="block truncate font-medium text-zinc-950">{p.name}</span>
                          <span className="block text-xs text-zinc-500" dir="ltr">{p.phone ?? '—'}</span>
                        </span>
                      </span>
                    </Td>
                    <Td>{PARTNER_TYPE_LABEL[p.type]}</Td>
                    <Td>
                      <span className="block truncate text-zinc-800">{p.homeGovernorate ?? '—'}</span>
                      {p.workArea &&
                        (href ? (
                          <a href={href} target="_blank" rel="noreferrer" dir="ltr" className="block truncate text-xs text-zinc-500 underline-offset-2 hover:underline">
                            {p.workArea}
                          </a>
                        ) : (
                          <span className="block truncate text-xs text-zinc-500">{p.workArea}</span>
                        ))}
                    </Td>
                    <Td>
                      <span className="line-clamp-2 text-zinc-600" title={p.note ?? undefined}>{p.note || '—'}</span>
                    </Td>
                    <Td className="tabular-nums text-zinc-500">{day(p.createdAt)}</Td>
                    <Td>
                      {canManage && (
                        <span className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setRejecting(p)}
                            disabled={busy === p.id}
                            className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-60"
                          >
                            <X className="size-3.5" />
                            رفض
                          </button>
                          <button
                            type="button"
                            onClick={() => void approve(p)}
                            disabled={busy === p.id}
                            aria-busy={busy === p.id || undefined}
                            className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-ink px-3 text-xs font-medium text-white transition hover:bg-ink/90 active:scale-[0.97] disabled:opacity-80"
                          >
                            {busy === p.id ? <Spinner /> : <Check className="size-3.5" />}
                            قبول
                          </button>
                        </span>
                      )}
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </TableShell>

      {rejecting && (
        <ConfirmDeleteModal
          title={`رفض طلب ${rejecting.name}`}
          description="لن يُقبل طلب جديد من هذا الرقم، ولن يستطيع الدخول إلى لوحة الشركاء. يمكنك تغيير ذلك لاحقاً من تبويب الشركاء."
          confirmLabel="رفض الطلب"
          onClose={() => setRejecting(null)}
          onConfirm={async () => {
            try {
              await partnersService.updatePartner(rejecting.id, { status: 'REJECTED' });
              await load();
              onChanged();
            } catch (err) {
              setError(errorMessage(err, 'تعذر الرفض'));
            }
          }}
        />
      )}
      {invite && <PartnerInviteDialog partner={invite.partner} isNew heading={`تم قبول ${invite.partner.name}`} result={invite.result} onClose={() => setInvite(null)} />}
    </div>
  );
};
