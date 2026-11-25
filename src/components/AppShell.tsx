import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Briefcase,
  Building2,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  Clock,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Receipt,
  Settings,
  User,
  Users,
  X,
} from 'lucide-react';
import { notificationsApi } from '../api/services';
import { useAuth } from '../context/AuthContext';
import { cn } from '../lib/utils';
import type { NotificationItem } from '../types/api';
import { ROLE_LABELS } from '../utils/permissions';
import { formatDateTime } from '../utils/format';
import { BrandLogo } from './BrandLogo';
import { Button } from './ui/primitives';

export interface NavItemConfig {
  label: string;
  to: string;
  required?: string | string[];
  mode?: 'any' | 'all';
}

export interface NavGroupConfig {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  items: NavItemConfig[];
}

export const NAV_GROUPS: NavGroupConfig[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    icon: LayoutDashboard,
    items: [{ label: 'Overview', to: '/dashboard', required: 'session.read' }],
  },
  {
    id: 'projects',
    label: 'Project Management',
    icon: FolderKanban,
    items: [
      { label: 'Projects', to: '/projects', required: 'project.read' },
      { label: 'My Tasks', to: '/projects/my-tasks', required: 'project.read' },
      { label: 'Gantt Templates', to: '/projects/templates', required: 'project.manage' },
    ],
  },
  {
    id: 'hr',
    label: 'HR & Workforce',
    icon: Users,
    items: [
      { label: 'Client Companies', to: '/hr/companies', required: 'company.read' },
      { label: 'Employees', to: '/hr/employees', required: 'employee.read' },
      { label: 'Employee Documents', to: '/hr/documents', required: 'document.manage' },
      { label: 'Leave Management', to: '/hr/leave', required: ['leave.review', 'leave.self'] },
      { label: 'Transport', to: '/hr/transport', required: ['transport.manage', 'attendance.self'] },
    ],
  },
  {
    id: 'attendance',
    label: 'Attendance & Shifts',
    icon: Clock,
    items: [
      { label: 'Sites & Attendance Config', to: '/attendance/sites', required: ['site.read', 'attendance.configure'] },
      { label: 'Shifts', to: '/attendance/shifts', required: ['site.read', 'attendance.configure'] },
      { label: 'Shift Assignments', to: '/attendance/shift-assignments', required: ['attendance.assignments.read', 'attendance.configure'] },
      { label: 'Site Assignments', to: '/attendance/site-assignments', required: ['attendance.assignments.read', 'attendance.configure'] },
      { label: 'Attendance Records', to: '/attendance/records', required: 'attendance.read' },
      { label: 'My Attendance', to: '/attendance/my-attendance', required: ['attendance.self', 'attendance.read'] },
    ],
  },
  {
    id: 'inventory',
    label: 'Inventory & Assets',
    icon: Package,
    items: [
      { label: 'Assets & Valuation', to: '/inventory/assets', required: 'inventory.read' },
      { label: 'Assign Asset', to: '/inventory/assign', required: 'inventory.manage' },
      { label: 'Custody & Returns', to: '/inventory/custody', required: 'inventory.read' },
      { label: 'Investigations', to: '/inventory/investigations', required: ['inventory.read', 'asset.investigate'] },
      { label: 'Deductions & Reversals', to: '/inventory/deductions', required: 'asset.deduction.read' },
    ],
  },
  {
    id: 'finance',
    label: 'Finance & Payroll',
    icon: Receipt,
    items: [
      { label: 'Timesheets', to: '/finance/timesheets', required: 'timesheet.read' },
      { label: 'Payroll', to: '/finance/payroll', required: 'payroll.read' },
      { label: 'My Payslips', to: '/finance/my-payslips', required: 'payroll.self' },
      { label: 'Payroll Adjustments', to: '/finance/adjustments', required: 'payroll.read' },
      { label: 'Client Invoices & VAT', to: '/finance/invoices', required: 'invoice.read' },
      { label: 'Credit Notes', to: '/finance/credit-notes', required: 'invoice.read' },
      { label: 'Corporate Tax', to: '/finance/corporate-tax', required: 'invoice.read' },
    ],
  },
  {
    id: 'reports',
    label: 'Reports',
    icon: BarChart3,
    items: [
      {
        label: 'Operations & Finance Reports',
        to: '/reports',
        required: ['project.read', 'attendance.read', 'payroll.read', 'inventory.read', 'invoice.read'],
      },
    ],
  },
  {
    id: 'admin',
    label: 'Administration',
    icon: Settings,
    items: [
      { label: 'Users', to: '/admin/users', required: 'users.manage' },
      { label: 'Roles & Permissions', to: '/admin/roles', required: 'users.manage' },
    ],
  },
];

const ROUTE_META: Array<{ match: RegExp; title: string; crumbs: Array<{ label: string; to?: string }> }> = [
  { match: /^\/dashboard/, title: 'Dashboard', crumbs: [{ label: 'Dashboard' }] },
  { match: /^\/projects\/my-tasks/, title: 'My Tasks', crumbs: [{ label: 'Projects', to: '/projects' }, { label: 'My Tasks' }] },
  { match: /^\/projects\/templates/, title: 'Gantt Templates & Import', crumbs: [{ label: 'Projects', to: '/projects' }, { label: 'Templates' }] },
  { match: /^\/projects\/[^/]+\/gantt/, title: 'Gantt Schedule', crumbs: [{ label: 'Projects', to: '/projects' }, { label: 'Gantt Workspace' }] },
  { match: /^\/projects\/[^/]+$/, title: 'Project Details', crumbs: [{ label: 'Projects', to: '/projects' }, { label: 'Details' }] },
  { match: /^\/projects/, title: 'Projects', crumbs: [{ label: 'Project Management' }, { label: 'Projects' }] },
  { match: /^\/hr\/companies/, title: 'Client Companies', crumbs: [{ label: 'HR & Workforce' }, { label: 'Client Companies' }] },
  { match: /^\/hr\/employees/, title: 'Employees', crumbs: [{ label: 'HR & Workforce' }, { label: 'Employees' }] },
  { match: /^\/hr\/documents/, title: 'Employee Documents', crumbs: [{ label: 'HR & Workforce' }, { label: 'Documents' }] },
  { match: /^\/hr\/leave/, title: 'Leave Management', crumbs: [{ label: 'HR & Workforce' }, { label: 'Leave' }] },
  { match: /^\/hr\/transport/, title: 'Transport', crumbs: [{ label: 'HR & Workforce' }, { label: 'Transport' }] },
  { match: /^\/attendance\/sites/, title: 'Sites & Attendance Configuration', crumbs: [{ label: 'Attendance & Shifts' }, { label: 'Sites & Config' }] },
  { match: /^\/attendance\/shifts/, title: 'Shifts', crumbs: [{ label: 'Attendance & Shifts' }, { label: 'Shifts' }] },
  { match: /^\/attendance\/shift-assignments/, title: 'Shift Assignments', crumbs: [{ label: 'Attendance & Shifts' }, { label: 'Shift Assignments' }] },
  { match: /^\/attendance\/site-assignments/, title: 'Site Assignments', crumbs: [{ label: 'Attendance & Shifts' }, { label: 'Site Assignments' }] },
  { match: /^\/attendance\/records/, title: 'Attendance Records', crumbs: [{ label: 'Attendance & Shifts' }, { label: 'Records' }] },
  { match: /^\/attendance\/my-attendance/, title: 'My Attendance', crumbs: [{ label: 'Attendance & Shifts' }, { label: 'My Attendance' }] },
  { match: /^\/inventory\/assets/, title: 'Assets & Valuation', crumbs: [{ label: 'Inventory & Assets' }, { label: 'Assets' }] },
  { match: /^\/inventory\/assign/, title: 'Assign Asset to Employee', crumbs: [{ label: 'Inventory & Assets', to: '/inventory/assets' }, { label: 'Assign Asset' }] },
  { match: /^\/inventory\/custody/, title: 'Custody & Returns', crumbs: [{ label: 'Inventory & Assets' }, { label: 'Custody & Returns' }] },
  { match: /^\/inventory\/investigations/, title: 'Negligence Investigations', crumbs: [{ label: 'Inventory & Assets' }, { label: 'Investigations' }] },
  { match: /^\/inventory\/deductions/, title: 'Asset Deductions & Reversals', crumbs: [{ label: 'Inventory & Assets' }, { label: 'Deductions & Reversals' }] },
  { match: /^\/finance\/timesheets/, title: 'Timesheets', crumbs: [{ label: 'Finance & Payroll' }, { label: 'Timesheets' }] },
  { match: /^\/finance\/payroll/, title: 'Payroll', crumbs: [{ label: 'Finance & Payroll' }, { label: 'Payroll' }] },
  { match: /^\/finance\/my-payslips/, title: 'My Payslips', crumbs: [{ label: 'Finance & Payroll' }, { label: 'My Payslips' }] },
  { match: /^\/finance\/adjustments/, title: 'Payroll Adjustments', crumbs: [{ label: 'Finance & Payroll' }, { label: 'Adjustments' }] },
  { match: /^\/finance\/invoices/, title: 'Client Invoices & VAT', crumbs: [{ label: 'Finance & Payroll' }, { label: 'Invoices & VAT' }] },
  { match: /^\/finance\/credit-notes/, title: 'Credit Notes', crumbs: [{ label: 'Finance & Payroll' }, { label: 'Credit Notes' }] },
  { match: /^\/finance\/corporate-tax/, title: 'Corporate Tax', crumbs: [{ label: 'Finance & Payroll' }, { label: 'Corporate Tax' }] },
  { match: /^\/reports/, title: 'Reports', crumbs: [{ label: 'Reports' }] },
  { match: /^\/admin\/users/, title: 'User Management', crumbs: [{ label: 'Administration' }, { label: 'Users' }] },
  { match: /^\/admin\/roles/, title: 'Roles & Permissions', crumbs: [{ label: 'Administration' }, { label: 'Roles & Permissions' }] },
  { match: /^\/profile/, title: 'Profile & Account', crumbs: [{ label: 'Account' }, { label: 'Profile' }] },
];

export function AppShell() {
  const { user, can, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  // Sidebar groups are CLOSED by default per specification and toggled by clicking
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const [notifOpen, setNotifOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [notifLoading, setNotifLoading] = useState(false);
  const [notifError, setNotifError] = useState<string | null>(null);

  const notifRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);

  const visibleGroups = useMemo(() => {
    return NAV_GROUPS.map((group) => ({
      ...group,
      items: group.items.filter((item) => !item.required || can(item.required, item.mode)),
    })).filter((group) => group.items.length > 0);
  }, [can]);

  const routeInfo: { title: string; crumbs: Array<{ label: string; to?: string }> } = useMemo(() => {
    return (
      ROUTE_META.find((r) => r.match.test(location.pathname)) ?? {
        title: 'Cloud-Native ERP',
        crumbs: [{ label: 'Workspace' }],
      }
    );
  }, [location.pathname]);

  const fetchNotifications = useCallback(async () => {
    setNotifLoading(true);
    setNotifError(null);
    try {
      const list = await notificationsApi.list();
      setNotifications(list);
    } catch {
      setNotifError('Unable to load notifications.');
    } finally {
      setNotifLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchNotifications();
  }, [fetchNotifications]);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false);
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) setUserMenuOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read && !n.readAt).length,
    [notifications],
  );

  const handleMarkAllRead = async () => {
    try {
      await notificationsApi.readAll();
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true, readAt: new Date().toISOString() })));
    } catch {
      setNotifError('Failed to mark notifications as read.');
    }
  };

  const toggleGroup = (id: string) => {
    if (collapsed) {
      setCollapsed(false);
      setOpenGroups((prev) => ({ ...prev, [id]: true }));
      return;
    }
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleSignOut = () => {
    logout('manual');
    navigate('/login', { replace: true });
  };

  const tenantLabel = user?.companyName || user?.tenantName || `Tenant ${user?.tenantId?.slice(0, 8) ?? ''}`;
  const roleLabel = user ? user.customRoleName || ROLE_LABELS[user.role] : '';
  const userInitials = (user?.name || user?.email || 'U')
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  const renderSidebarContent = (isMobile = false) => {
    const isCompact = !isMobile && collapsed;
    return (
      <div className="flex flex-col h-full bg-[#0C1B33] text-slate-200 select-none">
        <div
          className={cn(
            'h-13 flex items-center border-b border-[#1A3154] px-3 shrink-0',
            isCompact ? 'justify-center' : 'justify-between',
          )}
        >
          <Link to="/dashboard" className="min-w-0">
            <BrandLogo compact={isCompact} darkSurface />
          </Link>
          {isMobile ? (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
              className="h-8 w-8 rounded-md inline-flex items-center justify-center text-slate-300 hover:text-white hover:bg-[#162C4E] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          ) : (
            !isCompact && (
              <button
                type="button"
                onClick={() => setCollapsed(true)}
                aria-label="Collapse sidebar"
                title="Collapse sidebar"
                className="h-7 w-7 rounded-md inline-flex items-center justify-center text-slate-400 hover:text-white hover:bg-[#162C4E] cursor-pointer shrink-0"
              >
                <PanelLeftClose className="h-4 w-4" />
              </button>
            )
          )}
        </div>

        <nav
          aria-label="Primary navigation"
          className="flex-1 overflow-y-auto py-2.5 px-2 space-y-1"
        >
          {visibleGroups.map((group) => {
            const Icon = group.icon;
            const isOpen = Boolean(openGroups[group.id]);
            const hasActiveChild = group.items.some(
              (item) =>
                location.pathname === item.to ||
                (item.to !== '/projects' && location.pathname.startsWith(`${item.to}/`)),
            );

            return (
              <div key={group.id}>
                <button
                  type="button"
                  onClick={() => toggleGroup(group.id)}
                  aria-expanded={isOpen}
                  title={isCompact ? group.label : undefined}
                  className={cn(
                    'w-full flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[12.5px] font-medium transition-colors cursor-pointer',
                    hasActiveChild
                      ? 'bg-[#162D52] text-white'
                      : 'text-slate-300 hover:bg-[#132645] hover:text-white',
                    isCompact && 'justify-center px-0',
                  )}
                >
                  <Icon
                    className={cn(
                      'h-4 w-4 shrink-0',
                      hasActiveChild ? 'text-[#F97316]' : 'text-slate-400',
                    )}
                    aria-hidden="true"
                  />
                  {!isCompact && (
                    <>
                      <span className="flex-1 text-left truncate">{group.label}</span>
                      {isOpen ? (
                        <ChevronDown className="h-3.5 w-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                      )}
                    </>
                  )}
                </button>

                {!isCompact && isOpen && (
                  <div className="mt-0.5 ml-3 pl-3 border-l border-[#1E3A63] space-y-0.5 py-0.5">
                    {group.items.map((item) => (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        end={item.to === '/projects' || item.to === '/dashboard'}
                        className={({ isActive }) =>
                          cn(
                            'block rounded px-2.5 py-1.5 text-[12px] transition-colors truncate',
                            isActive
                              ? 'bg-[#EA580C]/18 text-white font-medium'
                              : 'text-slate-300/90 hover:text-white hover:bg-[#132645]',
                          )
                        }
                      >
                        {item.label}
                      </NavLink>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* Profile & Sign Out footer inside sidebar */}
        <div className="border-t border-[#1A3154] p-2.5 shrink-0">
          {isCompact ? (
            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={() => setCollapsed(false)}
                aria-label="Expand sidebar"
                title="Expand sidebar"
                className="h-8 w-8 rounded-md inline-flex items-center justify-center text-slate-400 hover:text-white hover:bg-[#162C4E] cursor-pointer"
              >
                <PanelLeftOpen className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                aria-label="Sign out"
                title="Sign out"
                className="h-8 w-8 rounded-md inline-flex items-center justify-center text-slate-400 hover:text-red-300 hover:bg-[#162C4E] cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 px-1">
              <Link
                to="/profile"
                className="flex items-center gap-2.5 min-w-0 hover:opacity-90 transition-opacity"
              >
                <div className="h-7 w-7 rounded bg-[#1B355C] border border-[#2B4E80] text-white text-[11px] font-semibold flex items-center justify-center shrink-0">
                  {userInitials}
                </div>
                <div className="min-w-0 leading-tight">
                  <div className="text-[12px] font-medium text-white truncate">
                    {user?.name || user?.email || 'Authenticated User'}
                  </div>
                  <div className="text-[10.5px] text-slate-400 truncate">{roleLabel}</div>
                </div>
              </Link>
              <button
                type="button"
                onClick={handleSignOut}
                aria-label="Sign out"
                title="Sign out"
                className="h-7 w-7 rounded inline-flex items-center justify-center text-slate-400 hover:text-white hover:bg-[#162C4E] cursor-pointer shrink-0"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden lg:block shrink-0 border-r border-[#1A3154] sticky top-0 h-screen transition-all duration-150',
          collapsed ? 'w-16' : 'w-60',
        )}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex bg-slate-950/55"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setMobileOpen(false);
          }}
        >
          <aside className="w-64 h-full shadow-2xl">{renderSidebarContent(true)}</aside>
        </div>
      )}

      {/* Right Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-13 bg-white border-b border-slate-200 px-4 lg:px-5 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden h-8 w-8 rounded-md inline-flex items-center justify-center text-slate-600 hover:bg-slate-100 cursor-pointer shrink-0"
            >
              <Menu className="h-4.5 w-4.5" />
            </button>
            <div className="min-w-0">
              <div className="text-[13.5px] font-semibold text-slate-900 truncate leading-tight">
                {routeInfo.title}
              </div>
              <nav aria-label="Breadcrumb" className="hidden sm:flex items-center gap-1 text-[11px] text-slate-500">
                {routeInfo.crumbs.map((crumb, idx) => (
                  <React.Fragment key={crumb.label}>
                    {idx > 0 && <span aria-hidden="true">/</span>}
                    {crumb.to ? (
                      <Link to={crumb.to} className="hover:text-slate-800 transition-colors">
                        {crumb.label}
                      </Link>
                    ) : (
                      <span className="text-slate-600">{crumb.label}</span>
                    )}
                  </React.Fragment>
                ))}
              </nav>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {/* Current Tenant / Company */}
            <div className="hidden md:flex items-center gap-1.5 text-[12px] text-slate-600 border-r border-slate-200 pr-3 max-w-[220px]">
              <Building2 className="h-3.5 w-3.5 text-slate-400 shrink-0" aria-hidden="true" />
              <span className="truncate font-medium text-slate-700">{tenantLabel}</span>
            </div>

            {/* Notifications */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  if (!notifOpen) void fetchNotifications();
                }}
                aria-label="Notifications"
                aria-expanded={notifOpen}
                className="relative h-8 w-8 rounded-md inline-flex items-center justify-center text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded bg-[#EA580C] text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-1.5 w-80 sm:w-96 rounded-md border border-slate-200 bg-white shadow-xl z-50">
                  <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-slate-200">
                    <span className="text-[12.5px] font-semibold text-slate-900">
                      Notifications ({unreadCount} unread)
                    </span>
                    {unreadCount > 0 && (
                      <Button variant="ghost" size="xs" onClick={handleMarkAllRead}>
                        <CheckCheck className="h-3.5 w-3.5" />
                        Mark all read
                      </Button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                    {notifLoading ? (
                      <div className="p-4 text-[12px] text-slate-500 text-center">
                        Loading notifications...
                      </div>
                    ) : notifError ? (
                      <div className="p-4 text-[12px] text-red-700">{notifError}</div>
                    ) : notifications.length === 0 ? (
                      <div className="p-6 text-[12px] text-slate-500 text-center">
                        No notifications for your account.
                      </div>
                    ) : (
                      notifications.map((item) => {
                        const isUnread = !item.read && !item.readAt;
                        return (
                          <div
                            key={item.id}
                            className={cn(
                              'px-3.5 py-2.5 text-[12px]',
                              isUnread ? 'bg-orange-50/40' : 'bg-white',
                            )}
                          >
                            {item.title && (
                              <div className="font-semibold text-slate-900">{item.title}</div>
                            )}
                            <p className="text-slate-700 mt-0.5 leading-snug">{item.message}</p>
                            <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
                              {formatDateTime(item.createdAt)}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* User Profile Menu */}
            <div ref={userMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setUserMenuOpen((o) => !o)}
                aria-label="Account menu"
                aria-expanded={userMenuOpen}
                className="flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50/70 hover:bg-slate-100 px-2 py-1 text-left transition-colors cursor-pointer"
              >
                <div className="h-6 w-6 rounded bg-[#0C1B33] text-white text-[10.5px] font-semibold flex items-center justify-center shrink-0">
                  {userInitials}
                </div>
                <div className="hidden sm:block leading-tight max-w-[140px]">
                  <div className="text-[11.5px] font-semibold text-slate-900 truncate">
                    {user?.name || user?.email || 'User'}
                  </div>
                  <div className="text-[10px] text-slate-500 truncate">{roleLabel}</div>
                </div>
                <ChevronDown className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              </button>

              {userMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-1.5 w-56 rounded-md border border-slate-200 bg-white py-1 shadow-xl z-50"
                >
                  <div className="px-3 py-2 border-b border-slate-100">
                    <div className="text-[12px] font-semibold text-slate-900 truncate">
                      {user?.email || user?.id}
                    </div>
                    <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                      <Briefcase className="h-3 w-3" />
                      <span className="truncate">{roleLabel}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setUserMenuOpen(false);
                      navigate('/profile');
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-[12.5px] text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <User className="h-3.5 w-3.5" />
                    Profile & Password
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setUserMenuOpen(false);
                      handleSignOut();
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-[12.5px] text-red-700 hover:bg-red-50 cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Workspace Content */}
        <main className="flex-1 p-4 lg:p-5 max-w-[1600px] w-full mx-auto min-w-0">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
