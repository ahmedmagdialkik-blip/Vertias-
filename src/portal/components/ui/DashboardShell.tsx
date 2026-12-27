import { useEffect, useState, type ComponentType, type ReactNode } from 'react';
import {
  ChevronRight,
  ExternalLink,
  Globe,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  X
} from 'lucide-react';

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
  topbarExtra?: ReactNode;
  children: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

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
      window.location.href = item.href;
      return;
    }
    onSelect(item.id);
    setMobileOpen(false);
  };

  const renderNavContent = (isCompact: boolean) => (
    <nav className="vmp-nav-scroll" aria-label="Workspace navigation">
      {groups.map((group) => (
        <div className="vmp-nav-group" key={group.title}>
          {!isCompact ? (
            <div className="vmp-nav-group-title">{group.title}</div>
          ) : null}
          {group.items.map((item) => {
            const Icon = item.icon;
            const active = item.id === activeId;
            return (
              <button
                key={item.id}
                type="button"
                className={`vmp-nav-item ${active ? 'is-active' : ''}`}
                onClick={() => handleSelect(item)}
                title={isCompact ? item.label : undefined}
                aria-current={active ? 'page' : undefined}
              >
                <Icon size={16} strokeWidth={active ? 2.1 : 1.75} />
                {!isCompact ? (
                  <>
                    <span className="min-w-0 flex-1 truncate">{item.label}</span>
                    {typeof item.badge === 'number' && item.badge > 0 ? (
                      <span className="vmp-badge is-accent" style={{ padding: '0 6px', fontSize: 10.5 }}>
                        {item.badge}
                      </span>
                    ) : null}
                  </>
                ) : null}
              </button>
            );
          })}
        </div>
      ))}
    </nav>
  );

  const renderFooter = (isCompact: boolean) => (
    <div className="vmp-sidebar-footer">
      <a
        href="/account"
        className="vmp-user-card"
        title={isCompact ? `${userName} — My account` : undefined}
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
      <aside className={`vmp-sidebar ${collapsed ? 'is-collapsed' : ''}`}>
        <div className="vmp-sidebar-brand">
          <a href="/" className="vmp-brand-link" title="Veritas MUN">
            <img src="/logo.png" alt="Veritas MUN" className="vmp-brand-logo" />
            {!collapsed ? (
              <span className="vmp-brand-text">
                <span className="vmp-brand-name">Veritas MUN</span>
                <span className="vmp-brand-sub">{portalSubtitle}</span>
              </span>
            ) : null}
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
        {renderNavContent(collapsed)}
        {renderFooter(collapsed)}
      </aside>

      {mobileOpen ? (
        <div
          className="vmp-drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
          onClick={() => setMobileOpen(false)}
        >
          <div className="vmp-mobile-drawer" onClick={(e) => e.stopPropagation()}>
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
            {renderNavContent(false)}
            {renderFooter(false)}
          </div>
        </div>
      ) : null}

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
              <strong>{activeTitle}</strong>
            </div>
          </div>

          <div className="vmp-topbar-right">
            {topbarExtra}
            <span className="vmp-role-tag">{roleLabel}</span>
            <a href="/account" className="vmp-btn is-secondary is-sm hidden sm:inline-flex">
              Account
            </a>
            <button
              type="button"
              className="vmp-btn is-secondary is-sm"
              onClick={onSignOut}
            >
              <LogOut size={13} />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </header>

        <main className="vmp-content">{children}</main>
      </div>
    </div>
  );
}
