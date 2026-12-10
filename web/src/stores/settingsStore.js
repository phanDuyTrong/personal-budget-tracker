import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const ACCENT_COLORS = [
    { name: 'Coral', value: '#FF5722' },
    { name: 'Indigo', value: '#6366f1' },
    { name: 'Purple', value: '#a855f7' },
    { name: 'Blue', value: '#3b82f6' },
    { name: 'Teal', value: '#14b8a6' },
    { name: 'Green', value: '#22c55e' },
    { name: 'Orange', value: '#f97316' },
    { name: 'Rose', value: '#f43f5e' },
    { name: 'Pink', value: '#ec4899' },
];

export function applyAccentColor(color) {
    const root = document.documentElement.style;
    root.setProperty('--primary', color);
    root.setProperty('--ring', color);
    root.setProperty('--chart-1', color);
}

// Radix Colors neutral scales (index.css maps --n-1..12 from html[data-gray]).
export const GRAY_SCALES = [
    { value: 'gray', name: 'Gray' },
    { value: 'mauve', name: 'Mauve' },
    { value: 'slate', name: 'Slate' },
    { value: 'sage', name: 'Sage' },
    { value: 'olive', name: 'Olive' },
    { value: 'sand', name: 'Sand' },
];

export function applyGrayScale(scale) {
    const valid = GRAY_SCALES.some((g) => g.value === scale);
    document.documentElement.dataset.gray = valid ? scale : 'gray';
}

export function applyTheme(theme) {
    const html = document.documentElement;
    if (theme === 'dark') {
        html.classList.add('dark');
        html.dataset.theme = 'dark';
    } else if (theme === 'light') {
        html.classList.remove('dark');
        html.dataset.theme = 'light';
    } else {
        const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
        html.classList.toggle('dark', prefersDark);
        html.dataset.theme = prefersDark ? 'dark' : 'light';
    }
}

export const useSettingsStore = create(
    persist(
        (set) => ({
            language: 'en',
            currency: 'USD',
            exchangeRate: 26000,
            accentColor: '#FF5722',
            theme: 'light',
            hideBalances: false,
            walletOrder: [],
            budgetOrder: [],
            viewModes: {},
            grayScale: 'gray',
            sidebarCollapsed: false,
            setLanguage: (language) => set({ language }),
            setCurrency: (currency) => set({ currency }),
            setExchangeRate: (exchangeRate) => set({ exchangeRate }),
            setAccentColor: (accentColor) => { applyAccentColor(accentColor); set({ accentColor }); },
            setTheme: (theme) => { applyTheme(theme); set({ theme }); },
            setHideBalances: (hideBalances) => set({ hideBalances }),
            setWalletOrder: (walletOrder) => set({ walletOrder }),
            setBudgetOrder: (budgetOrder) => set({ budgetOrder }),
            setSidebarCollapsed: (sidebarCollapsed) => set({ sidebarCollapsed }),
            setGrayScale: (grayScale) => { applyGrayScale(grayScale); set({ grayScale }); },
            setViewMode: (page, mode) => set((s) => ({ viewModes: { ...s.viewModes, [page]: mode } })),
        }),
        { name: 'bm-settings' }
    )
);
