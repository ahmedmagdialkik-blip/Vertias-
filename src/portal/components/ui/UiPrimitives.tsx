import {
  Component,
  useEffect,
  useId,
  useState,
  type ErrorInfo,
  type ReactNode
} from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, Search, X } from 'lucide-react';
import {
  APPLE_EASE,
  APPLE_SPRING,
  AnimatedNumber,
  PANEL_SPRING
} from './motion';

export type BadgeTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'accent';

export function PageHeader({
  kicker,
  title,
  subtitle,
  actions
}: {
  kicker?: string;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="vmp-page-header">
      <div className="min-w-0">
        {kicker ? <p className="vmp-page-kicker">{kicker}</p> : null}
        <h1 className="vmp-page-title">{title}</h1>
        {subtitle ? <p className="vmp-page-subtitle">{subtitle}</p> : null}
      </div>
      {actions ? <div className="vmp-page-actions">{actions}</div> : null}
    </div>
  );
}

export function SectionCard({
  title,
  subtitle,
  actions,
  children,
  className = '',
  padded = true
}: {
  title?: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  padded?: boolean;
}) {
  return (
    <section className={`vmp-card ${className}`.trim()}>
      {(title || subtitle || actions) ? (
        <div className="vmp-card-head">
          <div className="min-w-0">
            {title ? <h2 className="vmp-card-title">{title}</h2> : null}
            {subtitle ? <p className="vmp-card-subtitle">{subtitle}</p> : null}
          </div>
          {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
        </div>
      ) : null}
      <div className={padded ? 'vmp-card-body' : ''}>{children}</div>
    </section>
  );
}

export interface MetricItem {
  label: string;
  value: string | number;
  note?: string;
}

export function MetricStrip({ items }: { items: MetricItem[] }) {
  return (
    <div className="vmp-metric-strip">
      {items.map((item) => (
        <div className="vmp-metric-cell" key={item.label}>
          <div className="vmp-metric-label">{item.label}</div>
          <div className="vmp-metric-value">
            <AnimatedNumber value={item.value} />
          </div>
          {item.note ? <div className="vmp-metric-note">{item.note}</div> : null}
        </div>
      ))}
    </div>
  );
}

export interface DistributionSegment {
  label: string;
  value: number;
  color: string;
}

export function DistributionBar({
  segments,
  total: explicitTotal,
  ariaLabel = 'Distribution'
}: {
  segments: DistributionSegment[];
  total?: number;
  ariaLabel?: string;
}) {
  const sum = explicitTotal ?? segments.reduce((acc, s) => acc + Math.max(0, s.value), 0);
  const safeTotal = sum > 0 ? sum : 1;

  return (
    <div>
      <div className="vmp-dist-track" role="img" aria-label={ariaLabel}>
        {segments
          .filter((s) => s.value > 0)
          .map((seg) => {
            const pct = (seg.value / safeTotal) * 100;
            return (
              <motion.div
                key={seg.label}
                className="vmp-dist-segment"
                initial={{ width: 0 }}
                animate={{ width: `${pct}%` }}
                transition={{ duration: 0.55, ease: APPLE_EASE }}
                style={{ backgroundColor: seg.color }}
                title={`${seg.label}: ${seg.value}`}
              />
            );
          })}
      </div>
      <div className="vmp-dist-legend">
        {segments.map((seg) => (
          <span className="vmp-dist-item" key={seg.label}>
            <span className="vmp-dist-swatch" style={{ backgroundColor: seg.color }} />
            <span>{seg.label}</span>
            <strong><AnimatedNumber value={seg.value} /></strong>
          </span>
        ))}
      </div>
    </div>
  );
}

export function StatusBadge({
  label,
  tone = 'neutral',
  dot = false
}: {
  label: string;
  tone?: BadgeTone;
  dot?: boolean;
}) {
  const toneClass = tone === 'neutral' ? '' : `is-${tone}`;
  return (
    <motion.span
      layout
      className={`vmp-badge ${toneClass}`.trim()}
      transition={{ duration: 0.18, ease: APPLE_EASE }}
    >
      {dot ? <span className="vmp-badge-dot" aria-hidden="true" /> : null}
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={label}
          initial={{ opacity: 0, y: 2 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -2 }}
          transition={{ duration: 0.12, ease: APPLE_EASE }}
        >
          {label}
        </motion.span>
      </AnimatePresence>
    </motion.span>
  );
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel = 'Filter options'
}: {
  options: { value: T; label: string; count?: number }[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
}) {
  const uid = useId();
  const layoutId = `vmp-seg-${uid}`;

  return (
    <div className="vmp-segmented" role="tablist" aria-label={ariaLabel}>
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            className={`vmp-segmented-btn ${active ? 'is-active' : ''}`}
            onClick={() => onChange(opt.value)}
          >
            {active ? (
              <motion.span
                layoutId={layoutId}
                className="vmp-segmented-pill"
                transition={APPLE_SPRING}
              />
            ) : null}
            <span>{opt.label}</span>
            {typeof opt.count === 'number' ? (
              <span className="vmp-segmented-count">{opt.count}</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export function SearchInput({
  value,
  onChange,
  placeholder = 'Search...',
  ariaLabel = 'Search',
  className = ''
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
}) {
  return (
    <div className={`relative flex-1 min-w-[200px] ${className}`.trim()}>
      <Search
        size={15}
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#86868B]"
        aria-hidden="true"
      />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className="vmp-input w-full"
        style={{ paddingLeft: 34, paddingRight: value ? 32 : 11 }}
      />
      <AnimatePresence>
        {value ? (
          <motion.button
            key="clear-search"
            type="button"
            initial={{ opacity: 0, scale: 0.75 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.75 }}
            transition={{ duration: 0.14, ease: APPLE_EASE }}
            onClick={() => onChange('')}
            aria-label="Clear search"
            className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md border-0 bg-transparent text-[#6E6E73] hover:bg-[#F0F0F3] hover:text-[#1D1D1F] cursor-pointer"
          >
            <X size={13} />
          </motion.button>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <motion.div
      className="vmp-empty"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: APPLE_EASE }}
    >
      {icon ? <div className="vmp-empty-icon">{icon}</div> : null}
      <strong>{title}</strong>
      {description ? <p>{description}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </motion.div>
  );
}

export function LoadingSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <motion.div
      className="vmp-card vmp-card-pad space-y-3"
      aria-busy="true"
      aria-label="Loading"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.2 }}
    >
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="vmp-skeleton"
          style={{ height: 22, width: i === 0 ? '48%' : i % 2 === 0 ? '100%' : '82%' }}
        />
      ))}
    </motion.div>
  );
}

export function Modal({
  open,
  title,
  subtitle,
  size = 'md',
  onClose,
  footer,
  children
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  size?: 'sm' | 'md' | 'lg';
  onClose: () => void;
  footer?: ReactNode;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const sizeClass = size === 'sm' ? 'is-sm' : size === 'lg' ? 'is-lg' : '';

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          key="vmp-modal-backdrop"
          className="vmp-overlay"
          role="dialog"
          aria-modal="true"
          aria-label={title}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2, ease: APPLE_EASE }}
          onClick={onClose}
        >
          <motion.div
            className={`vmp-modal ${sizeClass}`.trim()}
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={PANEL_SPRING}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="vmp-modal-head">
              <div className="min-w-0">
                <h3>{title}</h3>
                {subtitle ? <p>{subtitle}</p> : null}
              </div>
              <button
                type="button"
                className="vmp-collapse-btn"
                onClick={onClose}
                aria-label="Close dialog"
              >
                <X size={16} />
              </button>
            </div>
            <div className="vmp-modal-body">{children}</div>
            {footer ? <div className="vmp-modal-foot">{footer}</div> : null}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

export function Drawer({
  open,
  title,
  subtitle,
  onClose,
  headerExtra,
  headerActions,
  footer,
  children
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  headerExtra?: ReactNode;
  headerActions?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          key="vmp-drawer-backdrop"
          className="vmp-drawer-overlay"
          role="dialog"
          aria-modal="true"
          aria-label={title}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22, ease: APPLE_EASE }}
          onClick={onClose}
        >
          <motion.div
            className="vmp-drawer"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={PANEL_SPRING}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="vmp-modal-head">
              <div className="min-w-0 flex-1">
                <h3>{title}</h3>
                {subtitle ? <p>{subtitle}</p> : null}
                {headerExtra ? <div className="mt-2">{headerExtra}</div> : null}
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {headerActions}
                <button
                  type="button"
                  className="vmp-collapse-btn"
                  onClick={onClose}
                  aria-label="Close panel"
                >
                  <X size={17} />
                </button>
              </div>
            </div>
            <div className="vmp-modal-body">{children}</div>
            {footer ? <div className="vmp-modal-foot">{footer}</div> : null}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'danger',
  requireText,
  busy = false,
  onConfirm,
  onCancel
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'primary';
  requireText?: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const [typed, setTyped] = useState('');

  useEffect(() => {
    if (open) setTyped('');
  }, [open]);

  const canConfirm = !requireText || typed.trim() === requireText;

  return (
    <Modal
      open={open}
      title={title}
      size="sm"
      onClose={() => { if (!busy) onCancel(); }}
      footer={
        <>
          <button
            type="button"
            className="vmp-btn is-secondary"
            disabled={busy}
            onClick={onCancel}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`vmp-btn ${variant === 'danger' ? 'is-danger' : ''}`}
            disabled={busy || !canConfirm}
            aria-busy={busy}
            onClick={onConfirm}
          >
            {busy ? 'Working...' : confirmLabel}
          </button>
        </>
      }
    >
      <p className="m-0 text-[13.5px] leading-relaxed text-[#6E6E73]">{description}</p>
      {requireText ? (
        <div className="vmp-field mt-4">
          <label className="vmp-label">
            Type <strong className="text-[#1D1D1F]">{requireText}</strong> to confirm
          </label>
          <input
            type="text"
            className="vmp-input w-full"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            placeholder={requireText}
            autoFocus
          />
        </div>
      ) : null}
    </Modal>
  );
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class PortalErrorBoundary extends Component<
  { children: ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected rendering error occurred.'
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('PortalErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="vmp-card vmp-card-pad mx-auto my-8 max-w-lg text-center">
          <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[#FDF0F0] text-[#C62828]">
            <AlertTriangle size={20} />
          </div>
          <h2 className="text-[16px] font-semibold text-[#1D1D1F]">Something went wrong</h2>
          <p className="mt-1.5 text-[13px] text-[#6E6E73]">{this.state.message}</p>
          <button
            type="button"
            className="vmp-btn is-secondary mt-4"
            onClick={() => this.setState({ hasError: false, message: '' })}
          >
            Try again
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
