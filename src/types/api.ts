export type UserRole =
  | 'ADMIN'
  | 'HR'
  | 'FINANCE_MANAGER'
  | 'PROJECT_MANAGER'
  | 'INVENTORY_MANAGER'
  | 'EMPLOYEE';

export type AttendanceMode = 'GEOFENCE' | 'MANUAL';
export type PayType = 'hourly' | 'basic';
export type EmployeeStatus = 'active' | 'inactive';
export type TaskType = 'ATOMIC' | 'SUMMARY';
export type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'COMPLETED';
export type InvoiceTreatment = 'TAXABLE' | 'EXEMPT';
export type AssetFault = 'NEGLIGENCE' | 'ACCIDENTAL' | 'WEAR_AND_TEAR' | 'UNKNOWN' | string;

export interface SessionUser {
  id: string;
  tenantId: string;
  role: UserRole;
  email?: string;
  name?: string;
  tenantName?: string;
  companyName?: string;
  customRoleId?: string | null;
  customRoleName?: string | null;
  permissions?: string[];
  employeeId?: string | null;
}

export interface LoginResponse {
  accessToken: string;
  token?: string;
  user?: SessionUser;
}

export interface NotificationItem {
  id: string;
  title?: string;
  message: string;
  type?: string;
  read?: boolean;
  readAt?: string | null;
  createdAt: string;
}

export interface TenantUser {
  id: string;
  email: string;
  name?: string;
  role: UserRole;
  active: boolean;
  customRoleId?: string | null;
  customRole?: { id: string; name: string; baseRole: UserRole; permissions: string[] } | null;
  employeeId?: string | null;
  employee?: { id: string; name: string; code: string } | null;
  createdAt?: string;
}

export interface CustomRole {
  id: string;
  name: string;
  baseRole: UserRole;
  permissions: string[];
  createdAt?: string;
}

export interface PermissionCatalogResponse {
  permissions?: string[];
  byRole?: Record<UserRole, string[]>;
  roles?: Record<UserRole, string[]>;
  [key: string]: unknown;
}

export interface Company {
  id: string;
  name: string;
  code: string;
  address: string;
  contactPerson: string;
  createdAt?: string;
}

export interface Employee {
  id: string;
  companyId: string;
  company?: { id: string; name: string; code?: string };
  name: string;
  code: string;
  email?: string | null;
  payType: PayType;
  status: EmployeeStatus;
  rate?: number | null;
  basicSalary?: number | null;
  advance: number;
  loan: number;
  lastMonthRemaining: number;
  createdAt?: string;
}

export interface EmployeeDocument {
  id: string;
  employeeId: string;
  employee?: { id: string; name: string; code?: string };
  documentType: string;
  issuedOn?: string | null;
  expiresOn: string;
  fileName?: string;
  createdAt?: string;
}

export interface Site {
  id: string;
  companyId: string;
  company?: { id: string; name: string; code?: string };
  name: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
  attendanceMode: AttendanceMode;
  createdAt?: string;
}

export interface SiteManagerAssignment {
  id: string;
  siteId: string;
  userId: string;
  site?: Site;
  user?: { id: string; email: string; role: UserRole };
  createdAt?: string;
}

export interface Shift {
  id: string;
  siteId: string;
  site?: Site;
  name: string;
  startTime: string;
  endTime: string;
  breakMinutes: number;
  timeZone: string;
  createdAt?: string;
}

export interface ShiftAssignment {
  id: string;
  employeeId: string;
  shiftId: string;
  employee?: Employee;
  shift?: Shift;
  startsOn: string;
  endsOn?: string | null;
}

export interface SiteAssignment {
  id: string;
  employeeId: string;
  siteId: string;
  employee?: Employee;
  site?: Site;
  startsOn?: string;
  assignedAt?: string;
  endedAt?: string | null;
  active?: boolean;
}

export interface AttendanceRecord {
  id: string;
  employeeId?: string;
  employee?: { id: string; name: string; code?: string };
  employeeName?: string;
  employeeCode?: string;
  siteId?: string;
  site?: { id: string; name: string };
  siteName?: string;
  date?: string;
  checkedInAt?: string;
  checkedOutAt?: string | null;
  mode?: AttendanceMode;
  status?: string;
  hoursWorked?: number;
}

export interface CurrentAttendanceResponse {
  activeSession?: {
    id: string;
    siteId: string;
    siteName?: string;
    checkedInAt: string;
    mode: AttendanceMode;
  } | null;
  checkedIn?: boolean;
  site?: Site | null;
  assignedSites?: Site[];
  sites?: Site[];
  recentRecords?: AttendanceRecord[];
  [key: string]: unknown;
}

export interface LeaveRequest {
  id: string;
  employeeId?: string;
  employee?: { id: string; name: string; code?: string };
  leaveType?: 'MEDICAL' | 'ANNUAL';
  startsOn: string;
  endsOn: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | string;
  proofId?: string | null;
  decisionNote?: string | null;
  note?: string | null;
  createdAt?: string;
}

export interface TransportSchedule {
  id: string;
  employeeId: string;
  employee?: { id: string; name: string; code?: string };
  siteId: string;
  site?: { id: string; name: string };
  pickupLocation: string;
  pickupTime: string;
  vehicle: string;
  driverContact: string;
  timeZone: string;
  startsOn: string;
  endsOn?: string | null;
}

// Projects & Gantt
export interface Project {
  id: string;
  name: string;
  code?: string;
  companyId: string;
  company?: Company;
  siteId: string;
  site?: Site;
  archived?: boolean;
  status?: string;
  startsOn?: string;
  endsOn?: string;
  progress?: number;
  manager?: { id: string; email: string; name?: string } | null;
  members?: ProjectMember[];
  createdAt?: string;
}

export interface ProjectMember {
  id?: string;
  userId: string;
  email: string;
  name?: string;
  role: UserRole;
  enrolled?: boolean;
}

export interface ProjectMilestone {
  id: string;
  projectId: string;
  name: string;
  startsOn: string;
  endsOn: string;
  phases?: ProjectPhase[];
}

export interface ProjectPhase {
  id: string;
  projectId: string;
  milestoneId: string;
  name: string;
  startsOn: string;
  endsOn: string;
  tasks?: ProjectTask[];
}

export interface TaskAssignee {
  userId: string;
  email?: string;
  name?: string;
  role?: UserRole;
  user?: { id: string; email: string; role?: UserRole };
}

export interface TaskDependency {
  id?: string;
  predecessorId: string;
  successorId: string;
}

export interface TaskAttachment {
  id: string;
  fileName?: string;
  contentType?: string;
  kind?: string;
  createdAt?: string;
}

export interface TaskComment {
  id: string;
  body: string;
  authorId?: string;
  author?: { id: string; email: string; role?: UserRole };
  createdAt: string;
}

export interface TaskHistoryEntry {
  id: string;
  action: string;
  field?: string;
  details?: string;
  summary?: string;
  actor?: { id: string; email: string };
  createdAt: string;
  metadata?: Record<string, unknown>;
}

export interface ProjectTask {
  id: string;
  projectId: string;
  phaseId: string;
  parentId?: string | null;
  taskType: TaskType;
  title: string;
  description?: string | null;
  status: TaskStatus;
  priority?: string;
  progress?: number;
  startsOn: string;
  endsOn: string;
  actualStartsOn?: string | null;
  actualEndsOn?: string | null;
  baselineStartsOn?: string | null;
  baselineEndsOn?: string | null;
  isCritical?: boolean;
  critical?: boolean;
  delayed?: boolean;
  tags?: string[];
  owner?: { id: string; email: string } | null;
  assignees?: TaskAssignee[];
  attachments?: TaskAttachment[];
  completionAttachmentId?: string | null;
  subtasks?: ProjectTask[];
  project?: { id: string; name: string };
}

export interface ProjectHierarchyResponse {
  project?: Project;
  milestones: ProjectMilestone[];
  phases?: ProjectPhase[];
  tasks?: ProjectTask[];
  dependencies?: TaskDependency[];
  criticalTaskIds?: string[];
  baselineSavedAt?: string | null;
  baseline?: Record<string, { startsOn: string; endsOn: string }>;
  summary?: {
    totalTasks?: number;
    completedTasks?: number;
    delayedTasks?: number;
    milestoneCount?: number;
    criticalCount?: number;
    health?: string;
    progress?: number;
  };
}

export interface ImportPreviewRow {
  rowNumber?: number;
  row?: number;
  type?: string;
  level?: string;
  name?: string;
  title?: string;
  startsOn?: string;
  endsOn?: string;
  parent?: string;
  dependencies?: string | string[];
  errors?: string[];
  error?: string;
  valid?: boolean;
  [key: string]: unknown;
}

export interface ImportPreviewResponse {
  rows: ImportPreviewRow[];
  errors?: Array<{ row?: number; field?: string; message: string }>;
  valid?: boolean;
}

export interface ProjectTemplate {
  id: string;
  name: string;
  rows?: ImportPreviewRow[];
  rowCount?: number;
  createdAt?: string;
}

// Inventory & Assets
export interface InventoryAsset {
  id: string;
  code: string;
  name: string;
  status?: 'AVAILABLE' | 'ASSIGNED' | 'LOST' | 'DAMAGED' | 'UNDER_REPAIR' | string;
  available?: boolean;
  assignedEmployee?: { id: string; name: string; code?: string } | null;
  currentCustody?: {
    id: string;
    employeeId: string;
    employee?: { id: string; name: string; code?: string };
    issuedAt?: string;
  } | null;
  purchaseValue?: string | number | null;
  annualRate?: string | number | null;
  purchasedOn?: string | null;
  valuation?: {
    purchaseValue: string;
    annualRate: string;
    purchasedOn: string;
  } | null;
  createdAt?: string;
}

export interface AssetSummary {
  total?: number;
  available?: number;
  assigned?: number;
  lost?: number;
  damaged?: number;
  underRepair?: number;
  [key: string]: number | undefined;
}

export interface AssetCustody {
  id: string;
  assetId: string;
  asset?: InventoryAsset;
  employeeId: string;
  employee?: { id: string; name: string; code?: string };
  status: 'ACTIVE' | 'RETURNED' | 'LOST' | 'DAMAGED' | 'RECOVERED' | 'REPAIRED' | string;
  fault?: AssetFault | null;
  note?: string | null;
  issuedAt?: string;
  closedAt?: string | null;
  incidentValue?: string | number | null;
}

export interface AssetInvestigation {
  id: string;
  custodyId?: string;
  custody?: AssetCustody;
  asset?: InventoryAsset;
  employee?: { id: string; name: string; code?: string };
  status: 'PENDING' | 'CONFIRMED' | 'NOT_NEGLIGENT' | string;
  incidentType?: string;
  incidentValue?: string | number | null;
  note?: string | null;
  decidedAt?: string | null;
  createdAt?: string;
}

export interface AssetDeduction {
  id: string;
  custodyId?: string;
  asset?: InventoryAsset;
  employee?: { id: string; name: string; code?: string };
  amount: string | number;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | string;
  note?: string | null;
  createdAt?: string;
}

export interface AssetReversal {
  id: string;
  deductionId?: string;
  custody?: AssetCustody;
  employee?: { id: string; name: string; code?: string };
  amount: string | number;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | string;
  reason?: string;
  note?: string | null;
  createdAt?: string;
}

// Timesheets & Payroll
export interface Timesheet {
  id: string;
  employeeId: string;
  employee?: Employee;
  totalHours: number;
  absents: number;
  month: string;
  year: number;
  absenceDates?: string[];
  createdAt?: string;
}

export interface PayrollLine {
  id?: string;
  employeeId: string;
  employeeName?: string;
  employeeCode?: string;
  employee?: Employee;
  payType?: PayType;
  basicSalary?: string | number;
  rate?: string | number;
  totalHours?: number;
  absents?: number;
  grossSalary?: string | number;
  monthlyAbsenceDeduction?: string | number;
  hourlyAbsenceDeduction?: string | number;
  absenceDeduction?: string | number;
  previousUnpaid?: string | number;
  lastMonthRemaining?: string | number;
  advanceDeduction?: string | number;
  advance?: string | number;
  loanDeduction?: string | number;
  loan?: string | number;
  outstandingAdvance?: string | number;
  outstandingLoan?: string | number;
  assetDeduction?: string | number;
  adjustmentNet?: string | number;
  netSalary?: string | number;
  carryForward?: string | number;
  payable?: string | number;
  holdId?: string | null;
  holdStatus?: 'HELD' | 'RELEASED' | null;
  holdReason?: string | null;
  salaryHold?: { id: string; status: string; reason: string } | null;
}

export interface PayrollRun {
  id: string;
  companyId: string;
  company?: Company;
  year: number;
  month: number;
  status: 'DRAFT' | 'REVIEWED' | 'CORRECTION_NEEDED' | 'FINALIZED' | string;
  reviewDecision?: 'APPROVED' | 'CORRECTION_NEEDED' | null;
  reviewNote?: string | null;
  previewHash?: string;
  totalGross?: string | number;
  totalNet?: string | number;
  totalPayable?: string | number;
  lines?: PayrollLine[];
  finalizedAt?: string | null;
  createdAt?: string;
}

export interface PayrollAdjustment {
  id: string;
  requestId?: string;
  sourceLineId: string;
  employee?: { id: string; name: string; code?: string };
  kind: 'EARNING' | 'DEDUCTION';
  amount: string | number;
  reason: string;
  status?: string;
  appliedInRunId?: string | null;
  createdAt?: string;
}

// Invoices, VAT, Credit Notes, Corporate Tax
export interface InvoiceLine {
  description: string;
  quantity: string;
  unitPrice: string;
  lineTotal?: string;
  vatAmount?: string;
}

export interface Invoice {
  id: string;
  invoiceNumber?: string;
  requestId?: string;
  companyId: string;
  company?: Company;
  invoiceDate: string;
  treatment: InvoiceTreatment;
  supplierVatNumber?: string | null;
  clientVatNumber?: string | null;
  status?: string;
  subtotal?: string | number;
  vatAmount?: string | number;
  totalAmount?: string | number;
  total?: string | number;
  lines: InvoiceLine[];
  creditNotes?: CreditNote[];
  createdAt?: string;
}

export interface VatReport {
  from: string;
  to: string;
  taxableSales?: string | number;
  exemptSales?: string | number;
  outputVat?: string | number;
  creditNoteAdjustments?: string | number;
  netVatPayable?: string | number;
  invoices?: Invoice[];
  [key: string]: unknown;
}

export interface CreditNote {
  id: string;
  creditNoteNumber?: string;
  requestId?: string;
  invoiceId: string;
  invoiceNumber?: string;
  invoice?: Invoice;
  creditDate: string;
  reason: string;
  status?: string;
  subtotal?: string | number;
  vatAmount?: string | number;
  totalAmount?: string | number;
  lines?: Array<{ lineIndex: number; amount: string }>;
  createdAt?: string;
}

export interface CorporateTaxRevision {
  id: string;
  taxableProfit: string;
  taxRate: string;
  taxAmount: string;
  note: string;
  createdAt?: string;
}

export interface CorporateTaxReport {
  id: string;
  startsOn: string;
  endsOn: string;
  taxableProfit: string | number;
  taxRate: string | number;
  taxAmount: string | number;
  note?: string | null;
  revisions?: CorporateTaxRevision[];
  createdAt?: string;
}
