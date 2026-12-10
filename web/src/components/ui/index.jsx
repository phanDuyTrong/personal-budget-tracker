// ── UI bridge: app-level primitives built on the compat layer + design tokens ──
import React from 'react';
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
} from "@/components/ui/compat";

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
        <div className="flex flex-col items-center justify-center py-24 text-center space-y-4">
            {Icon && (
                <div className="w-16 h-16 rounded-xl flex items-center justify-center bg-primary/10 text-primary">
                    <Icon className="h-8 w-8" />
                </div>
            )}
            <div className="space-y-1">
                <p className="font-semibold text-lg text-foreground">{title}</p>
                {description && <p className="text-sm text-muted-foreground max-w-xs mx-auto">{description}</p>}
            </div>
            {action && <div className="pt-4">{action}</div>}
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
    if (!category) return <span className="text-xs font-medium text-muted-foreground">Uncategorized</span>;
    return (
        <div className="flex items-center gap-2">
            <div 
                className="w-8 h-8 rounded-lg flex items-center justify-center"
                style={{ backgroundColor: category.color + '20', color: category.color }}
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
export function AmountInput({ value, onChange, className = '', ...props }) {
    const { currency } = useSettingsStore();
    const formatValue = (val) => {
        if (!val && val !== 0 && val !== '0') return '';
        if (typeof val === 'string' && val.endsWith('.')) return val;
        const num = Number(val);
        if (isNaN(num)) return val;
        if (currency === 'VND') return new Intl.NumberFormat('vi-VN').format(Math.round(num));
        return new Intl.NumberFormat('en-US').format(num);
    };
    const handleChange = (e) => {
        let raw = e.target.value;
        if (currency === 'VND') raw = raw.replace(/[^\d]/g, '');
        else {
            raw = raw.replace(/[^\d.]/g, '');
            const parts = raw.split('.');
            if (parts.length > 2) raw = parts[0] + '.' + parts.slice(1).join('');
        }
        onChange && onChange({ ...e, target: { ...e.target, value: raw } });
    };
    return (
        <HeroInput
            type="text" 
            inputMode="decimal" 
            value={formatValue(value)} 
            onValueChange={v => handleChange({ target: { value: v } })}
            variant="flat"
            className={className}
            startContent={<span className="text-sm text-muted-foreground">{currency === 'VND' ? '₫' : '$'}</span>}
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

// ── GlassCard ───────────────────────────────────────────────────────
// Shared page title block so every page has the same heading size, spacing
// and action alignment.
export function PageHeader({ title, subtitle, actions }) {
    return (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="min-w-0">
                <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-foreground">{title}</h1>
                {subtitle && <p className="text-sm text-muted-foreground mt-1">{subtitle}</p>}
            </div>
            {actions && <div className="flex flex-wrap items-center gap-2 md:gap-3 shrink-0">{actions}</div>}
        </div>
    );
}

// Card/section heading with the orange accent bar, used for every card title.
export function CardTitle({ children, size = 'lg', className = '' }) {
    const large = size === 'lg';
    return (
        <h2 className={`flex items-center gap-2 font-semibold tracking-tight text-foreground ${large ? 'text-xl' : 'text-lg'} ${className}`}>
            <span className={`${large ? 'h-5' : 'h-4'} w-1 rounded-full bg-primary inline-block shrink-0`} />
            {children}
        </h2>
    );
}

export function GlassCard({ children, className = '' }) {
    return (
        <div className={`rounded-xl border border-border bg-card text-card-foreground p-6 shadow-sm ${className}`}>
            {children}
        </div>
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
