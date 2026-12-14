import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { OverviewLayout } from '@/app/layouts/OverviewLayout';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTableShell } from '@/components/data-table/DataTableShell';
import { ROUTES } from '@/constants/routes';
import { APP_PERMISSIONS } from '@/constants/permissions';
import { usePrimaryFocus } from '@/core/keyboard/usePrimaryFocus';
import { ApiClientError } from '@/core/api/apiClient';
import { usersApi } from '@/core/api/endpoints/usersApi';
import { useAuth } from '@/core/auth/authStore';
import type { UserDto } from '@/types/api.types';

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
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [isSavingPassword, setIsSavingPassword] = useState(false);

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

  return (
    <>
      <OverviewLayout
        filterBar={
          <div className="max-w-sm">
            <Input
              ref={searchRef}
              placeholder="Search userCode, fullName, email, or role..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
        }
        mainContent={
          <div className="space-y-3">
            {error && <p role="alert" className="text-xs text-status-danger">{error}</p>}
            {notice && <p role="status" className="text-xs text-status-success">{notice}</p>}
            <DataTableShell
              columns={[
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
                <tr key={member.id} className="hover:bg-elevated/60">
                  <td className="px-3 py-2.5 font-mono text-ink-primary">{member.userCode}</td>
                  <td className="px-3 py-2.5 text-ink-primary">{member.fullName}</td>
                  <td className="px-3 py-2.5 text-ink-secondary">{member.email}</td>
                  <td className="px-3 py-2.5 text-ink-secondary">{member.role}</td>
                  <td className="px-3 py-2.5 text-ink-secondary">{member.isActive ? 'Active' : 'Inactive'}</td>
                  <td className="px-3 py-2.5 text-right">
                    {canManageUsers && member.id !== currentUser?.id ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setNotice(null);
                          setSelectedUser(member);
                        }}
                      >
                        Set/Reset Password
                      </Button>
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
