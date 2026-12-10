// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { useSettingsStore, applyGrayScale, GRAY_SCALES } from '@/stores/settingsStore';

describe('neutral gray scale', () => {
    it('offers the six Radix neutral scales', () => {
        expect(GRAY_SCALES.map((g) => g.value)).toEqual(['gray', 'mauve', 'slate', 'sage', 'olive', 'sand']);
    });

    it('applies the chosen scale to <html data-gray> and persists it', () => {
        useSettingsStore.getState().setGrayScale('sage');
        expect(document.documentElement.dataset.gray).toBe('sage');
        expect(JSON.parse(localStorage.getItem('bm-settings')).state.grayScale).toBe('sage');
    });

    it('falls back to gray for unknown values', () => {
        applyGrayScale('purple');
        expect(document.documentElement.dataset.gray).toBe('gray');
    });
});
