import { useEffect, useMemo, useState } from 'react';
import { collection, doc, getDoc, getDocs, limit, query } from 'firebase/firestore';
import {
  Ban,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  Search,
  ShieldAlert,
  UserCog,
} from 'lucide-react';
import { MediaImage } from '../components/MediaImage';
import { Modal } from '../components/Modal';
import { useApp } from '../context/AppContext';
import { BRAND_ASSETS } from '../lib/assets';
import { db } from '../lib/firebase';
import {
  getRoleDisplayName,
  PERMISSION_CATALOG,
  resolveEffectivePermissions,
} from '../lib/rbac';
import type { MemberPrivate, MemberPublic, MemberStatus } from '../lib/types';

const PAGE_SIZE = 10;

function formatTs(ts?: { toDate?: () => Date } | string): string {
  if (!ts) return '—';
  if (typeof ts === 'string') return ts;
  if (typeof ts.toDate === 'function') {
    return ts.toDate().toLocaleString([], {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  return '—';
}

function memberRoleSlugs(m: MemberPublic): string[] {
  if (Array.isArray(m.roleSlugs) && m.roleSlugs.length > 0) return m.roleSlugs;
  return [m.role || 'visitor'];
}

export function AdminUsersPanel({ onChanged }: { onChanged?: () => void }) {
  const { roles, can, isSuperAdmin, branding, getIdToken, toast } = useApp();
  const canManageRoles = can('users.manage_roles');
  const canManageStatus = can('users.manage_status');

  const [users, setUsers] = useState<MemberPublic[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);

  // User Details Modal
  const [detailUser, setDetailUser] = useState<MemberPublic | null>(null);
  const [detailContact, setDetailContact] = useState<MemberPrivate | null>(null);
  const [loadingContact, setLoadingContact] = useState(false);

  // Change Role Modal
  const [roleTarget, setRoleTarget] = useState<MemberPublic | null>(null);
  const [draftRoleSlugs, setDraftRoleSlugs] = useState<string[]>([]);
  const [roleReason, setRoleReason] = useState('');
  const [savingRole, setSavingRole] = useState(false);

  // Status Change Modal
  const [statusTarget, setStatusTarget] = useState<{
    member: MemberPublic;
    nextStatus: MemberStatus;
  } | null>(null);
  const [statusReason, setStatusReason] = useState('');
  const [savingStatus, setSavingStatus] = useState(false);

  const loadUsers = async () => {
    setLoading(true);
    try {
      const snap = await getDocs(query(collection(db, 'members'), limit(200)));
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as MemberPublic) }));
      list.sort((a, b) => a.displayName.localeCompare(b.displayName));
      setUsers(list);
    } catch {
      toast('Unable to load user directory', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadUsers();
  }, []);

  useEffect(() => {
    setPage(1);
  }, [search, roleFilter, statusFilter]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      const uRoles = memberRoleSlugs(u);
      const matchesSearch =
        !q ||
        u.displayName.toLowerCase().includes(q) ||
        u.memberCode.toLowerCase().includes(q) ||
        u.department.toLowerCase().includes(q) ||
        u.discipline.toLowerCase().includes(q);
      const matchesRole = roleFilter === 'all' || uRoles.includes(roleFilter);
      const matchesStatus = statusFilter === 'all' || u.status === statusFilter;
      return matchesSearch && matchesRole && matchesStatus;
    });
  }, [users, search, roleFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const openDetails = async (m: MemberPublic) => {
    setDetailUser(m);
    setDetailContact(null);
    setLoadingContact(true);
    try {
      const cSnap = await getDoc(doc(db, 'members', m.uid, 'private', 'contact'));
      if (cSnap.exists()) {
        setDetailContact(cSnap.data() as MemberPrivate);
      }
    } catch {
      setDetailContact(null);
    } finally {
      setLoadingContact(false);
    }
  };

  const openRoleDialog = (m: MemberPublic) => {
    setRoleTarget(m);
    setDraftRoleSlugs(memberRoleSlugs(m));
    setRoleReason('');
  };

  const toggleDraftRole = (slug: string) => {
    setDraftRoleSlugs((prev) =>
      prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug]
    );
  };

  const roleDiff = useMemo(() => {
    if (!roleTarget) return { added: [] as string[], removed: [] as string[], nextPerms: [] as string[] };
    const prevPerms = resolveEffectivePermissions(
      memberRoleSlugs(roleTarget),
      roles,
      roleTarget.status === 'suspended'
    );
    const nextPerms = resolveEffectivePermissions(draftRoleSlugs, roles, false);
    const added: string[] = [];
    const removed: string[] = [];
    for (const p of nextPerms) {
      if (!prevPerms.has(p)) added.push(p);
    }
    for (const p of prevPerms) {
      if (!nextPerms.has(p)) removed.push(p);
    }
    return {
      added: added.sort(),
      removed: removed.sort(),
      nextPerms: Array.from(nextPerms).sort(),
    };
  }, [roleTarget, draftRoleSlugs, roles]);

  const submitRoleChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roleTarget || draftRoleSlugs.length === 0) {
      toast('Select at least one role.', 'info');
      return;
    }
    setSavingRole(true);
    try {
      const token = await getIdToken();
      if (!token) {
        toast('Session expired. Please sign in again.', 'error');
        return;
      }
      const res = await fetch(`/api/v1/admin/users/${encodeURIComponent(roleTarget.uid)}/roles`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          roleSlugs: draftRoleSlugs,
          reason: roleReason.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        toast(data.error || `Role update failed (HTTP ${res.status})`, 'error');
        return;
      }
      toast(`Roles updated for ${roleTarget.displayName}`, 'success');
      setRoleTarget(null);
      await loadUsers();
      onChanged?.();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Network error updating roles', 'error');
    } finally {
      setSavingRole(false);
    }
  };

  const submitStatusChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!statusTarget) return;
    setSavingStatus(true);
    try {
      const token = await getIdToken();
      if (!token) {
        toast('Session expired. Please sign in again.', 'error');
        return;
      }
      const res = await fetch(
        `/api/v1/admin/users/${encodeURIComponent(statusTarget.member.uid)}/status`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            status: statusTarget.nextStatus,
            reason: statusReason.trim(),
          }),
        }
      );
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        toast(data.error || `Status update failed (HTTP ${res.status})`, 'error');
        return;
      }
      toast(
        `${statusTarget.member.displayName} marked ${statusTarget.nextStatus}`,
        'success'
      );
      setStatusTarget(null);
      await loadUsers();
      onChanged?.();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Network error updating status', 'error');
    } finally {
      setSavingStatus(false);
    }
  };

  const permName = (slug: string) =>
    PERMISSION_CATALOG.find((p) => p.slug === slug)?.name || slug;

  const statusTextClass = (status: string) => {
    if (status === 'active') return 'text-[#168447] dark:text-[#44B878]';
    if (status === 'suspended' || status === 'rejected') return 'text-[#C92335]';
    if (status === 'pending') return 'text-amber-600 dark:text-amber-400';
    return 'text-neutral-500';
  };

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search users by name, code, department, or discipline..."
            className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-neutral-200 dark:border-[#262729] bg-white dark:bg-[#121314] text-sm"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="px-3 py-2.5 rounded-lg border border-neutral-200 dark:border-[#262729] bg-white dark:bg-[#121314] text-sm"
        >
          <option value="all">All Roles</option>
          {roles.map((r) => (
            <option key={r.slug} value={r.slug}>{r.name}</option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2.5 rounded-lg border border-neutral-200 dark:border-[#262729] bg-white dark:bg-[#121314] text-sm"
        >
          <option value="all">All Statuses</option>
          <option value="active">Active</option>
          <option value="pending">Pending</option>
          <option value="suspended">Suspended</option>
          <option value="inactive">Inactive</option>
          <option value="rejected">Rejected</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-neutral-500">Loading users...</div>
        ) : paginated.length === 0 ? (
          <div className="p-8 text-center text-sm text-neutral-500">No users match your filters.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-neutral-200 dark:border-[#222427] text-xs font-medium text-neutral-500">
                  <th className="py-3 px-4">User</th>
                  <th className="py-3 px-4">Roles</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Joined</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-[#222427]">
                {paginated.map((m) => {
                  const uRoles = memberRoleSlugs(m);
                  const isSuspended = m.status === 'suspended';
                  return (
                    <tr key={m.uid} className="hover:bg-neutral-50 dark:hover:bg-[#17191C]">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3 min-w-[200px]">
                          <MediaImage
                            src={m.photoUrl || branding.logoUrl || BRAND_ASSETS.logo}
                            alt={m.displayName}
                            className="w-9 h-9 rounded-full object-cover shrink-0 border border-neutral-200 dark:border-neutral-800"
                          />
                          <div className="min-w-0">
                            <p className="font-medium text-neutral-900 dark:text-white truncate">
                              {m.displayName}
                            </p>
                            <p className="text-xs text-neutral-500 font-mono tabular-nums truncate">
                              {m.memberCode} · {m.department}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <p className="text-xs text-neutral-700 dark:text-neutral-300 max-w-[220px] truncate">
                          {uRoles.map((r) => getRoleDisplayName(r, roles)).join(', ')}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <span className={`text-xs font-medium capitalize ${statusTextClass(m.status)}`}>
                          {m.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-neutral-500 tabular-nums whitespace-nowrap">
                        {m.joinedDate || '—'}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => void openDetails(m)}
                            title="View Details"
                            className="p-2 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          {canManageRoles && (
                            <button
                              type="button"
                              onClick={() => openRoleDialog(m)}
                              title="Change Roles"
                              className="p-2 rounded-lg text-[#168447] hover:bg-[#168447]/10"
                            >
                              <UserCog className="w-4 h-4" />
                            </button>
                          )}
                          {canManageStatus && (
                            <button
                              type="button"
                              onClick={() => {
                                setStatusReason('');
                                setStatusTarget({
                                  member: m,
                                  nextStatus: isSuspended ? 'active' : 'suspended',
                                });
                              }}
                              title={isSuspended ? 'Reactivate Account' : 'Suspend Account'}
                              className={`p-2 rounded-lg ${
                                isSuspended
                                  ? 'text-[#168447] hover:bg-[#168447]/10'
                                  : 'text-[#C92335] hover:bg-[#C92335]/10'
                              }`}
                            >
                              {isSuspended ? (
                                <CheckCircle2 className="w-4 h-4" />
                              ) : (
                                <Ban className="w-4 h-4" />
                              )}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        <div className="px-4 py-3 border-t border-neutral-200 dark:border-[#222427] flex items-center justify-between text-xs text-neutral-500">
          <span className="tabular-nums">
            Showing {filtered.length === 0 ? 0 : (page - 1) * PAGE_SIZE + 1}–
            {Math.min(page * PAGE_SIZE, filtered.length)} of {filtered.length}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="p-1.5 rounded-md border border-neutral-200 dark:border-neutral-700 disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2 font-mono tabular-nums">
              {page}/{totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="p-1.5 rounded-md border border-neutral-200 dark:border-neutral-700 disabled:opacity-40"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* User Details Modal */}
      <Modal
        open={Boolean(detailUser)}
        onClose={() => setDetailUser(null)}
        title="User Account Details"
        maxWidthClass="max-w-lg"
      >
        {detailUser && (() => {
          const uRoles = memberRoleSlugs(detailUser);
          const effPerms = Array.from(
            resolveEffectivePermissions(uRoles, roles, detailUser.status === 'suspended')
          ).sort();
          return (
            <div className="space-y-4">
              <div className="flex items-center gap-4">
                <MediaImage
                  src={detailUser.photoUrl || branding.logoUrl || BRAND_ASSETS.logo}
                  alt={detailUser.displayName}
                  className="w-16 h-16 rounded-xl object-cover border border-neutral-200 dark:border-neutral-800 shrink-0"
                />
                <div className="min-w-0">
                  <h3 className="font-display text-lg font-semibold truncate">
                    {detailUser.displayName}
                  </h3>
                  <p className="text-xs text-neutral-500 font-mono tabular-nums">
                    {detailUser.memberCode} · {detailUser.discipline}
                  </p>
                  <p className={`text-xs font-medium capitalize mt-0.5 ${statusTextClass(detailUser.status)}`}>
                    Account Status: {detailUser.status}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs border-y border-neutral-200 dark:border-neutral-800 py-3">
                <div>
                  <p className="text-neutral-500">Email</p>
                  <p className="font-medium break-all mt-0.5">
                    {loadingContact ? 'Loading...' : detailContact?.email || 'Hidden / unavailable'}
                  </p>
                </div>
                <div>
                  <p className="text-neutral-500">Phone</p>
                  <p className="font-medium mt-0.5">
                    {loadingContact ? 'Loading...' : detailContact?.phone || '—'}
                  </p>
                </div>
                <div>
                  <p className="text-neutral-500">Joined Date</p>
                  <p className="font-mono tabular-nums mt-0.5">{detailUser.joinedDate || '—'}</p>
                </div>
                <div>
                  <p className="text-neutral-500">Last Login</p>
                  <p className="font-mono tabular-nums mt-0.5">{formatTs(detailUser.lastLoginAt)}</p>
                </div>
                <div className="col-span-2">
                  <p className="text-neutral-500">Assigned Roles</p>
                  <p className="font-medium mt-0.5">
                    {uRoles.map((r) => getRoleDisplayName(r, roles)).join(', ')}
                  </p>
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-neutral-700 dark:text-neutral-200 mb-2">
                  Effective Permissions ({effPerms.length})
                </p>
                {effPerms.length === 0 ? (
                  <p className="text-xs text-[#C92335]">
                    No active permissions (account suspended or unassigned).
                  </p>
                ) : (
                  <div className="max-h-40 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-neutral-600 dark:text-neutral-300">
                    {effPerms.map((p) => (
                      <div key={p} className="truncate py-0.5">
                        · {permName(p)}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* Change Role Confirmation Modal */}
      <Modal
        open={Boolean(roleTarget)}
        onClose={() => setRoleTarget(null)}
        title="Change User Roles"
        maxWidthClass="max-w-lg"
      >
        {roleTarget && (
          <form onSubmit={(e) => void submitRoleChange(e)} className="space-y-4">
            <div className="text-xs text-neutral-500">
              Updating access roles for{' '}
              <span className="font-semibold text-neutral-900 dark:text-white">
                {roleTarget.displayName}
              </span>{' '}
              ({roleTarget.memberCode}).
            </div>

            <div className="grid sm:grid-cols-2 gap-2 max-h-52 overflow-y-auto pr-1">
              {roles
                .filter((r) => r.isActive)
                .map((role) => {
                  const lockedSuper = role.slug === 'super_admin' && !isSuperAdmin;
                  const checked = draftRoleSlugs.includes(role.slug);
                  return (
                    <label
                      key={role.slug}
                      className={`flex items-start gap-2.5 p-2.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                        checked
                          ? 'border-[#168447] bg-[#168447]/10'
                          : 'border-neutral-200 dark:border-neutral-800'
                      } ${lockedSuper ? 'opacity-50 cursor-not-allowed' : ''}`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={lockedSuper}
                        onChange={() => toggleDraftRole(role.slug)}
                        className="accent-[#168447] mt-0.5"
                      />
                      <div className="min-w-0">
                        <p className="font-medium text-neutral-900 dark:text-white truncate">
                          {role.name}
                        </p>
                        <p className="text-[11px] text-neutral-500 tabular-nums">
                          {role.permissions.length} permissions
                        </p>
                      </div>
                    </label>
                  );
                })}
            </div>

            {/* Live Impact Preview */}
            <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#17191C] p-3 space-y-2 text-xs">
              <p className="font-semibold text-neutral-800 dark:text-neutral-200">
                Access Change Preview ({roleDiff.nextPerms.length} total effective permissions)
              </p>
              {roleDiff.added.length === 0 && roleDiff.removed.length === 0 ? (
                <p className="text-neutral-500">No net permission change from current roles.</p>
              ) : (
                <div className="space-y-1.5 max-h-28 overflow-y-auto">
                  {roleDiff.added.length > 0 && (
                    <p className="text-[#168447] dark:text-[#44B878]">
                      + Added ({roleDiff.added.length}):{' '}
                      {roleDiff.added.slice(0, 8).map(permName).join(', ')}
                      {roleDiff.added.length > 8 ? '...' : ''}
                    </p>
                  )}
                  {roleDiff.removed.length > 0 && (
                    <p className="text-[#C92335]">
                      − Removed ({roleDiff.removed.length}):{' '}
                      {roleDiff.removed.slice(0, 8).map(permName).join(', ')}
                      {roleDiff.removed.length > 8 ? '...' : ''}
                    </p>
                  )}
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-500 mb-1">
                Reason for Change (recorded in Audit Log)
              </label>
              <input
                type="text"
                value={roleReason}
                onChange={(e) => setRoleReason(e.target.value)}
                maxLength={300}
                placeholder="e.g. Elected Treasurer for 2027 committee..."
                className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRoleTarget(null)}
                className="px-4 py-2 rounded-lg text-sm border border-neutral-300 dark:border-neutral-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingRole || draftRoleSlugs.length === 0}
                className="px-5 py-2 rounded-lg text-sm font-medium bg-[#168447] hover:bg-[#176B42] text-white disabled:opacity-50"
              >
                {savingRole ? 'Confirming...' : 'Confirm Role Change'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Activate / Suspend Account Modal */}
      <Modal
        open={Boolean(statusTarget)}
        onClose={() => setStatusTarget(null)}
        title={statusTarget?.nextStatus === 'suspended' ? 'Suspend Account' : 'Reactivate Account'}
        maxWidthClass="max-w-md"
      >
        {statusTarget && (
          <form onSubmit={(e) => void submitStatusChange(e)} className="space-y-4">
            <div className="flex items-start gap-3 text-sm">
              <ShieldAlert
                className={`w-5 h-5 shrink-0 mt-0.5 ${
                  statusTarget.nextStatus === 'suspended' ? 'text-[#C92335]' : 'text-[#168447]'
                }`}
              />
              <p className="text-neutral-600 dark:text-neutral-300">
                {statusTarget.nextStatus === 'suspended' ? (
                  <>
                    Suspending <strong>{statusTarget.member.displayName}</strong> immediately
                    revokes all active permissions until reactivated.
                  </>
                ) : (
                  <>
                    Reactivating <strong>{statusTarget.member.displayName}</strong> restores
                    access granted by their assigned roles.
                  </>
                )}
              </p>
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-500 mb-1">
                Reason (recorded in Access History)
              </label>
              <textarea
                rows={3}
                value={statusReason}
                onChange={(e) => setStatusReason(e.target.value)}
                maxLength={300}
                placeholder="Explain the reason for this account status change..."
                className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] p-3 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setStatusTarget(null)}
                className="px-4 py-2 rounded-lg text-sm border border-neutral-300 dark:border-neutral-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingStatus}
                className={`px-5 py-2 rounded-lg text-sm font-medium text-white disabled:opacity-50 ${
                  statusTarget.nextStatus === 'suspended' ? 'bg-[#C92335]' : 'bg-[#168447]'
                }`}
              >
                {savingStatus
                  ? 'Updating...'
                  : statusTarget.nextStatus === 'suspended'
                  ? 'Suspend Account'
                  : 'Reactivate Account'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
