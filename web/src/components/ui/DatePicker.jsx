import React, { useState, useMemo } from 'react';
import { Popover, PopoverTrigger, PopoverContent, useIsMobile } from "@/components/ui/compat";
import { useSettingsStore } from '@/stores/settingsStore';
import { ChevronLeftIcon, ChevronRightIcon, CalendarDaysIcon } from '@heroicons/react/24/outline';

const LABELS = {
    vi: {
        MONTHS: ['Th.1','Th.2','Th.3','Th.4','Th.5','Th.6','Th.7','Th.8','Th.9','Th.10','Th.11','Th.12'],
        MONTHS_FULL: ['Tháng 1','Tháng 2','Tháng 3','Tháng 4','Tháng 5','Tháng 6','Tháng 7','Tháng 8','Tháng 9','Tháng 10','Tháng 11','Tháng 12'],
        DAYS: ['T2','T3','T4','T5','T6','T7','CN'],
        placeholderText: 'Chọn ngày...',
        today: 'Hôm nay',
    },
    en: {
        MONTHS: ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],
        MONTHS_FULL: ['January','February','March','April','May','June','July','August','September','October','November','December'],
        DAYS: ['Mo','Tu','We','Th','Fr','Sa','Su'],
        placeholderText: 'Pick a date...',
        today: 'Today',
    },
};

function parseValue(value) {
    if (!value) return null;
    try {
        const s = value.split('T')[0];
        const [y, m, d] = s.split('-').map(Number);
        if (!isNaN(y) && !isNaN(m) && !isNaN(d)) return { year: y, month: m - 1, day: d };
    } catch {
        return null;
    }
    return null;
}

export function DatePicker({ value, onChange, label, error, className = '' }) {
    const language = useSettingsStore((st) => st.language);
    const { MONTHS, MONTHS_FULL, DAYS, placeholderText, today: todayLabel } = LABELS[language] || LABELS.en;
    const parsed = useMemo(() => parseValue(value), [value]);
    const today = new Date();

    const isMobile = useIsMobile();
    const [open, setOpen] = useState(false);
    const [view, setView] = useState('day');
    const [cursor, setCursor] = useState({ year: today.getFullYear(), month: today.getMonth() });
    const [decadeStart, setDecadeStart] = useState(Math.floor(today.getFullYear() / 10) * 10);
    const [direction, setDirection] = useState(0); // -1 back, 1 forward: which way the grid slides in
    const shiftMonth = (delta) => {
        setDirection(delta);
        setCursor((c) => {
            const m = c.month + delta;
            return { year: c.year + Math.floor(m / 12), month: ((m % 12) + 12) % 12 };
        });
    };

    const handleOpen = () => {
        const y = parsed?.year ?? today.getFullYear();
        const m = parsed?.month ?? today.getMonth();
        setCursor({ year: y, month: m });
        setDecadeStart(Math.floor(y / 10) * 10);
        setView('day');
        setOpen(true);
    };

    const calendarDays = useMemo(() => {
        const { year, month } = cursor;
        const firstDow = new Date(year, month, 1).getDay();
        const offset = (firstDow + 6) % 7;
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        const daysInPrev = new Date(year, month, 0).getDate();
        const prevM = month === 0 ? 11 : month - 1;
        const prevY = month === 0 ? year - 1 : year;
        const nextM = month === 11 ? 0 : month + 1;
        const nextY = month === 11 ? year + 1 : year;
        const days = [];
        for (let i = offset - 1; i >= 0; i--) days.push({ day: daysInPrev - i, month: prevM, year: prevY, cur: false });
        for (let d = 1; d <= daysInMonth; d++) days.push({ day: d, month, year, cur: true });
        while (days.length < 42) { const d = days.length - offset - daysInMonth + 1; days.push({ day: d, month: nextM, year: nextY, cur: false }); }
        return days;
    }, [cursor]);

    const selectDay = ({ day, month, year }) => {
        onChange(`${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`);
        setOpen(false);
    };

    const isSel = (d, m, y) => parsed && parsed.day === d && parsed.month === m && parsed.year === y;
    const isTdy = (d, m, y) => today.getDate() === d && today.getMonth() === m && today.getFullYear() === y;

    const displayValue = parsed
        ? `${String(parsed.day).padStart(2, '0')}/${String(parsed.month + 1).padStart(2, '0')}/${parsed.year}`
        : '';

    const navBtn = 'flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground';
    const headBtn = 'rounded-full px-3 py-1 text-sm font-semibold text-foreground transition-colors hover:bg-muted';
    const cellBase = 'relative flex items-center justify-center rounded-full text-sm tabular-nums transition-[background-color,color,transform] duration-150 active:scale-95';
    const pickClass = (selected, isToday, muted = false) => selected
        ? 'bg-primary font-semibold text-primary-foreground shadow-sm'
        : isToday
            ? 'font-semibold text-primary hover:bg-primary/10'
            : muted
                ? 'text-muted-foreground/50 hover:bg-muted'
                : 'text-foreground hover:bg-muted';

    // Phones: the OS date wheel/calendar is faster than a 360px popover that
    // barely fits the screen.
    if (isMobile) {
        return (
            <div className={`space-y-1.5 ${className}`}>
                {label && <label className="text-sm font-medium text-foreground">{label}</label>}
                <div className="relative flex h-11 w-full items-center rounded-xl border border-input bg-field px-3.5 focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/25">
                    <span className={`pointer-events-none truncate ${displayValue ? 'text-foreground' : 'text-muted-foreground'}`}>{displayValue || placeholderText}</span>
                    <CalendarDaysIcon className="pointer-events-none ml-auto h-4 w-4 shrink-0 text-muted-foreground" />
                    <input
                        type="date"
                        aria-label={label || 'Date'}
                        value={parsed ? `${parsed.year}-${String(parsed.month + 1).padStart(2, '0')}-${String(parsed.day).padStart(2, '0')}` : ''}
                        onChange={(event) => event.target.value && onChange(event.target.value)}
                        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                    />
                </div>
                {error && <p role="alert" className="text-xs font-medium text-destructive">{error}</p>}
            </div>
        );
    }

    return (
        <div className={`space-y-1.5 ${className}`}>
            {label && <label className="text-sm font-medium text-foreground">{label}</label>}
            <Popover isOpen={open} onOpenChange={setOpen} placement="bottom-start" offset={4}>
                <PopoverTrigger>
                    <button
                        type="button"
                        onClick={handleOpen}
                        className="flex h-11 w-full items-center justify-between gap-2 rounded-xl border border-input bg-field px-3.5 text-left transition-colors hover:border-ring/50 focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25"
                    >
                        <span className={`text-sm tabular-nums ${displayValue ? 'text-foreground' : 'text-muted-foreground'}`}>
                            {displayValue || placeholderText}
                        </span>
                        <CalendarDaysIcon className="h-4 w-4 text-muted-foreground shrink-0" />
                    </button>
                </PopoverTrigger>

                <PopoverContent className="w-[19rem] overflow-hidden rounded-2xl p-3 shadow-xl">
                    {view === 'day' && (
                        <div>
                            <div className="mb-2 flex items-center justify-between">
                                <button type="button" aria-label="Previous month" className={navBtn} onClick={() => shiftMonth(-1)}>
                                    <ChevronLeftIcon className="h-4 w-4" />
                                </button>
                                <button type="button" className={headBtn} onClick={() => setView('month')}>
                                    {MONTHS_FULL[cursor.month]} {cursor.year}
                                </button>
                                <button type="button" aria-label="Next month" className={navBtn} onClick={() => shiftMonth(1)}>
                                    <ChevronRightIcon className="h-4 w-4" />
                                </button>
                            </div>
                            <div className="grid grid-cols-7 pb-1">
                                {DAYS.map((d) => <div key={d} className="flex h-7 items-center justify-center text-[11px] font-medium text-muted-foreground">{d}</div>)}
                            </div>
                            <div
                                key={`${cursor.year}-${cursor.month}`}
                                className="grid grid-cols-7 gap-y-0.5"
                                style={{ animation: direction ? `${direction > 0 ? 'cal-next' : 'cal-prev'} 0.22s var(--ease-out)` : undefined }}
                            >
                                {calendarDays.map((cell, i) => {
                                    const selected = isSel(cell.day, cell.month, cell.year);
                                    const isToday = isTdy(cell.day, cell.month, cell.year);
                                    return (
                                        <button
                                            key={i}
                                            type="button"
                                            onClick={() => selectDay(cell)}
                                            aria-pressed={selected}
                                            className={`${cellBase} mx-auto h-9 w-9 ${pickClass(selected, isToday, !cell.cur)}`}
                                        >
                                            {cell.day}
                                            {isToday && !selected && <span className="absolute bottom-1 h-1 w-1 rounded-full bg-primary" aria-hidden="true" />}
                                        </button>
                                    );
                                })}
                            </div>
                            <div className="mt-2 flex justify-end border-t border-border pt-2">
                                <button
                                    type="button"
                                    className="rounded-full px-3 py-1.5 text-xs font-medium text-primary transition-colors hover:bg-primary/10"
                                    onClick={() => selectDay({ day: today.getDate(), month: today.getMonth(), year: today.getFullYear() })}
                                >
                                    {todayLabel}
                                </button>
                            </div>
                        </div>
                    )}

                    {view === 'month' && (
                        <div className="page-in">
                            <div className="mb-2 flex items-center justify-between">
                                <button type="button" aria-label="Previous year" className={navBtn} onClick={() => setCursor(c => ({ ...c, year: c.year - 1 }))}><ChevronLeftIcon className="h-4 w-4" /></button>
                                <button type="button" className={headBtn} onClick={() => { setDecadeStart(Math.floor(cursor.year / 10) * 10); setView('year'); }}>{cursor.year}</button>
                                <button type="button" aria-label="Next year" className={navBtn} onClick={() => setCursor(c => ({ ...c, year: c.year + 1 }))}><ChevronRightIcon className="h-4 w-4" /></button>
                            </div>
                            <div className="grid grid-cols-3 gap-1.5">
                                {MONTHS.map((m, i) => (
                                    <button key={i} type="button"
                                        onClick={() => { setDirection(0); setCursor(c => ({ ...c, month: i })); setView('day'); }}
                                        className={`${cellBase} h-11 ${pickClass(parsed && parsed.month === i && parsed.year === cursor.year, today.getMonth() === i && today.getFullYear() === cursor.year)}`}
                                    >{m}</button>
                                ))}
                            </div>
                        </div>
                    )}

                    {view === 'year' && (
                        <div className="page-in">
                            <div className="mb-2 flex items-center justify-between">
                                <button type="button" aria-label="Previous years" className={navBtn} onClick={() => setDecadeStart(d => d - 12)}><ChevronLeftIcon className="h-4 w-4" /></button>
                                <span className="text-sm font-semibold text-muted-foreground">{decadeStart} – {decadeStart + 11}</span>
                                <button type="button" aria-label="Next years" className={navBtn} onClick={() => setDecadeStart(d => d + 12)}><ChevronRightIcon className="h-4 w-4" /></button>
                            </div>
                            <div className="grid grid-cols-3 gap-1.5">
                                {Array.from({ length: 12 }, (_, i) => decadeStart + i).map(y => (
                                    <button key={y} type="button"
                                        onClick={() => { setCursor(c => ({ ...c, year: y })); setView('month'); }}
                                        className={`${cellBase} h-11 ${pickClass(parsed?.year === y, today.getFullYear() === y)}`}
                                    >{y}</button>
                                ))}
                            </div>
                        </div>
                    )}
                </PopoverContent>
            </Popover>
            {error && <p role="alert" className="text-xs font-medium text-destructive">{error}</p>}
        </div>
    );
}
