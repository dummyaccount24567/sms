import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { extractApiError } from '../../api/client';
import { BrandLogo } from '../../components/BrandLogo';
import { Button, FieldError, Input, Label } from '../../components/ui/primitives';
import { useAuth } from '../../context/AuthContext';

export function LoginPage() {
  const { login, sessionExpired, clearExpiredNotice } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from || '/dashboard';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [apiError, setApiError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearExpiredNotice();
    setApiError(null);

    const errors: { email?: string; password?: string } = {};
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errors.email = 'Enter a valid work email address.';
    }
    if (!password) {
      errors.password = 'Enter your password.';
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    try {
      await login(email.trim(), password);
      navigate(from, { replace: true });
    } catch (err) {
      setApiError(extractApiError(err, 'Invalid email or password.').message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-slate-50">
      {/* Left Enterprise Brand Panel */}
      <div className="hidden lg:flex lg:col-span-5 bg-[#0C1B33] text-white flex-col justify-between p-10 border-r border-[#1A3154]">
        <BrandLogo darkSurface />
        <div className="max-w-md space-y-4">
          <h1 className="text-[28px] font-bold tracking-tight leading-tight text-white">
            Cloud-Native ERP and HRMS Platform
          </h1>
          <p className="text-[13.5px] text-slate-300 leading-relaxed">
            Unified multi-tenant workforce operations for construction and manpower enterprises.
            Manage project Gantt schedules, site attendance, asset custody, AED payroll, VAT
            invoicing, and corporate tax in one role-scoped workspace.
          </p>
          <div className="grid grid-cols-2 gap-3 pt-4 border-t border-[#1E355A] text-[12px] text-slate-300">
            <div>
              <div className="font-semibold text-white">Tenant Isolation</div>
              <div className="text-slate-400 mt-0.5">Company-scoped data & RBAC</div>
            </div>
            <div>
              <div className="font-semibold text-white">Audit & Evidence</div>
              <div className="text-slate-400 mt-0.5">Verified approvals & completions</div>
            </div>
          </div>
        </div>
        <div className="text-[11.5px] text-slate-400">
          Authorized tenant accounts only. Contact your Company Admin to request access.
        </div>
      </div>

      {/* Right Sign-In Panel */}
      <div className="lg:col-span-7 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md bg-white rounded-lg border border-slate-200 p-7 shadow-xs">
          <div className="lg:hidden mb-6">
            <BrandLogo darkSurface={false} />
          </div>

          <h2 className="text-[18px] font-bold text-slate-900">Sign in to your workspace</h2>
          <p className="text-[12.5px] text-slate-500 mt-1">
            Use your company email and password to authenticate with the backend.
          </p>

          {sessionExpired && (
            <div
              role="alert"
              className="mt-4 rounded-md border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[12px] text-amber-900 flex items-start gap-2"
            >
              <AlertCircle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
              <span>Your session expired or was revoked. Please sign in again.</span>
            </div>
          )}

          {apiError && (
            <div
              role="alert"
              className="mt-4 rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-[12px] text-red-900 flex items-start gap-2"
            >
              <AlertCircle className="h-4 w-4 text-red-700 shrink-0 mt-0.5" />
              <span>{apiError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
            <div>
              <Label htmlFor="login-email" required>
                Email address
              </Label>
              <div className="relative">
                <Mail className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2.5" aria-hidden="true" />
                <Input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.ae"
                  className="pl-8"
                />
              </div>
              <FieldError message={fieldErrors.email} />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <Label htmlFor="login-password" required className="mb-0">
                  Password
                </Label>
                <Link
                  to="/forgot-password"
                  className="text-[11.5px] font-medium text-[#EA580C] hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Lock className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2.5" aria-hidden="true" />
                <Input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="pl-8 pr-9"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1.5 h-6 w-6 inline-flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              </div>
              <FieldError message={fieldErrors.password} />
            </div>

            <Button type="submit" variant="primary" size="md" loading={submitting} className="w-full">
              Sign in
            </Button>
          </form>

          <div className="mt-5 pt-4 border-t border-slate-100 text-[12px] text-slate-500 flex items-center justify-between gap-2">
            <span>Have an invitation or reset token?</span>
            <Link to="/set-password" className="font-medium text-[#0C1B33] hover:underline">
              Set password
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
