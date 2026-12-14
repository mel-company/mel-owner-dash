import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Pencil, Plus, Trash2, Users, SlidersHorizontal } from 'lucide-react';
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
  StatusToggle,
  TableShell,
  ModalCancelButton,
  ModalOverlay,
  Spinner,
} from '@/components/dashboard';
import { usePending } from '@/components/dashboard/modal-state';
import { cn } from '@/lib/utils';
import { UserAvatar } from '@/components/UserAvatar';
import {
  EmployeeRoleEnum,
  systemEmployeesService,
  type CreateEmployeeRequest,
  type SystemEmployee,
} from '../services/systemEmployeesService';

type FiltersState = {
  role: string;
  status: 'all' | 'active' | 'inactive';
  addedAt: string;
};

type EmployeeFormState = CreateEmployeeRequest & {
  confirmPassword: string;
  status: 'active' | 'inactive';
  mustChangePassword: boolean;
};

const defaultFormData: EmployeeFormState = {
  name: '',
  email: '',
  phone: '',
  role: EmployeeRoleEnum.EMPLOYEE,
  password: '',
  confirmPassword: '',
  status: 'active',
  mustChangePassword: true,
};

const defaultFilters: FiltersState = {
  role: '',
  status: 'all',
  addedAt: '',
};

const roleOptions = [
  { value: EmployeeRoleEnum.EMPLOYEE, label: 'موظف', tone: 'blue' as const },
  { value: EmployeeRoleEnum.OWNER, label: 'المالك', tone: 'amber' as const },
  { value: EmployeeRoleEnum.DEVELOPER, label: 'مطور', tone: 'green' as const },
  { value: EmployeeRoleEnum.SUPPORT, label: 'دعم فني', tone: 'red' as const },
  { value: EmployeeRoleEnum.ACCOUNTANT, label: 'محاسب', tone: 'blue' as const },
];

const formRoleOptions = [
  { value: 'OWNER', label: 'المالك' },
  { value: 'EMPLOYEE', label: 'موظف' },
  { value: 'DEVELOPER', label: 'مطور' },
  { value: 'SUPPORT', label: 'دعم فني' },
  { value: 'ACCOUNTANT', label: 'محاسب' },
] as const;

const VALID_ROLES = new Set<string>(['OWNER', 'EMPLOYEE', 'DEVELOPER', 'SUPPORT', 'ACCOUNTANT']);

const Employees = () => {
  const [employees, setEmployees] = useState<SystemEmployee[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<FiltersState>(defaultFilters);
  const [draftFilters, setDraftFilters] = useState<FiltersState>(defaultFilters);
  const [showDrawer, setShowDrawer] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<SystemEmployee | null>(null);
  const [employeeToDelete, setEmployeeToDelete] = useState<SystemEmployee | null>(null);
  const [employeeToDisable, setEmployeeToDisable] = useState<SystemEmployee | null>(null);
  const [deleteConfirmation, setDeleteConfirmation] = useState('');
  const [disableConfirmation, setDisableConfirmation] = useState('');
  const [formData, setFormData] = useState<EmployeeFormState>(defaultFormData);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  /**
   * The server's count, not `employees.length`: the list is fetched with
   * `limit: 100`, so a larger team would have been reported as 100.
   */
  const [total, setTotal] = useState<number | null>(null);

  useEffect(() => {
    fetchEmployees();
  }, []);

  const fetchEmployees = async () => {
    try {
      setLoading(true);
      setError('');
      const response = await systemEmployeesService.getAllEmployees({ page: 1, limit: 100 });
      setEmployees(response.data || []);
      setTotal(typeof response.total === 'number' ? response.total : null);
    } catch (err) {
      setError('فشل في جلب الموظفين. يرجى المحاولة مرة أخرى.');
      console.error('Error fetching employees:', err);
    } finally {
      setLoading(false);
    }
  };

  const filteredEmployees = useMemo(() => employees.filter((employee) => {
    const searchable = [employee.name, employee.email, employee.phone].join(' ').toLowerCase();
    const matchesSearch = searchable.includes(search.trim().toLowerCase());
    const matchesRole = !filters.role || employee.role === filters.role;
    const active = isActive(employee);
    const matchesStatus =
      filters.status === 'all'
      || (filters.status === 'active' && active)
      || (filters.status === 'inactive' && !active);
    const matchesDate = !filters.addedAt || formatDateInput(employee.createdAt) === filters.addedAt;
    return matchesSearch && matchesRole && matchesStatus && matchesDate;
  }), [employees, filters, search]);

  const totalPages = Math.max(1, Math.ceil(filteredEmployees.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const visibleEmployees = filteredEmployees.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const activeCount = employees.filter((employee) => isActive(employee)).length;
  const filterCount = [
    filters.role,
    filters.status !== 'all' ? filters.status : '',
    filters.addedAt,
  ].filter(Boolean).length;

  const roleCounts = useMemo(() => ({
    employee: employees.filter((item) => item.role === EmployeeRoleEnum.EMPLOYEE).length,
    owner: employees.filter((item) => item.role === 'OWNER').length,
    developer: employees.filter((item) => item.role === EmployeeRoleEnum.DEVELOPER).length,
    support: employees.filter((item) => item.role === EmployeeRoleEnum.SUPPORT).length,
  }), [employees]);

  const openCreateDrawer = () => {
    setEditingEmployee(null);
    setFormData(defaultFormData);
    setShowDrawer(true);
  };

  const openEditDrawer = (employee: SystemEmployee) => {
    setEditingEmployee(employee);
    setFormData({
      name: employee.name,
      email: employee.email,
      phone: toLocalIqPhone(employee.phone),
      role: normalizeRole(employee.role),
      password: '',
      confirmPassword: '',
      status: isActive(employee) ? 'active' : 'inactive',
      mustChangePassword: false,
    });
    setShowDrawer(true);
  };

  const closeDrawer = () => {
    setShowDrawer(false);
    setEditingEmployee(null);
    setFormData(defaultFormData);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!editingEmployee && formData.password !== formData.confirmPassword) {
      setError('كلمة المرور وتأكيدها غير متطابقتين.');
      return;
    }

    try {
      setError('');
      const phone = toE164IqPhone(formData.phone);
      if (!phone) {
        setError('رقم الهاتف غير صالح. استخدم رقم عراقي مثل 771 345 1330');
        return;
      }

      const role = normalizeRole(formData.role);

      if (editingEmployee) {
        await systemEmployeesService.updateEmployee(editingEmployee.id, {
          name: formData.name,
          email: formData.email,
          phone,
          role,
          status: formData.status,
        });
      } else {
        await systemEmployeesService.createEmployee({
          name: formData.name,
          email: formData.email,
          phone,
          role,
          password: formData.password,
        });
      }
      closeDrawer();
      fetchEmployees();
    } catch (err: unknown) {
      const apiMessage = extractApiMessage(err);
      setError(apiMessage || (editingEmployee ? 'فشل في تحديث الموظف.' : 'فشل في إنشاء الموظف.'));
      console.error('Error saving employee:', err);
    }
  };

  const handleDelete = async () => {
    if (!employeeToDelete || !namesMatch(deleteConfirmation, employeeToDelete.name)) return;
    try {
      setError('');
      await systemEmployeesService.deleteEmployee(employeeToDelete.id);
      setEmployeeToDelete(null);
      setDeleteConfirmation('');
      fetchEmployees();
    } catch (err) {
      setError('فشل في حذف الموظف. يرجى المحاولة مرة أخرى.');
      console.error('Error deleting employee:', err);
    }
  };

  const handleDisable = async () => {
    if (!employeeToDisable || !namesMatch(disableConfirmation, employeeToDisable.name)) return;
    try {
      setError('');
      await systemEmployeesService.updateEmployee(employeeToDisable.id, { status: 'inactive' });
      setEmployees((current) =>
        current.map((employee) =>
          employee.id === employeeToDisable.id
            ? { ...employee, status: 'inactive', isActive: false }
            : employee,
        ),
      );
      setEmployeeToDisable(null);
      setDisableConfirmation('');
    } catch (err) {
      setError('فشل في إيقاف حساب الموظف.');
      console.error('Error disabling employee:', err);
    }
  };

  const handleStatusToggle = async (employee: SystemEmployee) => {
    if (isActive(employee)) {
      setEmployeeToDisable(employee);
      setDisableConfirmation('');
      return;
    }

    try {
      setError('');
      await systemEmployeesService.updateEmployee(employee.id, { status: 'active' });
      setEmployees((current) =>
        current.map((item) =>
          item.id === employee.id
            ? { ...item, status: 'active', isActive: true }
            : item,
        ),
      );
    } catch (err) {
      setError('فشل في تفعيل حساب الموظف.');
      console.error('Error enabling employee:', err);
    }
  };

  if (loading && employees.length === 0) return <LoadingState />;

  return (
    <div className="page-shell text-right" dir="rtl">
      <PageHeader
        title="ادارة الموظفين"
        description={<>هناك <span className="font-semibold text-ink">{(total ?? employees.length).toLocaleString()}</span> موظف في قائمة الموظفين</>}
        icon={<Users className="h-5 w-5 sm:h-6 sm:w-6" />}
        action={(
          <PrimaryActionButton onClick={openCreateDrawer}>
            <Plus className="h-4 w-4" />
            اضافة موظف جديد
          </PrimaryActionButton>
        )}
      />

      {error && <AlertMessage>{error}</AlertMessage>}

      <StatStrip
        cols={5}
        items={[
          { label: 'إجمالي الموظفين', value: (total ?? employees.length).toLocaleString('en-US') },
          { label: 'الموظفون الفعّالون', value: activeCount.toLocaleString('en-US') },
          { label: 'موظفون', value: roleCounts.employee.toLocaleString('en-US') },
          { label: 'دعم فني', value: roleCounts.support.toLocaleString('en-US') },
          { label: 'مطورون', value: roleCounts.developer.toLocaleString('en-US'), sub: `المالك ${roleCounts.owner}` },
        ]}
      />

      <div className="toolbar-row">
        <h2 className="text-sm font-semibold text-ink">
          {search || filterCount > 0 ? 'نتائج البحث والفلاتر' : 'جميع الموظفين'}
        </h2>

        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
          <button
            type="button"
            onClick={() => {
              setDraftFilters(filters);
              setShowFilters(true);
            }}
            className={cn(
              'view-button h-9 relative inline-flex items-center justify-center gap-2',
              filterCount > 0 && 'border-zinc-300 bg-zinc-100 text-ink'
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
              <input
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                placeholder="ابحث عن الموظفين"
                className="h-[34px] w-full rounded-xl border-0 bg-transparent px-3 text-right text-sm outline-none placeholder:text-zinc-400"
                dir="rtl"
              />
            </div>
          </div>
        </div>
      </div>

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
          <EmptyState
            kind="people"
            title="لا يوجد موظفين"
            action={<PrimaryActionButton onClick={openCreateDrawer}>اضافة موظف جديد</PrimaryActionButton>}
          />
        ) : (
          <table className="w-full min-w-[960px]">
            <thead>
              <tr className="border-b border-zinc-100 bg-zinc-50/60 text-sm text-zinc-700">
                <th className="px-5 py-5 text-right">اسم الموظف</th>
                <th className="px-5 py-5 text-right">رقم الهاتف</th>
                <th className="px-5 py-5 text-right">تاريخ الاضافة</th>
                <th className="px-5 py-5 text-right">الدور</th>
                <th className="px-5 py-5 text-right">الحالة</th>
                <th className="px-5 py-5 text-right">العمليات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {visibleEmployees.map((employee, index) => {
                const active = isActive(employee);
                const roleMeta = getRoleMeta(employee.role);
                return (
                  <tr key={employee.id} className="text-sm text-zinc-700 transition hover:bg-zinc-50/70">
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <span className="text-xs text-zinc-500">
                          {String((currentPage - 1) * pageSize + index + 1).padStart(2, '0')}
                        </span>
                        <UserAvatar team seed={employee.id} src={employee.avatar} className="size-9" />
                        <span className="font-semibold text-zinc-950">{employee.name}</span>
                      </div>
                    </td>
                    <td className="px-5 py-4 font-medium text-zinc-600" dir="ltr">
                      {formatPhone(employee.phone)}
                    </td>
                    <td className="px-5 py-4 text-zinc-600">{formatDisplayDate(employee.createdAt)}</td>
                    <td className="px-5 py-4">
                      <StatusPill tone={roleMeta.tone}>{roleMeta.label}</StatusPill>
                    </td>
                    <td className="px-5 py-4">
                      <StatusToggle active={active} onClick={() => handleStatusToggle(employee)} />
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => openEditDrawer(employee)}
                          className="text-zinc-400 transition hover:text-brand-600"
                          aria-label="تعديل"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEmployeeToDelete(employee);
                            setDeleteConfirmation('');
                          }}
                          className="text-red-400 transition hover:text-red-600"
                          aria-label="حذف"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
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
            title={editingEmployee ? 'تعديل بيانات الموظف' : 'اضافة موظف جديد'}
            icon={<Users className="h-6 w-6" />}
            maxWidth="max-w-3xl"
            onClose={closeDrawer}
            footer={(
              <DrawerFooter
                onCancel={closeDrawer}
                submitLabel={editingEmployee ? 'حفظ التغييرات' : 'أضافة الموظف'}
              />
            )}
          >
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              <FormField
                label="اسم الموظف"
                value={formData.name}
                placeholder="فيصل نعمان منذر"
                required
                onChange={(value) => setFormData((current) => ({ ...current, name: value }))}
              />
              <SelectField
                label="دور الحساب"
                value={normalizeRole(formData.role)}
                options={[...formRoleOptions]}
                onChange={(value) => setFormData((current) => ({ ...current, role: normalizeRole(value) }))}
              />
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <label className="text-sm font-medium text-zinc-700">البريد الالكتروني</label>
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-500">أختياري</span>
                </div>
                <input
                  type="email"
                  value={formData.email}
                  placeholder="Faisal@alphabet.com"
                  onChange={(event) => setFormData((current) => ({ ...current, email: event.target.value }))}
                  className="h-10 w-full rounded-xl border border-zinc-200 bg-white px-4 text-sm outline-none placeholder:text-zinc-400 focus:border-zinc-300 focus:ring-4 focus:ring-zinc-100"
                />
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
              {!editingEmployee && (
                <>
                  <FormField
                    label="كلمة المرور"
                    type="password"
                    value={formData.password}
                    required
                    onChange={(value) => setFormData((current) => ({ ...current, password: value }))}
                  />
                  <FormField
                    label="تأكيد كلمة المرور"
                    type="password"
                    value={formData.confirmPassword}
                    required
                    onChange={(value) => setFormData((current) => ({ ...current, confirmPassword: value }))}
                  />
                </>
              )}
              <div>
                <label className="mb-2 block text-sm font-medium text-zinc-700">حالة الحساب</label>
                <button
                  type="button"
                  onClick={() => setFormData((current) => ({
                    ...current,
                    status: current.status === 'active' ? 'inactive' : 'active',
                  }))}
                  className={cn(
                    'flex h-11 w-24 items-center rounded-full p-1 text-xs font-semibold transition',
                    formData.status === 'active' ? 'justify-start bg-teal-100 text-zinc-700' : 'justify-end bg-zinc-100 text-zinc-500'
                  )}
                >
                  <span className="grid h-9 w-9 place-items-center rounded-full bg-white shadow">
                    {formData.status === 'active' ? 'نشط' : 'لا'}
                  </span>
                </button>
              </div>
              {!editingEmployee && (
                <label className="flex items-center gap-3 text-sm font-medium text-zinc-700">
                  <input
                    type="checkbox"
                    checked={formData.mustChangePassword}
                    onChange={(event) => setFormData((current) => ({ ...current, mustChangePassword: event.target.checked }))}
                    className="h-4 w-4 rounded border-zinc-300 text-ink focus:ring-zinc-200"
                  />
                  يجب تغيير كلمة المرور
                </label>
              )}
            </div>
          </SideDrawer>
        </DrawerForm>
      )}

      {showFilters && (
        <SideDrawer
          title="الفلاتر"
          icon={<Users className="h-6 w-6" />}
          maxWidth="max-w-2xl"
          onClose={() => setShowFilters(false)}
          footer={(
            <div className="grid grid-cols-2 gap-4">
              <button
                type="button"
                onClick={() => {
                  setDraftFilters(defaultFilters);
                  setFilters(defaultFilters);
                  setShowFilters(false);
                  setPage(1);
                }}
                className="h-14 rounded-2xl bg-zinc-100 font-medium text-zinc-600"
              >
                الغاء
              </button>
              <button
                type="button"
                onClick={() => {
                  setFilters(draftFilters);
                  setShowFilters(false);
                  setPage(1);
                }}
                className="h-10 rounded-xl bg-ink px-4 text-sm font-medium text-white hover:bg-ink/90 active:scale-[0.97]"
              >
                تطبيق الفلاتر
              </button>
            </div>
          )}
        >
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <FormField
              label="تاريخ الاضافة"
              type="date"
              value={draftFilters.addedAt}
              onChange={(value) => setDraftFilters((current) => ({ ...current, addedAt: value }))}
            />
            <SelectField
              label="اختيار الدور"
              value={draftFilters.role}
              options={[{ value: '', label: 'الكل' }, ...roleOptions.map((item) => ({ value: item.value, label: item.label }))]}
              onChange={(value) => setDraftFilters((current) => ({ ...current, role: value }))}
            />
            <SelectField
              label="حالة الحساب"
              value={draftFilters.status}
              options={[
                { value: 'all', label: 'الكل' },
                { value: 'active', label: 'مفعل' },
                { value: 'inactive', label: 'معطل' },
              ]}
              onChange={(value) => setDraftFilters((current) => ({ ...current, status: value as FiltersState['status'] }))}
            />
          </div>
        </SideDrawer>
      )}

      {employeeToDelete && (
        <ConfirmNameModal
          accent="red"
          title="هل انت متأكد من حذف الموظف"
          description="سوف تقوم بحذف الموظف من النظام ولن تستطيع إعادته مرة أخرى، لتأكيد العملية يرجى كتابة اسم الموظف الكامل والضغط على حذف الموظف"
          confirmLabel="حذف الموظف"
          employee={employeeToDelete}
          value={deleteConfirmation}
          onChange={setDeleteConfirmation}
          onClose={() => {
            setEmployeeToDelete(null);
            setDeleteConfirmation('');
          }}
          onConfirm={handleDelete}
        />
      )}

      {employeeToDisable && (
        <ConfirmNameModal
          accent="orange"
          title="هل انت متأكد من أيقاف الموظف"
          description="سوف تقوم بإيقاف حساب الموظف بشكل مؤقت ويمكنك إعادة تفعيله لاحقاً، لتأكيد العملية يرجى كتابة اسم الموظف الكامل والضغط على إيقاف الحساب"
          confirmLabel="إيقاف الحساب"
          employee={employeeToDisable}
          value={disableConfirmation}
          onChange={setDisableConfirmation}
          onClose={() => {
            setEmployeeToDisable(null);
            setDisableConfirmation('');
          }}
          onConfirm={handleDisable}
        />
      )}
    </div>
  );
};

const ConfirmNameModal = ({
  accent,
  title,
  description,
  confirmLabel,
  employee,
  value,
  onChange,
  onClose,
  onConfirm,
}: {
  accent: 'red' | 'orange';
  title: string;
  description: string;
  confirmLabel: string;
  employee: SystemEmployee;
  value: string;
  onChange: (value: string) => void;
  onClose: () => void;
  onConfirm: () => unknown;
}) => {
  const [busy, run] = usePending();
  const canConfirm = namesMatch(value, employee.name);
  const titleColor = accent === 'red' ? 'text-red-600' : 'text-orange-500';
  const buttonColor = accent === 'red' ? 'bg-red-600' : 'bg-orange-500';
  const previewBg = accent === 'red' ? 'bg-red-50' : 'bg-orange-50';
  const showMismatch = value.trim().length > 0 && !canConfirm;

  return (
    <ModalOverlay onClose={onClose} locked={busy} className="grid place-items-end bg-black/70 p-3 sm:place-items-center sm:p-6">
      <div role="alertdialog" aria-modal="true" className="modal-panel max-h-[92dvh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-5 text-center shadow-2xl sm:rounded-2xl sm:p-8">
        <div className={cn('mx-auto mb-6 flex min-h-36 max-w-sm items-center justify-center rounded-[1.5rem] p-4 sm:mb-8 sm:min-h-44 sm:rounded-[2rem] sm:p-6', previewBg)}>
          <div className="w-full rounded-3xl bg-white p-4 text-right shadow-sm sm:p-5">
            <div className="flex items-center gap-3">
              <UserAvatar team seed={employee.id} src={employee.avatar} className="size-12" />
              <div className="min-w-0">
                <p className="truncate text-base font-semibold text-zinc-950 sm:text-lg">{employee.name}</p>
                <p className="mt-1 text-sm font-semibold text-ink">{getRoleMeta(employee.role).label}</p>
                <p className="mt-1 text-xs font-medium text-zinc-400">
                  تاريخ الانشاء {formatDisplayDate(employee.createdAt)}
                </p>
              </div>
            </div>
          </div>
        </div>

        <h2 className={cn('text-xl font-semibold sm:text-3xl', titleColor)}>{title}</h2>
        <p className="mx-auto mt-4 max-w-2xl text-sm font-medium leading-7 text-zinc-600 sm:mt-5 sm:text-lg sm:leading-8">{description}</p>
        <p className="mt-3 text-xs font-medium text-zinc-400">
          اكتب الاسم بالضبط:{' '}
          <button
            type="button"
            className="font-semibold text-ink underline-offset-2 hover:underline"
            onClick={() => onChange(employee.name || '')}
          >
            {employee.name}
          </button>
        </p>
        <input
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={employee.name}
          autoFocus
          className={cn(
            'mt-3 h-12 w-full rounded-2xl border px-4 text-sm font-medium outline-none focus:ring-4 sm:mt-4 sm:h-14 sm:px-5',
            showMismatch
              ? 'border-red-300 focus:border-red-400 focus:ring-red-100'
              : 'border-zinc-200 focus:border-zinc-300 focus:ring-zinc-200',
          )}
        />
        {showMismatch && (
          <p className="mt-2 text-xs font-medium text-red-500">الاسم غير مطابق — اضغط الاسم أعلاه لنسخه</p>
        )}
        <div className="mt-6 grid grid-cols-1 gap-3 sm:mt-8 sm:grid-cols-[1fr_2fr] sm:gap-5">
          <ModalCancelButton disabled={busy} className="h-10 rounded-xl bg-zinc-100 text-base font-medium text-zinc-600 disabled:opacity-60 sm:h-14 sm:text-lg" />
          <button
            type="button"
            onClick={() => void run(onConfirm)}
            disabled={!canConfirm || busy}
            className={cn('inline-flex h-12 items-center justify-center gap-2 rounded-2xl text-base font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50 sm:h-14 sm:text-lg', busy && 'disabled:opacity-80', buttonColor)}
          >
            {busy && <Spinner className="h-5 w-5" />}
            {confirmLabel}
          </button>
        </div>
      </div>
    </ModalOverlay>
  );
};

const namesMatch = (typed: string, expected?: string | null) =>
  typed.trim().localeCompare(expected?.trim() || '', undefined, { sensitivity: 'accent' }) === 0;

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
  if (raw === 'ADMIN') return EmployeeRoleEnum.OWNER;
  if (VALID_ROLES.has(raw)) return raw as EmployeeRoleEnum;
  return EmployeeRoleEnum.EMPLOYEE;
};

const getRoleMeta = (role?: string) => {
  const found = roleOptions.find((item) => item.value === role);
  if (found) return found;
  if (role === 'ADMIN') return roleOptions.find((item) => item.value === EmployeeRoleEnum.OWNER)!;
  return { value: role || '', label: role || 'غير محدد', tone: 'slate' as const };
};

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
  if (!value) return 'Dec 17, 2026';
  return new Date(value).toLocaleDateString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  });
};

const formatDateInput = (value?: string) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
};

export default Employees;
