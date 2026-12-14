import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Ban, CircleCheck, Copy, Link2, Pencil, Plus, Send, Trash2, Users, X } from 'lucide-react';
import { useModalClose } from '@/components/dashboard/modal-state';
import {
  AlertMessage,
  ConfirmDeleteModal,
  DrawerFooter,
  DrawerForm,
  EmptyState,
  FormField,
  LoadingState,
  MenuItem,
  ModalOverlay,
  PageHeader,
  Pagination,
  PrimaryActionButton,
  RowMenu,
  SearchFiltersBar,
  Segmented,
  SelectField,
  SideDrawer,
  StatStrip,
  StatusDot,
  SwitchField,
  TableShell,
} from '@/components/dashboard';
import { UserAvatar } from '@/components/UserAvatar';
import { cn } from '@/lib/utils';
import { PAGE_GROUPS, PAGES, hasFullAccess, roleDefaults, type PageKey } from '@/lib/permissions';
import { useAuth } from '@/contexts/AuthContext';
import {
  EmployeeRoleEnum,
  systemEmployeesService,
  type InviteWhatsApp,
  type InviteWhatsAppReason,
  type SystemEmployee,
  type UpdateEmployeeRequest,
} from '../services/systemEmployeesService';

type RoleTab = 'all' | EmployeeRoleEnum;
type StatusFilter = 'all' | 'active' | 'inactive';

type EmployeeFormState = {
  name: string;
  email: string;
  phone: string;
  role: EmployeeRoleEnum;
  active: boolean;
  /** Pages for roles without full access. */
  permissions: PageKey[];
};

const defaultFormData: EmployeeFormState = {
  name: '',
  email: '',
  phone: '',
  role: EmployeeRoleEnum.EMPLOYEE,
  active: true,
  permissions: roleDefaults(EmployeeRoleEnum.EMPLOYEE),
};

const roleOptions = [
  { value: EmployeeRoleEnum.OWNER, label: 'المالك' },
  { value: EmployeeRoleEnum.ADMIN, label: 'مدير' },
  { value: EmployeeRoleEnum.EMPLOYEE, label: 'موظف' },
  { value: EmployeeRoleEnum.SUPPORT, label: 'دعم فني' },
  { value: EmployeeRoleEnum.DEVELOPER, label: 'مطور' },
  { value: EmployeeRoleEnum.ACCOUNTANT, label: 'محاسب' },
] as const;

const VALID_ROLES = new Set<string>(roleOptions.map((item) => item.value));

const Employees = () => {
  const { user } = useAuth();
  const [employees, setEmployees] = useState<SystemEmployee[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [roleTab, setRoleTab] = useState<RoleTab>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [showDrawer, setShowDrawer] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<SystemEmployee | null>(null);
  const [employeeToDelete, setEmployeeToDelete] = useState<SystemEmployee | null>(null);
  const [employeeToDisable, setEmployeeToDisable] = useState<SystemEmployee | null>(null);
  const [formData, setFormData] = useState<EmployeeFormState>(defaultFormData);
  /** The link just made, shown once so the owner can send it. */
  const [invite, setInvite] = useState<{
    employee: SystemEmployee;
    token: string;
    isNew: boolean;
    whatsapp?: InviteWhatsApp;
  } | null>(null);
  /** Shown inside the drawer: an error on the page behind it went unseen. */
  const [formError, setFormError] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  /** Whether invites go out on WhatsApp by themselves; asking also creates the template early. */
  const [whatsappReady, setWhatsappReady] = useState(false);

  useEffect(() => {
    void fetchEmployees();
  }, []);

  const viewerRole = user?.role;
  useEffect(() => {
    if (viewerRole !== 'owner' && viewerRole !== 'admin') return;
    systemEmployeesService
      .inviteWhatsAppStatus()
      .then((status) => setWhatsappReady(Boolean(status?.ready)))
      .catch(() => setWhatsappReady(false));
  }, [viewerRole]);

  const fetchEmployees = async () => {
    try {
      setLoading(true);
      setError('');
      // The whole team in one go: it is small, and search/tabs run on it here.
      const response = await systemEmployeesService.getAllEmployees({ page: 1, limit: 500 });
      setEmployees(response.data || []);
    } catch (err) {
      setError('تعذّر جلب الموظفين. حاول مرة أخرى.');
      console.error('Error fetching employees:', err);
    } finally {
      setLoading(false);
    }
  };

  const isSelf = (employee: SystemEmployee) => !!user?.id && employee.id === user.id;
  const viewerIsOwner = user?.role === 'owner';
  /** An admin manages everyone except owners. */
  const canManage = (employee: SystemEmployee) =>
    viewerIsOwner || normalizeRole(employee.role) !== EmployeeRoleEnum.OWNER;
  /** Owners' role is fixed; nobody changes their own role or pages. */
  const roleLocked = (employee: SystemEmployee | null) =>
    !!employee && (isSelf(employee) || normalizeRole(employee.role) === EmployeeRoleEnum.OWNER);

  const filteredEmployees = useMemo(() => employees.filter((employee) => {
    const searchable = [employee.name, employee.email, employee.phone].join(' ').toLowerCase();
    const matchesSearch = searchable.includes(search.trim().toLowerCase());
    const matchesRole = roleTab === 'all' || normalizeRole(employee.role) === roleTab;
    const active = isActive(employee);
    const matchesStatus =
      statusFilter === 'all'
      || (statusFilter === 'active' && active)
      || (statusFilter === 'inactive' && !active);
    return matchesSearch && matchesRole && matchesStatus;
  }), [employees, roleTab, search, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredEmployees.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const visibleEmployees = filteredEmployees.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const activeCount = employees.filter((employee) => isActive(employee)).length;
  const filtering = !!search.trim() || roleTab !== 'all' || statusFilter !== 'all';

  const roleTabs = useMemo(() => [
    { key: 'all' as RoleTab, label: <>الكل <span className="text-zinc-400 tabular-nums">{employees.length}</span></> },
    ...roleOptions.map((role) => ({
      key: role.value as RoleTab,
      label: (
        <>
          {role.label}{' '}
          <span className="text-zinc-400 tabular-nums">
            {employees.filter((item) => normalizeRole(item.role) === role.value).length}
          </span>
        </>
      ),
    })),
  ], [employees]);

  const openCreateDrawer = () => {
    setEditingEmployee(null);
    setFormData(defaultFormData);
    setFormError('');
    setShowDrawer(true);
  };

  const openEditDrawer = (employee: SystemEmployee) => {
    setEditingEmployee(employee);
    setFormData({
      name: employee.name || '',
      email: employee.email || '',
      phone: toLocalIqPhone(employee.phone),
      role: normalizeRole(employee.role),
      active: isActive(employee),
      permissions: (employee.permissions as PageKey[] | undefined) ?? roleDefaults(employee.role),
    });
    setFormError('');
    setShowDrawer(true);
  };

  const closeDrawer = () => {
    setShowDrawer(false);
    setEditingEmployee(null);
    setFormData(defaultFormData);
    setFormError('');
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    return save();
  };

  const save = async () => {
    setFormError('');
    const name = formData.name.trim();
    const email = formData.email.trim();
    const phone = toE164IqPhone(formData.phone);

    if (name.length < 2) return setFormError('اكتب اسم الموظف (حرفان على الأقل).');
    if (!email) return setFormError('البريد الإلكتروني مطلوب، فهو ما يسجّل به الموظف دخوله.');
    if (!phone) return setFormError('رقم الهاتف غير صالح. اكتب رقماً عراقياً مثل 771 345 1330');

    try {
      if (editingEmployee) {
        const payload: UpdateEmployeeRequest = { name, email, phone };
        // Your own role and status can't be changed by you: the server refuses it.
        if (!isSelf(editingEmployee)) payload.status = formData.active ? 'active' : 'inactive';
        if (!roleLocked(editingEmployee)) {
          payload.role = formData.role;
          if (!hasFullAccess(formData.role)) payload.permissions = formData.permissions;
        }
        await systemEmployeesService.updateEmployee(editingEmployee.id, payload);
      } else {
        // No password: the member gets a link and picks their own.
        const created = await systemEmployeesService.createEmployee({
          name,
          email,
          phone,
          role: formData.role,
          status: formData.active ? 'active' : 'inactive',
          ...(!hasFullAccess(formData.role) && { permissions: formData.permissions }),
        });
        if (created.inviteToken)
          setInvite({ employee: created, token: created.inviteToken, isNew: true, whatsapp: created.whatsapp });
      }
      closeDrawer();
      void fetchEmployees();
    } catch (err: unknown) {
      setFormError(extractApiMessage(err) || (editingEmployee ? 'تعذّر حفظ التغييرات.' : 'تعذّر إضافة الموظف.'));
      console.error('Error saving employee:', err);
    }
  };

  const sendNewInvite = async (employee: SystemEmployee) => {
    try {
      setError('');
      const { inviteToken, whatsapp } = await systemEmployeesService.createInvite(employee.id);
      setInvite({ employee, token: inviteToken, isNew: false, whatsapp });
      void fetchEmployees();
    } catch (err) {
      setError(extractApiMessage(err) || 'تعذّر إنشاء رابط الدعوة.');
      console.error('Error creating invite:', err);
    }
  };

  const handleDelete = async () => {
    if (!employeeToDelete) return;
    try {
      setError('');
      await systemEmployeesService.deleteEmployee(employeeToDelete.id);
      setEmployeeToDelete(null);
      void fetchEmployees();
    } catch (err) {
      setEmployeeToDelete(null);
      setError(extractApiMessage(err) || 'تعذّر حذف الموظف. حاول مرة أخرى.');
      console.error('Error deleting employee:', err);
    }
  };

  const setStatus = async (employee: SystemEmployee, active: boolean) => {
    try {
      setError('');
      await systemEmployeesService.updateEmployee(employee.id, { status: active ? 'active' : 'inactive' });
      setEmployees((current) =>
        current.map((item) =>
          item.id === employee.id ? { ...item, status: active ? 'active' : 'inactive', isActive: active } : item,
        ),
      );
    } catch (err) {
      setError(extractApiMessage(err) || (active ? 'تعذّر تفعيل الحساب.' : 'تعذّر إيقاف الحساب.'));
      console.error('Error changing employee status:', err);
    } finally {
      setEmployeeToDisable(null);
    }
  };

  if (loading && employees.length === 0) return <LoadingState />;

  const editingSelf = !!editingEmployee && isSelf(editingEmployee);
  const lockRole = roleLocked(editingEmployee);
  const pickableRoles = roleOptions.filter((item) => viewerIsOwner || item.value !== EmployeeRoleEnum.OWNER);
  const togglePage = (key: PageKey) =>
    setFormData((current) => ({
      ...current,
      permissions: current.permissions.includes(key)
        ? current.permissions.filter((item) => item !== key)
        : [...current.permissions, key],
    }));

  return (
    <div className="page-shell text-right" dir="rtl">
      <PageHeader
        title="إدارة الموظفين"
        description="أعضاء فريق ميل الذين يدخلون لوحة الإدارة، وأدوارهم"
        icon={<Users className="h-5 w-5" />}
        action={(
          <PrimaryActionButton onClick={openCreateDrawer}>
            <Plus className="h-4 w-4" />
            إضافة موظف
          </PrimaryActionButton>
        )}
      />

      {error && <AlertMessage>{error}</AlertMessage>}

      <StatStrip
        cols={3}
        items={[
          { label: 'أعضاء الفريق', value: employees.length.toLocaleString('en-US') },
          { label: 'حسابات فعّالة', value: activeCount.toLocaleString('en-US') },
          { label: 'حسابات موقوفة', value: (employees.length - activeCount).toLocaleString('en-US'), sub: 'لا يستطيعون الدخول' },
        ]}
      />

      <SearchFiltersBar
        search={search}
        onSearchChange={(value) => {
          setSearch(value);
          setPage(1);
        }}
        placeholder="ابحث بالاسم أو البريد أو الهاتف"
        filterCount={statusFilter !== 'all' ? 1 : 0}
        filterPanel={(
          <SelectField
            label="حالة الحساب"
            value={statusFilter}
            options={[
              { value: 'all', label: 'الكل' },
              { value: 'active', label: 'فعّال' },
              { value: 'inactive', label: 'موقوف' },
            ]}
            onChange={(value) => {
              setStatusFilter(value as StatusFilter);
              setPage(1);
            }}
          />
        )}
      >
        <Segmented
          options={roleTabs}
          value={roleTab}
          onChange={(key) => {
            setRoleTab(key);
            setPage(1);
          }}
        />
      </SearchFiltersBar>

      <TableShell
        footer={(
          <Pagination
            page={currentPage}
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
        {visibleEmployees.length === 0 ? (
          filtering ? (
            <EmptyState kind="clear" title="لا يوجد موظف يطابق البحث" hint="غيّر البحث أو الدور أو حالة الحساب" />
          ) : (
            <EmptyState
              kind="people"
              title="لا يوجد موظفون بعد"
              action={<PrimaryActionButton onClick={openCreateDrawer}>إضافة موظف</PrimaryActionButton>}
            />
          )
        ) : (
          <table className="w-full table-fixed">
            <thead>
              <tr>
                <th className="text-start">الموظف</th>
                <th className="w-40 text-start">رقم الهاتف</th>
                <th className="w-28 text-start">الدور</th>
                <th className="w-36 text-start">الصلاحيات</th>
                <th className="w-24 text-start">الحالة</th>
                <th className="w-32 text-start">أضيف في</th>
                <th className="w-16 text-start">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {visibleEmployees.map((employee) => {
                const active = isActive(employee);
                const self = isSelf(employee);
                return (
                  <tr key={employee.id} className="transition hover:bg-zinc-50/70">
                    <td data-card="title">
                      <div className="flex min-w-0 items-center gap-3">
                        <UserAvatar team seed={employee.id} src={employee.avatar} className="size-8 shrink-0" />
                        <div className="min-w-0">
                          <p className="flex items-center gap-2 truncate font-medium text-ink">
                            <span className="truncate">{employee.name}</span>
                            {self && <span className="shrink-0 rounded-md bg-zinc-100 px-1.5 text-[11px] font-medium text-zinc-500">أنت</span>}
                          </p>
                          <p className="truncate text-xs text-zinc-400" dir="ltr">{employee.email || '—'}</p>
                        </div>
                      </div>
                    </td>
                    <td className="tabular-nums text-zinc-600">
                      <span dir="ltr">{formatPhone(employee.phone)}</span>
                    </td>
                    <td className="text-zinc-700">{roleLabel(employee.role)}</td>
                    <td className="whitespace-nowrap text-zinc-600">{accessSummary(employee)}</td>
                    <td>
                      {!active ? (
                        <StatusDot tone="idle">موقوف</StatusDot>
                      ) : employee.invitePending ? (
                        <StatusDot tone="warn">بانتظار الدعوة</StatusDot>
                      ) : (
                        <StatusDot tone="good">فعّال</StatusDot>
                      )}
                    </td>
                    <td className="text-zinc-500">{formatDisplayDate(employee.createdAt)}</td>
                    <td>
                      {canManage(employee) && (
                      <RowMenu label={`خيارات ${employee.name}`}>
                        {(close) => (
                          <>
                            <MenuItem icon={<Pencil className="h-4 w-4" />} label="تعديل" onClick={() => { close(); openEditDrawer(employee); }} />
                            {!self && active && (
                              <MenuItem
                                icon={<Link2 className="h-4 w-4" />}
                                label={employee.invitePending ? 'رابط دعوة جديد' : 'رابط لتغيير كلمة المرور'}
                                onClick={() => { close(); void sendNewInvite(employee); }}
                              />
                            )}
                            {!self && (active ? (
                              <MenuItem icon={<Ban className="h-4 w-4" />} label="إيقاف الحساب" onClick={() => { close(); setEmployeeToDisable(employee); }} />
                            ) : (
                              <MenuItem icon={<CircleCheck className="h-4 w-4" />} label="تفعيل الحساب" onClick={() => { close(); void setStatus(employee, true); }} />
                            ))}
                            {!self && (
                              <MenuItem icon={<Trash2 className="h-4 w-4" />} label="حذف" tone="danger" onClick={() => { close(); setEmployeeToDelete(employee); }} />
                            )}
                          </>
                        )}
                      </RowMenu>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </TableShell>

      {showDrawer && (
        <DrawerForm onSubmit={handleSubmit}>
          <SideDrawer
            title={editingEmployee ? 'تعديل بيانات الموظف' : 'إضافة موظف'}
            icon={<Users className="h-5 w-5" />}
            maxWidth="max-w-2xl"
            onClose={closeDrawer}
            footer={(
              <DrawerFooter
                onCancel={closeDrawer}
                submitLabel={editingEmployee ? 'حفظ التغييرات' : 'إضافة الموظف'}
              />
            )}
          >
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {formError && (
                <div className="md:col-span-2">
                  <AlertMessage>{formError}</AlertMessage>
                </div>
              )}
              <FormField
                label="الاسم"
                value={formData.name}
                placeholder="فيصل نعمان"
                required
                onChange={(value) => setFormData((current) => ({ ...current, name: value }))}
              />
              {lockRole ? (
                <div>
                  <p className="mb-1.5 text-xs text-zinc-600">الدور</p>
                  <p className="flex h-10 items-center rounded-xl border border-zinc-100 bg-zinc-50 px-3 text-sm text-zinc-500">
                    {roleLabel(formData.role)}
                  </p>
                </div>
              ) : (
                <SelectField
                  label="الدور"
                  value={formData.role}
                  options={pickableRoles.map((item) => ({ value: item.value, label: item.label }))}
                  onChange={(value) => {
                    const role = normalizeRole(value);
                    // A new role starts from its own pages.
                    setFormData((current) => ({ ...current, role, permissions: roleDefaults(role) }));
                  }}
                />
              )}
              <div>
                <label className="mb-1.5 block text-xs text-zinc-600">البريد الإلكتروني (للدخول)</label>
                <input
                  type="email"
                  dir="ltr"
                  required
                  value={formData.email}
                  placeholder="name@mel.iq"
                  onChange={(event) => setFormData((current) => ({ ...current, email: event.target.value }))}
                  className="h-10 w-full rounded-xl border border-zinc-200 bg-white px-3 text-left text-sm outline-none placeholder:text-zinc-400 focus:border-zinc-300 focus:ring-4 focus:ring-zinc-100"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs text-zinc-600">رقم الهاتف</label>
                <div dir="ltr" className="flex h-10 items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 focus-within:border-zinc-300 focus-within:ring-4 focus-within:ring-zinc-100">
                  <span className="text-sm text-zinc-400 tabular-nums">+964</span>
                  <input
                    inputMode="tel"
                    required
                    value={formData.phone}
                    placeholder="771 345 1330"
                    onChange={(event) => setFormData((current) => ({ ...current, phone: event.target.value }))}
                    className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-zinc-400"
                  />
                </div>
              </div>
              {!editingSelf && (
                <SwitchField
                  label="الحساب فعّال"
                  checked={formData.active}
                  onChange={(checked) => setFormData((current) => ({ ...current, active: checked }))}
                />
              )}
            </div>
            <PagesPicker
              role={formData.role}
              locked={lockRole}
              selected={formData.permissions}
              onToggle={togglePage}
              onReset={() => setFormData((current) => ({ ...current, permissions: roleDefaults(current.role) }))}
            />
            {!editingEmployee && (
              <p className="mt-4 rounded-xl bg-zinc-50 px-3 py-2.5 text-xs leading-5 text-zinc-500">
                {whatsappReady
                  ? 'بعد الإضافة يصل الموظف رابط دعوة على واتساب من رقم ميل، فيختار كلمة المرور بنفسه. الرابط يعمل مرة واحدة ولمدة 7 أيام.'
                  : 'بعد الإضافة تحصل على رابط دعوة ترسله للموظف على واتساب، فيختار كلمة المرور بنفسه. الرابط يعمل مرة واحدة ولمدة 7 أيام.'}
              </p>
            )}
          </SideDrawer>
        </DrawerForm>
      )}

      {invite && (
        <InviteLinkDialog
          employee={invite.employee}
          link={`${window.location.origin}/invite/${invite.token}`}
          isNew={invite.isNew}
          whatsapp={invite.whatsapp}
          onClose={() => setInvite(null)}
        />
      )}

      {employeeToDelete && (
        <ConfirmDeleteModal
          title={`حذف ${employeeToDelete.name}؟`}
          description="سيُحذف الموظف من الفريق ويُسجَّل خروجه فوراً، ولا يمكن التراجع. إن كنت تريد منعه من الدخول مؤقتاً فأوقف حسابه بدلاً من ذلك."
          confirmLabel="حذف الموظف"
          preview={<EmployeeCard employee={employeeToDelete} />}
          onClose={() => setEmployeeToDelete(null)}
          onConfirm={handleDelete}
        />
      )}

      {employeeToDisable && (
        <ConfirmDeleteModal
          title={`إيقاف حساب ${employeeToDisable.name}؟`}
          description="لن يستطيع الدخول إلى لوحة الإدارة ويُسجَّل خروجه فوراً. يمكنك تفعيل الحساب مرة أخرى متى شئت."
          confirmLabel="إيقاف الحساب"
          preview={<EmployeeCard employee={employeeToDisable} />}
          onClose={() => setEmployeeToDisable(null)}
          onConfirm={() => setStatus(employeeToDisable, false)}
        />
      )}
    </div>
  );
};

const pagesCount = (count: number) => {
  if (count === 0) return 'بلا صفحات';
  if (count === 1) return 'صفحة واحدة';
  if (count === 2) return 'صفحتان';
  return count <= 10 ? `${count} صفحات` : `${count} صفحة`;
};

/** «كل الصفحات» for owners and admins, otherwise how many pages, and whether they were picked by hand. */
const accessSummary = (employee: SystemEmployee) => {
  if (hasFullAccess(employee.role)) return 'كل الصفحات';
  const count = (employee.permissions ?? roleDefaults(employee.role)).length;
  return (
    <span className="inline-flex items-center gap-1.5">
      {pagesCount(count)}
      {employee.customPermissions && <span className="rounded-md bg-zinc-100 px-1.5 text-[11px] text-zinc-500">مخصّصة</span>}
    </span>
  );
};

/** Which admin pages the member opens, grouped like the sidebar. */
const PagesPicker = ({
  role,
  locked,
  selected,
  onToggle,
  onReset,
}: {
  role: string;
  locked: boolean;
  selected: PageKey[];
  onToggle: (key: PageKey) => void;
  onReset: () => void;
}) => {
  const full = hasFullAccess(role);
  const defaults = roleDefaults(role);
  const isDefault = defaults.length === selected.length && defaults.every((key) => selected.includes(key));

  return (
    <section className="mt-6 border-t border-zinc-100 pt-5">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <div>
          <h3 className="text-sm font-medium text-ink">الصفحات المسموحة</h3>
          <p className="mt-0.5 text-xs text-zinc-400">
            {full
              ? normalizeRole(role) === EmployeeRoleEnum.OWNER
                ? 'المالك يفتح كل الصفحات ويدير الفريق، ولا يمكن تقييده.'
                : 'المدير يفتح كل الصفحات ويدير الفريق، إلا حسابات المالك.'
              : locked
                ? 'لا يمكنك تغيير صلاحياتك بنفسك.'
                : 'تبدأ بصفحات الدور، ويمكنك إضافة صفحات أو إزالتها لهذا العضو.'}
          </p>
        </div>
        {!full && !locked && !isDefault && (
          <button type="button" onClick={onReset} className="shrink-0 text-xs font-medium text-zinc-500 underline-offset-2 hover:text-ink hover:underline">
            صفحات الدور فقط
          </button>
        )}
      </div>
      {!full && (
        <div className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
          {PAGE_GROUPS.map((group) => (
            <div key={group.key}>
              <p className="mb-1 text-[11px] font-medium text-zinc-400">{group.label}</p>
              {PAGES.filter((page) => page.group === group.key).map((page) => (
                <label
                  key={page.key}
                  className={cn(
                    'flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-[13px] text-zinc-700',
                    locked ? 'opacity-60' : 'cursor-pointer hover:bg-zinc-50',
                  )}
                >
                  <input
                    type="checkbox"
                    disabled={locked}
                    checked={selected.includes(page.key)}
                    onChange={() => onToggle(page.key)}
                    className="h-4 w-4 shrink-0 rounded border-zinc-300 accent-ink"
                  />
                  {page.label}
                </label>
              ))}
            </div>
          ))}
        </div>
      )}
    </section>
  );
};

/** The dialog's top close (×), with the exit animation. */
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

const WHATSAPP_REASONS: Record<InviteWhatsAppReason, string> = {
  not_set_up: 'الإرسال التلقائي غير مفعّل: أضف مفتاح وارد في «حسابات المتسوقين». أرسل الرابط بنفسك هذه المرة.',
  no_phone: 'لم يُرسل على واتساب لأن رقم الهاتف غير صالح.',
  template_pending: 'رسالة الدعوة بانتظار موافقة ميتا، وتُرسل تلقائياً بعدها. أرسل الرابط بنفسك هذه المرة.',
  template_rejected: 'رفضت ميتا رسالة الدعوة، لذا لم تُرسل. أرسل الرابط بنفسك.',
  no_credit: 'نفد رصيد وارد، لذا لم تُرسل الرسالة. أرسل الرابط بنفسك.',
  no_permission: 'مفتاح وارد المحفوظ لا يسمح بالقوالب أو الرسائل. أرسل الرابط بنفسك.',
  failed: 'تعذّر الإرسال على واتساب الآن. أرسل الرابط بنفسك.',
};

/**
 * The invite link, once. The backend already sent it on WhatsApp from Mel's
 * number when it could; copying it or opening the owner's own WhatsApp stay
 * as a backup.
 */
const InviteLinkDialog = ({
  employee,
  link,
  isNew,
  whatsapp,
  onClose,
}: {
  employee: SystemEmployee;
  link: string;
  isNew: boolean;
  whatsapp?: InviteWhatsApp;
  onClose: () => void;
}) => {
  const sent = Boolean(whatsapp?.sent);
  const [copied, setCopied] = useState(false);
  const message = isNew
    ? `أهلاً ${employee.name}، تمت إضافتك إلى فريق منصة ميل. افتح الرابط لاختيار كلمة المرور والدخول (يعمل 7 أيام):\n${link}`
    : `أهلاً ${employee.name}، هذا رابط لاختيار كلمة مرور جديدة لحسابك في لوحة ميل (يعمل 7 أيام):\n${link}`;
  const phoneDigits = toE164IqPhone(employee.phone).replace(/\D/g, '');
  const whatsappUrl = `https://wa.me/${phoneDigits}?text=${encodeURIComponent(message)}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <ModalOverlay onClose={onClose} className="grid place-items-end bg-zinc-900/30 p-3 backdrop-blur-[2px] sm:place-items-center sm:p-6">
      <div role="dialog" aria-modal="true" aria-label="رابط الدعوة" className="modal-panel w-full max-w-md rounded-3xl bg-white p-6 text-right shadow-xl sm:p-8" dir="rtl">
        <div className="flex items-center gap-3">
          <UserAvatar team seed={employee.id} src={employee.avatar} className="size-10 shrink-0" />
          <div className="min-w-0">
            <h2 className="truncate text-lg font-semibold tracking-tight text-ink">
              {isNew ? `تمت إضافة ${employee.name}` : `رابط جديد لـ ${employee.name}`}
            </h2>
            <p className="text-xs text-zinc-500">
              {sent
                ? 'وصله الرابط على واتساب ليختار كلمة المرور بنفسه.'
                : isNew
                  ? 'أرسل له الرابط ليختار كلمة المرور بنفسه.'
                  : 'الرابط السابق لم يعد يعمل.'}
            </p>
          </div>
          <CloseButton />
        </div>

        {whatsapp && (
          <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-zinc-200 px-3 py-2.5 text-xs leading-5 text-zinc-600">
            <span className={cn('mt-[7px] size-1.5 shrink-0 rounded-full', sent ? 'bg-emerald-500' : 'bg-amber-500')} />
            <span>
              {sent ? (
                <>
                  أُرسل على واتساب من رقم ميل إلى{' '}
                  <span dir="ltr" className="font-medium text-zinc-800">{toE164IqPhone(employee.phone)}</span>
                </>
              ) : (
                WHATSAPP_REASONS[whatsapp.reason ?? 'failed'] ?? WHATSAPP_REASONS.failed
              )}
            </span>
          </div>
        )}

        <div className={cn('flex items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2', whatsapp ? 'mt-3' : 'mt-5')}>
          <span dir="ltr" className="min-w-0 flex-1 truncate text-left text-xs text-zinc-600">{link}</span>
        </div>
        <p className="mt-2 text-xs text-zinc-400">يعمل مرة واحدة ولمدة 7 أيام. لا تشاركه مع غيره.</p>

        <div className="mt-6 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => void copy()}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50 active:scale-[0.97]"
          >
            <Copy className="h-4 w-4" strokeWidth={1.75} />
            {copied ? 'تم النسخ' : 'نسخ الرابط'}
          </button>
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noreferrer"
            className={cn(
              'inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-sm font-medium transition active:scale-[0.97]',
              sent
                ? 'border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
                : 'bg-ink text-white hover:bg-ink/90',
            )}
          >
            <Send className="h-4 w-4 rtl:-scale-x-100" strokeWidth={1.75} />
            {sent ? 'إرسال من واتسابي' : 'إرسال على واتساب'}
          </a>
        </div>
      </div>
    </ModalOverlay>
  );
};

const EmployeeCard = ({ employee }: { employee: SystemEmployee }) => (
  <div className="flex w-full max-w-xs items-center gap-3 rounded-xl bg-white p-3 text-right shadow-sm">
    <UserAvatar team seed={employee.id} src={employee.avatar} className="size-10 shrink-0" />
    <div className="min-w-0">
      <p className="truncate text-sm font-medium text-ink">{employee.name}</p>
      <p className="mt-0.5 text-xs text-zinc-500">{roleLabel(employee.role)} · أضيف {formatDisplayDate(employee.createdAt)}</p>
    </div>
  </div>
);

const isActive = (employee: { status?: string; isActive?: boolean } | string | undefined) => {
  if (employee == null) return true;
  if (typeof employee === 'string') {
    return employee === 'active' || employee === 'ACTIVE';
  }
  if (typeof employee.isActive === 'boolean') return employee.isActive;
  if (employee.status == null) return true;
  return employee.status === 'active' || employee.status === 'ACTIVE';
};

const normalizeRole = (role?: string): EmployeeRoleEnum => {
  const raw = (role || '').trim().toUpperCase();
  if (VALID_ROLES.has(raw)) return raw as EmployeeRoleEnum;
  return EmployeeRoleEnum.EMPLOYEE;
};

const roleLabel = (role?: string) =>
  roleOptions.find((item) => item.value === normalizeRole(role))?.label ?? 'غير محدد';

/** Strip +964 / leading 0 so the input matches the +964 badge. */
const toLocalIqPhone = (phone?: string) => {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('964')) return digits.slice(3);
  if (digits.startsWith('0')) return digits.slice(1);
  return digits;
};

/** API expects E.164, e.g. +9647713451330 */
const toE164IqPhone = (phone?: string) => {
  if (!phone?.trim()) return '';
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  const national = digits.startsWith('964')
    ? digits.slice(3)
    : digits.startsWith('0')
      ? digits.slice(1)
      : digits;
  if (national.length < 10) return '';
  return `+964${national}`;
};

const extractApiMessage = (err: unknown): string => {
  const data = (err as { response?: { data?: { message?: string | string[] } } })?.response?.data;
  const message = data?.message;
  if (Array.isArray(message)) return message.join(' — ');
  if (typeof message === 'string') return message;
  return '';
};

const formatPhone = (phone?: string) => {
  if (!phone) return '-';
  const local = toLocalIqPhone(phone);
  return local ? `+964 ${local}` : phone;
};

const formatDisplayDate = (value?: string) => {
  if (!value) return '—';
  return new Date(value).toLocaleDateString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  });
};

export default Employees;
