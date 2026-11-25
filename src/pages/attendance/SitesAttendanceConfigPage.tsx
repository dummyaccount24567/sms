import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { MapPin, Pencil, Plus, Trash2, UserPlus } from 'lucide-react';
import { extractApiError } from '../../api/client';
import { companiesApi, sitesApi } from '../../api/services';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  Dialog,
  EmptyState,
  ErrorState,
  FieldError,
  Input,
  Label,
  PageHeader,
  Select,
  StatusBadge,
  TableSkeleton,
} from '../../components/ui/primitives';
import { useAuth } from '../../context/AuthContext';
import type { AttendanceMode, Company, Site, SiteManagerAssignment, TenantUser } from '../../types/api';

export function SitesAttendanceConfigPage() {
  const { can } = useAuth();
  const canConfigure = can('attendance.configure');
  const canAssignManagers = can('project.assign');

  const [sites, setSites] = useState<Site[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [siteManagers, setSiteManagers] = useState<SiteManagerAssignment[]>([]);
  const [pmUsers, setPmUsers] = useState<TenantUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Create / Edit Site dialog
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Site | null>(null);
  const [companyId, setCompanyId] = useState('');
  const [name, setName] = useState('');
  const [attendanceMode, setAttendanceMode] = useState<AttendanceMode>('GEOFENCE');
  const [latitude, setLatitude] = useState('25.2048');
  const [longitude, setLongitude] = useState('55.2708');
  const [radiusMeters, setRadiusMeters] = useState('150');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Site | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Site manager assignment dialog
  const [mgrDialogOpen, setMgrDialogOpen] = useState(false);
  const [mgrSiteId, setMgrSiteId] = useState('');
  const [mgrUserId, setMgrUserId] = useState('');
  const [assigningMgr, setAssigningMgr] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [siteList, compList, smList, pmList] = await Promise.all([
        sitesApi.list(),
        can('company.read') ? companiesApi.list().catch(() => []) : Promise.resolve([]),
        canAssignManagers ? sitesApi.listSiteManagers().catch(() => []) : Promise.resolve([]),
        canAssignManagers ? sitesApi.listProjectManagers().catch(() => []) : Promise.resolve([]),
      ]);
      setSites(siteList);
      setCompanies(compList);
      setSiteManagers(smList);
      setPmUsers(pmList);
    } catch (err) {
      setError(extractApiError(err, 'Unable to load sites and attendance settings.').message);
    } finally {
      setLoading(false);
    }
  }, [can, canAssignManagers]);

  useEffect(() => {
    void load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setCompanyId(companies[0]?.id ?? '');
    setName('');
    setAttendanceMode('GEOFENCE');
    setLatitude('25.2048');
    setLongitude('55.2708');
    setRadiusMeters('150');
    setFormError(null);
    setDialogOpen(true);
  };

  const openEdit = (site: Site) => {
    setEditing(site);
    setCompanyId(site.companyId);
    setName(site.name);
    setAttendanceMode(site.attendanceMode);
    setLatitude(String(site.latitude));
    setLongitude(String(site.longitude));
    setRadiusMeters(String(site.radiusMeters));
    setFormError(null);
    setDialogOpen(true);
  };

  const handleSaveSite = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!name.trim()) {
      setFormError('Site name is required.');
      return;
    }
    if (!editing && !companyId) {
      setFormError('Select a client company.');
      return;
    }

    const lat = Number(latitude);
    const lng = Number(longitude);
    const rad = Math.round(Number(radiusMeters));
    if (Number.isNaN(lat) || lat < -90 || lat > 90) {
      setFormError('Latitude must be between -90 and 90.');
      return;
    }
    if (Number.isNaN(lng) || lng < -180 || lng > 180) {
      setFormError('Longitude must be between -180 and 180.');
      return;
    }
    if (Number.isNaN(rad) || rad < 1 || rad > 100000) {
      setFormError('Geofence radius must be between 1 and 100,000 meters.');
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        await sitesApi.update(editing.id, {
          name: name.trim(),
          attendanceMode,
          latitude: lat,
          longitude: lng,
          radiusMeters: rad,
        });
        toast.success('Site attendance configuration updated.');
      } else {
        await sitesApi.create({
          companyId,
          name: name.trim(),
          attendanceMode,
          latitude: lat,
          longitude: lng,
          radiusMeters: rad,
        });
        toast.success('Site created.');
      }
      setDialogOpen(false);
      await load();
    } catch (err) {
      setFormError(extractApiError(err, 'Failed to save site configuration.').message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await sitesApi.remove(deleteTarget.id);
      toast.success('Site removed.');
      setDeleteTarget(null);
      await load();
    } catch (err) {
      toast.error(extractApiError(err, 'Unable to delete site.').message);
    } finally {
      setDeleting(false);
    }
  };

  const handleAssignManager = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mgrSiteId || !mgrUserId) return;
    setAssigningMgr(true);
    try {
      await sitesApi.assignSiteManager(mgrSiteId, mgrUserId);
      toast.success('Site manager assigned.');
      setMgrDialogOpen(false);
      setMgrSiteId('');
      setMgrUserId('');
      await load();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to assign site manager.').message);
    } finally {
      setAssigningMgr(false);
    }
  };

  const handleRemoveManager = async (id: string) => {
    try {
      await sitesApi.removeSiteManager(id);
      toast.success('Site manager removed.');
      await load();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to remove site manager.').message);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Sites & HR Attendance Configuration"
        description="Configure construction sites and choose Geofence or Manual check-in/check-out mode per site. Background geofencing runs on the mobile app and backend."
        actions={
          <>
            {canAssignManagers && (
              <Button variant="outline" onClick={() => setMgrDialogOpen(true)}>
                <UserPlus className="h-3.5 w-3.5" />
                Assign Site Manager
              </Button>
            )}
            {canConfigure && (
              <Button variant="primary" onClick={openCreate}>
                <Plus className="h-3.5 w-3.5" />
                Add Site
              </Button>
            )}
          </>
        }
      />

      {error && <ErrorState message={error} onRetry={load} />}

      <Card>
        {loading ? (
          <TableSkeleton rows={5} cols={6} />
        ) : sites.length === 0 ? (
          <EmptyState
            title="No sites configured"
            description="Create a project site with Geofence coordinates or Manual attendance mode."
            action={
              canConfigure ? (
                <Button variant="primary" onClick={openCreate}>
                  Add Site
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[12.5px]">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11.5px] font-semibold text-slate-600">
                  <th className="py-2.5 px-3.5">Site Name</th>
                  <th className="py-2.5 px-3.5">Client Company</th>
                  <th className="py-2.5 px-3.5">Attendance Mode</th>
                  <th className="py-2.5 px-3.5">Coordinates & Radius</th>
                  {canConfigure && <th className="py-2.5 px-3.5 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sites.map((site) => (
                  <tr key={site.id} className="hover:bg-slate-50/80">
                    <td className="py-2.5 px-3.5 font-semibold text-slate-900 flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-[#EA580C] shrink-0" />
                      {site.name}
                    </td>
                    <td className="py-2.5 px-3.5 text-slate-700">
                      {site.company?.name || companies.find((c) => c.id === site.companyId)?.name || site.companyId}
                    </td>
                    <td className="py-2.5 px-3.5">
                      <StatusBadge status={site.attendanceMode} />
                    </td>
                    <td className="py-2.5 px-3.5 font-mono text-[11.5px] tabular-nums text-slate-600">
                      {site.attendanceMode === 'GEOFENCE'
                        ? `${site.latitude}, ${site.longitude} · ${site.radiusMeters}m`
                        : 'Manual check-in / check-out enabled'}
                    </td>
                    {canConfigure && (
                      <td className="py-2.5 px-3.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="xs"
                            aria-label={`Edit ${site.name}`}
                            onClick={() => openEdit(site)}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="xs"
                            aria-label={`Delete ${site.name}`}
                            onClick={() => setDeleteTarget(site)}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-red-700" />
                          </Button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {canAssignManagers && (
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Assigned Project / Site Managers</CardTitle>
              <CardDescription>Project Managers scoped to specific construction sites</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {siteManagers.length === 0 ? (
              <EmptyState title="No site manager assignments" description="Assign Project Managers to sites above." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[12.5px]">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-[11.5px] font-semibold text-slate-600">
                      <th className="py-2 px-3.5">Site</th>
                      <th className="py-2 px-3.5">Project Manager</th>
                      <th className="py-2 px-3.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {siteManagers.map((sm) => (
                      <tr key={sm.id}>
                        <td className="py-2 px-3.5 font-medium text-slate-900">
                          {sm.site?.name || sites.find((s) => s.id === sm.siteId)?.name || sm.siteId}
                        </td>
                        <td className="py-2 px-3.5 text-slate-700">
                          {sm.user?.email || pmUsers.find((u) => u.id === sm.userId)?.email || sm.userId}
                        </td>
                        <td className="py-2 px-3.5 text-right">
                          <Button
                            variant="ghost"
                            size="xs"
                            onClick={() => handleRemoveManager(sm.id)}
                          >
                            Remove
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Create / Edit Site Dialog */}
      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={editing ? `Configure Site: ${editing.name}` : 'Create Site & Attendance Mode'}
        description="Select Geofence for GPS radius verification or Manual for explicit employee check-in and check-out."
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="site-form" loading={saving}>
              {editing ? 'Save Configuration' : 'Create Site'}
            </Button>
          </>
        }
      >
        <form id="site-form" onSubmit={handleSaveSite} className="space-y-3.5">
          {formError && <FieldError message={formError} />}
          {!editing && (
            <div>
              <Label htmlFor="site-company" required>
                Client Company
              </Label>
              <Select id="site-company" value={companyId} onChange={(e) => setCompanyId(e.target.value)}>
                <option value="">Select company...</option>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </Select>
            </div>
          )}
          <div>
            <Label htmlFor="site-name" required>
              Site Name
            </Label>
            <Input id="site-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={200} />
          </div>

          <div>
            <Label htmlFor="site-mode" required>
              Attendance Mode (Configured by HR)
            </Label>
            <Select
              id="site-mode"
              value={attendanceMode}
              onChange={(e) => setAttendanceMode(e.target.value as AttendanceMode)}
            >
              <option value="GEOFENCE">Geofence (GPS Latitude, Longitude & Radius)</option>
              <option value="MANUAL">Manual Employee Check-In & Check-Out</option>
            </Select>
          </div>

          {attendanceMode === 'GEOFENCE' ? (
            <div className="rounded-md border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
              <div className="text-[12px] font-semibold text-slate-800">
                Geofence Coordinates & Perimeter
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <Label htmlFor="site-lat" required>
                    Latitude
                  </Label>
                  <Input
                    id="site-lat"
                    type="number"
                    step="any"
                    value={latitude}
                    onChange={(e) => setLatitude(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="site-lng" required>
                    Longitude
                  </Label>
                  <Input
                    id="site-lng"
                    type="number"
                    step="any"
                    value={longitude}
                    onChange={(e) => setLongitude(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="site-rad" required>
                    Radius (m)
                  </Label>
                  <Input
                    id="site-rad"
                    type="number"
                    min="1"
                    max="100000"
                    value={radiusMeters}
                    onChange={(e) => setRadiusMeters(e.target.value)}
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-md border border-slate-200 bg-slate-50/70 p-3 text-[12px] text-slate-600">
              Employees assigned to this site check in and check out manually from web or mobile. Reference
              site coordinates remain stored for records.
            </div>
          )}
        </form>
      </Dialog>

      {/* Assign Site Manager Dialog */}
      <Dialog
        open={mgrDialogOpen}
        onClose={() => setMgrDialogOpen(false)}
        title="Assign Project Manager to Site"
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setMgrDialogOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="mgr-assign-form" loading={assigningMgr}>
              Assign Manager
            </Button>
          </>
        }
      >
        <form id="mgr-assign-form" onSubmit={handleAssignManager} className="space-y-3">
          <div>
            <Label htmlFor="mgr-site" required>
              Site
            </Label>
            <Select id="mgr-site" value={mgrSiteId} onChange={(e) => setMgrSiteId(e.target.value)}>
              <option value="">Select site...</option>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="mgr-user" required>
              Project Manager
            </Label>
            <Select id="mgr-user" value={mgrUserId} onChange={(e) => setMgrUserId(e.target.value)}>
              <option value="">Select user...</option>
              {pmUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.email}
                </option>
              ))}
            </Select>
          </div>
        </form>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Site"
        description={`Delete site "${deleteTarget?.name}"?`}
        confirmLabel="Delete"
        destructive
        loading={deleting}
      />
    </div>
  );
}
