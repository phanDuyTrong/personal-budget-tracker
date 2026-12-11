import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import translations from '@/lib/i18n';
import { formatDateFor, translate } from '@/hooks/useTranslation';

function leafKeys(obj, prefix = '') {
    return Object.entries(obj).flatMap(([key, value]) => {
        const path = prefix ? `${prefix}.${key}` : key;
        return value && typeof value === 'object' ? leafKeys(value, path) : [path];
    });
}

function sourceFiles(dir) {
    return readdirSync(dir).flatMap((name) => {
        const full = join(dir, name);
        if (statSync(full).isDirectory()) return name === '__tests__' ? [] : sourceFiles(full);
        return /\.(jsx?|tsx?)$/.test(name) ? [full] : [];
    });
}

describe('i18n dictionaries', () => {
    const en = new Set(leafKeys(translations.en));
    const vi = new Set(leafKeys(translations.vi));

    it('has a Vietnamese string for every English key', () => {
        expect([...en].filter((key) => !vi.has(key))).toEqual([]);
    });

    it('has an English string for every Vietnamese key', () => {
        expect([...vi].filter((key) => !en.has(key))).toEqual([]);
    });

    it('defines every literal key the app looks up', () => {
        const src = join(import.meta.dirname, '..', '..');
        const used = new Set();
        for (const file of sourceFiles(src)) {
            const text = readFileSync(file, 'utf8');
            for (const match of text.matchAll(/\bt\(\s*["']([a-zA-Z]+\.[a-zA-Z.]+)["']/g)) used.add(match[1]);
        }
        expect(used.size).toBeGreaterThan(100);
        expect([...used].filter((key) => !en.has(key))).toEqual([]);
    });
});

describe('translate', () => {
    it('fills {placeholders} and follows the language', () => {
        expect(translate('en', 'wallets.removeTitle', { name: 'Cash' })).toBe('Remove "Cash"?');
        expect(translate('vi', 'wallets.removeTitle', { name: 'Cash' })).toBe('Xóa "Cash"?');
    });

    it('falls back to English, then to the key', () => {
        expect(translate('xx', 'nav.dashboard')).toBe('Dashboard');
        expect(translate('vi', 'no.such.key')).toBe('no.such.key');
    });
});

describe('formatDateFor', () => {
    const date = new Date(2026, 11, 13);
    it('spells months in English', () => {
        expect(formatDateFor('en', date, 'LLLL yyyy')).toBe('December 2026');
        expect(formatDateFor('en', date, 'd MMM yyyy')).toBe('13 Dec 2026');
    });
    it('uses numeric Vietnamese dates', () => {
        expect(formatDateFor('vi', date, 'LLLL yyyy')).toBe('Tháng 12/2026');
        expect(formatDateFor('vi', date, 'd MMM yyyy')).toBe('13/12/2026');
        expect(formatDateFor('vi', date, 'MMM yy')).toBe('T12/26');
    });
});
