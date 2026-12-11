import { useCallback } from 'react';
import { format } from 'date-fns';
import { vi as viLocale } from 'date-fns/locale';
import { useSettingsStore } from '@/stores/settingsStore';
import translations from '@/lib/i18n';

function lookup(lang, parts) {
    let val = translations[lang];
    for (const p of parts) {
        val = val?.[p];
        if (val === undefined) return undefined;
    }
    return val;
}

// Translate a dot key for the given language, falling back to English, then to the key.
// `{name}` placeholders are filled from vars.
export function translate(language, key, vars) {
    const parts = key.split('.');
    const val = lookup(language, parts) ?? lookup('en', parts) ?? key;
    if (!vars || typeof val !== 'string') return val;
    return val.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));
}

// Returns t(key, vars?) bound to the current language, e.g. t('nav.dashboard')
export function useT() {
    const language = useSettingsStore((s) => s.language);
    return (key, vars) => translate(language, key, vars);
}

// Vietnamese reads dates as numbers ("Tháng 12/2026", "13/06/2026") rather than
// date-fns' spelled-out "Tháng Mười Hai" / "13 thg 6", so English patterns map here.
const VI_PATTERNS = {
    LLLL: "'Tháng' M",
    'LLLL yyyy': "'Tháng' M/yyyy",
    'MMM yy': "'T'M/yy",
    'd MMM': 'd/M',
    'd MMM yyyy': 'dd/MM/yyyy',
    'EEEE, d MMM': 'EEEE, d/M',
};

export function formatDateFor(language, date, pattern) {
    if (language !== 'vi') return format(date, pattern);
    return format(date, VI_PATTERNS[pattern] ?? pattern, { locale: viLocale });
}

// Returns fmtDate(date, englishPattern) for the current language.
export function useDateFormat() {
    const language = useSettingsStore((s) => s.language);
    return useCallback((date, pattern) => formatDateFor(language, date, pattern), [language]);
}
// Format a currency amount based on user settings — NO conversion, raw storage
export function useFormatAmount() {
    const { currency } = useSettingsStore();
    return (amount) => {
        if (amount === null || amount === undefined) return '—';
        const num = Number(amount);
        if (currency === 'VND') {
            return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(Math.round(num));
        }
        return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(num);
    };
}
