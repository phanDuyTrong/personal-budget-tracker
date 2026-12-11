// HeroUI-compatible API on Radix + design tokens.
// Pages were written against HeroUI's props (onPress, isLoading, selectedKeys,
// onSelectionChange…). These components keep those prop names so pages only
// change their import path, while rendering shadcn-style markup from tokens.
import { useSlidingIndicator } from '@/lib/motion';
import React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import * as SelectPrimitive from '@radix-ui/react-select';
import * as PopoverPrimitive from '@radix-ui/react-popover';
import { CheckIcon, ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon, MagnifyingGlassIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { cn } from '@/lib/utils';
import { useT } from '@/hooks/useTranslation';

// ── helpers ───────────────────────────────────────────────────────
const Spinner = ({ className = '' }) => (
    <span className={cn('inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent', className)} aria-hidden="true" />
);

// Collect <XItem key textValue>children</XItem> elements; keys stay unprefixed
// because React.Children.forEach hands back the original elements.
function collectItems(children) {
    const items = [];
    React.Children.forEach(children, (child) => {
        if (!React.isValidElement(child)) return;
        const key = child.key == null ? '' : String(child.key);
        const label = child.props.children;
        const textValue = child.props.textValue ?? (typeof label === 'string' ? label : key);
        items.push({ key, textValue, label: label ?? textValue, props: child.props });
    });
    return items;
}

const toKeyArray = (keys) => {
    if (keys == null || keys === 'all') return [];
    return Array.from(keys).map(String);
};

// ── Button ────────────────────────────────────────────────────────
const SOLID = {
    primary: 'bg-primary text-primary-foreground hover:bg-primary/90',
    danger: 'bg-destructive text-destructive-foreground hover:bg-destructive/90',
    success: 'bg-success text-success-foreground hover:bg-success/90',
    warning: 'bg-warning text-white hover:bg-warning/90',
    secondary: 'bg-secondary text-secondary-foreground hover:bg-secondary/80',
    default: 'bg-secondary text-secondary-foreground hover:bg-secondary/80',
    // white pill that sits on the grey page canvas (header actions)
    surface: 'bg-card text-foreground hover:bg-card/70',
};
const SOFT = {
    primary: 'bg-primary/10 text-primary hover:bg-primary/15',
    danger: 'bg-destructive/10 text-destructive hover:bg-destructive/15',
    success: 'bg-success/10 text-success hover:bg-success/15',
    warning: 'bg-warning/10 text-warning hover:bg-warning/15',
    secondary: 'bg-secondary text-secondary-foreground hover:bg-secondary/80',
    default: 'bg-secondary text-secondary-foreground hover:bg-secondary/80',
};
const GHOST = {
    primary: 'text-primary hover:bg-primary/10',
    danger: 'text-destructive hover:bg-destructive/10',
    success: 'text-success hover:bg-success/10',
    warning: 'text-warning hover:bg-warning/10',
    secondary: 'text-foreground hover:bg-accent',
    default: 'text-foreground hover:bg-accent',
};
const OUTLINE = {
    primary: 'border border-primary text-primary hover:bg-primary/10',
    danger: 'border border-destructive text-destructive hover:bg-destructive/10',
    success: 'border border-success text-success hover:bg-success/10',
    warning: 'border border-warning text-warning hover:bg-warning/10',
    secondary: 'border border-border text-foreground hover:bg-accent',
    default: 'border border-border text-foreground hover:bg-accent',
};
const BUTTON_SIZE = { sm: 'h-8 px-3.5 text-xs gap-1.5', md: 'h-10 px-5 text-sm gap-2', lg: 'h-12 px-6 text-base gap-2' };
const ICON_SIZE = { sm: 'h-8 w-8', md: 'h-10 w-10', lg: 'h-12 w-12' };

export const Button = React.forwardRef(function Button(
    { color = 'default', variant = 'solid', size = 'md', isIconOnly, isLoading, loading, isDisabled, disabled,
        startContent, endContent, onPress, onClick, className, children, type = 'button', ...rest },
    ref,
) {
    const busy = isLoading || loading;
    const palette = variant === 'flat' || variant === 'faded' ? SOFT
        : variant === 'light' || variant === 'ghost' ? GHOST
            : variant === 'bordered' ? OUTLINE : SOLID;
    return (
        <button
            ref={ref}
            type={type}
            disabled={busy || isDisabled || disabled}
            onClick={(event) => { onClick?.(event); onPress?.(event); }}
            className={cn(
                'inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-full font-medium',
                // press feedback: a quick small squeeze; colours ease over 150ms
                'transition-[color,background-color,border-color,box-shadow,transform] duration-150 ease-[var(--ease-out)] active:scale-[0.97]',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
                'disabled:pointer-events-none disabled:opacity-50',
                palette[color] || palette.default,
                isIconOnly ? cn(ICON_SIZE[size] || ICON_SIZE.md, 'p-0') : (BUTTON_SIZE[size] || BUTTON_SIZE.md),
                className,
            )}
            {...rest}
        >
            {busy ? <Spinner /> : startContent}
            {children}
            {!busy && endContent}
        </button>
    );
});

// ── Input / Textarea ──────────────────────────────────────────────
const FIELD_BOX = 'flex w-full items-center gap-2 rounded-xl border border-input bg-field px-3.5 text-sm transition-colors focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/25';
const LABEL = 'text-sm font-medium text-foreground';

let fieldCounter = 0;
const useFieldId = (id) => {
    const generated = React.useId?.() ?? `field-${++fieldCounter}`;
    return id || generated;
};

export const Input = React.forwardRef(function Input(
    { label, description, errorMessage, startContent, endContent, isClearable, onClear, value, onValueChange, onChange,
        isRequired, required, isDisabled, disabled, size = 'md', className, classNames, variant: _variant, id, ...rest },
    ref,
) {
    const t = useT();
    const inputId = useFieldId(id);
    const height = size === 'sm' ? 'h-9' : size === 'lg' ? 'h-12' : 'h-11';
    return (
        <div className={cn('flex w-full flex-col gap-1.5', className, classNames?.base)}>
            {label && <label htmlFor={inputId} className={LABEL}>{label}{(isRequired || required) && <span className="text-destructive"> *</span>}</label>}
            <div className={cn(FIELD_BOX, height, (isDisabled || disabled) && 'opacity-50', classNames?.inputWrapper)}>
                {startContent}
                <input
                    ref={ref}
                    id={inputId}
                    value={value ?? ''}
                    onChange={(event) => { onChange?.(event); onValueChange?.(event.target.value); }}
                    required={isRequired || required}
                    disabled={isDisabled || disabled}
                    className={cn('h-full w-full min-w-0 bg-transparent outline-none placeholder:text-muted-foreground', classNames?.input)}
                    {...rest}
                />
                {isClearable && value ? (
                    <button type="button" aria-label={t('ui.clear')} onClick={() => { onValueChange?.(''); onChange?.({ target: { value: '' } }); onClear?.(); }} className="text-muted-foreground hover:text-foreground">
                        <XMarkIcon className="h-4 w-4" />
                    </button>
                ) : null}
                {endContent}
            </div>
            {description && <p className="text-xs text-muted-foreground">{description}</p>}
            {errorMessage && <p role="alert" className="text-xs text-destructive">{errorMessage}</p>}
        </div>
    );
});

export const Textarea = React.forwardRef(function Textarea(
    { label, value, onValueChange, onChange, className, inputClassName, variant: _variant, minRows, rows, id, ...rest },
    ref,
) {
    const inputId = useFieldId(id);
    return (
        <div className={cn('flex w-full flex-col gap-1.5', className)}>
            {label && <label htmlFor={inputId} className={LABEL}>{label}</label>}
            <textarea
                ref={ref}
                id={inputId}
                rows={rows || minRows || 3}
                value={value ?? ''}
                onChange={(event) => { onChange?.(event); onValueChange?.(event.target.value); }}
                className={cn('w-full rounded-xl border border-input bg-field px-3.5 py-2.5 text-sm outline-none placeholder:text-muted-foreground focus:border-ring focus:ring-2 focus:ring-ring/30', inputClassName)}
                {...rest}
            />
        </div>
    );
});

// ── Mobile detection ──────────────────────────────────────────────
// Phones get bottom sheets instead of anchored popovers: a popover under a
// field is half hidden by the on-screen keyboard and its rows are too small
// to tap reliably.
const MOBILE_QUERY = '(max-width: 639px)';
export function useIsMobile() {
    const read = () => typeof window !== 'undefined' && !!window.matchMedia?.(MOBILE_QUERY).matches;
    const [isMobile, setIsMobile] = React.useState(read);
    React.useEffect(() => {
        const mq = window.matchMedia?.(MOBILE_QUERY);
        if (!mq) return undefined;
        const onChange = () => setIsMobile(mq.matches);
        mq.addEventListener?.('change', onChange);
        return () => mq.removeEventListener?.('change', onChange);
    }, []);
    return isMobile;
}

// Bottom sheet list picker shared by Select and Autocomplete on phones.
function PickerSheet({ open, onOpenChange, title, items, selectedKey, disabledKeys, onChoose, searchable, filter }) {
    const t = useT();
    const [query, setQuery] = React.useState('');
    const shown = query ? items.filter((item) => filter(item.textValue, query)) : items;
    const close = (next) => { if (!next) setQuery(''); onOpenChange(next); };
    return (
        <DialogPrimitive.Root open={open} onOpenChange={close}>
            <DialogPrimitive.Portal>
                <DialogPrimitive.Overlay className="overlay-motion fixed inset-0 z-[300] bg-black/40" />
                <DialogPrimitive.Content
                    aria-describedby={undefined}
                    onOpenAutoFocus={(event) => event.preventDefault()}
                    className="sheet-in fixed inset-x-0 bottom-0 z-[300] flex max-h-[80dvh] flex-col rounded-t-3xl bg-popover pb-[max(env(safe-area-inset-bottom),0.75rem)] text-popover-foreground shadow-2xl outline-none"
                >
                    <div className="mx-auto mt-2.5 h-1.5 w-10 shrink-0 rounded-full bg-muted-foreground/25" aria-hidden="true" />
                    <DialogPrimitive.Title className="px-5 pb-2 pt-3 text-base font-semibold">{title}</DialogPrimitive.Title>
                    {searchable && (
                        <div className="px-4 pb-2">
                            <div className={cn(FIELD_BOX, 'h-11 border-transparent bg-muted')}>
                                <MagnifyingGlassIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
                                <input
                                    type="search"
                                    value={query}
                                    onChange={(event) => setQuery(event.target.value)}
                                    placeholder={t('common.search')}
                                    aria-label={t('ui.searchOptions')}
                                    className="h-full w-full min-w-0 bg-transparent outline-none placeholder:text-muted-foreground"
                                />
                            </div>
                        </div>
                    )}
                    <ul role="listbox" aria-label={title} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2">
                        {shown.length === 0 ? (
                            <li className="px-3 py-4 text-sm text-muted-foreground">{t('ui.noResults')}</li>
                        ) : shown.map((item) => {
                            const isSelected = item.key === selectedKey;
                            return (
                                <li key={item.key} role="option" aria-selected={isSelected}>
                                    <button
                                        type="button"
                                        disabled={disabledKeys?.has(item.key)}
                                        onClick={() => { setQuery(''); onChoose(item); }}
                                        className={cn(
                                            'flex min-h-12 w-full items-center justify-between gap-3 rounded-xl px-3 text-left text-[15px] transition-colors active:bg-accent disabled:opacity-40',
                                            isSelected && 'bg-primary/10 font-medium text-primary',
                                        )}
                                    >
                                        <span className="min-w-0 truncate">{item.label}</span>
                                        {isSelected && <CheckIcon className="h-5 w-5 shrink-0" />}
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                </DialogPrimitive.Content>
            </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
    );
}

// Field-looking button that opens the PickerSheet.
function SheetTrigger({ id, height, label, placeholder, isDisabled, ariaLabel, onOpen, onClear, className }) {
    const t = useT();
    return (
        <div className={cn(FIELD_BOX, height, isDisabled && 'opacity-50', className)}>
            <button
                type="button"
                id={id}
                aria-haspopup="dialog"
                aria-label={ariaLabel}
                disabled={isDisabled}
                onClick={onOpen}
                className="flex h-full min-w-0 flex-1 items-center text-left outline-none"
            >
                <span className={cn('truncate', !label && 'text-muted-foreground')}>{label || placeholder}</span>
            </button>
            {onClear && label && !isDisabled ? (
                <button type="button" aria-label={t('ui.clearSelection')} onClick={onClear} className="-mr-1 p-1 text-muted-foreground">
                    <XMarkIcon className="h-4 w-4" />
                </button>
            ) : null}
            <ChevronDownIcon className="h-4 w-4 shrink-0 opacity-60" aria-hidden="true" />
        </div>
    );
}

// ── Select ────────────────────────────────────────────────────────
export function SelectItem() { return null; }

export function Select({
    label, description, placeholder, selectedKeys, onSelectionChange, disabledKeys, children, className,
    size = 'md', isRequired, isDisabled, 'aria-label': ariaLabel, variant: _variant, classNames: _classNames, triggerClassName,
    startContent: _startContent, ...rest
}) {
    const items = collectItems(children);
    const disabled = new Set(toKeyArray(disabledKeys));
    const current = toKeyArray(selectedKeys)[0];
    const value = current && items.some((item) => item.key === current) ? current : undefined;
    const height = size === 'sm' ? 'h-9' : size === 'lg' ? 'h-12' : 'h-11';
    const triggerId = useFieldId(rest.id);
    const isMobile = useIsMobile();
    const [sheetOpen, setSheetOpen] = React.useState(false);
    if (isMobile) {
        const selected = items.find((item) => item.key === value);
        const title = (typeof label === 'string' && label) || ariaLabel || placeholder || 'Select';
        return (
            <div className={cn('flex w-full flex-col gap-1.5', className)}>
                {label && <label htmlFor={triggerId} className={LABEL}>{label}{isRequired && <span className="text-destructive"> *</span>}</label>}
                <SheetTrigger
                    id={triggerId}
                    className={triggerClassName}
                    height={height}
                    label={selected ? selected.label : ''}
                    placeholder={placeholder}
                    isDisabled={isDisabled}
                    ariaLabel={ariaLabel || (typeof label === 'string' ? label : undefined)}
                    onOpen={() => setSheetOpen(true)}
                />
                <PickerSheet
                    open={sheetOpen}
                    onOpenChange={setSheetOpen}
                    title={title}
                    items={items}
                    selectedKey={value}
                    disabledKeys={disabled}
                    searchable={items.length > 8}
                    filter={defaultContains}
                    onChoose={(item) => { onSelectionChange?.(new Set([item.key])); setSheetOpen(false); }}
                />
                {description && <p className="text-xs text-muted-foreground">{description}</p>}
            </div>
        );
    }
    return (
        <div className={cn('flex w-full flex-col gap-1.5', className)}>
            {label && <label htmlFor={triggerId} className={LABEL}>{label}{isRequired && <span className="text-destructive"> *</span>}</label>}
            <SelectPrimitive.Root value={value} onValueChange={(next) => onSelectionChange?.(new Set([next]))} disabled={isDisabled}>
                <SelectPrimitive.Trigger
                    id={triggerId}
                    aria-label={ariaLabel || (typeof label === 'string' ? label : undefined)}
                    className={cn(FIELD_BOX, height, 'justify-between text-left data-[placeholder]:text-muted-foreground', triggerClassName)}
                >
                    <span className="min-w-0 truncate"><SelectPrimitive.Value placeholder={placeholder} /></span>
                    <SelectPrimitive.Icon><ChevronDownIcon className="h-4 w-4 opacity-60" /></SelectPrimitive.Icon>
                </SelectPrimitive.Trigger>
                <SelectPrimitive.Portal>
                    <SelectPrimitive.Content
                        position="popper"
                        sideOffset={4}
                        className="pop-motion z-[200] max-h-[min(24rem,var(--radix-select-content-available-height))] min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-2xl border border-border bg-popover text-popover-foreground shadow-xl"
                    >
                        <SelectPrimitive.Viewport className="p-1">
                            {items.map((item) => (
                                <SelectPrimitive.Item
                                    key={item.key}
                                    value={item.key}
                                    textValue={item.textValue}
                                    disabled={disabled.has(item.key)}
                                    className="relative flex cursor-default select-none items-center rounded-lg py-2 pl-8 pr-2 text-sm outline-none data-[disabled]:opacity-50 data-[highlighted]:bg-accent"
                                >
                                    <span className="absolute left-2 flex h-4 w-4 items-center justify-center">
                                        <SelectPrimitive.ItemIndicator><CheckIcon className="h-4 w-4" /></SelectPrimitive.ItemIndicator>
                                    </span>
                                    <SelectPrimitive.ItemText>{item.label}</SelectPrimitive.ItemText>
                                </SelectPrimitive.Item>
                            ))}
                        </SelectPrimitive.Viewport>
                    </SelectPrimitive.Content>
                </SelectPrimitive.Portal>
            </SelectPrimitive.Root>
            {description && <p className="text-xs text-muted-foreground">{description}</p>}
        </div>
    );
}

// ── Autocomplete (combobox with pluggable filter, e.g. viFilter) ───
export function AutocompleteItem() { return null; }

const defaultContains = (text, query) => text.toLowerCase().includes(query.toLowerCase());

export function Autocomplete({
    label, placeholder, selectedKey, onSelectionChange, defaultFilter = defaultContains, children, className,
    size = 'md', isRequired, isDisabled, 'aria-label': ariaLabel, variant: _variant,
}) {
    const t = useT();
    const items = collectItems(children);
    const selected = items.find((item) => item.key === (selectedKey == null ? null : String(selectedKey))) || null;
    const [query, setQuery] = React.useState(null); // null = not typing, show selected label
    const [open, setOpen] = React.useState(false);
    const [active, setActive] = React.useState(0);
    const inputRef = React.useRef(null);
    const anchorRef = React.useRef(null);
    const listId = useFieldId();
    const inputId = useFieldId();

    const filtered = query ? items.filter((item) => defaultFilter(item.textValue, query)) : items;
    const height = size === 'sm' ? 'h-9' : size === 'lg' ? 'h-12' : 'h-11';
    const isMobile = useIsMobile();

    const choose = (item) => {
        onSelectionChange?.(item ? item.key : null);
        setQuery(null);
        setOpen(false);
    };

    const onKeyDown = (event) => {
        if (event.key === 'ArrowDown') { event.preventDefault(); setOpen(true); setActive((i) => Math.min(i + 1, filtered.length - 1)); }
        else if (event.key === 'ArrowUp') { event.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
        else if (event.key === 'Enter' && open) { event.preventDefault(); if (filtered[active]) choose(filtered[active]); }
        else if (event.key === 'Escape' && open) { event.preventDefault(); event.stopPropagation(); setOpen(false); setQuery(null); }
    };

    if (isMobile) {
        const title = (typeof label === 'string' && label) || ariaLabel || placeholder || 'Select';
        return (
            <div className={cn('flex w-full flex-col gap-1.5', className)}>
                {label && <label htmlFor={inputId} className={LABEL}>{label}{isRequired && <span className="text-destructive"> *</span>}</label>}
                <SheetTrigger
                    id={inputId}
                    height={height}
                    label={selected ? selected.textValue : ''}
                    placeholder={placeholder}
                    isDisabled={isDisabled}
                    ariaLabel={ariaLabel || (typeof label === 'string' ? label : placeholder)}
                    onOpen={() => setOpen(true)}
                    onClear={() => choose(null)}
                />
                <PickerSheet
                    open={open}
                    onOpenChange={setOpen}
                    title={title}
                    items={items}
                    selectedKey={selected?.key}
                    searchable={items.length > 6}
                    filter={defaultFilter}
                    onChoose={choose}
                />
            </div>
        );
    }

    return (
        <div className={cn('flex w-full flex-col gap-1.5', className)}>
            {label && <label htmlFor={inputId} className={LABEL}>{label}{isRequired && <span className="text-destructive"> *</span>}</label>}
            <PopoverPrimitive.Root open={open && !isDisabled} onOpenChange={setOpen}>
                <PopoverPrimitive.Anchor asChild>
                    <div ref={anchorRef} className={cn(FIELD_BOX, height, isDisabled && 'opacity-50')}>
                        <input
                            ref={inputRef}
                            id={inputId}
                            role="combobox"
                            aria-expanded={open}
                            aria-controls={listId}
                            aria-autocomplete="list"
                            aria-label={ariaLabel || (typeof label === 'string' ? label : placeholder)}
                            aria-required={isRequired || undefined}
                            disabled={isDisabled}
                            placeholder={placeholder}
                            value={query ?? selected?.textValue ?? ''}
                            onChange={(event) => { setQuery(event.target.value); setActive(0); setOpen(true); }}
                            onClick={() => setOpen(true)}
                            onFocus={(event) => event.target.select()}
                            onBlur={() => setQuery(null)}
                            onKeyDown={onKeyDown}
                            className="h-full w-full min-w-0 bg-transparent outline-none placeholder:text-muted-foreground"
                        />
                        {selected && !isDisabled ? (
                            <button type="button" aria-label={t('ui.clearSelection')} tabIndex={-1} onClick={() => choose(null)} className="text-muted-foreground hover:text-foreground">
                                <XMarkIcon className="h-4 w-4" />
                            </button>
                        ) : null}
                        <ChevronDownIcon className="h-4 w-4 shrink-0 opacity-60" aria-hidden="true" />
                    </div>
                </PopoverPrimitive.Anchor>
                <PopoverPrimitive.Portal>
                    <PopoverPrimitive.Content
                        align="start"
                        sideOffset={4}
                        onOpenAutoFocus={(event) => event.preventDefault()}
                        onInteractOutside={(event) => { if (anchorRef.current?.contains(event.target)) event.preventDefault(); }}
                        className="pop-motion z-[200] w-[var(--radix-popover-trigger-width)] rounded-2xl border border-border bg-popover p-1.5 text-popover-foreground shadow-xl"
                    >
                        <ul
                            id={listId}
                            role="listbox"
                            className="max-h-64 overflow-y-auto overscroll-contain"
                            onWheel={(event) => event.stopPropagation()}
                            onTouchMove={(event) => event.stopPropagation()}
                        >
                            {filtered.length === 0 ? (
                                <li className="px-2 py-2 text-sm text-muted-foreground">{t('ui.noResults')}</li>
                            ) : filtered.map((item, index) => (
                                <li
                                    key={item.key}
                                    role="option"
                                    aria-selected={item.key === selected?.key}
                                    onMouseDown={(event) => event.preventDefault()}
                                    onMouseEnter={() => setActive(index)}
                                    ref={index === active ? (node) => node?.scrollIntoView?.({ block: 'nearest' }) : undefined}
                                    onClick={() => choose(item)}
                                    className={cn(
                                        'flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-sm',
                                        index === active && 'bg-accent',
                                    )}
                                >
                                    <span className="min-w-0 truncate">{item.label}</span>
                                    {item.key === selected?.key && <CheckIcon className="h-4 w-4 shrink-0" />}
                                </li>
                            ))}
                        </ul>
                    </PopoverPrimitive.Content>
                </PopoverPrimitive.Portal>
            </PopoverPrimitive.Root>
        </div>
    );
}

// ── Chip ──────────────────────────────────────────────────────────
const CHIP_COLOR = {
    primary: 'bg-primary/10 text-primary',
    success: 'bg-success/10 text-success',
    danger: 'bg-destructive/10 text-destructive',
    warning: 'bg-warning/10 text-warning',
    secondary: 'bg-secondary text-secondary-foreground',
    default: 'bg-secondary text-secondary-foreground',
};
const CHIP_SOLID = {
    primary: 'bg-primary text-primary-foreground',
    success: 'bg-success text-success-foreground',
    danger: 'bg-destructive text-destructive-foreground',
    warning: 'bg-warning text-white',
    secondary: 'bg-secondary text-secondary-foreground',
    default: 'bg-secondary text-secondary-foreground',
};
export function Chip({ color = 'default', variant = 'flat', size = 'md', startContent, className, style, children, ...rest }) {
    const palette = variant === 'solid' ? CHIP_SOLID : CHIP_COLOR;
    return (
        <span
            style={style}
            className={cn(
                'inline-flex items-center gap-1 whitespace-nowrap rounded-full font-medium',
                size === 'sm' ? 'h-6 px-2 text-xs' : 'h-7 px-2.5 text-xs',
                variant === 'bordered' ? 'border border-border' : (palette[color] || palette.default),
                className,
            )}
            {...rest}
        >
            {startContent}
            {children}
        </span>
    );
}

// ── Progress ──────────────────────────────────────────────────────
export const TONE_VAR = { primary: 'var(--primary)', 'primary-2': 'var(--primary-2)', success: 'var(--success)', warning: 'var(--warning)', danger: 'var(--destructive)', default: 'var(--muted-foreground)', white: '#ffffff' };
export function Progress({ value = 0, maxValue = 100, color = 'primary', size = 'md', className, 'aria-label': ariaLabel }) {
    const pct = Math.max(0, Math.min(100, (Number(value) / Number(maxValue || 100)) * 100));
    return (
        <div
            role="progressbar"
            aria-label={ariaLabel}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(pct)}
            className={cn('w-full rounded-full bg-foreground/[0.07] p-px', size === 'sm' ? 'h-2' : size === 'lg' ? 'h-3.5' : 'h-2.5', className)}
        >
            <div
                className={cn('bar-fill bar-grow h-full rounded-full transition-[width] duration-500 ease-[var(--ease-out)]', pct > 0 && 'min-w-1.5')}
                style={{ width: `${pct}%`, '--bar': TONE_VAR[color] || TONE_VAR.primary }}
            />
        </div>
    );
}

// ── Tabs (segmented control; no panels are used in this app) ───────
export function Tab() { return null; }

export function Tabs({ selectedKey, onSelectionChange, children, size = 'md', className, 'aria-label': ariaLabel }) {
    const items = collectItems(children);
    const listRef = React.useRef(null);
    // the selected pill springs over to the new tab instead of jumping
    const pillRef = useSlidingIndicator(listRef, '[aria-selected="true"]', [String(selectedKey), items.length, size]);
    return (
        <div ref={listRef} role="tablist" aria-label={ariaLabel} className={cn('relative inline-flex items-center gap-1 rounded-full bg-muted p-1', className)}>
            <span ref={pillRef} aria-hidden="true" className="pointer-events-none absolute left-0 top-0 rounded-full bg-raised opacity-0 shadow-sm" />
            {items.map((item) => {
                const isSelected = String(selectedKey) === item.key;
                return (
                    <button
                        key={item.key}
                        type="button"
                        role="tab"
                        aria-selected={isSelected}
                        aria-label={item.props['aria-label']}
                        title={typeof item.props.title === 'string' ? undefined : (item.props['aria-label'] || item.key)}
                        onClick={() => onSelectionChange?.(item.key)}
                        className={cn(
                            'relative z-[1] inline-flex items-center justify-center gap-2 rounded-full px-3.5 font-medium transition-colors',
                            size === 'sm' ? 'h-7 text-xs' : size === 'lg' ? 'h-10 text-base' : 'h-8 text-sm',
                            isSelected ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
                            item.props.className,
                        )}
                    >
                        {item.props.title}
                    </button>
                );
            })}
        </div>
    );
}

// ── Tooltip → native title (hint text only) ───────────────────────
export function Tooltip({ content, children }) {
    if (typeof content === 'string' && React.isValidElement(children)) {
        return React.cloneElement(children, { title: children.props.title ?? content, 'aria-label': children.props['aria-label'] ?? content });
    }
    return children;
}

// ── Skeleton / Card ───────────────────────────────────────────────
export function Skeleton({ className, children }) {
    return <div className={cn('animate-pulse rounded-md bg-muted', className)}>{children && <div className="invisible">{children}</div>}</div>;
}

export function Card({ className, children, ...rest }) {
    return <div className={cn('rounded-3xl bg-card text-card-foreground', className)} {...rest}>{children}</div>;
}

// ── Modal ─────────────────────────────────────────────────────────
const MODAL_SIZE = { xs: 'sm:max-w-xs', sm: 'sm:max-w-sm', md: 'sm:max-w-lg', lg: 'sm:max-w-2xl', xl: 'sm:max-w-3xl', '2xl': 'sm:max-w-4xl', '3xl': 'sm:max-w-5xl', '4xl': 'sm:max-w-6xl', '5xl': 'sm:max-w-6xl', full: 'sm:max-w-[calc(100vw-2rem)]' };

export function Modal({ isOpen, onOpenChange, onClose, size = 'md', isDismissable = true, children }) {
    const t = useT();
    const close = () => { onOpenChange?.(false); onClose?.(); };
    return (
        <DialogPrimitive.Root open={!!isOpen} onOpenChange={(open) => { if (!open) close(); }}>
            <DialogPrimitive.Portal>
                <DialogPrimitive.Overlay className="overlay-motion fixed inset-0 z-[100] bg-black/50 backdrop-blur-sm dark:bg-black/70" />
                <DialogPrimitive.Content
                    aria-describedby={undefined}
                    onOpenAutoFocus={(event) => { event.preventDefault(); event.target?.focus?.({ preventScroll: true }); }}
                    onInteractOutside={(event) => { if (!isDismissable) event.preventDefault(); }}
                    onEscapeKeyDown={(event) => { if (!isDismissable) event.preventDefault(); }}
                    className={cn(
                        // phones: full-width sheet from the bottom; tablets and up: centred dialog
                        'sheet-in dialog-motion fixed inset-x-0 bottom-0 z-[100] flex max-h-[94dvh] w-full flex-col rounded-t-3xl pb-[env(safe-area-inset-bottom)]',
                        'sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:max-h-[90vh] sm:w-[calc(100vw-2rem)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl sm:pb-0',
                        'bg-popover text-popover-foreground shadow-2xl outline-none dark:border dark:border-white/10',
                        MODAL_SIZE[size] || MODAL_SIZE.md,
                    )}
                >
                    <div className="mx-auto mt-2.5 h-1.5 w-10 shrink-0 rounded-full bg-muted-foreground/25 sm:hidden" aria-hidden="true" />
                    {typeof children === 'function' ? children(close) : children}
                    {isDismissable && (
                        <DialogPrimitive.Close className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full bg-muted text-muted-foreground hover:text-foreground sm:right-5 sm:top-5" aria-label={t('common.close')}>
                            <XMarkIcon className="h-5 w-5" />
                        </DialogPrimitive.Close>
                    )}
                </DialogPrimitive.Content>
            </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
    );
}

export function ModalContent({ children }) {
    return <>{children}</>;
}
export function ModalHeader({ className, children }) {
    return <DialogPrimitive.Title className={cn('px-5 pt-3 pb-2 pr-14 text-lg font-semibold tracking-tight sm:px-6 sm:pt-6 sm:text-xl', className)}>{children}</DialogPrimitive.Title>;
}
export function ModalBody({ className, children }) {
    return <div className={cn('flex-1 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6', className)}>{children}</div>;
}
export function ModalFooter({ className, children }) {
    return <div className={cn('flex items-center justify-end gap-2 px-5 pb-5 pt-2 sm:px-6 sm:pb-6', className)}>{children}</div>;
}

// ── Table (static children or items + render function) ────────────
export function Table({ removeWrapper: _removeWrapper, className, style, children, 'aria-label': ariaLabel }) {
    return (
        <div className="w-full overflow-x-auto">
            <table aria-label={ariaLabel} style={style} className={cn('w-full caption-bottom text-sm', className)}>{children}</table>
        </div>
    );
}
export function TableHeader({ className, children }) {
    return <thead className={className}><tr className="border-b border-border">{children}</tr></thead>;
}
export function TableColumn({ className, children, width }) {
    return <th style={width ? { width } : undefined} className={cn('h-11 bg-muted px-3 text-left align-middle text-xs font-semibold text-muted-foreground whitespace-nowrap', className)}>{children}</th>;
}
export function TableBody({ items, children, isLoading, loadingContent, emptyContent }) {
    const rows = items && typeof children === 'function' ? items.map((item) => children(item)) : React.Children.toArray(children);
    let content = rows;
    if (rows.length === 0) {
        const fallback = isLoading ? (loadingContent || <Spinner className="mx-auto block" />) : emptyContent;
        content = fallback ? <tr><td colSpan={100} className="px-3 py-6 text-center">{fallback}</td></tr> : null;
    }
    return <tbody className="[&_tr:last-child]:border-0">{content}</tbody>;
}
export function TableRow({ className, children, ...rest }) {
    return <tr className={cn('border-b border-border transition-colors hover:bg-muted/50', className)} {...rest}>{children}</tr>;
}
export function TableCell({ className, children, colSpan }) {
    return <td colSpan={colSpan} className={cn('px-3 py-3 align-middle', className)}>{children}</td>;
}

// ── Pagination ────────────────────────────────────────────────────
export function Pagination({ total, page, onChange }) {
    const t = useT();
    if (!total || total < 2) return null;
    return (
        <nav aria-label={t('ui.pagination')} className="flex items-center gap-2">
            <Button isIconOnly size="sm" variant="bordered" aria-label={t('ui.prevPage')} isDisabled={page <= 1} onPress={() => onChange?.(page - 1)}>
                <ChevronLeftIcon className="h-4 w-4" />
            </Button>
            <span className="min-w-20 text-center text-sm tabular-nums text-muted-foreground">{page} / {total}</span>
            <Button isIconOnly size="sm" variant="bordered" aria-label={t('ui.nextPage')} isDisabled={page >= total} onPress={() => onChange?.(page + 1)}>
                <ChevronRightIcon className="h-4 w-4" />
            </Button>
        </nav>
    );
}

// ── useDisclosure ─────────────────────────────────────────────────
export function useDisclosure(initial = false) {
    const [isOpen, setIsOpen] = React.useState(initial);
    const onOpen = React.useCallback(() => setIsOpen(true), []);
    const onClose = React.useCallback(() => setIsOpen(false), []);
    const onOpenChange = React.useCallback((next) => setIsOpen((prev) => (typeof next === 'boolean' ? next : !prev)), []);
    return { isOpen, onOpen, onClose, onOpenChange };
}

// ── Popover (used by DatePicker) ──────────────────────────────────
export function Popover({ isOpen, onOpenChange, children }) {
    return <PopoverPrimitive.Root open={isOpen} onOpenChange={onOpenChange}>{children}</PopoverPrimitive.Root>;
}
export const PopoverTrigger = (props) => <PopoverPrimitive.Trigger asChild {...props} />;
export function PopoverContent({ className, children, align = 'start', sideOffset = 4 }) {
    return (
        <PopoverPrimitive.Portal>
            <PopoverPrimitive.Content align={align} sideOffset={sideOffset} className={cn('pop-motion z-[200] rounded-lg border border-border bg-popover text-popover-foreground shadow-lg outline-none', className)}>
                {children}
            </PopoverPrimitive.Content>
        </PopoverPrimitive.Portal>
    );
}
