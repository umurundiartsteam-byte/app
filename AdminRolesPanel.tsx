import { useMemo, useState } from 'react';
import { Lock, Pencil, Plus, Save, ShieldCheck, Trash2 } from 'lucide-react';
import { Modal } from '../components/Modal';
import { useApp } from '../context/AppContext';
import { groupPermissionsByModule, PERMISSION_CATALOG, slugifyRoleName } from '../lib/rbac';
import type { RoleDefinition } from '../lib/types';

export function AdminRolesPanel({ onChanged }: { onChanged?: () => void }) {
  const { roles, can, getIdToken, refreshRoles, toast } = useApp();
  const canManage = can('roles.manage');

  const [selectedSlug, setSelectedSlug] = useState<string>('member');
  const [matrixDraft, setMatrixDraft] = useState<Set<string> | null>(null);
  const [savingMatrix, setSavingMatrix] = useState(false);

  // Create / Edit Role Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<RoleDefinition | null>(null);
  const [roleName, setRoleName] = useState('');
  const [roleDesc, setRoleDesc] = useState('');
  const [roleActive, setRoleActive] = useState(true);
  const [savingRole, setSavingRole] = useState(false);

  const grouped = useMemo(() => groupPermissionsByModule(PERMISSION_CATALOG), []);
  const moduleNames = Object.keys(grouped);

  const activeRole = roles.find((r) => r.slug === selectedSlug) || roles[0];
  const currentPerms = matrixDraft ?? new Set(activeRole?.permissions || []);

  const selectRole = (slug: string) => {
    setSelectedSlug(slug);
    setMatrixDraft(null);
  };

  const togglePerm = (permSlug: string) => {
    if (!canManage || activeRole?.slug === 'super_admin') return;
    const next = new Set(currentPerms);
    if (next.has(permSlug)) next.delete(permSlug);
    else next.add(permSlug);
    setMatrixDraft(next);
  };

  const toggleModuleAll = (moduleName: string) => {
    if (!canManage || activeRole?.slug === 'super_admin') return;
    const items = grouped[moduleName] || [];
    const next = new Set(currentPerms);
    const allChecked = items.every((i) => next.has(i.slug));
    for (const item of items) {
      if (allChecked) next.delete(item.slug);
      else next.add(item.slug);
    }
    setMatrixDraft(next);
  };

  const saveMatrix = async () => {
    if (!activeRole || !canManage) return;
    setSavingMatrix(true);
    try {
      const token = await getIdToken();
      if (!token) {
        toast('Session expired. Please sign in again.', 'error');
        return;
      }
      const res = await fetch(
        `/api/v1/admin/roles/${encodeURIComponent(activeRole.slug)}/permissions`,
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ permissions: Array.from(currentPerms) }),
        }
      );
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        toast(data.error || `Failed to save matrix (HTTP ${res.status})`, 'error');
        return;
      }
      setMatrixDraft(null);
      await refreshRoles();
      toast(`Permissions saved for ${activeRole.name}`, 'success');
      onChanged?.();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to save permissions', 'error');
    } finally {
      setSavingMatrix(false);
    }
  };

  const openCreateModal = () => {
    setEditingRole(null);
    setRoleName('');
    setRoleDesc('');
    setRoleActive(true);
    setModalOpen(true);
  };

  const openEditModal = (r: RoleDefinition) => {
    setEditingRole(r);
    setRoleName(r.name);
    setRoleDesc(r.description);
    setRoleActive(r.isActive);
    setModalOpen(true);
  };

  const handleSaveRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || !roleName.trim()) return;
    setSavingRole(true);
    try {
      const token = await getIdToken();
      if (!token) {
        toast('Session expired. Please sign in again.', 'error');
        return;
      }
      if (editingRole) {
        const res = await fetch(
          `/api/v1/admin/roles/${encodeURIComponent(editingRole.slug)}`,
          {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              name: roleName.trim(),
              description: roleDesc.trim(),
              isActive: roleActive,
            }),
          }
        );
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) {
          toast(data.error || `Failed to update role (HTTP ${res.status})`, 'error');
          return;
        }
        toast('Role updated', 'success');
      } else {
        const slug = slugifyRoleName(roleName);
        const res = await fetch('/api/v1/admin/roles', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            name: roleName.trim(),
            slug,
            description: roleDesc.trim(),
            permissions: ['posts.read_public', 'activities.read', 'communications.read_public', 'artists.read', 'gallery.read', 'ai.use_public'],
          }),
        });
        const data = (await res.json().catch(() => ({}))) as { error?: string; slug?: string };
        if (!res.ok) {
          toast(data.error || `Failed to create role (HTTP ${res.status})`, 'error');
          return;
        }
        if (data.slug) selectRole(data.slug);
        toast('Custom role created', 'success');
      }
      setModalOpen(false);
      await refreshRoles();
      onChanged?.();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to save role', 'error');
    } finally {
      setSavingRole(false);
    }
  };

  const handleDeleteRole = async (r: RoleDefinition) => {
    if (!canManage || r.isSystemRole) return;
    try {
      const token = await getIdToken();
      if (!token) return;
      const res = await fetch(`/api/v1/admin/roles/${encodeURIComponent(r.slug)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        toast(data.error || `Delete failed (HTTP ${res.status})`, 'error');
        return;
      }
      if (selectedSlug === r.slug) selectRole('member');
      await refreshRoles();
      toast('Custom role deleted', 'info');
      onChanged?.();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to delete role', 'error');
    }
  };

  const isDirty = matrixDraft !== null;
  const isLockedSuper = activeRole?.slug === 'super_admin';

  return (
    <div className="grid lg:grid-cols-12 gap-5">
      {/* Left: Role list */}
      <div className="lg:col-span-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-base font-semibold">Roles ({roles.length})</h3>
          {canManage && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#168447] hover:bg-[#176B42] text-white"
            >
              <Plus className="w-3.5 h-3.5" />
              New Role
            </button>
          )}
        </div>
        <div className="bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] rounded-xl divide-y divide-neutral-200 dark:divide-[#222427]">
          {roles.map((r) => {
            const active = activeRole?.slug === r.slug;
            return (
              <div
                key={r.slug}
                className={`p-3.5 transition-colors cursor-pointer ${
                  active ? 'bg-neutral-100 dark:bg-[#191B1E]' : 'hover:bg-neutral-50 dark:hover:bg-[#16181A]'
                }`}
                onClick={() => selectRole(r.slug)}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-neutral-900 dark:text-white flex items-center gap-1.5 truncate">
                      {r.name}
                      {r.isSystemRole && <Lock className="w-3 h-3 text-neutral-400 shrink-0" />}
                    </p>
                    <p className="text-[11px] font-mono text-neutral-500 mt-0.5 tabular-nums">
                      {r.slug} · {r.permissions.length} perms{!r.isActive ? ' · inactive' : ''}
                    </p>
                  </div>
                  {canManage && (
                    <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => openEditModal(r)}
                        title="Edit role"
                        className="p-1.5 rounded-md text-neutral-400 hover:text-neutral-900 dark:hover:text-white"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      {!r.isSystemRole && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteRole(r)}
                          title="Delete custom role"
                          className="p-1.5 rounded-md text-neutral-400 hover:text-[#C92335]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 line-clamp-2 mt-1">
                  {r.description}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Right: Permission Matrix */}
      <div className="lg:col-span-8 space-y-4">
        {activeRole && (
          <div className="bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] rounded-xl overflow-hidden">
            <div className="p-5 border-b border-neutral-200 dark:border-[#222427] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-semibold flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-[#168447]" />
                  {activeRole.name} — Permission Matrix
                </h3>
                <p className="text-xs text-neutral-500 mt-0.5 tabular-nums">
                  {isLockedSuper
                    ? 'Super Administrator always retains full system access.'
                    : `${currentPerms.size} of ${PERMISSION_CATALOG.length} permissions enabled.`}
                </p>
              </div>
              {canManage && !isLockedSuper && (
                <div className="flex items-center gap-2 shrink-0">
                  {isDirty && (
                    <button
                      type="button"
                      onClick={() => setMatrixDraft(null)}
                      className="px-3 py-2 rounded-lg text-xs border border-neutral-300 dark:border-neutral-700"
                    >
                      Reset
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!isDirty || savingMatrix}
                    onClick={() => void saveMatrix()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-[#168447] hover:bg-[#176B42] text-white disabled:opacity-40"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {savingMatrix ? 'Saving...' : 'Save Matrix'}
                  </button>
                </div>
              )}
            </div>

            <div className="divide-y divide-neutral-200 dark:divide-[#222427]">
              {moduleNames.map((mod) => {
                const perms = grouped[mod] || [];
                const checkedCount = perms.filter((p) => currentPerms.has(p.slug)).length;
                return (
                  <div key={mod} className="p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold uppercase tracking-wide text-neutral-600 dark:text-neutral-300 tabular-nums">
                        {mod} ({checkedCount}/{perms.length})
                      </p>
                      {canManage && !isLockedSuper && (
                        <button
                          type="button"
                          onClick={() => toggleModuleAll(mod)}
                          className="text-[11px] font-medium text-[#168447] hover:underline"
                        >
                          {checkedCount === perms.length ? 'Clear module' : 'Select all'}
                        </button>
                      )}
                    </div>
                    <div className="grid sm:grid-cols-2 gap-2">
                      {perms.map((perm) => {
                        const checked = isLockedSuper || currentPerms.has(perm.slug);
                        return (
                          <label
                            key={perm.slug}
                            className={`flex items-start gap-2.5 p-2.5 rounded-lg border text-xs transition-colors ${
                              checked
                                ? 'border-[#168447]/50 bg-[#168447]/5'
                                : 'border-neutral-200 dark:border-neutral-800'
                            } ${canManage && !isLockedSuper ? 'cursor-pointer' : 'opacity-80 cursor-default'}`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={!canManage || isLockedSuper}
                              onChange={() => togglePerm(perm.slug)}
                              className="accent-[#168447] mt-0.5 shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="font-medium text-neutral-900 dark:text-white truncate">
                                {perm.name}
                              </p>
                              <p className="text-[11px] text-neutral-500 line-clamp-1">
                                {perm.description}
                              </p>
                              <p className="font-mono text-[10px] text-neutral-400 mt-0.5">
                                {perm.slug} · {perm.action} · {perm.scope}
                              </p>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Create / Edit Role Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingRole ? 'Edit Role' : 'Create Custom Role'}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={(e) => void handleSaveRole(e)} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-neutral-500 mb-1">Role Name</label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={80}
              value={roleName}
              onChange={(e) => setRoleName(e.target.value)}
              placeholder="e.g. Festival Coordinator"
              className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm"
            />
            {!editingRole && roleName.trim() && (
              <p className="text-[11px] font-mono text-neutral-500 mt-1">
                Slug: {slugifyRoleName(roleName)}
              </p>
            )}
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-500 mb-1">Description</label>
            <textarea
              rows={3}
              maxLength={300}
              value={roleDesc}
              onChange={(e) => setRoleDesc(e.target.value)}
              placeholder="Describe what responsibilities this role covers..."
              className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] p-3 text-sm"
            />
          </div>
          {editingRole && (
            <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={roleActive}
                disabled={editingRole.slug === 'super_admin'}
                onChange={(e) => setRoleActive(e.target.checked)}
                className="accent-[#168447] w-4 h-4"
              />
              Role is active (inactive roles grant no permissions)
            </label>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-lg text-sm border border-neutral-300 dark:border-neutral-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingRole}
              className="px-5 py-2 rounded-lg text-sm font-medium bg-[#168447] hover:bg-[#176B42] text-white disabled:opacity-50"
            >
              {savingRole ? 'Saving...' : editingRole ? 'Update Role' : 'Create Role'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
