// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { applyAccentColor } from '@/stores/settingsStore';

describe('applyAccentColor', () => {
    it('recolors the shared primary token, not just one HeroUI shade', () => {
        applyAccentColor('#6366f1');
        const value = document.documentElement.style.getPropertyValue('--primary').trim();
        expect(value).toBe('#6366f1');
    });
});
