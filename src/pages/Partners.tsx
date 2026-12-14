import { useCallback, useEffect, useState } from 'react';
import { Handshake } from 'lucide-react';
import { PageHeader } from '@/components/dashboard';
import { AlertsTab } from '@/components/partners/AlertsTab';
import { AuditTab } from '@/components/partners/AuditTab';
import { EntriesTab } from '@/components/partners/EntriesTab';
import { MerchantsTab } from '@/components/partners/MerchantsTab';
import { OverviewTab } from '@/components/partners/OverviewTab';
import { PartnersTab } from '@/components/partners/PartnersTab';
import { PolicyTab } from '@/components/partners/PolicyTab';
import { Tabs } from '@/components/partners/shared';
import { StatementsTab } from '@/components/partners/StatementsTab';
import { useAuth } from '../contexts/AuthContext';
import { partnersService, type Partner } from '../services/partnersService';

type TabKey = 'overview' | 'partners' | 'merchants' | 'entries' | 'statements' | 'alerts' | 'policy' | 'audit';

/**
 * شركاء ميل: the commission ledger. The owner sees everything; an accountant
 * sees the statements to pay.
 */
const Partners = () => {
  const { user } = useAuth();
  const isOwner = user?.role === 'owner' || user?.role === 'admin';
  const [tab, setTab] = useState<TabKey>(isOwner ? 'partners' : 'statements');
  const [partners, setPartners] = useState<Partner[]>([]);
  const [openAlerts, setOpenAlerts] = useState(0);

  const refresh = useCallback(() => {
    if (!isOwner) return;
    partnersService.partners().then(setPartners).catch(() => undefined);
    partnersService.alerts('OPEN').then((a) => setOpenAlerts(a.length)).catch(() => undefined);
  }, [isOwner]);
  useEffect(() => {
    refresh();
  }, [refresh]);

  const tabs = isOwner
    ? ([
        { key: 'partners', label: 'الشركاء' },
        { key: 'overview', label: 'نظرة عامة' },
        { key: 'merchants', label: 'التجار' },
        { key: 'entries', label: 'الحركات' },
        { key: 'statements', label: 'الكشوف' },
        { key: 'alerts', label: 'التنبيهات', badge: openAlerts },
        { key: 'policy', label: 'السياسة' },
        { key: 'audit', label: 'السجل' },
      ] as const)
    : ([{ key: 'statements', label: 'الكشوف' }] as const);

  return (
    <div className="page-shell text-right" dir="rtl">
      <PageHeader title="شركاء ميل" description="مندوبو المبيعات والمؤثرون وكل من يجلب تجاراً: روابطهم، شروطهم، عمولاتهم والدفع." icon={<Handshake />} />
      <Tabs tabs={tabs} value={tab} onChange={(k) => setTab(k as TabKey)} />
      {tab === 'overview' && <OverviewTab partners={partners} onOpen={(k) => setTab(k)} />}
      {tab === 'partners' && <PartnersTab />}
      {tab === 'merchants' && <MerchantsTab partners={partners} />}
      {tab === 'entries' && <EntriesTab />}
      {tab === 'statements' && <StatementsTab />}
      {tab === 'alerts' && <AlertsTab onChanged={refresh} />}
      {tab === 'policy' && <PolicyTab canEdit={isOwner} />}
      {tab === 'audit' && <AuditTab />}
    </div>
  );
};

export default Partners;
