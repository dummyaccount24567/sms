import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, Mail } from 'lucide-react';
import { extractApiError } from '../../api/client';
import { authApi } from '../../api/services';
import { BrandLogo } from '../../components/BrandLogo';
import { Button, FieldError, Input, Label } from '../../components/ui/primitives';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldError(null);
    setApiError(null);
    setSuccessMessage(null);

    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setFieldError('Enter a valid email address.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await authApi.forgotPassword(email.trim());
      setSuccessMessage(
        res.message || 'If the account exists, a password reset link will be sent to your email.',
      );
    } catch (err) {
      setApiError(extractApiError(err, 'Unable to submit password reset request.').message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
      <div className="w-full max-w-md bg-white rounded-lg border border-slate-200 p-7 shadow-xs">
        <BrandLogo darkSurface={false} className="mb-6" />
        <h1 className="text-[18px] font-bold text-slate-900">Forgot password</h1>
        <p className="text-[12.5px] text-slate-500 mt-1">
          Enter your work email address to request a password reset link from your organization&apos;s
          backend.
        </p>

        {successMessage && (
          <div
            role="status"
            className="mt-4 rounded-md border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-[12px] text-emerald-900 flex items-start gap-2"
          >
            <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
            <span>{successMessage}</span>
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
            <Label htmlFor="forgot-email" required>
              Email address
            </Label>
            <div className="relative">
              <Mail className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2.5" aria-hidden="true" />
              <Input
                id="forgot-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.ae"
                className="pl-8"
              />
            </div>
            <FieldError message={fieldError} />
          </div>

          <Button type="submit" variant="primary" size="md" loading={submitting} className="w-full">
            Send reset link
          </Button>
        </form>

        <div className="mt-5 pt-4 border-t border-slate-100">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-[12px] font-medium text-slate-700 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to sign in
          </Link>
        </div>
      </div>
    </div>
  );
}
