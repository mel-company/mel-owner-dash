import { useCallback, useEffect, useMemo, useState, type Dispatch, type FormEvent, type SetStateAction } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CalendarDays,
  CirclePlus,
  ImagePlus,
  Pencil,
  Plus,
  Search,
  Store as StoreIcon,
  Trash2,
  SlidersHorizontal,
} from 'lucide-react';
import {
  AlertMessage,
  DrawerFooter,
  DrawerForm,
  EmptyState,
  FormField,
  LoadingState,
  PageHeader,
  Pagination,
  PrimaryActionButton,
  SelectField,
  SideDrawer,
  StatStrip,
  StatusPill,
  TableShell,
  ModalCancelButton,
  ModalOverlay,
  Spinner,
  IconMark,
} from '@/components/dashboard';
import { usePending } from '@/components/dashboard/modal-state';
import { plansService } from '../services/plansService';
import { cn } from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';
import { hasFullAccess } from '@/lib/permissions';
import {
  systemStoresService,
  type CreateStoreRequest,
  type Store,
  type StoresListResponse,
  type UpdateStoreRequest,
} from '../services/systemStoresService';

type StoreStatusKey = 'active' | 'expired' | 'inactive';

/**
 * Only the filters something backs.
 *
 * A «تقييم المتجر» filter matched a rating that cycled by row index (nothing on
 * the server rates stores), and «مدة الاشتراك» / «نوع عملية الإضافة» were never
 * read by the filter at all — no field on the store says either — so all three
 * were removed rather than left as controls that do nothing.
 */
type FiltersState = {
  status: 'all' | StoreStatusKey;
  /** A real plan id from /plan/system/all, or 'all'. */
  planId: string;
};

type StoreListStats = Pick<
  StoresListResponse,
  'newThisMonth' | 'active' | 'expired' | 'noSubscription'
>;

/**
 * The drawer's own fields, declared here rather than extending
 * `CreateStoreRequest`.
 *
 * Deriving the form state from the wire type is what let the two drift: the
 * inputs were named after a request shape that named nothing the server
 * accepts, so renaming one silently renamed the other. The payload builders are
 * the mapping layer now, and they are the only place that knows both names.
 */
type StoreFormState = {
  name: string;
  owner: string;
  ownerEmail: string;
  phone: string;
  storeType: string;
  imagePreview: string;
  /**
   * The file itself, which the form used to throw away.
   *
   * Only a preview URL was kept, so the logo an operator was *required* to
   * upload was never transmitted: the payload carried no logo and the request
   * went as JSON, while `POST /store/system` accepts a multipart `logo` and
   * uploads it to R2. The operator was blocked until they chose a file, and the
   * store was created without it.
   */
  imageFile: File | null;
};

type StoreRow = {
  id: string;
  name: string;
  owner: string;
  planText: string;
  planKey: 'basic' | 'premium';
  statusKey: StoreStatusKey;
  endDate: string;
  logo: string | null;
  ownerPhone: string;
  domain: string;
  createdAt: string;
};

const storeTypeOptions = [
  'متجر منتجات الكترونية',
  'متجر ملابس',
  'متجر خدمات',
  'مطعم وكافيه',
];

const defaultFormData: StoreFormState = {
  name: '',
  owner: '',
  ownerEmail: '',
  phone: '',
  storeType: storeTypeOptions[0],
  imagePreview: '',
  imageFile: null,
};

const defaultFilters: FiltersState = {
  status: 'all',
  planId: 'all',
};

const publicAssetBaseUrl = import.meta.env.VITE_PUBLIC_URL || 'https://pub-fe6c304a027a4a3b9e3efb4fd3520dcf.r2.dev/';

const getPublicAssetUrl = (path?: string | null) => {
  if (!path) return '';
  if (/^(https?:)?\/\//.test(path) || path.startsWith('data:') || path.startsWith('blob:')) return path;
  return `${publicAssetBaseUrl.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`;
};

/**
 * ACTIVE is not enough: the server's auto-expire job is off by default, so a
 * subscription past its `end_at` can still say ACTIVE. Such a store is shown as
 * منتهي, the same rule the server's «الاشتراكات المنتهية» count uses.
 */
const getStoreStatusKey = (store: Store): StoreStatusKey => {
  const subscription = store.subscription;
  if (!subscription) return 'inactive';
  const ended = new Date(subscription.end_at).getTime() < Date.now();
  if (subscription.status === 'EXPIRED') return 'expired';
  if (subscription.status === 'ACTIVE') return ended ? 'expired' : 'active';
  return 'inactive';
};

const statusLabels: Record<StoreStatusKey, string> = {
  active: 'نشط',
  expired: 'منتهي',
  inactive: 'غير نشط',
};

const statusTones: Record<StoreStatusKey, 'green' | 'red' | 'slate'> = {
  active: 'green',
  expired: 'red',
  inactive: 'slate',
};

const getStoreTypeText = (storeType: string | null | undefined) => {
  if (!storeType) return storeTypeOptions[0];
  return storeType === 'ECOMMERCE' ? 'متجر منتجات الكترونية' : storeType;
};

const getStoreDisplay = (store: Store): StoreRow => {
  const statusKey = getStoreStatusKey(store);
  // Show the real plan name from the API (e.g. أساسي). The old basic/premium
  // remap hid every Arabic catalogue name behind «الاشتراك العادي».
  const planName = store.subscription?.plan.name?.trim() || '';
  const planText = planName || 'بدون اشتراك';
  const planKey =
    /احتراف|professional|premium|enterprise|بلس/i.test(planName)
      ? 'premium'
      : 'basic';

  return {
    id: store.id,
    name: store.name,
    owner: store.owner?.name || store.name,
    planText,
    planKey,
    statusKey,
    endDate: store.subscription?.end_at
      ? new Date(store.subscription.end_at).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' })
      : store.subscription ? '—' : 'بدون اشتراك',
    logo: store.logo,
    ownerPhone: store.owner?.phone || store.phone || '—',
    domain: store.customDomain || (store.domain ? `${store.domain}.mel.iq` : '—'),
    createdAt: store.createdAt
      ? new Date(store.createdAt).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' })
      : '—',
  };
};

const Stores = () => {
  const navigate = useNavigate();
  const [stores, setStores] = useState<Store[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const { user } = useAuth();
  /** Adding, editing and deleting stores is for owners and admins only. */
  const canManageStores = hasFullAccess(user?.role);
  const [showModal, setShowModal] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [filters, setFilters] = useState<FiltersState>(defaultFilters);
  const [editingStore, setEditingStore] = useState<Store | null>(null);
  const [storeToDelete, setStoreToDelete] = useState<Store | null>(null);
  const [deleteConfirmation, setDeleteConfirmation] = useState('');
  const [formData, setFormData] = useState<StoreFormState>(defaultFormData);
  const [submitted, setSubmitted] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [total, setTotal] = useState(0);
  const [listStats, setListStats] = useState<StoreListStats>({});

  // Search and filters run on the server over every store. They used to filter
  // only the 20 rows already loaded, so most matches never showed.
  const [query, setQuery] = useState('');
  const [plans, setPlans] = useState<Array<{ value: string; label: string }>>([]);

  useEffect(() => {
    const id = setTimeout(() => {
      setQuery(searchTerm.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(id);
  }, [searchTerm]);

  useEffect(() => {
    plansService
      .getAllPlans()
      .then((response) => setPlans((response.data || []).map((plan) => ({ value: plan.id, label: plan.name }))))
      .catch(() => setPlans([]));
  }, []);

  const fetchStores = useCallback(async (nextPage: number, limit: number) => {
    try {
      setLoading(true);
      setError('');
      const response = await systemStoresService.getAllStores({
        page: nextPage,
        limit,
        search: query || undefined,
        status: filters.status === 'all' ? undefined : filters.status,
        planId: filters.planId === 'all' ? undefined : filters.planId,
      });
      setStores(response.data || []);
      setPage(response.page ?? nextPage);
      setPageSize(response.limit ?? limit);
      setTotal(response.total ?? response.data?.length ?? 0);
      setListStats({
        newThisMonth: response.newThisMonth,
        active: response.active,
        expired: response.expired,
        noSubscription: response.noSubscription,
      });
    } catch (err) {
      setError('فشل في جلب المتاجر. يرجى المحاولة مرة أخرى.');
      console.error('Error fetching stores:', err);
    } finally {
      setLoading(false);
    }
  }, [query, filters]);

  useEffect(() => {
    fetchStores(page, pageSize);
  }, [fetchStores, page, pageSize]);

  const resetForm = () => {
    setFormData(defaultFormData);
    setSubmitted(false);
  };

  const closeDrawer = () => {
    setShowModal(false);
    setEditingStore(null);
    resetForm();
  };

  const openCreateModal = () => {
    setEditingStore(null);
    resetForm();
    setShowModal(true);
  };

  const openEditModal = (store: Store) => {
    setEditingStore(store);
    /**
     * No plan and no status: both were read here, both were derived wrongly
     * (`subscriptionType` matched plan names against 'pro'/'premium', which is
     * never true for MEL GO or MEL PLUS), and neither could be written back by
     * `PUT /store/system/:id`. The subscription panel owns them.
     */
    setFormData({
      name: store.name,
      owner: store.owner?.name || '',
      ownerEmail: store.owner?.email || store.email || '',
      phone: store.phone || store.owner?.phone || '',
      storeType: getStoreTypeText(store.store_type),
      imagePreview: store.logo || '',
      // `PUT /store/system/:id` has no file interceptor and its `logo` is a
      // string, so a replacement file cannot be sent from here at all.
      imageFile: null,
    });
    setSubmitted(false);
    setShowModal(true);
  };

  /**
   * The field names the server declares, which these were not.
   *
   * `{ owner, ownerEmail, subscriptionPlanId, status }` matched no store DTO, so
   * `whitelist: true` removed all four and `createSystem` saw a name and nothing
   * else — no owner attached, no plan. The owner's phone is what decides whether
   * an owner is created at all, so it is what the form must collect.
   */
  const toCreatePayload = (data: StoreFormState): CreateStoreRequest => ({
    name: data.name,
    owner_name: data.owner || undefined,
    owner_email: data.ownerEmail || undefined,
    owner_phone: data.phone,
    ...(data.phone ? { phone: data.phone } : {}),
    ...(data.ownerEmail ? { email: data.ownerEmail } : {}),
    // The file the form required and used to discard.
    logo: data.imageFile,
  });

  /**
   * An update carries the store's own columns only.
   *
   * `updateSystem` writes 13 `Store` columns and reads no subscription and no
   * owner, so sending a plan or an owner here is a request that answers 200 and
   * changes nothing. The owner inputs are disabled while editing for the same
   * reason, and the plan is managed from the subscription panel.
   */
  const toUpdatePayload = (data: StoreFormState): UpdateStoreRequest => ({
    name: data.name,
    ...(data.phone ? { phone: data.phone } : {}),
  });

  /**
   * `subscriptionDuration` was part of this, and the control that set it has
   * been removed — it was hardcoded to 'monthly' on open and reached no server
   * field. Leaving it in the test would have made the form permanently invalid.
   */
  /**
   * What each mode actually needs, rather than one rule for both.
   *
   * Creating sends the owner and the logo, so it requires them. Updating sends
   * neither — `toUpdatePayload` carries the store's own columns — and the owner
   * field is read-only there, so demanding an owner name made a store with no
   * owner permanently unsaveable through this drawer: the one field that could
   * satisfy the check was the one that could not be typed into. Same for a
   * store with no logo.
   */
  const isFormValid = editingStore
    ? Boolean(formData.name)
    : Boolean(
        formData.name &&
          formData.owner &&
          formData.phone &&
          formData.imagePreview,
      );

  const handleCreateStore = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (!isFormValid) return;

    try {
      setError('');
      await systemStoresService.createStore(toCreatePayload(formData));
      closeDrawer();
      fetchStores(page, pageSize);
    } catch (err) {
      setError('فشل في إنشاء المتجر. يرجى المحاولة مرة أخرى.');
      console.error('Error creating store:', err);
    }
  };

  const handleUpdateStore = async (event: FormEvent) => {
    event.preventDefault();
    if (!editingStore) return;
    setSubmitted(true);
    if (!isFormValid) return;

    try {
      setError('');
      await systemStoresService.updateStore(editingStore.id, toUpdatePayload(formData));
      closeDrawer();
      fetchStores(page, pageSize);
    } catch (err) {
      setError('فشل في تحديث المتجر. يرجى المحاولة مرة أخرى.');
      console.error('Error updating store:', err);
    }
  };

  const handleDeleteStore = async () => {
    if (!storeToDelete || deleteConfirmation !== storeToDelete.name) return;

    try {
      setError('');
      await systemStoresService.deleteStore(storeToDelete.id);
      setStoreToDelete(null);
      setDeleteConfirmation('');
      fetchStores(page, pageSize);
    } catch (err) {
      setError('فشل في حذف المتجر. يرجى المحاولة مرة أخرى.');
      console.error('Error deleting store:', err);
    }
  };

  const visibleStores = stores;

  /**
   * Whole-table counts from the server. These used to be counted over the
   * loaded page, and «المتاجر الجديدة» was 10% of the total — an invented
   * number. A server that does not send a count yet shows «—», never a guess.
   */
  const stats = useMemo(() => {
    const shown = (value?: number) => (typeof value === 'number' ? value : '—');
    return [
      { title: 'أجمالي المتاجر', value: total || stores.length, icon: <StoreIcon />, tone: 'blue' as const },
      { title: 'المتاجر الجديدة هذا الشهر', value: shown(listStats.newThisMonth), icon: <CirclePlus />, tone: 'teal' as const },
      { title: 'المتاجر النشطة', value: shown(listStats.active), icon: <StoreIcon />, tone: 'amber' as const },
      { title: 'الاشتراكات المنتهية', value: shown(listStats.expired), icon: <CalendarDays />, tone: 'rose' as const },
    ];
  }, [stores, total, listStats]);

  const filterCount = Object.values(filters).filter((value) => value !== 'all').length;
  const totalPages = Math.max(1, Math.ceil((total || visibleStores.length || 1) / pageSize));
  const listTitle = searchTerm || filterCount > 0 ? 'نتائج البحث والفلاتر' : 'جميع المتاجر';

  const handleImageChange = (file: File | undefined) => {
    if (!file) return;
    setFormData((current) => ({
      ...current,
      imagePreview: URL.createObjectURL(file),
      imageFile: file,
    }));
  };

  if (loading && stores.length === 0) return <LoadingState />;

  return (
    <div className="page-shell text-right" dir="rtl">
      <PageHeader
        title="إدارة المتاجر"
        description={<>هناك <span className="font-medium text-zinc-700">{total || visibleStores.length}</span> متجر في قائمة المتاجر</>}
        icon={<StoreIcon />}
        action={canManageStores ? (
          <PrimaryActionButton onClick={openCreateModal}>
            <Plus className="h-4 w-4" />
            اضافة متجر
          </PrimaryActionButton>
        ) : undefined}
      />

      {error && <AlertMessage>{error}</AlertMessage>}

      <StatStrip
        items={stats.map((stat) => ({
          label: stat.title,
          value: typeof stat.value === 'number' ? stat.value.toLocaleString('en-US') : stat.value,
          icon: stat.icon,
          tone: stat.tone === 'rose' && stat.value ? ('red' as const) : undefined,
        }))}
      />

      <div className="toolbar-row">
        <h2 className="text-[13px] font-medium text-zinc-900">{listTitle}</h2>

        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
          <button
            type="button"
            onClick={() => setShowFilters(true)}
            className={cn(
              'view-button h-9 relative justify-center',
              filterCount > 0 && 'view-button-active'
            )}
          >
            الفلاتر
            <SlidersHorizontal className="size-4" strokeWidth={1.75} />
            {filterCount > 0 && (
              <span className="rounded-full bg-zinc-700 px-1.5 text-[10px] leading-4 text-white">
                +{filterCount}
              </span>
            )}
          </button>

          <div className="search-chip" dir="ltr">
            <div className="relative min-w-0 flex-1 sm:min-w-[200px]">
              <Search className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                placeholder="ابحث عن المتاجر"
                className="h-[34px] w-full rounded-xl border-0 bg-transparent pr-9 pl-3 text-right text-[13px] outline-none placeholder:text-zinc-400"
                dir="rtl"
              />
            </div>
          </div>
        </div>
      </div>

      <TableShell
        footer={(
          <Pagination
            page={page}
            totalPages={totalPages}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={(value) => {
              setPageSize(value);
              setPage(1);
            }}
          />
        )}
      >
        {visibleStores.length === 0 ? (
          <EmptyState
            title="لا يوجد متاجر"
            action={canManageStores ? <PrimaryActionButton onClick={openCreateModal}>اضافة متجر جديد</PrimaryActionButton> : undefined}
          />
        ) : (
          /*
            Fixed layout: short columns (dates, phone, status, plan, actions)
            get set widths and name, domain and owner share the rest evenly, so
            nothing wraps and long names truncate. Less important columns drop
            out on narrower screens (created below 2xl; number and phone below
            xl; owner and plan below xl too) so no width needs sideways scrolling.
          */
          <table className="w-full table-fixed">
            <thead>
              <tr>
                <th className="w-10 text-right max-xl:hidden">#</th>
                <th className="text-right">اسم المتجر</th>
                <th className="text-right">النطاق</th>
                <th className="text-right max-xl:hidden">المالك</th>
                <th className="w-28 text-right max-xl:hidden">الهاتف</th>
                <th className="w-24 text-right">الحالة</th>
                <th className="w-28 text-right max-xl:hidden">نوع الاشتراك</th>
                <th className="w-28 text-right">الانتهاء</th>
                <th className="w-28 text-right max-2xl:hidden">الإنشاء</th>
                {canManageStores && <th className="w-20 text-right">العمليات</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {visibleStores.map((store, index) => {
                const row = getStoreDisplay(store);
                // Continues across pages: page 2 starts at pageSize + 1.
                const rowNumber = (page - 1) * pageSize + index + 1;
                return (
                  <tr key={store.id} className="text-zinc-700 transition hover:bg-zinc-50/70">
                    <td data-card="hide" className="text-xs tabular-nums text-zinc-400 max-xl:hidden">{rowNumber}</td>
                    <td data-card="title">
                      <button
                        type="button"
                        onClick={() => navigate(`/dashboard/stores/${store.id}`)}
                        className="flex w-full min-w-0 items-center gap-2.5 text-start font-medium text-zinc-950 hover:underline"
                      >
                        <BrandMark logo={row.logo} name={row.name} />
                        <span className="min-w-0 truncate">{row.name}</span>
                      </button>
                    </td>
                    <td className="truncate text-zinc-500"><span dir="ltr">{row.domain}</span></td>
                    <td className="truncate text-zinc-600 max-xl:hidden">{row.owner}</td>
                    <td data-card="hide" className="whitespace-nowrap tabular-nums text-zinc-500 max-xl:hidden"><span dir="ltr">{row.ownerPhone}</span></td>
                    <td>
                      <StatusPill tone={statusTones[row.statusKey]}>
                        {statusLabels[row.statusKey]}
                      </StatusPill>
                    </td>
                    <td className="max-xl:hidden">
                      <StatusPill tone={row.planKey === 'premium' ? 'blue' : 'violet'}>{row.planText}</StatusPill>
                    </td>
                    <td className="whitespace-nowrap tabular-nums text-zinc-600">{row.endDate}</td>
                    <td data-card="hide" className="whitespace-nowrap tabular-nums text-zinc-400 max-2xl:hidden">{row.createdAt}</td>
                    {canManageStores && (
                    <td>
                      <div className="flex items-center gap-1">
                        <button type="button" onClick={() => openEditModal(store)} className="grid size-7 place-items-center rounded-md text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700" aria-label="تعديل">
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button type="button" onClick={() => setStoreToDelete(store)} className="grid size-7 place-items-center rounded-md text-zinc-400 transition hover:bg-red-50 hover:text-red-600" aria-label="حذف">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </TableShell>

      {showModal && (
        <DrawerForm onSubmit={editingStore ? handleUpdateStore : handleCreateStore}>
          <SideDrawer
            title={editingStore ? 'تعديل بيانات المتجر' : 'اضافة متجر جديد'}
            icon={<StoreIcon className="h-6 w-6" />}
            maxWidth="max-w-4xl"
            onClose={closeDrawer}
            footer={(
              <DrawerFooter
                onCancel={closeDrawer}
                submitLabel={editingStore ? 'حفظ التغييرات' : 'أضافة المتجر'}
              />
            )}
          >
            <StoreFormFields
              isEditing={Boolean(editingStore)}
              formData={formData}
              setFormData={setFormData}
              submitted={submitted}
              onImageChange={handleImageChange}
            />
          </SideDrawer>
        </DrawerForm>
      )}

      {showFilters && (
        <SideDrawer
          title="الفلاتر"
          icon={<Search className="h-6 w-6" />}
          maxWidth="max-w-3xl"
          onClose={() => setShowFilters(false)}
          footer={(
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setFilters(defaultFilters);
                  setPage(1);
                }}
                className="h-9 rounded-lg bg-zinc-100 px-4 text-[13px] font-medium text-zinc-600"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={() => setShowFilters(false)}
                className="h-9 rounded-lg bg-ink px-4 text-[13px] font-medium text-white hover:bg-ink/90"
              >
                تطبيق الفلاتر
              </button>
            </div>
          )}
        >
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <SelectField
              label="حالة المتجر"
              value={filters.status}
              options={[
                { value: 'all', label: 'الكل' },
                { value: 'active', label: 'نشط' },
                { value: 'expired', label: 'منتهي' },
                { value: 'inactive', label: 'غير نشط' },
              ]}
              onChange={(value) => {
                setFilters((current) => ({ ...current, status: value as FiltersState['status'] }));
                setPage(1);
              }}
            />
            <SelectField
              label="الباقة"
              value={filters.planId}
              options={[{ value: 'all', label: 'الكل' }, ...plans]}
              onChange={(value) => {
                setFilters((current) => ({ ...current, planId: value }));
                setPage(1);
              }}
            />
          </div>
        </SideDrawer>
      )}

      {storeToDelete && (
        <DeleteStoreModal
          store={storeToDelete}
          value={deleteConfirmation}
          onChange={setDeleteConfirmation}
          onClose={() => {
            setStoreToDelete(null);
            setDeleteConfirmation('');
          }}
          onDelete={handleDeleteStore}
        />
      )}
    </div>
  );
};

/** The store's logo, or a store icon on grey when it has none. */
const BrandMark = ({ logo, name, size = 'sm' }: { logo?: string | null; name?: string; size?: 'sm' | 'md' }) => {
  const box = size === 'md' ? 'size-12 rounded-lg' : 'size-6 rounded';
  if (logo) {
    return <img src={getPublicAssetUrl(logo)} alt="" className={cn(box, 'shrink-0 object-cover ring-1 ring-zinc-200')} />;
  }

  void name;
  return <IconMark icon={StoreIcon} className={box} />;
};

const StoreCard = ({
  row,
  onView,
  onEdit,
  onDelete,
}: {
  row: StoreRow;
  onView: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
}) => (
  <div className="group relative flex flex-col gap-3.5 rounded-2xl bg-white p-2.5 shadow-sm ring-1 ring-zinc-100 transition hover:-translate-y-0.5 hover:shadow-lg">
    <div className="flex items-start gap-3">
      <div className="grid h-14 w-[68px] shrink-0 place-items-center rounded-xl bg-zinc-100">
        <BrandMark logo={row.logo} name={row.name} size="md" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1 text-right">
            <button type="button" onClick={onView} className="w-full truncate text-right text-base font-semibold text-[#112c71]">
              {row.name}
            </button>
            <p className="mt-1 truncate text-[13px] font-semibold text-[#056494]">{row.planText}</p>
          </div>
          <StatusPill tone={statusTones[row.statusKey]}>
            {statusLabels[row.statusKey]}
          </StatusPill>
        </div>
      </div>
    </div>

    <div className="flex items-center justify-between gap-2 px-1">
      <div className="flex items-center gap-1 text-right">
        <span className="text-[11px] font-medium text-[#6c809d]">المالك</span>
        <span className="text-[13px] font-semibold text-[#112c71]">{row.owner}</span>
      </div>
      <div className="rounded-[10px] bg-[#f8fafb] px-2.5 py-2 text-[11px]">
        <span className="text-[rgba(47,58,76,0.66)]">تاريخ انتهاء الاشتراك </span>
        <span className="font-semibold tracking-tight text-[#2f3a4c]">{row.endDate}</span>
      </div>
    </div>

    {(onEdit || onDelete) && (
      <div className="absolute bottom-3 left-3 flex gap-1 opacity-0 transition group-hover:opacity-100">
        {onEdit && (
          <button type="button" onClick={onEdit} className="rounded-lg bg-white p-1.5 text-zinc-400 shadow ring-1 ring-zinc-100 hover:text-brand-600" aria-label="تعديل">
            <Pencil className="h-3.5 w-3.5" />
          </button>
        )}
        {onDelete && (
          <button type="button" onClick={onDelete} className="rounded-lg bg-white p-1.5 text-red-400 shadow ring-1 ring-zinc-100 hover:text-red-600" aria-label="حذف">
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    )}
  </div>
);

const StoreFormFields = ({
  formData,
  setFormData,
  submitted,
  onImageChange,
  isEditing,
}: {
  formData: StoreFormState;
  setFormData: Dispatch<SetStateAction<StoreFormState>>;
  submitted: boolean;
  onImageChange: (file: File | undefined) => void;
  /** Editing an existing store, where the owner cannot be changed. */
  isEditing: boolean;
}) => {
  /**
   * Both track what the *mode* actually requires, as `isFormValid` does.
   *
   * `missingImage` did not, so pressing save on an edit turned the image field
   * red with «يجب رفع صورة المتجر» while the update went through — `toUpdatePayload`
   * neither requires a logo nor sends one. A field marked as an error that the
   * form does not validate is worse than no marking at all.
   */
  const missingImage = !isEditing && submitted && !formData.imagePreview;
  const missingOwner = !isEditing && submitted && !formData.owner;

  return (
    <div className="space-y-2">
      <SectionTitle>معلومات المتجر</SectionTitle>
      <div className="grid grid-cols-1 gap-5 md:grid-cols-[1fr_240px]">
        <div className="space-y-5">
          <FormField
            label="اسم المتجر"
            value={formData.name}
            placeholder="التقنية الحديثة"
            required
            onChange={(value) => setFormData((current) => ({ ...current, name: value }))}
          />
          <SelectField
            label="نوع المتجر"
            value={formData.storeType}
            options={storeTypeOptions.map((value) => ({ value, label: value }))}
            onChange={(value) => setFormData((current) => ({ ...current, storeType: value }))}
          />
        </div>

        <div>
          <label className={cn('mb-2 block text-sm font-medium text-zinc-700', missingImage && 'text-red-500')}>
            صورة المتجر
          </label>
          {/* `PUT /store/system/:id` has no file interceptor and its `logo` is a
              string, so a replacement cannot be uploaded from here. Shown rather
              than offered, for the same reason the owner fields are: a control
              that accepts a file and drops it is worse than no control. */}
          {isEditing ? (
            <>
              <div className="flex h-40 items-center justify-center overflow-hidden rounded-3xl bg-zinc-50">
                {formData.imagePreview ? (
                  <img src={formData.imagePreview} alt="store" className="h-full w-full object-cover" />
                ) : (
                  <span className="text-sm font-medium text-zinc-400">لا توجد صورة</span>
                )}
              </div>
              <p className="mt-2 text-sm text-zinc-400">
                تُرفع صورة المتجر عند الإنشاء ولا تُعدَّل من هنا.
              </p>
            </>
          ) : (
          <>
          <label
            className={cn(
              'flex h-40 cursor-pointer flex-col items-center justify-center rounded-3xl border-2 border-dashed bg-zinc-50 text-center transition',
              missingImage ? 'border-red-300 bg-red-50 text-red-500' : 'border-zinc-300 text-zinc-700'
            )}
          >
            {formData.imagePreview ? (
              <img src={formData.imagePreview} alt="store preview" className="h-full w-full rounded-3xl object-cover" />
            ) : (
              <>
                <ImagePlus className="mb-3 h-10 w-10" />
                <span className="font-semibold">اضافة صورة المتجر</span>
                <span className="mt-2 rounded-full bg-zinc-100 px-3 py-1 text-xs font-medium text-ink">PNG, JPG حتى 2MB</span>
              </>
            )}
            <input type="file" accept="image/png,image/jpeg" className="hidden" onChange={(event) => onImageChange(event.target.files?.[0])} />
          </label>
          {missingImage && <p className="mt-2 text-sm font-medium text-red-500">يجب رفع صورة المتجر</p>}
          </>
          )}
        </div>
      </div>

      <SectionTitle>معلومات المالك</SectionTitle>
      {/* `updateSystem` writes the store's own columns and touches no owner, so
          these are create-only. Shown read-only while editing rather than
          accepting a change that would answer 200 and do nothing. */}
      {isEditing && (
        <p className="mb-4 rounded-2xl bg-zinc-50 p-4 text-sm text-zinc-500">
          بيانات المالك تُسجَّل عند إنشاء المتجر ولا تُعدَّل من هنا.
        </p>
      )}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <div>
          {/* Rendered as text, not as a disabled-looking input that still takes
              focus. It was a live `FormField` whose `onChange` returned
              `undefined`, so it accepted keystrokes and silently dropped every
              one of them — worse than the no-op-on-save it replaced. */}
          {isEditing ? (
            <>
              <label className="mb-2 block text-sm font-medium text-zinc-700">اسم المالك</label>
              <p className="flex h-10 items-center rounded-xl bg-zinc-50 px-4 text-sm font-medium text-zinc-500">
                {formData.owner || 'غير محدد'}
              </p>
            </>
          ) : (
            <>
              <FormField
                label="اسم المالك"
                value={formData.owner}
                placeholder="اكتب اسم المالك الثلاثي"
                required
                onChange={(value) => setFormData((current) => ({ ...current, owner: value }))}
              />
              {missingOwner && <p className="mt-2 text-sm font-medium text-red-500">يجب كتابة اسم مالك المتجر</p>}
            </>
          )}
        </div>
        <div>
          <label className="mb-2 block text-sm font-medium text-zinc-700">رقم الهاتف</label>
          <div className="flex h-10 items-center rounded-xl border border-zinc-200 bg-white px-3 shadow-sm">
            <span className="ml-3 flex items-center gap-1 rounded-xl bg-zinc-100 px-3 py-1 text-sm font-medium text-zinc-500">
              🇮🇶 +964
            </span>
            <input
              value={formData.phone}
              placeholder="771 345 1330"
              onChange={(event) => setFormData((current) => ({ ...current, phone: event.target.value }))}
              className="h-full flex-1 bg-transparent text-sm outline-none placeholder:text-zinc-400"
            />
          </div>
        </div>
        <div>
          <div className="mb-2 flex items-center justify-between">
            <label className="text-sm font-medium text-zinc-700">البريد الالكتروني</label>
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-500">اختياري</span>
          </div>
          <input
            value={formData.ownerEmail}
            placeholder="Faisal@alphabet.com"
            disabled={isEditing}
            onChange={(event) => setFormData((current) => ({ ...current, ownerEmail: event.target.value }))}
            className="h-10 w-full rounded-xl border border-zinc-200 bg-white px-4 text-sm outline-none placeholder:text-zinc-400 focus:border-zinc-300 focus:ring-4 focus:ring-zinc-100 disabled:bg-zinc-50 disabled:text-zinc-400"
          />
        </div>
      </div>

      {/* The subscription section used to live here, and none of it worked.
          `PUT /store/system/:id` touches the `Store` row only — it reads no
          subscription and writes none — and `ValidationPipe({ whitelist: true })`
          stripped `subscriptionPlanId` and `status` before the service saw them,
          so the operator changed a plan, got a success toast and nothing moved.
          Two of the three controls could not have worked even then:
          `subscriptionType` was derived by matching plan names against
          'pro'/'premium' (always 'basic' for MEL GO and MEL PLUS) and
          `subscriptionDuration` was hardcoded to 'monthly' whenever the drawer
          opened.

          A store's plan and term are now managed where they live — the
          subscription panel on the store's detail page, and /dashboard/subscriptions. */}
      <SectionTitle>معلومات الاشتراك</SectionTitle>
      <div className="rounded-2xl bg-zinc-50 p-5 text-sm text-zinc-500">
        تُدار الخطة ومدة الاشتراك من صفحة تفاصيل المتجر أو من صفحة الاشتراكات.
      </div>
    </div>
  );
};

const SectionTitle = ({ children }: { children: string }) => (
  <h3 className="mb-5 mt-6 text-xl font-medium text-zinc-700 first:mt-0">{children}</h3>
);

const DeleteStoreModal = ({
  store,
  value,
  onChange,
  onClose,
  onDelete,
}: {
  store: Store;
  value: string;
  onChange: (value: string) => void;
  onClose: () => void;
  onDelete: () => unknown;
}) => {
  const [busy, run] = usePending();
  const canDelete = value === store.name;
  const row = getStoreDisplay(store);

  return (
    <ModalOverlay onClose={onClose} locked={busy} className="grid place-items-center bg-black/70 p-6">
      <div role="alertdialog" aria-modal="true" className="modal-panel w-full max-w-3xl rounded-2xl bg-white p-8 text-center shadow-2xl">
        <div className="mx-auto mb-8 flex min-h-56 max-w-sm items-center justify-center rounded-2xl bg-red-50 p-6">
          <StoreCard row={row} onView={() => undefined} />
        </div>
        <h2 className="text-3xl font-semibold text-red-600">هل انت متأكد من حذف المتجر</h2>
        <p className="mx-auto mt-5 max-w-2xl text-lg font-medium leading-8 text-zinc-600">
          سوف تقوم بحذف المتجر من النظام ولن تستطيع إعادته مرة أخرى، لتأكيد العملية يرجى كتابة اسم المتجر الكامل والضغط على حذف المتجر
        </p>
        <input
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={store.name}
          className="mt-6 h-14 w-full rounded-2xl border border-zinc-200 px-5 text-sm font-medium outline-none focus:border-red-300 focus:ring-4 focus:ring-red-100"
        />
        <div className="mt-8 grid grid-cols-[1fr_2fr] gap-5">
          <ModalCancelButton disabled={busy} className="h-14 rounded-2xl bg-zinc-100 text-lg font-medium text-zinc-600 disabled:opacity-60" />
          <button
            type="button"
            onClick={() => void run(onDelete)}
            disabled={!canDelete || busy}
            className={cn('inline-flex h-14 items-center justify-center gap-2 rounded-2xl bg-red-600 text-lg font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50', busy && 'disabled:opacity-80')}
          >
            {busy && <Spinner className="h-5 w-5" />}
            حذف المتجر
          </button>
        </div>
      </div>
    </ModalOverlay>
  );
};

export default Stores;
