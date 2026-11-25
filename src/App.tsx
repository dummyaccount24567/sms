import React from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { Toaster } from 'sonner';
import { AppShell } from './components/AppShell';
import { Button, Card, CardContent, Skeleton } from './components/ui/primitives';
import { AuthProvider, useAuth } from './context/AuthContext';

// Auth & Account
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { LoginPage } from './pages/auth/LoginPage';
import { ProfilePage } from './pages/auth/ProfilePage';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage';

// Dashboard
import { DashboardPage } from './pages/dashboard/DashboardPage';

// Projects & Gantt
import { GanttTemplatesPage } from './pages/projects/GanttTemplatesPage';
import { GanttWorkspacePage } from './pages/projects/GanttWorkspacePage';
import { MyTasksPage } from './pages/projects/MyTasksPage';
import { ProjectDetailPage } from './pages/projects/ProjectDetailPage';
import { ProjectsListPage } from './pages/projects/ProjectsListPage';

// HR & Workforce
import { CompaniesPage } from './pages/hr/CompaniesPage';
import { DocumentsPage } from './pages/hr/DocumentsPage';
import { EmployeesPage } from './pages/hr/EmployeesPage';
import { LeavePage } from './pages/hr/LeavePage';
import { TransportPage } from './pages/hr/TransportPage';

// Attendance & Shifts
import { AttendanceRecordsPage } from './pages/attendance/AttendanceRecordsPage';
import { MyAttendancePage } from './pages/attendance/MyAttendancePage';
import { ShiftAssignmentsPage } from './pages/attendance/ShiftAssignmentsPage';
import { ShiftsPage } from './pages/attendance/ShiftsPage';
import { SiteAssignmentsPage } from './pages/attendance/SiteAssignmentsPage';
import { SitesAttendanceConfigPage } from './pages/attendance/SitesAttendanceConfigPage';

// Inventory & Assets
import { AssetDeductionsPage } from './pages/inventory/AssetDeductionsPage';
import { AssetsPage } from './pages/inventory/AssetsPage';
import { AssignAssetPage } from './pages/inventory/AssignAssetPage';
import { CustodyReturnsPage } from './pages/inventory/CustodyReturnsPage';
import { InvestigationsPage } from './pages/inventory/InvestigationsPage';

// Finance & Payroll
import { CorporateTaxPage } from './pages/finance/CorporateTaxPage';
import { CreditNotesPage } from './pages/finance/CreditNotesPage';
import { InvoicesPage } from './pages/finance/InvoicesPage';
import { MyPayslipsPage } from './pages/finance/MyPayslipsPage';
import { PayrollAdjustmentsPage } from './pages/finance/PayrollAdjustmentsPage';
import { PayrollPage } from './pages/finance/PayrollPage';
import { TimesheetsPage } from './pages/finance/TimesheetsPage';

// Reports & Administration
import { ReportsPage } from './pages/reports/ReportsPage';
import { RolesPage } from './pages/admin/RolesPage';
import { UsersPage } from './pages/admin/UsersPage';

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="w-full max-w-md space-y-3">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-4 w-64" />
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <>{children}</>;
}

function RequirePermission({
  required,
  mode = 'any',
  children,
}: {
  required: string | string[];
  mode?: 'any' | 'all';
  children: React.ReactNode;
}) {
  const { can } = useAuth();
  if (!can(required, mode)) {
    return (
      <Card className="max-w-lg mx-auto mt-10">
        <CardContent className="py-10 text-center space-y-3">
          <div className="h-10 w-10 rounded-md bg-red-50 border border-red-200 text-red-700 flex items-center justify-center mx-auto">
            <ShieldAlert className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="text-[15px] font-semibold text-slate-900">Access Restricted</h2>
          <p className="text-[12.5px] text-slate-600 max-w-sm mx-auto">
            Your current role and effective permissions do not include access to this workspace
            module. Contact your Company Administrator if you require additional permissions.
          </p>
          <div className="pt-2">
            <Link to="/dashboard">
              <Button variant="primary" size="sm">
                Return to Dashboard
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    );
  }
  return <>{children}</>;
}

function PublicOnly({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (user) return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Toaster position="top-right" richColors closeButton />
        <Routes>
          {/* Public Authentication Routes */}
          <Route
            path="/login"
            element={
              <PublicOnly>
                <LoginPage />
              </PublicOnly>
            }
          />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage mode="reset" />} />
          <Route path="/set-password" element={<ResetPasswordPage mode="set" />} />

          {/* Authenticated ERP Workspace */}
          <Route
            element={
              <RequireAuth>
                <AppShell />
              </RequireAuth>
            }
          >
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/profile" element={<ProfilePage />} />

            {/* Project Management & Gantt */}
            <Route
              path="/projects"
              element={
                <RequirePermission required="project.read">
                  <ProjectsListPage />
                </RequirePermission>
              }
            />
            <Route
              path="/projects/my-tasks"
              element={
                <RequirePermission required="project.read">
                  <MyTasksPage />
                </RequirePermission>
              }
            />
            <Route
              path="/projects/templates"
              element={
                <RequirePermission required="project.manage">
                  <GanttTemplatesPage />
                </RequirePermission>
              }
            />
            <Route
              path="/projects/:projectId"
              element={
                <RequirePermission required="project.read">
                  <ProjectDetailPage />
                </RequirePermission>
              }
            />
            <Route
              path="/projects/:projectId/gantt"
              element={
                <RequirePermission required="project.read">
                  <GanttWorkspacePage />
                </RequirePermission>
              }
            />

            {/* HR & Workforce */}
            <Route
              path="/hr/companies"
              element={
                <RequirePermission required="company.read">
                  <CompaniesPage />
                </RequirePermission>
              }
            />
            <Route
              path="/hr/employees"
              element={
                <RequirePermission required="employee.read">
                  <EmployeesPage />
                </RequirePermission>
              }
            />
            <Route
              path="/hr/documents"
              element={
                <RequirePermission required="document.manage">
                  <DocumentsPage />
                </RequirePermission>
              }
            />
            <Route
              path="/hr/leave"
              element={
                <RequirePermission required={['leave.review', 'leave.self']}>
                  <LeavePage />
                </RequirePermission>
              }
            />
            <Route
              path="/hr/transport"
              element={
                <RequirePermission required={['transport.manage', 'attendance.self']}>
                  <TransportPage />
                </RequirePermission>
              }
            />

            {/* Attendance & Shifts */}
            <Route
              path="/attendance/sites"
              element={
                <RequirePermission required={['site.read', 'attendance.configure']}>
                  <SitesAttendanceConfigPage />
                </RequirePermission>
              }
            />
            <Route
              path="/attendance/shifts"
              element={
                <RequirePermission required={['site.read', 'attendance.configure']}>
                  <ShiftsPage />
                </RequirePermission>
              }
            />
            <Route
              path="/attendance/shift-assignments"
              element={
                <RequirePermission required={['attendance.assignments.read', 'attendance.configure']}>
                  <ShiftAssignmentsPage />
                </RequirePermission>
              }
            />
            <Route
              path="/attendance/site-assignments"
              element={
                <RequirePermission required={['attendance.assignments.read', 'attendance.configure']}>
                  <SiteAssignmentsPage />
                </RequirePermission>
              }
            />
            <Route
              path="/attendance/records"
              element={
                <RequirePermission required="attendance.read">
                  <AttendanceRecordsPage />
                </RequirePermission>
              }
            />
            <Route
              path="/attendance/my-attendance"
              element={
                <RequirePermission required={['attendance.self', 'attendance.read']}>
                  <MyAttendancePage />
                </RequirePermission>
              }
            />

            {/* Inventory & Assets */}
            <Route
              path="/inventory/assets"
              element={
                <RequirePermission required="inventory.read">
                  <AssetsPage />
                </RequirePermission>
              }
            />
            <Route
              path="/inventory/assign"
              element={
                <RequirePermission required="inventory.manage">
                  <AssignAssetPage />
                </RequirePermission>
              }
            />
            <Route
              path="/inventory/custody"
              element={
                <RequirePermission required="inventory.read">
                  <CustodyReturnsPage />
                </RequirePermission>
              }
            />
            <Route
              path="/inventory/investigations"
              element={
                <RequirePermission required={['inventory.read', 'asset.investigate']}>
                  <InvestigationsPage />
                </RequirePermission>
              }
            />
            <Route
              path="/inventory/deductions"
              element={
                <RequirePermission required="asset.deduction.read">
                  <AssetDeductionsPage />
                </RequirePermission>
              }
            />

            {/* Finance & Payroll */}
            <Route
              path="/finance/timesheets"
              element={
                <RequirePermission required="timesheet.read">
                  <TimesheetsPage />
                </RequirePermission>
              }
            />
            <Route
              path="/finance/payroll"
              element={
                <RequirePermission required="payroll.read">
                  <PayrollPage />
                </RequirePermission>
              }
            />
            <Route
              path="/finance/my-payslips"
              element={
                <RequirePermission required="payroll.self">
                  <MyPayslipsPage />
                </RequirePermission>
              }
            />
            <Route
              path="/finance/adjustments"
              element={
                <RequirePermission required="payroll.read">
                  <PayrollAdjustmentsPage />
                </RequirePermission>
              }
            />
            <Route
              path="/finance/invoices"
              element={
                <RequirePermission required="invoice.read">
                  <InvoicesPage />
                </RequirePermission>
              }
            />
            <Route
              path="/finance/credit-notes"
              element={
                <RequirePermission required="invoice.read">
                  <CreditNotesPage />
                </RequirePermission>
              }
            />
            <Route
              path="/finance/corporate-tax"
              element={
                <RequirePermission required="invoice.read">
                  <CorporateTaxPage />
                </RequirePermission>
              }
            />

            {/* Reports */}
            <Route
              path="/reports"
              element={
                <RequirePermission
                  required={['project.read', 'attendance.read', 'payroll.read', 'inventory.read', 'invoice.read']}
                >
                  <ReportsPage />
                </RequirePermission>
              }
            />

            {/* Administration */}
            <Route
              path="/admin/users"
              element={
                <RequirePermission required="users.manage">
                  <UsersPage />
                </RequirePermission>
              }
            />
            <Route
              path="/admin/roles"
              element={
                <RequirePermission required="users.manage">
                  <RolesPage />
                </RequirePermission>
              }
            />

            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
