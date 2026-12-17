import React, { useState } from 'react';
import { ApiClientError } from '@/core/api/apiClient';
import { authApi } from '@/core/api/endpoints/authApi';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';

export const AccountSecurityPage: React.FC = () => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setNotice(null);

    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }

    setIsSubmitting(true);
    try {
      await authApi.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setNotice('Your password has been changed.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to change your password.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Card padding="lg" className="max-w-xl space-y-5">
      <div>
        <h2 className="text-sm font-bold text-ink-primary">Change Password</h2>
        <p className="mt-1 text-xs text-ink-muted">
          Confirm your current password. New passwords need at least 12 characters with uppercase, lowercase,
          number, and special character.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Current Password"
          type="password"
          value={currentPassword}
          onChange={(event) => setCurrentPassword(event.target.value)}
          autoComplete="current-password"
          required
        />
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
          label="Confirm New Password"
          type="password"
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
          autoComplete="new-password"
          minLength={12}
          required
        />

        {error && (
          <div role="alert" className="rounded-md border border-status-danger/25 bg-status-dangerBg px-3 py-2 text-xs text-status-danger">
            {error}
          </div>
        )}
        {notice && <p role="status" className="text-xs text-status-success">{notice}</p>}

        <div className="flex justify-end">
          <Button type="submit" isLoading={isSubmitting}>Change Password</Button>
        </div>
      </form>
    </Card>
  );
};
