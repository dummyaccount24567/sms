import api, { downloadAuthenticatedBlob, unwrapList } from './client';
import type {
  AssetCustody,
  AssetDeduction,
  AssetFault,
  AssetInvestigation,
  AssetReversal,
  AssetSummary,
  AttendanceMode,
  AttendanceRecord,
  Company,
  CorporateTaxReport,
  CreditNote,
  CurrentAttendanceResponse,
  CustomRole,
  Employee,
  EmployeeDocument,
  ImportPreviewResponse,
  InventoryAsset,
  Invoice,
  InvoiceTreatment,
  LeaveRequest,
  LoginResponse,
  NotificationItem,
  PayrollAdjustment,
  PayrollRun,
  PermissionCatalogResponse,
  Project,
  ProjectHierarchyResponse,
  ProjectMember,
  ProjectMilestone,
  ProjectPhase,
  ProjectTask,
  ProjectTemplate,
  SessionUser,
  Shift,
  ShiftAssignment,
  Site,
  SiteAssignment,
  SiteManagerAssignment,
  TaskComment,
  TaskHistoryEntry,
  TaskType,
  TenantUser,
  Timesheet,
  TransportSchedule,
  UserRole,
  VatReport,
} from '../types/api';

/* ============================================================================
 * AUTH, SESSION & NOTIFICATIONS
 * ============================================================================ */

export const authApi = {
  async login(email: string, password: string): Promise<LoginResponse> {
    const { data } = await api.post<LoginResponse>('/auth/login', { email, password });
    return data;
  },
  async forgotPassword(email: string): Promise<{ message: string }> {
    const { data } = await api.post<{ message: string }>('/auth/forgot-password', { email });
    return data;
  },
  async resetPassword(token: string, password: string): Promise<{ message: string }> {
    const { data } = await api.post<{ message: string }>('/auth/reset-password', { token, password });
    return data;
  },
  async getSession(): Promise<SessionUser> {
    const { data } = await api.get<SessionUser>('/session');
    return data;
  },
};

export const notificationsApi = {
  async list(): Promise<NotificationItem[]> {
    const { data } = await api.get('/notifications');
    return unwrapList<NotificationItem>(data);
  },
  async readAll(): Promise<unknown> {
    const { data } = await api.patch('/notifications/read-all');
    return data;
  },
};

/* ============================================================================
 * ADMINISTRATION — USERS & CUSTOM ROLES
 * ============================================================================ */

export const usersApi = {
  async list(): Promise<TenantUser[]> {
    const { data } = await api.get('/users');
    return unwrapList<TenantUser>(data);
  },
  async create(payload: { email: string; role: UserRole }): Promise<TenantUser> {
    const { data } = await api.post<TenantUser>('/users', payload);
    return data;
  },
  async update(id: string, payload: { role?: UserRole; active?: boolean }): Promise<TenantUser> {
    const { data } = await api.patch<TenantUser>(`/users/${id}`, payload);
    return data;
  },
  async linkEmployee(id: string, employeeId: string): Promise<TenantUser> {
    const { data } = await api.patch<TenantUser>(`/users/${id}/employee`, { employeeId });
    return data;
  },
  async sendReset(id: string): Promise<{ message: string }> {
    const { data } = await api.post<{ message: string }>(`/users/${id}/reset-password`);
    return data;
  },
  async listCustomRoles(): Promise<CustomRole[]> {
    const { data } = await api.get('/users/custom-roles');
    return unwrapList<CustomRole>(data);
  },
  async permissionCatalog(): Promise<PermissionCatalogResponse> {
    const { data } = await api.get<PermissionCatalogResponse>('/users/permission-catalog');
    return data;
  },
  async createCustomRole(payload: {
    name: string;
    baseRole: UserRole;
    permissions: string[];
  }): Promise<CustomRole> {
    const { data } = await api.post<CustomRole>('/users/custom-roles', payload);
    return data;
  },
  async assignCustomRole(userId: string, customRoleId: string | null): Promise<TenantUser> {
    const { data } = await api.patch<TenantUser>(`/users/${userId}/custom-role`, { customRoleId });
    return data;
  },
};

/* ============================================================================
 * COMPANIES & EMPLOYEES & HR DOCUMENTS
 * ============================================================================ */

export const companiesApi = {
  async list(): Promise<Company[]> {
    const { data } = await api.get('/companies');
    return unwrapList<Company>(data);
  },
  async get(id: string): Promise<Company> {
    const { data } = await api.get<Company>(`/companies/${id}`);
    return data;
  },
  async create(payload: Omit<Company, 'id' | 'createdAt'>): Promise<Company> {
    const { data } = await api.post<Company>('/companies', payload);
    return data;
  },
  async update(id: string, payload: Partial<Omit<Company, 'id' | 'createdAt'>>): Promise<Company> {
    const { data } = await api.patch<Company>(`/companies/${id}`, payload);
    return data;
  },
  async remove(id: string): Promise<void> {
    await api.delete(`/companies/${id}`);
  },
};

export const employeesApi = {
  async list(companyId?: string): Promise<Employee[]> {
    const { data } = await api.get('/employees', {
      params: companyId ? { companyId } : undefined,
    });
    return unwrapList<Employee>(data);
  },
  async get(id: string): Promise<Employee> {
    const { data } = await api.get<Employee>(`/employees/${id}`);
    return data;
  },
  async create(payload: {
    companyId: string;
    name: string;
    code: string;
    email?: string;
    payType: 'hourly' | 'basic';
    status: 'active' | 'inactive';
    rate?: number;
    basicSalary?: number;
    advance: number;
    loan: number;
    lastMonthRemaining: number;
  }): Promise<Employee> {
    const { data } = await api.post<Employee>('/employees', payload);
    return data;
  },
  async update(
    id: string,
    payload: Partial<{
      name: string;
      code: string;
      payType: 'hourly' | 'basic';
      status: 'active' | 'inactive';
      rate?: number;
      basicSalary?: number;
      advance: number;
      loan: number;
      lastMonthRemaining: number;
    }>,
  ): Promise<Employee> {
    const { data } = await api.patch<Employee>(`/employees/${id}`, payload);
    return data;
  },
  async remove(id: string): Promise<void> {
    await api.delete(`/employees/${id}`);
  },
};

export const documentsApi = {
  async list(): Promise<EmployeeDocument[]> {
    const { data } = await api.get('/employee-documents');
    return unwrapList<EmployeeDocument>(data);
  },
  async upload(payload: {
    employeeId: string;
    documentType: string;
    issuedOn?: string;
    expiresOn: string;
    file: File;
  }): Promise<EmployeeDocument> {
    const form = new FormData();
    form.append('employeeId', payload.employeeId);
    form.append('documentType', payload.documentType);
    if (payload.issuedOn) form.append('issuedOn', payload.issuedOn);
    form.append('expiresOn', payload.expiresOn);
    form.append('file', payload.file);
    const { data } = await api.post<EmployeeDocument>('/employee-documents', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
  },
  async download(id: string, fallbackName = 'employee-document'): Promise<void> {
    await downloadAuthenticatedBlob(`/employee-documents/${id}`, fallbackName);
  },
};

/* ============================================================================
 * SITES, SHIFTS, ASSIGNMENTS, ATTENDANCE, LEAVE & TRANSPORT
 * ============================================================================ */

export const sitesApi = {
  async list(): Promise<Site[]> {
    const { data } = await api.get('/sites');
    return unwrapList<Site>(data);
  },
  async get(id: string): Promise<Site> {
    const { data } = await api.get<Site>(`/sites/${id}`);
    return data;
  },
  async create(payload: {
    companyId: string;
    name: string;
    latitude: number;
    longitude: number;
    radiusMeters: number;
    attendanceMode: AttendanceMode;
  }): Promise<Site> {
    const { data } = await api.post<Site>('/sites', payload);
    return data;
  },
  async update(
    id: string,
    payload: Partial<{
      name: string;
      latitude: number;
      longitude: number;
      radiusMeters: number;
      attendanceMode: AttendanceMode;
    }>,
  ): Promise<Site> {
    const { data } = await api.patch<Site>(`/sites/${id}`, payload);
    return data;
  },
  async remove(id: string): Promise<void> {
    await api.delete(`/sites/${id}`);
  },
  async listProjectManagers(): Promise<TenantUser[]> {
    const { data } = await api.get('/project-managers');
    return unwrapList<TenantUser>(data);
  },
  async listSiteManagers(): Promise<SiteManagerAssignment[]> {
    const { data } = await api.get('/site-managers');
    return unwrapList<SiteManagerAssignment>(data);
  },
  async assignSiteManager(siteId: string, userId: string): Promise<SiteManagerAssignment> {
    const { data } = await api.post<SiteManagerAssignment>('/site-managers', { siteId, userId });
    return data;
  },
  async removeSiteManager(id: string): Promise<void> {
    await api.delete(`/site-managers/${id}`);
  },
};

export const shiftsApi = {
  async list(): Promise<Shift[]> {
    const { data } = await api.get('/shifts');
    return unwrapList<Shift>(data);
  },
  async create(payload: {
    siteId: string;
    name: string;
    startTime: string;
    endTime: string;
    breakMinutes: number;
    timeZone: string;
  }): Promise<Shift> {
    const { data } = await api.post<Shift>('/shifts', payload);
    return data;
  },
  async listAssignments(): Promise<ShiftAssignment[]> {
    const { data } = await api.get('/shift-assignments');
    return unwrapList<ShiftAssignment>(data);
  },
  async assign(payload: {
    employeeId: string;
    shiftId: string;
    startsOn: string;
    endsOn?: string;
  }): Promise<ShiftAssignment> {
    const { data } = await api.post<ShiftAssignment>('/shift-assignments', payload);
    return data;
  },
  async endAssignment(id: string, endsOn: string): Promise<ShiftAssignment> {
    const { data } = await api.patch<ShiftAssignment>(`/shift-assignments/${id}/end`, { endsOn });
    return data;
  },
};

export const attendanceApi = {
  async listSiteAssignments(): Promise<SiteAssignment[]> {
    const { data } = await api.get('/assignments');
    return unwrapList<SiteAssignment>(data);
  },
  async assignSite(employeeId: string, siteId: string): Promise<SiteAssignment> {
    const { data } = await api.post<SiteAssignment>('/assignments', { employeeId, siteId });
    return data;
  },
  async endSiteAssignment(id: string): Promise<SiteAssignment> {
    const { data } = await api.patch<SiteAssignment>(`/assignments/${id}/end`);
    return data;
  },
  async current(): Promise<CurrentAttendanceResponse> {
    const { data } = await api.get<CurrentAttendanceResponse>('/attendance/current');
    return data;
  },
  async myShifts(): Promise<ShiftAssignment[]> {
    const { data } = await api.get('/attendance/my-shifts');
    return unwrapList<ShiftAssignment>(data);
  },
  async checkIn(payload: {
    siteId: string;
    mode: AttendanceMode;
    latitude?: number;
    longitude?: number;
  }): Promise<unknown> {
    const { data } = await api.post('/attendance/check-in', payload);
    return data;
  },
  async checkOut(payload: {
    mode: AttendanceMode;
    latitude?: number;
    longitude?: number;
  }): Promise<unknown> {
    const { data } = await api.post('/attendance/check-out', payload);
    return data;
  },
  async report(params: { from: string; to: string; offset?: number }): Promise<AttendanceRecord[]> {
    const { data } = await api.get('/attendance/report', { params });
    return unwrapList<AttendanceRecord>(data);
  },
};

export const leaveApi = {
  async mine(): Promise<LeaveRequest[]> {
    const { data } = await api.get('/leave/mine');
    return unwrapList<LeaveRequest>(data);
  },
  async listAll(): Promise<LeaveRequest[]> {
    const { data } = await api.get('/leave');
    return unwrapList<LeaveRequest>(data);
  },
  async request(payload: {
    startsOn: string;
    endsOn: string;
    leaveType?: 'MEDICAL' | 'ANNUAL';
    proofId?: string;
  }): Promise<LeaveRequest> {
    const { data } = await api.post<LeaveRequest>('/leave', payload);
    return data;
  },
  async decide(id: string, payload: { decision: 'APPROVED' | 'REJECTED'; note?: string }): Promise<LeaveRequest> {
    const { data } = await api.patch<LeaveRequest>(`/leave/${id}/decision`, payload);
    return data;
  },
  async uploadMedicalProof(file: File): Promise<{ id: string }> {
    const form = new FormData();
    form.append('file', file);
    const { data } = await api.post<{ id: string }>('/medical-proofs', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
  },
  async downloadMedicalProof(id: string): Promise<void> {
    await downloadAuthenticatedBlob(`/medical-proofs/${id}`, `medical-certificate-${id}`);
  },
};

export const transportApi = {
  async mine(): Promise<TransportSchedule[]> {
    const { data } = await api.get('/transport/mine');
    return unwrapList<TransportSchedule>(data);
  },
  async list(): Promise<TransportSchedule[]> {
    const { data } = await api.get('/transport');
    return unwrapList<TransportSchedule>(data);
  },
  async create(payload: {
    employeeId: string;
    siteId: string;
    pickupLocation: string;
    pickupTime: string;
    vehicle: string;
    driverContact: string;
    timeZone: string;
    startsOn: string;
    endsOn?: string;
  }): Promise<TransportSchedule> {
    const { data } = await api.post<TransportSchedule>('/transport', payload);
    return data;
  },
  async end(id: string, endsOn: string): Promise<TransportSchedule> {
    const { data } = await api.patch<TransportSchedule>(`/transport/${id}/end`, { endsOn });
    return data;
  },
};

/* ============================================================================
 * PROJECTS, GANTT, TASKS & TEMPLATES
 * ============================================================================ */

export const projectsApi = {
  async list(archived = false): Promise<Project[]> {
    const { data } = await api.get('/projects', {
      params: archived ? { archived: 'true' } : undefined,
    });
    return unwrapList<Project>(data);
  },
  async create(payload: { name: string; companyId: string; siteId: string }): Promise<Project> {
    const { data } = await api.post<Project>('/projects', payload);
    return data;
  },
  async archive(projectId: string, archived: boolean): Promise<Project> {
    const { data } = await api.patch<Project>(`/projects/${projectId}/archive`, { archived });
    return data;
  },
  async myTasks(): Promise<ProjectTask[]> {
    const { data } = await api.get('/projects/my-tasks');
    return unwrapList<ProjectTask>(data);
  },
  async people(projectId: string): Promise<{ members: ProjectMember[]; eligible: ProjectMember[] }> {
    const { data } = await api.get(`/projects/${projectId}/people`);
    if (Array.isArray(data)) {
      return { members: data as ProjectMember[], eligible: data as ProjectMember[] };
    }
    const obj = data as Record<string, unknown>;
    return {
      members: unwrapList<ProjectMember>(obj.members ?? obj.enrolled ?? []),
      eligible: unwrapList<ProjectMember>(obj.eligible ?? obj.available ?? obj.users ?? []),
    };
  },
  async addMember(projectId: string, userId: string): Promise<unknown> {
    const { data } = await api.post(`/projects/${projectId}/members`, { userId });
    return data;
  },
  async hierarchy(projectId: string): Promise<ProjectHierarchyResponse> {
    const { data } = await api.get<ProjectHierarchyResponse>(`/projects/${projectId}/hierarchy`);
    return data;
  },
  async tasks(projectId: string, mine = false): Promise<ProjectTask[]> {
    const { data } = await api.get(`/projects/${projectId}/tasks`, {
      params: mine ? { mine: 'true' } : undefined,
    });
    return unwrapList<ProjectTask>(data);
  },
  async createMilestone(
    projectId: string,
    payload: { name: string; startsOn: string; endsOn: string },
  ): Promise<ProjectMilestone> {
    const { data } = await api.post<ProjectMilestone>(`/projects/${projectId}/milestones`, payload);
    return data;
  },
  async createPhase(
    projectId: string,
    payload: { milestoneId: string; name: string; startsOn: string; endsOn: string },
  ): Promise<ProjectPhase> {
    const { data } = await api.post<ProjectPhase>(`/projects/${projectId}/phases`, payload);
    return data;
  },
  async createTask(
    projectId: string,
    payload: {
      phaseId: string;
      parentId?: string;
      taskType: TaskType;
      title: string;
      description?: string;
      startsOn: string;
      endsOn: string;
      tags?: string[];
    },
  ): Promise<ProjectTask> {
    const { data } = await api.post<ProjectTask>(`/projects/${projectId}/tasks`, payload);
    return data;
  },
  async editTask(
    projectId: string,
    taskId: string,
    payload: { title?: string; description?: string; tags?: string[] },
  ): Promise<ProjectTask> {
    const { data } = await api.patch<ProjectTask>(`/projects/${projectId}/tasks/${taskId}`, payload);
    return data;
  },
  async updateSchedule(
    projectId: string,
    taskId: string,
    payload: { startsOn: string; endsOn: string },
  ): Promise<ProjectTask> {
    const { data } = await api.patch<ProjectTask>(
      `/projects/${projectId}/tasks/${taskId}/schedule`,
      payload,
    );
    return data;
  },
  async shiftSummary(projectId: string, taskId: string, days: number): Promise<unknown> {
    const { data } = await api.patch(`/projects/${projectId}/tasks/${taskId}/shift`, { days });
    return data;
  },
  async updateActualDates(
    projectId: string,
    taskId: string,
    payload: { actualStartsOn?: string | null; actualEndsOn?: string | null },
  ): Promise<ProjectTask> {
    const { data } = await api.patch<ProjectTask>(
      `/projects/${projectId}/tasks/${taskId}/actual-dates`,
      payload,
    );
    return data;
  },
  async updateStatus(
    projectId: string,
    taskId: string,
    status: 'TODO' | 'IN_PROGRESS',
  ): Promise<ProjectTask> {
    const { data } = await api.patch<ProjectTask>(
      `/projects/${projectId}/tasks/${taskId}/status`,
      { status },
    );
    return data;
  },
  async completeTask(projectId: string, taskId: string, image: File): Promise<ProjectTask> {
    const form = new FormData();
    form.append('image', image);
    const { data } = await api.post<ProjectTask>(
      `/projects/${projectId}/tasks/${taskId}/complete`,
      form,
      { headers: { 'Content-Type': 'multipart/form-data' } },
    );
    return data;
  },
  async assignTask(projectId: string, taskId: string, userId: string): Promise<unknown> {
    const { data } = await api.post(`/projects/${projectId}/tasks/${taskId}/assignees`, { userId });
    return data;
  },
  async unassignTask(projectId: string, taskId: string, userId: string): Promise<unknown> {
    const { data } = await api.delete(`/projects/${projectId}/tasks/${taskId}/assignees/${userId}`);
    return data;
  },
  async comments(projectId: string, taskId: string): Promise<TaskComment[]> {
    const { data } = await api.get(`/projects/${projectId}/tasks/${taskId}/comments`);
    return unwrapList<TaskComment>(data);
  },
  async addComment(projectId: string, taskId: string, body: string): Promise<TaskComment> {
    const { data } = await api.post<TaskComment>(`/projects/${projectId}/tasks/${taskId}/comments`, {
      body,
    });
    return data;
  },
  async history(projectId: string, taskId: string, offset = 0): Promise<TaskHistoryEntry[]> {
    const { data } = await api.get(`/projects/${projectId}/tasks/${taskId}/history`, {
      params: { offset },
    });
    return unwrapList<TaskHistoryEntry>(data);
  },
  async uploadAttachment(projectId: string, taskId: string, file: File): Promise<unknown> {
    const form = new FormData();
    form.append('file', file);
    const { data } = await api.post(`/projects/${projectId}/tasks/${taskId}/attachments`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
  },
  async downloadAttachment(
    projectId: string,
    taskId: string,
    attachmentId: string,
    fileName = 'task-attachment',
  ): Promise<void> {
    await downloadAuthenticatedBlob(
      `/projects/${projectId}/tasks/${taskId}/attachments/${attachmentId}`,
      fileName,
    );
  },
  async addDependency(
    projectId: string,
    predecessorId: string,
    successorId: string,
  ): Promise<unknown> {
    const { data } = await api.post(`/projects/${projectId}/dependencies`, {
      predecessorId,
      successorId,
    });
    return data;
  },
  async removeDependency(
    projectId: string,
    predecessorId: string,
    successorId: string,
  ): Promise<unknown> {
    const { data } = await api.delete(
      `/projects/${projectId}/dependencies/${predecessorId}/${successorId}`,
    );
    return data;
  },
  async saveBaseline(projectId: string): Promise<unknown> {
    const { data } = await api.post(`/projects/${projectId}/baseline`);
    return data;
  },
  async previewImport(projectId: string, file: File): Promise<ImportPreviewResponse> {
    const form = new FormData();
    form.append('file', file);
    const { data } = await api.post<ImportPreviewResponse>(
      `/projects/${projectId}/import/preview`,
      form,
      { headers: { 'Content-Type': 'multipart/form-data' } },
    );
    return data;
  },
  async confirmImport(projectId: string, rows: unknown[]): Promise<unknown> {
    const { data } = await api.post(`/projects/${projectId}/import/confirm`, { rows });
    return data;
  },
  async listTemplates(): Promise<ProjectTemplate[]> {
    const { data } = await api.get('/projects/templates');
    return unwrapList<ProjectTemplate>(data);
  },
  async getTemplate(templateId: string): Promise<ProjectTemplate> {
    const { data } = await api.get<ProjectTemplate>(`/projects/templates/${templateId}`);
    return data;
  },
  async createTemplate(name: string, file: File): Promise<ProjectTemplate> {
    const form = new FormData();
    form.append('name', name);
    form.append('file', file);
    const { data } = await api.post<ProjectTemplate>('/projects/templates', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
  },
  async applyTemplate(projectId: string, templateId: string, rows: unknown[]): Promise<unknown> {
    const { data } = await api.post(`/projects/${projectId}/templates/${templateId}/apply`, { rows });
    return data;
  },
};

/* ============================================================================
 * INVENTORY, CUSTODY, INVESTIGATIONS, VALUATION & DEDUCTIONS
 * ============================================================================ */

export const inventoryApi = {
  async listAssets(params?: { offset?: number; available?: boolean }): Promise<InventoryAsset[]> {
    const { data } = await api.get('/inventory/assets', {
      params: {
        ...(params?.offset !== undefined ? { offset: params.offset } : {}),
        ...(params?.available ? { available: 'true' } : {}),
      },
    });
    return unwrapList<InventoryAsset>(data);
  },
  async assetSummary(): Promise<AssetSummary> {
    const { data } = await api.get<AssetSummary>('/inventory/assets/summary');
    return data;
  },
  async createAsset(payload: { code: string; name: string }): Promise<InventoryAsset> {
    const { data } = await api.post<InventoryAsset>('/inventory/assets', payload);
    return data;
  },
  async listEmployees(): Promise<Employee[]> {
    const { data } = await api.get('/inventory/employees');
    return unwrapList<Employee>(data);
  },
  async listCustodies(offset = 0): Promise<AssetCustody[]> {
    const { data } = await api.get('/inventory/custodies', { params: { offset } });
    return unwrapList<AssetCustody>(data);
  },
  async issueCustody(payload: { assetId: string; employeeId: string }): Promise<AssetCustody> {
    const { data } = await api.post<AssetCustody>('/inventory/custodies', payload);
    return data;
  },
  async closeCustody(
    id: string,
    payload: { status: 'RETURNED' | 'LOST' | 'DAMAGED'; fault?: AssetFault; note?: string },
  ): Promise<AssetCustody> {
    const { data } = await api.patch<AssetCustody>(`/inventory/custodies/${id}/close`, payload);
    return data;
  },
  async recoverCustody(id: string, note?: string): Promise<unknown> {
    const { data } = await api.post(`/inventory/custodies/${id}/recovery`, note ? { note } : {});
    return data;
  },
  async repairCustody(id: string, note: string): Promise<unknown> {
    const { data } = await api.post(`/inventory/custodies/${id}/repair`, { note });
    return data;
  },
  async listInvestigations(offset = 0): Promise<AssetInvestigation[]> {
    const { data } = await api.get('/inventory/investigations', { params: { offset } });
    return unwrapList<AssetInvestigation>(data);
  },
  async decideInvestigation(
    id: string,
    payload: { status: 'CONFIRMED' | 'NOT_NEGLIGENT'; note: string },
  ): Promise<AssetInvestigation> {
    const { data } = await api.patch<AssetInvestigation>(`/inventory/investigations/${id}`, payload);
    return data;
  },
  async configureValuation(
    assetId: string,
    payload: { purchaseValue: string; annualRate: string; purchasedOn: string },
  ): Promise<unknown> {
    const { data } = await api.post(`/inventory/assets/${assetId}/valuation`, payload);
    return data;
  },
  async correctValuation(
    assetId: string,
    payload: { purchaseValue: string; annualRate: string; purchasedOn: string; reason: string },
  ): Promise<unknown> {
    const { data } = await api.post(`/inventory/assets/${assetId}/valuation-corrections`, payload);
    return data;
  },
  async listDeductions(offset = 0): Promise<AssetDeduction[]> {
    const { data } = await api.get('/inventory/deductions', { params: { offset } });
    return unwrapList<AssetDeduction>(data);
  },
  async decideDeduction(
    id: string,
    payload: { decision: 'APPROVED' | 'REJECTED'; note?: string },
  ): Promise<AssetDeduction> {
    const { data } = await api.patch<AssetDeduction>(`/inventory/deductions/${id}/decision`, payload);
    return data;
  },
  async listReversals(offset = 0): Promise<AssetReversal[]> {
    const { data } = await api.get('/inventory/reversals', { params: { offset } });
    return unwrapList<AssetReversal>(data);
  },
  async decideReversal(
    id: string,
    payload: { decision: 'APPROVED' | 'REJECTED'; note: string },
  ): Promise<AssetReversal> {
    const { data } = await api.patch<AssetReversal>(`/inventory/reversals/${id}/decision`, payload);
    return data;
  },
};

/* ============================================================================
 * TIMESHEETS, PAYROLL, ADJUSTMENTS & SALARY HOLDS
 * ============================================================================ */

export const timesheetsApi = {
  async list(params?: { companyId?: string; month?: string; year?: number }): Promise<Timesheet[]> {
    const { data } = await api.get('/timesheets', { params });
    return unwrapList<Timesheet>(data);
  },
  async create(payload: {
    employeeId: string;
    totalHours: number;
    absents: number;
    month: string;
    year: number;
  }): Promise<Timesheet> {
    const { data } = await api.post<Timesheet>('/timesheets', payload);
    return data;
  },
  async upload(entries: unknown[]): Promise<unknown> {
    const { data } = await api.post('/timesheets/upload', { entries });
    return data;
  },
  async update(
    id: string,
    payload: Partial<{ totalHours: number; absents: number; month: string; year: number }>,
  ): Promise<Timesheet> {
    const { data } = await api.patch<Timesheet>(`/timesheets/${id}`, payload);
    return data;
  },
  async replaceAbsenceDates(id: string, dates: string[]): Promise<unknown> {
    const { data } = await api.put(`/timesheets/${id}/absence-dates`, { dates });
    return data;
  },
  async absenceShifts(id: string): Promise<unknown> {
    const { data } = await api.get(`/timesheets/${id}/absence-shifts`);
    return data;
  },
  async remove(id: string): Promise<void> {
    await api.delete(`/timesheets/${id}`);
  },
};

export interface PayrollMutationPayload {
  companyId: string;
  year: number;
  month: number;
  deductions: Array<{ employeeId: string; advance: string; loan: string }>;
  previewHash?: string;
  reviewDecision?: 'APPROVED' | 'CORRECTION_NEEDED';
  reviewNote?: string;
}

export const payrollApi = {
  async list(companyId: string): Promise<PayrollRun[]> {
    const { data } = await api.get('/payroll', { params: { companyId } });
    return unwrapList<PayrollRun>(data);
  },
  async get(id: string): Promise<PayrollRun> {
    const { data } = await api.get<PayrollRun>(`/payroll/${id}`);
    return data;
  },
  async mine(): Promise<PayrollRun[]> {
    const { data } = await api.get('/payroll/mine');
    return unwrapList<PayrollRun>(data);
  },
  async draft(params: { companyId: string; year: number; month: number }): Promise<PayrollRun | null> {
    const { data } = await api.get<PayrollRun | null>('/payroll/draft', { params });
    return data;
  },
  async saveDraft(payload: PayrollMutationPayload): Promise<PayrollRun> {
    const { data } = await api.put<PayrollRun>('/payroll/draft', payload);
    return data;
  },
  async preview(payload: PayrollMutationPayload): Promise<PayrollRun> {
    const { data } = await api.post<PayrollRun>('/payroll/preview', payload);
    return data;
  },
  async review(payload: PayrollMutationPayload): Promise<PayrollRun> {
    const { data } = await api.post<PayrollRun>('/payroll/review', payload);
    return data;
  },
  async finalize(payload: PayrollMutationPayload): Promise<PayrollRun> {
    const { data } = await api.post<PayrollRun>('/payroll/finalize', payload);
    return data;
  },
  async listAdjustments(): Promise<PayrollAdjustment[]> {
    const { data } = await api.get('/payroll-adjustments');
    return unwrapList<PayrollAdjustment>(data);
  },
  async createAdjustment(payload: {
    requestId: string;
    sourceLineId: string;
    kind: 'EARNING' | 'DEDUCTION';
    amount: string;
    reason: string;
  }): Promise<PayrollAdjustment> {
    const { data } = await api.post<PayrollAdjustment>('/payroll-adjustments', payload);
    return data;
  },
  async holdSalary(lineId: string, reason: string): Promise<unknown> {
    const { data } = await api.post(`/salary-holds/${lineId}`, { reason });
    return data;
  },
  async releaseSalaryHold(holdId: string, reason: string): Promise<unknown> {
    const { data } = await api.patch(`/salary-holds/${holdId}/release`, { reason });
    return data;
  },
};

/* ============================================================================
 * CLIENT INVOICES, VAT REPORT, CREDIT NOTES & CORPORATE TAX
 * ============================================================================ */

export interface InvoiceMutationPayload {
  requestId: string;
  companyId: string;
  invoiceDate: string;
  treatment: InvoiceTreatment;
  supplierVatNumber?: string;
  clientVatNumber?: string;
  lines: Array<{ description: string; quantity: string; unitPrice: string }>;
}

export const financeApi = {
  async listInvoices(): Promise<Invoice[]> {
    const { data } = await api.get('/invoices');
    return unwrapList<Invoice>(data);
  },
  async getInvoice(id: string): Promise<Invoice> {
    const { data } = await api.get<Invoice>(`/invoices/${id}`);
    return data;
  },
  async previewInvoice(payload: InvoiceMutationPayload): Promise<Invoice> {
    const { data } = await api.post<Invoice>('/invoices/preview', payload);
    return data;
  },
  async issueInvoice(payload: InvoiceMutationPayload): Promise<Invoice> {
    const { data } = await api.post<Invoice>('/invoices', payload);
    return data;
  },
  async vatReport(from: string, to: string): Promise<VatReport> {
    const { data } = await api.get<VatReport>('/invoices/vat-report', { params: { from, to } });
    return data;
  },
  async listCreditNotes(): Promise<CreditNote[]> {
    const { data } = await api.get('/credit-notes');
    return unwrapList<CreditNote>(data);
  },
  async issueCreditNote(payload: {
    requestId: string;
    invoiceId: string;
    creditDate: string;
    reason: string;
    lines: Array<{ lineIndex: number; amount: string }>;
  }): Promise<CreditNote> {
    const { data } = await api.post<CreditNote>('/credit-notes', payload);
    return data;
  },
  async listCorporateTax(): Promise<CorporateTaxReport[]> {
    const { data } = await api.get('/corporate-tax');
    return unwrapList<CorporateTaxReport>(data);
  },
  async createCorporateTax(payload: {
    startsOn: string;
    endsOn: string;
    taxableProfit: string;
    taxRate: string;
    note?: string;
  }): Promise<CorporateTaxReport> {
    const { data } = await api.post<CorporateTaxReport>('/corporate-tax', payload);
    return data;
  },
  async reviseCorporateTax(
    id: string,
    payload: { taxableProfit: string; taxRate: string; note: string },
  ): Promise<CorporateTaxReport> {
    const { data } = await api.post<CorporateTaxReport>(`/corporate-tax/${id}/revisions`, payload);
    return data;
  },
};
