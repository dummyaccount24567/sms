import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { KeyRound, LogOut, ShieldCheck } from 'lucide-react';
import { extractApiError } from '../../api/client';
import { authApi } from '../../api/services';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
  PageHeader,
  StatusBadge,
} from '../../components/ui/primitives';
import { useAuth } from '../../context/AuthContext';
import { PERMISSION_GROUPS, ROLE_LABELS } from '../../utils/permissions';

export function ProfilePage() {
  const { user, effectivePermissions, logout } = useAuth();
  const navigate = useNavigate();

  const [emailInput, setEmailInput] = useState(user?.email ?? '');
  const [sendingReset, setSendingReset] = useState(false);

  const handleRequestResetLink = async () => {
    const targetEmail = emailInput.trim();
    if (!targetEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
      toast.error('Enter your account email address to request a password reset link.');
      return;
    }
    setSendingReset(true);
    try {
      const res = await authApi.forgotPassword(targetEmail);
      toast.success(res.message || 'Password reset link requested.');
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to request password reset link.').message);
    } finally {
      setSendingReset(false);
    }
  };

  if (!user) return null;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Profile & Account Security"
        description="Review your authenticated tenant identity, effective role permissions, and password recovery options."
        actions={
          <Button
            variant="outline"
            onClick={() => {
              logout('manual');
              navigate('/login', { replace: true });
            }}
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </Button>
        }
      />

      <div className="grid lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Authenticated Session</CardTitle>
              <CardDescription>Returned by GET /session for your active tenant</CardDescription>
            </div>
            <StatusBadge status="ACTIVE" label="Authenticated" />
          </CardHeader>
          <CardContent className="space-y-3 text-[12.5px]">
            <div className="grid grid-cols-3 gap-2 py-1.5 border-b border-slate-100">
              <span className="text-slate-500">User ID</span>
              <span className="col-span-2 font-mono text-[12px] text-slate-900 break-all">{user.id}</span>
            </div>
            <div className="grid grid-cols-3 gap-2 py-1.5 border-b border-slate-100">
              <span className="text-slate-500">Tenant ID</span>
              <span className="col-span-2 font-mono text-[12px] text-slate-900 break-all">
                {user.tenantId}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 py-1.5 border-b border-slate-100">
              <span className="text-slate-500">Email</span>
              <span className="col-span-2 text-slate-900">{user.email || '—'}</span>
            </div>
            <div className="grid grid-cols-3 gap-2 py-1.5 border-b border-slate-100">
              <span className="text-slate-500">Base Role</span>
              <span className="col-span-2 font-medium text-slate-900">{ROLE_LABELS[user.role]}</span>
            </div>
            <div className="grid grid-cols-3 gap-2 py-1.5">
              <span className="text-slate-500">Custom Role</span>
              <span className="col-span-2 text-slate-900">{user.customRoleName || 'None (Base role defaults)'}</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Password Management</CardTitle>
              <CardDescription>
                Request an emailed reset token to update your password via /auth/reset-password
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-3.5">
            <div>
              <Label htmlFor="profile-reset-email">Account email</Label>
              <Input
                id="profile-reset-email"
                type="email"
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="name@company.ae"
              />
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <Button variant="primary" loading={sendingReset} onClick={handleRequestResetLink}>
                <KeyRound className="h-3.5 w-3.5" />
                Email Password Reset Link
              </Button>
              <Button variant="outline" onClick={() => navigate('/reset-password')}>
                Enter Reset Token
              </Button>
            </div>
            <p className="text-[11.5px] text-slate-500">
              Updating your password automatically invalidates older access tokens across devices.
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#0C1B33]" />
            <div>
              <CardTitle>Effective Permissions ({effectivePermissions.size})</CardTitle>
              <CardDescription>
                Navigation and page actions adapt to these permissions; authorization is enforced by the backend.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
            {PERMISSION_GROUPS.map((group) => {
              const granted = group.permissions.filter((p) => effectivePermissions.has(p.key));
              if (granted.length === 0) return null;
              return (
                <div key={group.module} className="border border-slate-200 rounded-md p-3">
                  <div className="text-[12px] font-semibold text-slate-900 mb-2">{group.module}</div>
                  <ul className="space-y-1 text-[11.5px] text-slate-600">
                    {granted.map((p) => (
                      <li key={p.key} className="flex items-center justify-between gap-2">
                        <span>{p.label}</span>
                        <span className="font-mono text-[10.5px] text-slate-400">{p.key}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
