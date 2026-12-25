import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Check,
  ChevronDown,
  Leaf,
  LogOut,
  Menu,
  ShieldCheck,
  ShoppingCart,
  Sprout,
  Store,
  UserCircle,
} from 'lucide-react';
import type { NotificationItem } from '../types';
import type { DashboardRole } from './WorkspaceHub';

interface PortalHeaderProps {
  role: DashboardRole;
  activeLabel: string;
  userName: string;
  userEmail?: string;
  userPhoto?: string;
  notifications: NotificationItem[];
  cartCount?: number;
  onOpenCart?: () => void;
  onOpenNotifications: () => void;
  onMarkNotificationRead?: (id: string) => Promise<void> | void;
  onOpenProfile: () => void;
  onOpenStorefront: () => void;
  onOpenMobileMenu: () => void;
  onSignOut: () => Promise<void>;
}

export const PortalHeader: React.FC<PortalHeaderProps> = ({
  role,
  activeLabel,
  userName,
  userEmail,
  userPhoto,
  notifications,
  cartCount = 0,
  onOpenCart,
  onOpenNotifications,
  onMarkNotificationRead,
  onOpenProfile,
  onOpenStorefront,
  onOpenMobileMenu,
  onSignOut,
}) => {
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement | null>(null);
  const profileRef = useRef<HTMLDivElement | null>(null);

  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const roleMeta =
    role === 'admin'
      ? {
          portalName: 'Admin Portal',
          badgeClass: 'bg-[#FEF6E6] text-[#7D4B06] border-[#F5D693]',
          icon: ShieldCheck,
          accentBar: 'bg-[#153B22]',
        }
      : role === 'farmer'
      ? {
          portalName: 'Farmer Portal',
          badgeClass: 'bg-[#EAF2EC] text-[#1E5631] border-[#C6DBC9]',
          icon: Sprout,
          accentBar: 'bg-[#1E5631]',
        }
      : {
          portalName: 'Customer Portal',
          badgeClass: 'bg-[#EAF2EC] text-[#1E5631] border-[#C6DBC9]',
          icon: Store,
          accentBar: 'bg-[#153B22]',
        };

  const RoleIcon = roleMeta.icon;
  const initials = (userName || userEmail || 'U')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  return (
    <header className="sticky top-0 z-40 h-16 bg-white border-b border-[#E3E6DF] px-4 sm:px-6 flex items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open portal menu"
          className="md:hidden p-2 rounded-lg text-[#18221B] hover:bg-[#F1F3EE] cursor-pointer shrink-0"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2.5 min-w-0">
          <div className={`w-8 h-8 rounded-lg ${roleMeta.accentBar} text-white flex items-center justify-center shrink-0`}>
            <Leaf className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-display text-sm sm:text-base font-bold text-[#18221B] truncate">
                Uzhavan Harvest
              </span>
              <span
                className={`hidden sm:inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold rounded border whitespace-nowrap ${roleMeta.badgeClass}`}
              >
                <RoleIcon className="w-3 h-3" />
                {roleMeta.portalName}
              </span>
            </div>
            <p className="text-[11px] text-[#56635A] truncate hidden sm:block">{activeLabel}</p>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
        {role === 'customer' && onOpenCart && (
          <button
            type="button"
            onClick={onOpenCart}
            className="relative inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#18221B] hover:bg-[#F1F3EE] border border-[#E3E6DF] cursor-pointer"
            aria-label="Open shopping cart"
          >
            <ShoppingCart className="w-4 h-4 text-[#1E5631]" />
            <span className="hidden sm:inline">Cart</span>
            {cartCount > 0 && (
              <span className="font-mono text-[10px] font-bold bg-[#E6B34B] text-[#153B22] px-1.5 py-0.5 rounded-full leading-none tabular-nums">
                {cartCount}
              </span>
            )}
          </button>
        )}

        <button
          type="button"
          onClick={onOpenStorefront}
          className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-[#56635A] hover:text-[#18221B] hover:bg-[#F1F3EE] border border-[#E3E6DF] cursor-pointer whitespace-nowrap"
        >
          <Store className="w-3.5 h-3.5" />
          <span>Public Store</span>
        </button>

        {/* Notifications Popover */}
        <div ref={notifRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setNotifOpen((v) => !v);
              setProfileOpen(false);
            }}
            aria-label="Notifications"
            className="relative p-2 rounded-lg text-[#56635A] hover:text-[#18221B] hover:bg-[#F1F3EE] cursor-pointer"
          >
            <Bell className="w-5 h-5" />
            {unreadCount > 0 && (
              <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#B42318] text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] bg-white border border-[#E3E6DF] rounded-xl shadow-lg overflow-hidden z-50">
              <div className="px-4 py-3 border-b border-[#E3E6DF] flex items-center justify-between">
                <span className="text-xs font-semibold text-[#18221B]">
                  Notifications ({unreadCount} unread)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen(false);
                    onOpenNotifications();
                  }}
                  className="text-[11px] font-medium text-[#1E5631] hover:underline cursor-pointer"
                >
                  View all
                </button>
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-[#E3E6DF]">
                {notifications.length === 0 ? (
                  <p className="p-5 text-xs text-[#56635A] text-center">No notifications yet.</p>
                ) : (
                  notifications.slice(0, 6).map((n) => (
                    <div key={n.id} className={`px-4 py-3 space-y-0.5 ${n.read ? 'bg-white' : 'bg-[#EAF2EC]/40'}`}>
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-semibold text-[#18221B] leading-snug">{n.title}</p>
                        {!n.read && onMarkNotificationRead && (
                          <button
                            type="button"
                            onClick={() => void onMarkNotificationRead(n.id)}
                            aria-label="Mark as read"
                            className="text-[#1E5631] hover:opacity-70 shrink-0 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <p className="text-[11px] text-[#56635A] line-clamp-2">{n.message}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Profile Menu */}
        <div ref={profileRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setProfileOpen((v) => !v);
              setNotifOpen(false);
            }}
            className="flex items-center gap-2 pl-1.5 pr-2 py-1 rounded-lg hover:bg-[#F1F3EE] border border-transparent hover:border-[#E3E6DF] cursor-pointer"
            aria-label="Open profile menu"
          >
            {userPhoto ? (
              <img
                src={userPhoto}
                alt={userName}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full object-cover border border-[#E3E6DF] shrink-0"
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-[#1E5631] text-white text-xs font-semibold flex items-center justify-center shrink-0">
                {initials || 'U'}
              </div>
            )}
            <div className="hidden sm:block text-left min-w-0 max-w-[130px]">
              <p className="text-xs font-semibold text-[#18221B] truncate">{userName}</p>
              <p className="text-[10px] text-[#56635A] capitalize truncate">{role}</p>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-[#56635A] hidden sm:block shrink-0" />
          </button>

          {profileOpen && (
            <div className="absolute right-0 mt-2 w-60 bg-white border border-[#E3E6DF] rounded-xl shadow-lg overflow-hidden z-50">
              <div className="px-4 py-3 border-b border-[#E3E6DF] bg-[#F8F8F5]">
                <p className="text-xs font-semibold text-[#18221B] truncate">{userName}</p>
                {userEmail && <p className="text-[11px] text-[#56635A] truncate">{userEmail}</p>}
                <span className={`inline-flex items-center gap-1 mt-1.5 px-2 py-0.5 text-[10px] font-semibold rounded border ${roleMeta.badgeClass}`}>
                  <RoleIcon className="w-3 h-3" /> {roleMeta.portalName}
                </span>
              </div>
              <div className="py-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    onOpenProfile();
                  }}
                  className="w-full px-4 py-2 text-left text-xs font-medium text-[#18221B] hover:bg-[#F1F3EE] inline-flex items-center gap-2 cursor-pointer"
                >
                  <UserCircle className="w-4 h-4 text-[#56635A]" />
                  <span>{role === 'admin' ? 'Website Settings' : 'My Profile'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    onOpenStorefront();
                  }}
                  className="w-full px-4 py-2 text-left text-xs font-medium text-[#18221B] hover:bg-[#F1F3EE] inline-flex items-center gap-2 cursor-pointer"
                >
                  <Store className="w-4 h-4 text-[#56635A]" />
                  <span>Public Storefront</span>
                </button>
              </div>
              <div className="border-t border-[#E3E6DF] py-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    void onSignOut();
                  }}
                  className="w-full px-4 py-2 text-left text-xs font-semibold text-[#B42318] hover:bg-[#FEF3F2] inline-flex items-center gap-2 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Logout</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
