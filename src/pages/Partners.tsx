import { useCallback, useEffect, useState } from 'react';
import { Handshake } from 'lucide-react';
import { PageHeader } from '@/components/dashboard';
import { AlertsTab } from '@/components/partners/AlertsTab';
import { AuditTab } from '@/components/partners/AuditTab';
import { EntriesTab } from '@/components/partners/EntriesTab';
import { JoinRequestsTab } from '@/components/partners/JoinRequestsTab';
import { MerchantsTab } from '@/components/partners/MerchantsTab';
import { OverviewTab } from '@/components/partners/OverviewTab';
import { PartnersTab } from '@/components/partners/PartnersTab';
import { PolicyTab } from '@/components/partners/PolicyTab';
import { Tabs } from '@/components/partners/shared';
import { useCanManagePartners } from '@/components/partners/useCanManagePartners';
import { StatementsTab } from '@/components/partners/StatementsTab';
import { useAuth } from '../contexts/AuthContext';
import { partnersService, type Partner } from '../services/partnersService';

type TabKey = 'overview' | 'partners' | 'requests' | 'merchants' | 'entries' | 'statements' | 'alerts' | 'policy' | 'audit';

/**
 * شركاء ميل: the commission ledger. Everyone given the page sees every tab;
 * owners and admins change things, an accountant records payouts.
 */
const Partners = () => {
  const { user } = useAuth();
  const canManage = useCanManagePartners();
  const [tab, setTab] = useState<TabKey>(user?.role === 'accountant' ? 'statements' : 'partners');
  const [partners, setPartners] = useState<Partner[]>([]);
  const [openAlerts, setOpenAlerts] = useState(0);
  const joinRequests = partners.filter((p) => p.status === 'PENDING').length;

  const refresh = useCallback(() => {
    partnersService.partners().then(setPartners).catch(() => undefined);
    partnersService.alerts('OPEN').then((a) => setOpenAlerts(a.length)).catch(() => undefined);
  }, []);
  useEffect(() => {
    refresh();
  }, [refresh]);

  const tabs = [
        { key: 'partners', label: 'الشركاء' },
        { key: 'requests', label: 'طلبات الانضمام', badge: joinRequests },
        { key: 'overview', label: 'نظرة عامة' },
        { key: 'merchants', label: 'التجار' },
        { key: 'entries', label: 'الحركات' },
        { key: 'statements', label: 'الكشوف' },
        { key: 'alerts', label: 'التنبيهات', badge: openAlerts },
        { key: 'policy', label: 'السياسة' },
        { key: 'audit', label: 'السجل' },
  ] as const;

  return (
    <div className="page-shell text-right" dir="rtl">
      <PageHeader title="شركاء ميل" description="مندوبو المبيعات والمؤثرون وكل من يجلب تجاراً: روابطهم، شروطهم، عمولاتهم والدفع." icon={<Handshake />} />
      <Tabs tabs={tabs} value={tab} onChange={(k) => setTab(k as TabKey)} />
      {tab === 'overview' && <OverviewTab partners={partners} onOpen={(k) => setTab(k)} />}
      {tab === 'partners' && <PartnersTab />}
      {tab === 'requests' && <JoinRequestsTab onChanged={refresh} />}
      {tab === 'merchants' && <MerchantsTab partners={partners} />}
      {tab === 'entries' && <EntriesTab />}
      {tab === 'statements' && <StatementsTab />}
      {tab === 'alerts' && <AlertsTab onChanged={refresh} />}
      {tab === 'policy' && <PolicyTab canEdit={canManage} />}
      {tab === 'audit' && <AuditTab />}
    </div>
  );
};

export default Partners;
