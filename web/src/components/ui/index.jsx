// ── UI bridge: app-level primitives built on the compat layer + design tokens ──
import React from 'react';
import { animate } from 'animejs';
import { useWordReveal } from '@/lib/motion';
export { DatePicker } from './DatePicker';
export { ErrorBoundary } from './ErrorBoundary';
import { DynamicIcon } from './DynamicIcon';
export { DynamicIcon };
export { ToastProvider } from './Toast';

import { useFormatAmount, useT } from '@/hooks/useTranslation';
import { useSettingsStore } from '@/stores/settingsStore';
import {
    Button as HeroButton,
    Input as HeroInput,
    Textarea as HeroTextarea,
    Modal as HeroModal,
    ModalContent,
    ModalHeader,
    ModalBody,
    ModalFooter,
    Skeleton as HeroSkeleton,
    Chip,
    Tabs,
    Tab,
    TONE_VAR,
} from "@/components/ui/compat";
import { Squares2X2Icon, ListBulletIcon } from '@heroicons/react/24/outline';

// ── ConfirmModal ───────────────────────────────────────────────────
// onConfirm may return a promise: the confirm button shows a spinner and both
// buttons are locked until it settles, so a double click cannot fire twice.
export function ConfirmModal({ open, title, description, confirmLabel, onConfirm, onCancel, destructive = true }) {
    const t = useT();
    const [busy, setBusy] = React.useState(false);
    const handleConfirm = async () => {
        if (busy) return;
        setBusy(true);
        try {
            await onConfirm?.();
        } finally {
            setBusy(false);
        }
    };
    const handleCancel = () => { if (!busy) onCancel?.(); };
    return (
        <HeroModal isOpen={open} onOpenChange={handleCancel} backdrop="blur" size="sm" isDismissable={!busy}>
            <ModalContent>
                <ModalHeader>{title}</ModalHeader>
                <ModalBody>
                    <p className="text-sm text-muted-foreground leading-relaxed">{description}</p>
                </ModalBody>
                <ModalFooter>
                    <HeroButton variant="light" onPress={handleCancel} isDisabled={busy}>{t('common.cancel')}</HeroButton>
                    <HeroButton
                        color={destructive ? "danger" : "primary"}
                        onPress={handleConfirm}
                        isLoading={busy}
                    >
                        {confirmLabel || t('common.delete')}
                    </HeroButton>
                </ModalFooter>
            </ModalContent>
        </HeroModal>
    );
}

// ── Skeleton ──────────────────────────────────────────────────────
export function Skeleton({ className = "" }) {
    return <HeroSkeleton className={`rounded-lg ${className}`} />;
}
export function TableSkeleton({ rows = 5, cols = 6 }) {
    return (
        <div className="space-y-4 p-4">
            {Array.from({ length: rows }).map((_, i) => (
                <div key={i} className="flex gap-6">
                    {Array.from({ length: cols }).map((_, j) => <Skeleton key={j} className="h-5 flex-1" />)}
                </div>
            ))}
        </div>
    );
}

// ── EmptyState ────────────────────────────────────────────────────
export function EmptyState({ icon: Icon, title, description, action }) {
    return (
        <div className="flex flex-col items-center justify-center py-14 text-center space-y-3">
            {Icon && (
                <div className="w-14 h-14 rounded-full flex items-center justify-center bg-muted text-muted-foreground">
                    <Icon className="h-7 w-7" />
                </div>
            )}
            <div className="space-y-1">
                <p className="font-semibold text-base text-foreground">{title}</p>
                {description && <p className="text-sm text-muted-foreground max-w-xs mx-auto">{description}</p>}
            </div>
            {action && <div className="pt-2">{action}</div>}
        </div>
    );
}

// ── AmountDisplay ─────────────────────────────────────────────────
export function AmountDisplay({ amount, type, className = '' }) {
    const fmt = useFormatAmount();
    const formatted = fmt(Math.abs(amount));
    const colorMap = { income: 'text-success', expense: 'text-danger' };
    const color = colorMap[type] || '';
    return (
        <span className={`font-semibold tabular-nums ${color} ${className}`}>
            {type === 'expense' ? '-' : type === 'income' ? '+' : ''}{formatted}
        </span>
    );
}

// ── CategoryBadge ─────────────────────────────────────────────────
export function CategoryBadge({ category, parent }) {
    const t = useT();
    if (!category) return <span className="text-xs font-medium text-muted-foreground">{t('common.uncategorized')}</span>;
    return (
        <div className="flex items-center gap-2">
            <div 
                className="w-9 h-9 shrink-0 rounded-full flex items-center justify-center"
                style={{ backgroundColor: category.color + '1f', color: category.color }}
            >
                <DynamicIcon name={category.icon} className="h-4 w-4" />
            </div>
            <div className="flex flex-col">
                {parent && <span className="text-xs text-muted-foreground leading-none mb-1">{parent.name}</span>}
                <span className="text-sm font-medium text-foreground leading-none">
                    {category.name}
                </span>
            </div>
        </div>
    );
}

// ── Modal ─────────────────────────────────────────────────────────
export function Modal({ open, onClose, title, children, size = 'md' }) {
    return (
        <HeroModal 
            isOpen={open} 
            onOpenChange={onClose} 
            backdrop="blur" 
            size={size}
            scrollBehavior="inside"
        >
            <ModalContent>
                {title && (
                    <ModalHeader>{title}</ModalHeader>
                )}
                <ModalBody>
                    {children}
                </ModalBody>
            </ModalContent>
        </HeroModal>
    );
}

// ── Field ─────────────────────────────────────────────────────────
export function Field({ label, error, children }) {
    return (
        <div className="space-y-1.5">
            {label && <label className="text-sm font-medium text-foreground">{label}</label>}
            {children}
            {error && <p role="alert" className="text-xs font-medium text-danger px-1">{error}</p>}
        </div>
    );
}

// ── Input ─────────────────────────────────────────────────────────
export function Input({ className = '', onChange, value, ...props }) {
    return (
        <HeroInput
            value={value}
            onValueChange={v => onChange && onChange({ target: { value: v } })}
            variant="flat"
            className={className}
            {...props}
        />
    );
}

// ── AmountInput ───────────────────────────────────────────────────
// Shows grouped digits (1.234.567) while emitting the raw number string.
// Reformatting on every keystroke would throw the caret to the end, so the
// caret is restored by counting the digits that sat to its left. Backspace on a
// group separator skips over it and removes the digit before, which is what
// people expect from a banking app.
export function AmountInput({ value, onChange, onKeyDown, className = '', ...props }) {
    const { currency } = useSettingsStore();
    const isVND = currency === 'VND';
    const separator = isVND ? '.' : ',';
    const inputRef = React.useRef(null);
    const caretDigits = React.useRef(null);

    const isSignificant = (ch) => (ch >= '0' && ch <= '9') || (!isVND && ch === '.');
    const countSignificant = (text, end) => {
        let count = 0;
        for (let i = 0; i < end; i += 1) if (isSignificant(text[i])) count += 1;
        return count;
    };

    const formatValue = (val) => {
        if (!val && val !== 0 && val !== '0') return '';
        if (typeof val === 'string' && val.endsWith('.')) return val;
        const num = Number(val);
        if (isNaN(num)) return val;
        if (isVND) return new Intl.NumberFormat('vi-VN').format(Math.round(num));
        return new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(num);
    };
    const sanitize = (text) => {
        if (isVND) return text.replace(/[^\d]/g, '');
        let raw = text.replace(/[^\d.]/g, '');
        const parts = raw.split('.');
        if (parts.length > 2) raw = parts[0] + '.' + parts.slice(1).join('');
        return raw;
    };

    const handleChange = (event) => {
        const el = event.target;
        caretDigits.current = countSignificant(el.value, el.selectionStart ?? el.value.length);
        onChange && onChange({ ...event, target: { ...el, value: sanitize(el.value) } });
    };

    const handleKeyDown = (event) => {
        const el = event.target;
        const { selectionStart: start, selectionEnd: end } = el;
        if (start === end) {
            if (event.key === 'Backspace' && start > 0 && el.value[start - 1] === separator) el.setSelectionRange(start - 1, start - 1);
            else if (event.key === 'Delete' && el.value[start] === separator) el.setSelectionRange(start + 1, start + 1);
        }
        onKeyDown?.(event);
    };

    React.useLayoutEffect(() => {
        const el = inputRef.current;
        if (!el || caretDigits.current == null) return;
        let remaining = caretDigits.current;
        caretDigits.current = null;
        if (document.activeElement !== el) return;
        let pos = 0;
        while (pos < el.value.length && remaining > 0) {
            if (isSignificant(el.value[pos])) remaining -= 1;
            pos += 1;
        }
        el.setSelectionRange(pos, pos);
    });

    return (
        <HeroInput
            ref={inputRef}
            type="text"
            inputMode={isVND ? 'numeric' : 'decimal'}
            autoComplete="off"
            value={formatValue(value)}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            className={className}
            startContent={<span className="text-sm text-muted-foreground">{isVND ? '₫' : '$'}</span>}
            {...props}
        />
    );
}

// ── Textarea ──────────────────────────────────────────────────────
export function Textarea({ className = '', ...props }) {
    return (
        <HeroTextarea
            variant="flat"
            className={className}
            {...props}
        />
    );
}

// ── Button ────────────────────────────────────────────────────────
export function Button({ variant = 'primary', size = 'md', className = '', children, loading, onClick, ...props }) {
    const colorMap = {
        primary: "primary",
        destructive: "danger",
        success: "success",
    };
    const variantMap = {
        primary: "solid",
        outline: "bordered",
        ghost: "light",
        secondary: "flat",
    };
    
    return (
        <HeroButton
            color={colorMap[variant] || "default"}
            variant={variantMap[variant] || "solid"}
            size={size}
            isLoading={loading}
            onPress={onClick}
            className={className}
            {...props}
        >
            {children}
        </HeroButton>
    );
}

// ── Page + surface primitives ────────────────────────────────────
// Layout language: grey page canvas → grey Panel trays → white Tiles inside.
export function PageHeader({ title, subtitle, actions }) {
    const titleRef = React.useRef(null);
    useWordReveal(titleRef, typeof title === 'string' ? title : null);
    return (
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div className="min-w-0">
                <h1 ref={titleRef} className="text-2xl font-semibold tracking-tight text-foreground md:text-[32px] md:leading-tight">{title}</h1>
                {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
            </div>
            {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
        </div>
    );
}

export function CardTitle({ children, subtitle, className = '' }) {
    return (
        <div className={className}>
            <h2 className="text-base font-semibold tracking-tight text-foreground">{children}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>}
        </div>
    );
}

export function GlassCard({ children, className = '' }) {
    return (
        <div className={`rounded-3xl bg-card text-card-foreground p-5 sm:p-6 ${className}`}>
            {children}
        </div>
    );
}

export function Panel({ title, subtitle, actions, children, className = '' }) {
    return (
        <section className={`flex flex-col rounded-[28px] bg-panel p-3 sm:p-4 ${className}`}>
            {(title || actions) && (
                <div className="flex items-start justify-between gap-3 px-2 pb-3 pt-1">
                    <CardTitle subtitle={subtitle}>{title}</CardTitle>
                    {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
                </div>
            )}
            {children}
        </section>
    );
}

export function Tile({ children, className = '', inverse = false, ...rest }) {
    return (
        <div
            className={`rounded-[22px] p-4 sm:p-5 ${inverse ? 'hero-gradient' : 'bg-card text-card-foreground'} ${rest.onClick ? 'lift cursor-pointer' : ''} ${className}`}
            {...rest}
        >
            {children}
        </div>
    );
}

export function IconBadge({ icon: Icon, className = '' }) {
    return (
        <span className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted text-foreground ${className}`}>
            <Icon className="h-[18px] w-[18px]" />
        </span>
    );
}

// Small change indicator: ↗ +4.5% / ↘ -20.5%. `good` decides the colour
// (for expenses a drop is good).
export function Delta({ value, good, className = '' }) {
    if (typeof value !== 'number' || !Number.isFinite(value)) return null;
    const up = value >= 0;
    const tone = good === undefined ? 'text-muted-foreground' : good ? 'text-success' : 'text-destructive';
    return (
        <span className={`inline-flex items-center gap-1 text-xs font-medium tabular-nums ${tone} ${className}`}>
            <span aria-hidden="true">{up ? '↗' : '↘'}</span>
            {up ? '+' : ''}{value.toFixed(1)}%
        </span>
    );
}

// ── Badge ─────────────────────────────────────────────────────────
export function Badge({ children, variant = 'primary', className = '' }) {
    const colorMap = {
        primary: "primary",
        success: "success",
        danger: "danger",
        secondary: "default",
    };
    return (
        <Chip 
            size="sm" 
            color={colorMap[variant] || "default"} 
            variant="flat" 
            className={`text-xs h-5 ${className}`}
        >
            {children}
        </Chip>
    );
}

// ── Grid / list view switch, remembered per page in bm-settings ─────
export function useViewMode(page, fallback = 'grid') {
    const mode = useSettingsStore((s) => s.viewModes?.[page]) || fallback;
    const setViewMode = useSettingsStore((s) => s.setViewMode);
    return [mode, (next) => setViewMode(page, next)];
}

export function ViewToggle({ value, onChange, className = 'bg-card' }) {
    const t = useT();
    return (
        <Tabs selectedKey={value} onSelectionChange={onChange} aria-label={t('ui.view')} className={className}>
            <Tab key="grid" aria-label={t('ui.gridView')} title={<Squares2X2Icon className="h-4 w-4" />} />
            <Tab key="list" aria-label={t('ui.listView')} title={<ListBulletIcon className="h-4 w-4" />} />
        </Tabs>
    );
}

// ── RingProgress: donut-style progress with a soft gradient stroke ──

export function RingProgress({ value = 0, size = 44, stroke = 5, tone = 'primary', marker, label, children }) {
    const id = 'ring' + React.useId().replace(/[^a-zA-Z0-9_-]/g, '');
    const r = (size - stroke) / 2;
    const c = 2 * Math.PI * r;
    const pct = Math.max(0, Math.min(Number(value) || 0, 100));
    const color = TONE_VAR[tone] || TONE_VAR.primary;
    const angle = typeof marker === 'number' ? (Math.max(0, Math.min(marker, 100)) / 100) * 2 * Math.PI : null;
    return (
        <div
            className="relative shrink-0"
            style={{ width: size, height: size }}
            role="progressbar"
            aria-label={label}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(Number(value) || 0)}
        >
            <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden="true">
                <defs>
                    <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" style={{ stopColor: `color-mix(in oklab, ${color} 55%, white)` }} />
                        <stop offset="100%" style={{ stopColor: color }} />
                    </linearGradient>
                </defs>
                <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-foreground/10" />
                {pct > 0 && (
                    <circle
                        cx={size / 2}
                        cy={size / 2}
                        r={r}
                        fill="none"
                        stroke={`url(#${id})`}
                        strokeWidth={stroke}
                        strokeLinecap="round"
                        strokeDasharray={c}
                        strokeDashoffset={c * (1 - pct / 100)}
                        // draws in from empty on mount, then eases between values
                        style={{ '--ring-c': c, animation: 'ring-draw 0.7s var(--ease-out) both', transition: 'stroke-dashoffset 600ms var(--ease-out)' }}
                    />
                )}
                {angle !== null && (
                    <circle
                        cx={size / 2 + r * Math.cos(angle)}
                        cy={size / 2 + r * Math.sin(angle)}
                        r={stroke / 2 + 1.5}
                        className="fill-foreground stroke-card"
                        strokeWidth={2}
                    />
                )}
            </svg>
            {children && <div className="absolute inset-0 flex items-center justify-center">{children}</div>}
        </div>
    );
}

// Animated number: counts from the previous value to the new one with
// anime.js, writing straight to the DOM (no React re-render per frame).
// Screen readers get the final value at once via the sr-only copy; reduced
// motion and non-numeric output (masked "***") skip the animation.
export function CountUp({ value, format = (n) => String(Math.round(n)), duration = 800, className = '' }) {
    const ref = React.useRef(null);
    const shown = React.useRef(0); // the number currently on screen
    const running = React.useRef(null);
    const formatRef = React.useRef(format);
    formatRef.current = format; // callers pass inline formatters; don't restart on those
    const target = Number(value) || 0;
    const finalText = format(target);

    React.useEffect(() => {
        const node = ref.current;
        if (!node) return undefined;
        const fmt = formatRef.current;
        const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        const masked = fmt(target) === fmt(shown.current) && shown.current !== target;
        if (reduce || masked || shown.current === target) {
            shown.current = target;
            node.textContent = fmt(target);
            return undefined;
        }
        const state = { n: shown.current };
        running.current = animate(state, {
            n: target,
            duration,
            ease: 'outExpo',
            onUpdate: () => { shown.current = state.n; node.textContent = formatRef.current(state.n); },
            onComplete: () => { shown.current = target; node.textContent = formatRef.current(target); running.current = null; },
        });
        return () => { running.current?.cancel(); running.current = null; };
    }, [target, duration]);

    // Formatting can change without the number changing (hide balances, currency).
    React.useEffect(() => {
        if (!running.current && ref.current) ref.current.textContent = finalText;
    }, [finalText]);

    return (
        <span className={className}>
            <span ref={ref} aria-hidden="true">{finalText}</span>
            <span className="sr-only">{finalText}</span>
        </span>
    );
}
