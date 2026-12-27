import {
  useEffect,
  useRef,
  useState,
  type ReactNode
} from 'react';
import {
  AnimatePresence,
  motion,
  useReducedMotion
} from 'motion/react';

/* ---------- Shared Apple-inspired motion tokens ---------- */
export const APPLE_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];
export const APPLE_EXIT_EASE: [number, number, number, number] = [0.4, 0, 1, 1];

export const APPLE_SPRING = {
  type: 'spring' as const,
  stiffness: 440,
  damping: 36,
  mass: 0.78
};

export const PANEL_SPRING = {
  type: 'spring' as const,
  stiffness: 380,
  damping: 36,
  mass: 0.85
};

export const SIDEBAR_TRANSITION = {
  duration: 0.28,
  ease: APPLE_EASE
};

export const TACTILE_TAP = { scale: 0.972 };

/* ---------- Coordinated Page Transition ---------- */
export function PageTransition({
  pageKey,
  children
}: {
  pageKey: string;
  children: ReactNode;
}) {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return <div key={pageKey}>{children}</div>;
  }

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={pageKey}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -6 }}
        transition={{
          duration: 0.24,
          ease: APPLE_EASE
        }}
        style={{ willChange: 'transform, opacity' }}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}

/* ---------- Subtle Staggered Entrance ---------- */
export function StaggerGroup({
  children,
  className = ''
}: {
  children: ReactNode;
  className?: string;
}) {
  const prefersReduced = useReducedMotion();

  return (
    <motion.div
      className={className}
      initial={prefersReduced ? false : 'hidden'}
      animate="visible"
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: 0.045,
            delayChildren: 0.02
          }
        }
      }}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  children,
  className = ''
}: {
  children: ReactNode;
  className?: string;
}) {
  const prefersReduced = useReducedMotion();

  return (
    <motion.div
      className={className}
      variants={
        prefersReduced
          ? { hidden: { opacity: 1 }, visible: { opacity: 1 } }
          : {
              hidden: { opacity: 0, y: 8 },
              visible: {
                opacity: 1,
                y: 0,
                transition: {
                  duration: 0.28,
                  ease: APPLE_EASE
                }
              }
            }
      }
    >
      {children}
    </motion.div>
  );
}

/* ---------- Smooth Live Numeric Tween ---------- */
export function AnimatedNumber({ value }: { value: string | number }) {
  const prefersReduced = useReducedMotion();
  const isPureNumber = typeof value === 'number' && Number.isFinite(value);
  const [display, setDisplay] = useState<number>(isPureNumber ? value : 0);
  const prevRef = useRef<number>(isPureNumber ? value : 0);

  useEffect(() => {
    if (!isPureNumber) return;
    if (prefersReduced) {
      prevRef.current = value;
      setDisplay(value);
      return;
    }

    const from = prevRef.current;
    const to = value;
    if (from === to) return;

    const start = performance.now();
    const duration = 380;
    let raf = 0;

    const tick = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / duration);
      // Cubic ease-out
      const eased = 1 - Math.pow(1 - t, 3);
      const current = Math.round(from + (to - from) * eased);
      setDisplay(current);
      if (t < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        prevRef.current = to;
      }
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, isPureNumber, prefersReduced]);

  if (!isPureNumber) return <>{value}</>;
  return <>{display.toLocaleString()}</>;
}

/* ---------- Native macOS Toggle Switch ---------- */
export function AnimatedSwitch({
  checked,
  onChange,
  disabled = false,
  label,
  id
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  label?: string;
  id?: string;
}) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => !disabled && onChange(!checked)}
      className={`vmp-switch ${checked ? 'is-on' : ''} ${disabled ? 'is-disabled' : ''}`}
    >
      <motion.span
        className="vmp-switch-thumb"
        layout
        transition={APPLE_SPRING}
      />
    </button>
  );
}

/* ---------- Fluid Popover / Menu ---------- */
export function AnimatedPopover({
  open,
  onClose,
  trigger,
  align = 'right',
  children
}: {
  open: boolean;
  onClose: () => void;
  trigger: ReactNode;
  align?: 'left' | 'right';
  children: ReactNode;
}) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  return (
    <div ref={containerRef} className="relative inline-flex">
      {trigger}
      <AnimatePresence>
        {open ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -3 }}
            transition={{ duration: 0.18, ease: APPLE_EASE }}
            className={`vmp-popover ${align === 'left' ? 'left-0' : 'right-0'}`}
            style={{ transformOrigin: align === 'left' ? 'top left' : 'top right' }}
          >
            {children}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

/* ---------- Inline Status Notice Banner (Animated) ---------- */
export function AnimatedNotice({
  notice,
  onDismiss
}: {
  notice: { kind: 'success' | 'danger' | 'warning'; text: string } | null;
  onDismiss?: () => void;
}) {
  return (
    <AnimatePresence initial={false}>
      {notice ? (
        <motion.div
          key={notice.kind + notice.text}
          initial={{ opacity: 0, y: -6, scale: 0.99 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -4, scale: 0.99 }}
          transition={{ duration: 0.2, ease: APPLE_EASE }}
          role={notice.kind === 'danger' ? 'alert' : 'status'}
          className={`vmp-alert is-${notice.kind}`}
        >
          <span className="flex-1">{notice.text}</span>
          {onDismiss ? (
            <button
              type="button"
              className="border-0 bg-transparent text-[12px] font-medium text-current opacity-75 hover:opacity-100 cursor-pointer"
              onClick={onDismiss}
            >
              Dismiss
            </button>
          ) : null}
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

/* ---------- Tooltip ---------- */
export function Tooltip({
  label,
  disabled = false,
  children
}: {
  label: string;
  disabled?: boolean;
  children: ReactNode;
}) {
  const [visible, setVisible] = useState(false);

  if (disabled) return <>{children}</>;

  return (
    <div
      className="relative flex w-full"
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
      onFocus={() => setVisible(true)}
      onBlur={() => setVisible(false)}
    >
      {children}
      <AnimatePresence>
        {visible ? (
          <motion.div
            initial={{ opacity: 0, x: -4, scale: 0.96 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: -2, scale: 0.97 }}
            transition={{ duration: 0.14, ease: APPLE_EASE }}
            role="tooltip"
            className="vmp-tooltip"
          >
            {label}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
