import { useEffect, useState, type ComponentType, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Globe,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  UserRound,
  X
} from 'lucide-react';
import {
  APPLE_EASE,
  APPLE_SPRING,
  AnimatedPopover,
  PANEL_SPRING,
  PageTransition,
  SIDEBAR_TRANSITION,
  Tooltip
} from './motion';

export interface ShellNavItem {
  id: string;
  label: string;
  icon: ComponentType<{ size?: number; strokeWidth?: number }>;
  href?: string;
  badge?: number;
}

export interface ShellNavGroup {
  title: string;
  items: ShellNavItem[];
}

export function DashboardShell({
  portalSubtitle,
  groups,
  activeId,
  onSelect,
  breadcrumbRoot = 'Veritas MUN',
  activeTitle,
  roleLabel,
  userName,
  userMeta,
  userInitials,
  onSignOut,
  onNavigate,
  topbarExtra,
  children
}: {
  portalSubtitle: string;
  groups: ShellNavGroup[];
  activeId: string;
  onSelect: (id: string) => void;
  breadcrumbRoot?: string;
  activeTitle: string;
  roleLabel: string;
  userName: string;
  userMeta: string;
  userInitials: string;
  onSignOut: () => void;
  onNavigate?: (href: string) => void;
  topbarExtra?: ReactNode;
  children: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [closedGroups, setClosedGroups] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  const handleSelect = (item: ShellNavItem) => {
    if (item.href) {
      if (onNavigate) {
        onNavigate(item.href);
        setMobileOpen(false);
        return;
      }
      window.location.href = item.href;
      return;
    }
    onSelect(item.id);
    setMobileOpen(false);
  };

  const toggleGroup = (title: string) => {
    setClosedGroups((prev) => ({ ...prev, [title]: !prev[title] }));
  };

  const renderNavContent = (isCompact: boolean, scope: 'desktop' | 'mobile') => {
    const layoutId = scope === 'desktop' ? 'vmp-nav-pill-desktop' : 'vmp-nav-pill-mobile';

    return (
      <nav className="vmp-nav-scroll" aria-label="Workspace navigation">
        {groups.map((group) => {
          const isGroupOpen = isCompact || !closedGroups[group.title];
          return (
            <div className="vmp-nav-group" key={group.title}>
              {!isCompact ? (
                <button
                  type="button"
                  className="vmp-nav-group-toggle"
                  onClick={() => toggleGroup(group.title)}
                  aria-expanded={isGroupOpen}
                >
                  <span>{group.title}</span>
                  <motion.span
                    animate={{ rotate: isGroupOpen ? 0 : -90 }}
                    transition={{ duration: 0.18, ease: APPLE_EASE }}
                    className="inline-flex opacity-65"
                  >
                    <ChevronDown size={12} />
                  </motion.span>
                </button>
              ) : null}

              <AnimatePresence initial={false}>
                {isGroupOpen ? (
                  <motion.div
                    key="group-items"
                    initial={isCompact ? false : { opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.2, ease: APPLE_EASE }}
                    style={{ overflow: isCompact ? 'visible' : 'hidden' }}
                  >
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const active = item.id === activeId;
                      return (
                        <Tooltip key={item.id} label={item.label} disabled={!isCompact}>
                          <button
                            type="button"
                            className={`vmp-nav-item ${active ? 'is-active' : ''}`}
                            onClick={() => handleSelect(item)}
                            aria-current={active ? 'page' : undefined}
                          >
                            {active ? (
                              <motion.span
                                layoutId={layoutId}
                                className="vmp-nav-pill"
                                transition={APPLE_SPRING}
                              />
                            ) : null}
                            <motion.span
                              animate={{ scale: active ? 1.04 : 1 }}
                              transition={{ duration: 0.16, ease: APPLE_EASE }}
                              className="inline-flex shrink-0"
                            >
                              <Icon size={16} strokeWidth={active ? 2.15 : 1.75} />
                            </motion.span>
                            {!isCompact ? (
                              <>
                                <motion.span
                                  initial={false}
                                  animate={{ opacity: 1 }}
                                  className="min-w-0 flex-1 truncate"
                                >
                                  {item.label}
                                </motion.span>
                                <AnimatePresence>
                                  {typeof item.badge === 'number' && item.badge > 0 ? (
                                    <motion.span
                                      key={item.badge}
                                      initial={{ scale: 0.8, opacity: 0 }}
                                      animate={{ scale: 1, opacity: 1 }}
                                      exit={{ scale: 0.8, opacity: 0 }}
                                      transition={APPLE_SPRING}
                                      className="vmp-badge is-accent"
                                      style={{ padding: '0 6px', fontSize: 10.5 }}
                                    >
                                      {item.badge}
                                    </motion.span>
                                  ) : null}
                                </AnimatePresence>
                              </>
                            ) : null}
                          </button>
                        </Tooltip>
                      );
                    })}
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>
          );
        })}
      </nav>
    );
  };

  const renderFooter = (isCompact: boolean) => (
    <div className="vmp-sidebar-footer">
      <Tooltip label={`${userName} — Account`} disabled={!isCompact}>
        <a
          href="/account"
          className="vmp-user-card w-full"
          style={isCompact ? { justifyContent: 'center', padding: 6 } : undefined}
        >
          <span className="vmp-avatar">{userInitials}</span>
          {!isCompact ? (
            <span className="vmp-user-copy">
              <strong>{userName}</strong>
              <span>{userMeta}</span>
            </span>
          ) : null}
        </a>
      </Tooltip>
      {!isCompact ? (
        <div className="flex flex-col gap-0.5">
          <a href="/" className="vmp-footer-link">
            <span className="inline-flex items-center gap-2">
              <Globe size={14} />
              Public website
            </span>
            <ExternalLink size={12} />
          </a>
        </div>
      ) : null}
    </div>
  );

  return (
    <div className="vmp-shell">
      <motion.aside
        className={`vmp-sidebar ${collapsed ? 'is-collapsed' : ''}`}
        animate={{ width: collapsed ? 72 : 248, minWidth: collapsed ? 72 : 248 }}
        transition={SIDEBAR_TRANSITION}
        style={{ overflow: collapsed ? 'visible' : 'hidden' }}
      >
        <div className="vmp-sidebar-brand">
          <a href="/" className="vmp-brand-link" title="Veritas MUN">
            <img src="/logo.png" alt="Veritas MUN" className="vmp-brand-logo" />
            <AnimatePresence initial={false}>
              {!collapsed ? (
                <motion.span
                  key="brand-text"
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -6 }}
                  transition={{ duration: 0.16, ease: APPLE_EASE }}
                  className="vmp-brand-text"
                >
                  <span className="vmp-brand-name">Veritas MUN</span>
                  <span className="vmp-brand-sub">{portalSubtitle}</span>
                </motion.span>
              ) : null}
            </AnimatePresence>
          </a>
          <button
            type="button"
            className="vmp-collapse-btn"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
          </button>
        </div>
        {renderNavContent(collapsed, 'desktop')}
        {renderFooter(collapsed)}
      </motion.aside>

      <AnimatePresence>
        {mobileOpen ? (
          <motion.div
            key="mobile-drawer-overlay"
            className="vmp-drawer-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: APPLE_EASE }}
            style={{ backdropFilter: 'blur(4px)' }}
            onClick={() => setMobileOpen(false)}
          >
            <motion.div
              className="vmp-mobile-drawer"
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={PANEL_SPRING}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="vmp-sidebar-brand">
                <a href="/" className="vmp-brand-link">
                  <img src="/logo.png" alt="Veritas MUN" className="vmp-brand-logo" />
                  <span className="vmp-brand-text">
                    <span className="vmp-brand-name">Veritas MUN</span>
                    <span className="vmp-brand-sub">{portalSubtitle}</span>
                  </span>
                </a>
                <button
                  type="button"
                  className="vmp-collapse-btn"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Close navigation menu"
                >
                  <X size={16} />
                </button>
              </div>
              {renderNavContent(false, 'mobile')}
              {renderFooter(false)}
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <div className="vmp-main">
        <header className="vmp-topbar">
          <div className="vmp-topbar-left">
            <button
              type="button"
              className="vmp-mobile-menu-btn"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu size={17} />
            </button>
            <div className="vmp-breadcrumb">
              <span className="hidden sm:inline">{breadcrumbRoot}</span>
              <ChevronRight size={13} className="hidden sm:inline text-[#86868B]" />
              <AnimatePresence mode="wait" initial={false}>
                <motion.strong
                  key={activeTitle}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: APPLE_EASE }}
                >
                  {activeTitle}
                </motion.strong>
              </AnimatePresence>
            </div>
          </div>

          <div className="vmp-topbar-right">
            {topbarExtra}
            <span className="vmp-role-tag">{roleLabel}</span>

            <AnimatedPopover
              open={profileOpen}
              onClose={() => setProfileOpen(false)}
              trigger={
                <button
                  type="button"
                  className="vmp-profile-trigger"
                  aria-expanded={profileOpen}
                  aria-haspopup="menu"
                  onClick={() => setProfileOpen((o) => !o)}
                >
                  <span className="vmp-avatar" style={{ width: 24, height: 24, fontSize: 10 }}>
                    {userInitials}
                  </span>
                  <span className="hidden md:inline max-w-[120px] truncate">{userName.split(' ')[0]}</span>
                  <ChevronDown size={13} className="text-[#86868B]" />
                </button>
              }
            >
              <div className="px-2.5 py-2">
                <div className="text-[13px] font-semibold text-[#1D1D1F] truncate">{userName}</div>
                <div className="text-[11.5px] text-[#6E6E73] truncate">{userMeta}</div>
              </div>
              <div className="vmp-popover-sep" />
              <a href="/account" className="vmp-popover-item" role="menuitem">
                <UserRound size={14} className="text-[#6E6E73]" />
                My Account
              </a>
              <a href="/" className="vmp-popover-item" role="menuitem">
                <Globe size={14} className="text-[#6E6E73]" />
                Public Website
              </a>
              <div className="vmp-popover-sep" />
              <button
                type="button"
                className="vmp-popover-item is-danger"
                role="menuitem"
                onClick={() => {
                  setProfileOpen(false);
                  onSignOut();
                }}
              >
                <LogOut size={14} />
                Sign Out
              </button>
            </AnimatedPopover>
          </div>
        </header>

        <main className="vmp-content">
          <PageTransition pageKey={activeId}>{children}</PageTransition>
        </main>
      </div>
    </div>
  );
}
