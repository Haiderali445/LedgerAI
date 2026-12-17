import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Ban, KeyRound, Pencil } from 'lucide-react';
import { OverviewLayout } from '@/app/layouts/OverviewLayout';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Modal } from '@/components/ui/Modal';
import { StatusPill } from '@/components/feedback/StatusPill';
import { DataTableShell } from '@/components/data-table/DataTableShell';
import { ROUTES } from '@/constants/routes';
import { APP_PERMISSIONS } from '@/constants/permissions';
import { usePrimaryFocus } from '@/core/keyboard/usePrimaryFocus';
import { ApiClientError } from '@/core/api/apiClient';
import { usersApi } from '@/core/api/endpoints/usersApi';
import { useAuth } from '@/core/auth/authStore';
import type { CreateUserDto, UserDto } from '@/types/api.types';
import { UserRole } from '@/types/enums';
import { nextCodeSuggestion } from '@/lib/codeSuggestion';

export const TeamDirectoryPage: React.FC = () => {
  const searchRef = useRef<HTMLInputElement>(null);
  usePrimaryFocus(searchRef);

  const { user: currentUser, hasPermission } = useAuth();
  const [users, setUsers] = useState<UserDto[]>([]);
  const [search, setSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [selectedUser, setSelectedUser] = useState<UserDto | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const toggleRow = (id: string) =>
    setSelectedIds((curr) => {
      const next = new Set(curr);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [isSavingPassword, setIsSavingPassword] = useState(false);
  const [userFormOpen, setUserFormOpen] = useState(false);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [isSavingUser, setIsSavingUser] = useState(false);
  const [userFormError, setUserFormError] = useState<string | null>(null);
  const [userForm, setUserForm] = useState<CreateUserDto>({
    userCode: '',
    fullName: '',
    email: '',
    role: UserRole.Operator,
    password: '',
    isActive: true,
  });

  const loadUsers = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      setUsers(await usersApi.list());
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load the team directory.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const filteredUsers = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return users;
    return users.filter((item) =>
      [item.userCode, item.fullName, item.email, item.role].some((value) => value.toLowerCase().includes(query))
    );
  }, [search, users]);

  const closePasswordDialog = () => {
    setSelectedUser(null);
    setNewPassword('');
    setConfirmPassword('');
    setPasswordError(null);
  };

  const handleSetPassword = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedUser) return;
    setPasswordError(null);

    if (newPassword !== confirmPassword) {
      setPasswordError('New password and confirmation do not match.');
      return;
    }

    setIsSavingPassword(true);
    try {
      await usersApi.setPassword(selectedUser.id, newPassword);
      setNotice(`Password updated for ${selectedUser.fullName}.`);
      closePasswordDialog();
    } catch (err) {
      setPasswordError(err instanceof ApiClientError ? err.message : 'Unable to update this user password.');
    } finally {
      setIsSavingPassword(false);
    }
  };

  const canManageUsers = hasPermission(APP_PERMISSIONS.USERS_MANAGE);

  const beginCreateUser = () => {
    setEditingUserId(null);
    setUserForm({
      userCode: nextCodeSuggestion(users.map((item) => item.userCode), 'USR'),
      fullName: '',
      email: '',
      role: UserRole.Operator,
      password: '',
      isActive: true,
    });
    setUserFormError(null);
    setUserFormOpen(true);
  };

  const beginEditUser = (member: UserDto) => {
    setEditingUserId(member.id);
    setUserForm({
      userCode: member.userCode,
      fullName: member.fullName,
      email: member.email,
      role: member.role,
      password: '',
      isActive: member.isActive,
    });
    setUserFormError(null);
    setUserFormOpen(true);
  };

  const saveUser = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsSavingUser(true);
    setUserFormError(null);
    try {
      if (editingUserId) {
        const { password, ...userUpdate } = userForm;
        await usersApi.update(editingUserId, { ...userUpdate, password: password?.trim() || null });
      } else {
        await usersApi.create(userForm);
      }
      setUserFormOpen(false);
      setNotice(`User ${userForm.userCode} ${editingUserId ? 'updated' : 'created'}.`);
      await loadUsers();
    } catch (saveError) {
      setUserFormError(saveError instanceof ApiClientError ? saveError.message : 'Unable to save this user.');
    } finally {
      setIsSavingUser(false);
    }
  };

  const deactivateUser = async (member: UserDto) => {
    if (!window.confirm(`Deactivate ${member.fullName} (${member.userCode})?`)) return;
    setError(null);
    try {
      await usersApi.deactivate(member.id);
      setNotice(`User ${member.userCode} deactivated.`);
      await loadUsers();
    } catch (deactivateError) {
      setError(deactivateError instanceof ApiClientError ? deactivateError.message : 'Unable to deactivate this user.');
    }
  };

  return (
    <>
      <OverviewLayout
        filterBar={
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <Input
              ref={searchRef}
              placeholder="Search userCode, fullName, email, or role..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            {canManageUsers && <Button type="button" onClick={beginCreateUser}>+ Add team member</Button>}
          </div>
        }
        mainContent={
          <div className="space-y-3">
            {error && <div role="alert" className="flex items-center justify-between gap-3 text-xs text-status-danger"><span>{error}</span><Button type="button" variant="outline" size="sm" onClick={() => void loadUsers()}>Retry</Button></div>}
            {notice && <p role="status" className="text-xs text-status-success">{notice}</p>}
            <DataTableShell
              columns={[
                { key: 'select', header: '' },
                { key: 'userCode', header: 'User Code', mono: true },
                { key: 'fullName', header: 'Full Name' },
                { key: 'email', header: 'Email' },
                { key: 'role', header: 'Role' },
                { key: 'status', header: 'Status' },
                { key: 'actions', header: 'Actions', align: 'right' },
              ]}
              emptyMessage={isLoading ? 'Loading team directory…' : 'No team members found.'}
            >
              {filteredUsers.map((member) => (
                <tr key={member.id} className={selectedIds.has(member.id) ? 'bg-elevated' : 'hover:bg-elevated/60'}>
                  <td className="px-3 py-2.5">
                    <input type="checkbox" checked={selectedIds.has(member.id)} onChange={() => toggleRow(member.id)} aria-label={`Select ${member.fullName}`} className="h-4 w-4 accent-pine" />
                  </td>
                  <td className="px-3 py-2.5 font-mono text-ink-primary">{member.userCode}</td>
                  <td className="px-3 py-2.5 text-ink-primary">{member.fullName}</td>
                  <td className="px-3 py-2.5 text-ink-secondary">{member.email}</td>
                  <td className="px-3 py-2.5 text-ink-secondary">{member.role}</td>
                  <td className="px-3 py-2.5"><StatusPill label={member.isActive ? 'Active' : 'Inactive'} tone={member.isActive ? 'success' : 'neutral'} /></td>
                  <td className="px-3 py-2.5 text-right">
                    {canManageUsers && member.id !== currentUser?.id ? (
                      <div className="inline-flex items-center gap-1">
                        <button type="button" title="Edit user" aria-label={`Edit ${member.fullName}`} className="rounded p-1 text-pine hover:bg-elevated" onClick={() => beginEditUser(member)}><Pencil className="h-4 w-4" /></button>
                        <button type="button" title="Set or reset password" aria-label={`Set password for ${member.fullName}`} className="rounded p-1 text-brass hover:bg-elevated" onClick={() => { setNotice(null); setSelectedUser(member); }}><KeyRound className="h-4 w-4" /></button>
                        {member.isActive && <button type="button" title="Deactivate user" aria-label={`Deactivate ${member.fullName}`} className="rounded p-1 text-status-danger hover:bg-elevated" onClick={() => void deactivateUser(member)}><Ban className="h-4 w-4" /></button>}
                      </div>
                    ) : member.id === currentUser?.id ? (
                      <Link to={ROUTES.APP.ACCOUNT_SECURITY} className="text-[11px] font-medium text-pine hover:underline">
                        Change own password
                      </Link>
                    ) : null}
                  </td>
                </tr>
              ))}
              {!error && filteredUsers.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-3 py-8 text-center text-ink-muted">
                    {isLoading ? 'Loading team directory…' : 'No team members found.'}
                  </td>
                </tr>
              )}
            </DataTableShell>
          </div>
        }
      />

      <Modal isOpen={userFormOpen} onClose={() => setUserFormOpen(false)} title={editingUserId ? 'Edit team member' : 'Add team member'} maxWidth="lg">
        <form onSubmit={saveUser} className="space-y-3">
          <Input label="User code (suggested)" required value={userForm.userCode} onChange={(event) => setUserForm({ ...userForm, userCode: event.target.value })} />
          <Input label="Full name" required value={userForm.fullName} onChange={(event) => setUserForm({ ...userForm, fullName: event.target.value })} />
          <Input label="Email" type="email" required value={userForm.email} onChange={(event) => setUserForm({ ...userForm, email: event.target.value })} />
          <label className="block text-xs font-medium">Role<select value={userForm.role} onChange={(event) => setUserForm({ ...userForm, role: event.target.value as UserRole })} className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm">{Object.values(UserRole).map((role) => <option key={role} value={role}>{role}</option>)}</select></label>
          {!editingUserId && <Input label="Temporary password (12+ characters)" type="password" autoComplete="new-password" minLength={12} required value={userForm.password ?? ''} onChange={(event) => setUserForm({ ...userForm, password: event.target.value })} />}
          <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={userForm.isActive} onChange={(event) => setUserForm({ ...userForm, isActive: event.target.checked })} />Active</label>
          {userFormError && <p role="alert" className="text-xs text-status-danger">{userFormError}</p>}
          <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setUserFormOpen(false)}>Cancel</Button><Button type="submit" isLoading={isSavingUser}>{editingUserId ? 'Save changes' : 'Create user'}</Button></div>
        </form>
      </Modal>

      {selectedUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-pine/50 p-4">
          <Card role="dialog" aria-modal="true" aria-labelledby="set-user-password-title" className="w-full max-w-md space-y-4">
            <div>
              <h2 id="set-user-password-title" className="text-sm font-bold text-ink-primary">
                Set password for {selectedUser.fullName}
              </h2>
              <p className="mt-1 text-xs text-ink-muted">
                Use at least 12 characters, including uppercase, lowercase, a number, and a special character.
              </p>
            </div>
            <form onSubmit={handleSetPassword} className="space-y-4">
              <Input
                label="New Password"
                type="password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                autoComplete="new-password"
                minLength={12}
                required
              />
              <Input
                label="Confirm Password"
                type="password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                autoComplete="new-password"
                minLength={12}
                required
              />
              {passwordError && <p role="alert" className="text-xs text-status-danger">{passwordError}</p>}
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={closePasswordDialog}>Cancel</Button>
                <Button type="submit" isLoading={isSavingPassword}>Set Password</Button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </>
  );
};
