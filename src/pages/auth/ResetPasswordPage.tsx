import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, KeyRound, Lock } from 'lucide-react';
import { extractApiError } from '../../api/client';
import { authApi } from '../../api/services';
import { BrandLogo } from '../../components/BrandLogo';
import { Button, FieldError, Input, Label } from '../../components/ui/primitives';

export function ResetPasswordPage({ mode = 'reset' }: { mode?: 'reset' | 'set' }) {
  const [searchParams] = useSearchParams();
  const initialToken = searchParams.get('token') ?? '';

  const [token, setToken] = useState(initialToken);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState<{ token?: string; password?: string; confirm?: string }>({});
  const [apiError, setApiError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isSetMode = mode === 'set';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setApiError(null);
    setSuccessMessage(null);

    const nextErrors: { token?: string; password?: string; confirm?: string } = {};
    const trimmedToken = token.trim();
    // Matches NestJS ResetDto: @Matches(/^[a-f0-9]{64}$/) and @Length(12, 72)
    if (!/^[a-f0-9]{64}$/.test(trimmedToken)) {
      nextErrors.token = 'Enter a valid 64-character hexadecimal token from your email link.';
    }
    if (password.length < 12 || password.length > 72) {
      nextErrors.password = 'Password must be between 12 and 72 characters.';
    }
    if (confirmPassword !== password) {
      nextErrors.confirm = 'Passwords do not match.';
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    try {
      const res = await authApi.resetPassword(trimmedToken, password);
      setSuccessMessage(res.message || 'Password updated successfully. You may now sign in.');
      setPassword('');
      setConfirmPassword('');
    } catch (err) {
      setApiError(extractApiError(err, 'Unable to update password. The link may have expired.').message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
      <div className="w-full max-w-md bg-white rounded-lg border border-slate-200 p-7 shadow-xs">
        <BrandLogo darkSurface={false} className="mb-6" />
        <h1 className="text-[18px] font-bold text-slate-900">
          {isSetMode ? 'Set account password' : 'Reset your password'}
        </h1>
        <p className="text-[12.5px] text-slate-500 mt-1">
          {isSetMode
            ? 'Complete your newly invited account setup using the token from your invitation email.'
            : 'Choose a new password (12–72 characters) using the token from your reset email.'}
        </p>

        {successMessage && (
          <div
            role="status"
            className="mt-4 rounded-md border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-[12px] text-emerald-900 flex items-start gap-2"
          >
            <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
            <div>
              <p>{successMessage}</p>
              <Link to="/login" className="inline-block mt-1.5 font-semibold text-emerald-900 underline">
                Proceed to sign in
              </Link>
            </div>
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
            <Label htmlFor="reset-token" required>
              {isSetMode ? 'Invitation token' : 'Reset token'}
            </Label>
            <div className="relative">
              <KeyRound className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2.5" aria-hidden="true" />
              <Input
                id="reset-token"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="64-character hex token from email link"
                className="pl-8 font-mono text-[11.5px]"
              />
            </div>
            <FieldError message={errors.token} />
          </div>

          <div>
            <Label htmlFor="reset-password" required>
              New password
            </Label>
            <div className="relative">
              <Lock className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2.5" aria-hidden="true" />
              <Input
                id="reset-password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 12 characters"
                className="pl-8"
              />
            </div>
            <FieldError message={errors.password} />
          </div>

          <div>
            <Label htmlFor="reset-confirm" required>
              Confirm password
            </Label>
            <div className="relative">
              <Lock className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2.5" aria-hidden="true" />
              <Input
                id="reset-confirm"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className="pl-8"
              />
            </div>
            <FieldError message={errors.confirm} />
          </div>

          <Button type="submit" variant="primary" size="md" loading={submitting} className="w-full">
            {isSetMode ? 'Activate account' : 'Update password'}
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
