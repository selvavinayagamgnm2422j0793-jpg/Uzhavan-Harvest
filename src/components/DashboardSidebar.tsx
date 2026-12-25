import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  X,
  type LucideIcon,
} from 'lucide-react';

export interface SidebarNavItem {
  id: string;
  label: string;
  icon: LucideIcon;
  badge?: number;
}

interface DashboardSidebarProps {
  roleLabel: string;
  userName: string;
  userEmail?: string;
  items: SidebarNavItem[];
  activeId: string;
  onSelect: (id: string) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onSetMobileOpen: (open: boolean) => void;
  availableRoles: Array<'customer' | 'farmer' | 'admin'>;
  currentRole: 'customer' | 'farmer' | 'admin';
  onSwitchRole: (role: 'customer' | 'farmer' | 'admin') => void;
  onSignOut: () => Promise<void>;
}

export const DashboardSidebar: React.FC<DashboardSidebarProps> = ({
  roleLabel,
  userName,
  userEmail,
  items,
  activeId,
  onSelect,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onSetMobileOpen,
  availableRoles,
  currentRole,
  onSwitchRole,
  onSignOut,
}) => {
  const renderNavList = (isMobile = false) => (
    <div className="flex flex-col h-full justify-between">
      <div className="space-y-4">
        {/* Sidebar Header */}
        <div
          className={`flex items-center gap-2 px-3 pt-4 pb-3 border-b border-[#E3E6DF] ${
            collapsed && !isMobile ? 'justify-center px-2' : 'justify-between'
          }`}
        >
          {(!collapsed || isMobile) && (
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#1E5631] truncate">
                Uzhavan Harvest
              </p>
              <p className="font-display text-sm font-semibold text-[#18221B] truncate">
                {roleLabel}
              </p>
              <p className="text-[11px] text-[#56635A] truncate">{userName}</p>
            </div>
          )}

          {isMobile ? (
            <button
              type="button"
              onClick={() => onSetMobileOpen(false)}
              aria-label="Close navigation drawer"
              className="p-1.5 rounded-lg text-[#56635A] hover:bg-[#F1F3EE] hover:text-[#18221B] cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="hidden md:inline-flex p-1.5 rounded-lg text-[#56635A] hover:bg-[#F1F3EE] hover:text-[#18221B] cursor-pointer shrink-0 transition-colors"
            >
              {collapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>
          )}
        </div>

        {/* Role Switcher */}
        {(!collapsed || isMobile) && availableRoles.length > 1 && (
          <div className="px-3">
            <div className="grid grid-flow-col auto-cols-fr p-1 bg-[#F1F3EE] rounded-lg gap-0.5">
              {availableRoles.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => {
                    onSwitchRole(r);
                    if (isMobile) onSetMobileOpen(false);
                  }}
                  className={`py-1.5 px-2 text-[11px] font-medium capitalize rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    currentRole === r
                      ? 'bg-white text-[#18221B] shadow-sm'
                      : 'text-[#56635A] hover:text-[#18221B]'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Menu Items */}
        <nav aria-label={`${roleLabel} navigation`} className="px-2 space-y-0.5">
          {items.map((item) => {
            const Icon = item.icon;
            const active = activeId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                title={collapsed && !isMobile ? item.label : undefined}
                onClick={() => {
                  onSelect(item.id);
                  if (isMobile) onSetMobileOpen(false);
                }}
                className={`group relative w-full flex items-center gap-3 rounded-lg text-sm font-medium transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                  collapsed && !isMobile
                    ? 'justify-center px-2 py-2.5'
                    : 'px-3 py-2.5'
                } ${
                  active
                    ? 'bg-[#EAF2EC] text-[#1E5631]'
                    : 'text-[#56635A] hover:bg-[#F1F3EE] hover:text-[#18221B]'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 transition-colors ${
                    active
                      ? 'text-[#1E5631]'
                      : 'text-[#6A766E] group-hover:text-[#18221B]'
                  }`}
                  strokeWidth={active ? 2.2 : 1.8}
                />
                {(!collapsed || isMobile) && (
                  <span className="truncate flex-1 text-left">{item.label}</span>
                )}
                {(!collapsed || isMobile) &&
                  typeof item.badge === 'number' &&
                  item.badge > 0 && (
                    <span className="font-mono text-[11px] font-medium tabular-nums text-[#1E5631]">
                      {item.badge}
                    </span>
                  )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Footer Sign Out */}
      <div className="p-3 border-t border-[#E3E6DF] space-y-2">
        {(!collapsed || isMobile) && userEmail && (
          <p className="px-2 text-[11px] text-[#56635A] truncate">{userEmail}</p>
        )}
        <button
          type="button"
          onClick={() => void onSignOut()}
          title={collapsed && !isMobile ? 'Logout' : undefined}
          className={`w-full flex items-center gap-2.5 rounded-lg text-xs font-medium text-[#56635A] hover:bg-[#FEF3F2] hover:text-[#B42318] transition-colors cursor-pointer whitespace-nowrap ${
            collapsed && !isMobile ? 'justify-center p-2.5' : 'px-3 py-2'
          }`}
        >
          <LogOut className="w-4 h-4 shrink-0" />
          {(!collapsed || isMobile) && <span>Logout</span>}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop / Tablet Persistent Left Sidebar */}
      <motion.aside
        initial={false}
        animate={{ width: collapsed ? 68 : 256 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="hidden md:flex flex-col shrink-0 bg-white border-r border-[#E3E6DF] sticky top-16 h-[calc(100vh-4rem)] overflow-y-auto overflow-x-hidden"
      >
        {renderNavList(false)}
      </motion.aside>

      {/* Mobile Slide-In Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="md:hidden fixed inset-0 z-50 flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={() => onSetMobileOpen(false)}
              className="fixed inset-0 bg-black/45"
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="relative w-64 max-w-[82vw] h-full bg-white border-r border-[#E3E6DF] z-10 overflow-y-auto"
            >
              {renderNavList(true)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};
