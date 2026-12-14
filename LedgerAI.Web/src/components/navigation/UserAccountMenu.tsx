import React, { useEffect, useId, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronDown, LogOut, Shield, Users } from 'lucide-react';
import { ROUTES } from '@/constants/routes';
import { authApi } from '@/core/api/endpoints/authApi';
import { authStore, useAuth } from '@/core/auth/authStore';
import { UserRole } from '@/types/enums';

function initials(fullName: string): string {
  const words = fullName.trim().split(/\s+/).filter(Boolean);
  return words.slice(0, 2).map((word) => word[0]?.toUpperCase() ?? '').join('') || '?';
}

export const UserAccountMenu: React.FC = () => {
  const { user, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const isOwnerOrAdmin = user?.role.toLowerCase() === UserRole.Owner.toLowerCase() ||
    user?.role.toLowerCase() === UserRole.Admin.toLowerCase();
  const isPlatformOwner = user?.isPlatformTenant === true &&
    user.role.toLowerCase() === UserRole.Owner.toLowerCase();

  const menuItemCount = 2 +
    (isOwnerOrAdmin ? 1 : 0) +
    (isPlatformOwner ? 1 : 0);
  const teamIndex = 1;
  const platformIndex = 1 + (isOwnerOrAdmin ? 1 : 0);
  const logoutIndex = menuItemCount - 1;

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]')[activeIndex]?.focus();
  }, [open, activeIndex]);

  useEffect(() => {
    if (!open) return;
    const dismissOutside = (event: MouseEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', dismissOutside);
    return () => document.removeEventListener('mousedown', dismissOutside);
  }, [open]);

  const focusItem = (index: number) => {
    const nextIndex = (index + menuItemCount) % menuItemCount;
    setActiveIndex(nextIndex);
    requestAnimationFrame(() => {
      menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]')[nextIndex]?.focus();
    });
  };

  const closeMenu = () => setOpen(false);
  const signOut = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    let serverConfirmed = true;
    try {
      if (isAuthenticated) await authApi.logout();
    } catch {
      serverConfirmed = false;
    } finally {
      authStore.clearSession();
      closeMenu();
      navigate(
        isPlatformOwner ? ROUTES.AUTH.PLATFORM_LOGIN : ROUTES.AUTH.LOGIN,
        {
          replace: true,
          state: {
            status: serverConfirmed
              ? 'You have signed out.'
              : 'Your local session was cleared, but the server did not confirm sign-out.',
          },
        }
      );
      setIsLoggingOut(false);
    }
  };

  if (!user) return null;

  const itemProps = (index: number) => ({
    role: 'menuitem' as const,
    tabIndex: activeIndex === index ? 0 : -1,
    onFocus: () => setActiveIndex(index),
    onClick: closeMenu,
  });

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((current) => {
          if (!current) setActiveIndex(0);
          return !current;
        })}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            if (!open) {
              setOpen(true);
              setActiveIndex(event.key === 'ArrowDown' ? 0 : menuItemCount - 1);
            } else {
              focusItem(activeIndex + (event.key === 'ArrowDown' ? 1 : -1));
            }
          }
        }}
        className="flex items-center gap-2 rounded-lg border border-stone-200 bg-white px-2 py-1.5 text-left shadow-sm hover:bg-stone-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#113829] focus-visible:ring-offset-2"
      >
        <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#113829] text-xs font-bold text-white">
          {initials(user.fullName)}
        </span>
        <span className="hidden min-w-0 text-left sm:block">
          <span className="block max-w-36 truncate text-xs font-semibold text-stone-900">{user.fullName}</span>
          <span className="mt-0.5 flex items-center gap-1.5">
            <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-950">
              {user.role}
            </span>
            <span className="max-w-24 truncate font-mono text-[9px] text-stone-600">{user.tenantCode}</span>
          </span>
        </span>
        <ChevronDown aria-hidden="true" className="hidden h-3.5 w-3.5 text-stone-500 sm:block" />
        <span className="sr-only">Account menu for {user.fullName}</span>
      </button>

      {open && (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label="User account"
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              closeMenu();
              triggerRef.current?.focus();
            } else if (event.key === 'ArrowDown') {
              event.preventDefault();
              focusItem(activeIndex + 1);
            } else if (event.key === 'ArrowUp') {
              event.preventDefault();
              focusItem(activeIndex - 1);
            } else if (event.key === 'Home') {
              event.preventDefault();
              focusItem(0);
            } else if (event.key === 'End') {
              event.preventDefault();
              focusItem(menuItemCount - 1);
            }
          }}
          className="absolute right-0 z-50 mt-2 w-72 rounded-xl border border-stone-200 bg-white p-2 shadow-xl"
        >
          <div className="mb-1 rounded-lg bg-[#F7F6F2] px-3 py-2.5">
            <p className="truncate text-sm font-bold text-stone-900">{user.fullName}</p>
            <p className="truncate text-xs text-stone-600">{user.email}</p>
            <p className="mt-1 text-[10px] text-stone-600">
              <span className="font-mono">{user.userCode}</span>
              <span className="mx-1.5" aria-hidden="true">·</span>
              {user.businessName}
            </p>
          </div>

          <Link
            to={ROUTES.APP.ACCOUNT_SECURITY}
            {...itemProps(0)}
            className="flex items-center gap-2 rounded-md px-3 py-2 text-xs font-medium text-stone-800 hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#113829]"
          >
            <Shield aria-hidden="true" className="h-4 w-4" /> Profile &amp; Security
          </Link>
          {isOwnerOrAdmin && (
            <Link
              to={ROUTES.APP.COMPANY_TEAM}
              {...itemProps(teamIndex)}
              className="flex items-center gap-2 rounded-md px-3 py-2 text-xs font-medium text-stone-800 hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#113829]"
            >
              <Users aria-hidden="true" className="h-4 w-4" /> User Accounts &amp; Password Reset
            </Link>
          )}
          {isPlatformOwner && (
            <Link
              to={ROUTES.APP.PLATFORM}
              {...itemProps(platformIndex)}
              className="flex items-center gap-2 rounded-md px-3 py-2 text-xs font-medium text-stone-800 hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#113829]"
            >
              Platform Companies
            </Link>
          )}
          <div className="my-1 border-t border-stone-200" />
          <button
            type="button"
            {...itemProps(logoutIndex)}
            onClick={() => void signOut()}
            disabled={isLoggingOut}
            className="mt-1 flex w-full items-center gap-2 rounded-md border-t border-stone-200 px-3 py-2.5 text-left text-xs font-semibold text-red-800 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700"
          >
            <LogOut aria-hidden="true" className="h-4 w-4" /> {isLoggingOut ? 'Signing out…' : 'Sign out'}
          </button>
        </div>
      )}
    </div>
  );
};
