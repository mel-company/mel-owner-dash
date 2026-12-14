import axiosInstance from '../utils/AxiosInstance';

// Employee Role Enum — must match SystemUserRoleEnum on the API
export const EmployeeRoleEnum = {
  OWNER: 'OWNER',
  ADMIN: 'ADMIN',
  EMPLOYEE: 'EMPLOYEE',
  DEVELOPER: 'DEVELOPER',
  SUPPORT: 'SUPPORT',
  ACCOUNTANT: 'ACCOUNTANT',
} as const;

export type EmployeeRoleEnum = typeof EmployeeRoleEnum[keyof typeof EmployeeRoleEnum];

export interface SystemEmployee {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role?: string;
  status?: string;
  isActive?: boolean;
  /** `preset:N` or an uploaded photo's url; null means the default avatar. */
  avatar?: string | null;
  /** Page keys they open now (role defaults unless `customPermissions`). */
  permissions?: string[];
  customPermissions?: boolean;
  /** Invited and hasn't set a password yet. */
  invitePending?: boolean;
  inviteExpiresAt?: string | null;
  /** Only on the create answer when no password was given: builds the invite link. */
  inviteToken?: string;
  /** With `inviteToken`: whether the link went out on WhatsApp by itself. */
  whatsapp?: InviteWhatsApp;
  createdAt?: string;
  updatedAt?: string;
}

/** Why an invite did not go out on WhatsApp (Warid) by itself. */
export type InviteWhatsAppReason =
  | 'not_set_up'
  | 'no_phone'
  | 'template_pending'
  | 'template_rejected'
  | 'no_credit'
  | 'no_permission'
  | 'failed';

export interface InviteWhatsApp {
  sent: boolean;
  reason?: InviteWhatsAppReason;
}

export interface EmployeesListResponse {
  data: SystemEmployee[];
  total: number;
  page?: number;
  limit?: number;
}

export interface CreateEmployeeRequest {
  name: string;
  email: string;
  phone?: string;
  role?: EmployeeRoleEnum;
  password?: string;
  status?: 'active' | 'inactive';
  permissions?: string[];
}

export interface UpdateEmployeeRequest {
  name?: string;
  email?: string;
  phone?: string;
  role?: EmployeeRoleEnum | string;
  status?: string;
  /** A new password, set by the owner. Leave out to keep the current one. */
  password?: string;
  permissions?: string[];
}

export interface SearchEmployeesParams {
  page?: number;
  limit?: number;
  search?: string;
  role?: 'OWNER' | 'ADMIN' | 'EMPLOYEE' | 'DEVELOPER' | 'SUPPORT' | 'ACCOUNTANT';
  status?: string;
}

const VALID_ROLES = new Set(['OWNER', 'ADMIN', 'EMPLOYEE', 'DEVELOPER', 'SUPPORT', 'ACCOUNTANT']);

const sanitizeRole = (role?: string): EmployeeRoleEnum | undefined => {
  if (role == null || role === '') return undefined;
  const raw = role.trim().toUpperCase();
  if (VALID_ROLES.has(raw)) return raw as EmployeeRoleEnum;
  return undefined;
};

/**
 * System Employees Service
 * Handles system employee management endpoints
 */
export const systemEmployeesService = {
  /**
   * إنشاء موظف جديد
   * POST /api/v1/system-employee
   */
  createEmployee: async (employeeData: CreateEmployeeRequest): Promise<SystemEmployee> => {
    const role = sanitizeRole(employeeData.role) ?? EmployeeRoleEnum.EMPLOYEE;
    const response = await axiosInstance.post<SystemEmployee>(
      '/system-employee',
      { ...employeeData, role }
    );
    return response as unknown as SystemEmployee;
  },

  /**
   * الحصول على جميع الموظفين
   * GET /api/v1/system-employee
   */
  getAllEmployees: async (params?: SearchEmployeesParams): Promise<EmployeesListResponse> => {
    const queryParams = new URLSearchParams();
    if (params?.page) queryParams.append('page', params.page.toString());
    if (params?.limit) queryParams.append('limit', params.limit.toString());
    if (params?.search) queryParams.append('search', params.search);
    if (params?.role) queryParams.append('role', params.role);
    if (params?.status) queryParams.append('status', params.status);

    const queryString = queryParams.toString();
    const url = `/system-employee${queryString ? `?${queryString}` : ''}`;

    const response = await axiosInstance.get<EmployeesListResponse>(url);
    return response as unknown as EmployeesListResponse;
  },

  /**
   * البحث في الموظفين
   * GET /api/v1/system-employee/search
   */
  searchEmployees: async (params: SearchEmployeesParams): Promise<EmployeesListResponse> => {
    const queryParams = new URLSearchParams();
    if (params.page) queryParams.append('page', params.page.toString());
    if (params.limit) queryParams.append('limit', params.limit.toString());
    if (params.search) queryParams.append('search', params.search);
    if (params.role) queryParams.append('role', params.role);
    if (params.status) queryParams.append('status', params.status);

    const queryString = queryParams.toString();
    const url = `/system-employee/search${queryString ? `?${queryString}` : ''}`;

    const response = await axiosInstance.get<EmployeesListResponse>(url);
    return response as unknown as EmployeesListResponse;
  },

  /**
   * الحصول على موظف محدد
   * GET /api/v1/system-employee/{id}
   */
  getEmployeeById: async (id: string): Promise<SystemEmployee> => {
    const response = await axiosInstance.get<SystemEmployee>(
      `/system-employee/${id}`
    );
    return response as unknown as SystemEmployee;
  },

  /**
   * تحديث موظف
   * PUT /api/v1/system-employee/{id}
   */
  updateEmployee: async (id: string, employeeData: UpdateEmployeeRequest): Promise<SystemEmployee> => {
    const payload: UpdateEmployeeRequest = { ...employeeData };
    if ('role' in payload) {
      const role = sanitizeRole(payload.role);
      if (role) payload.role = role;
      else delete payload.role;
    }
    const response = await axiosInstance.put<SystemEmployee>(
      `/system-employee/${id}`,
      payload
    );
    return response as unknown as SystemEmployee;
  },

  /** Whether invites go out on WhatsApp (Warid). GET /system-employee/invite-whatsapp */
  inviteWhatsAppStatus: async (): Promise<{ ready: boolean; reason?: InviteWhatsAppReason }> => {
    const response = await axiosInstance.get('/system-employee/invite-whatsapp');
    return response as unknown as { ready: boolean; reason?: InviteWhatsAppReason };
  },

  /** A new invite link (the old one stops working). POST /system-employee/{id}/invite */
  createInvite: async (
    id: string,
  ): Promise<{ inviteToken: string; inviteExpiresAt: string; whatsapp?: InviteWhatsApp }> => {
    const response = await axiosInstance.post(`/system-employee/${id}/invite`);
    return response as unknown as { inviteToken: string; inviteExpiresAt: string; whatsapp?: InviteWhatsApp };
  },

  /**
   * حذف موظف (soft delete)
   * DELETE /api/v1/system-employee/{id}
   */
  deleteEmployee: async (id: string): Promise<void> => {
    await axiosInstance.delete<void>(`/system-employee/${id}`);
  },
};
