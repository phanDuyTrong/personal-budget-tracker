import { describe, expect, it, vi } from 'vitest';
vi.mock('@/lib/supabase', () => ({ supabase: {} }));
import { withOptionalEmoji } from '../hooks';

describe('withOptionalEmoji', () => {
    it('saves the emoji when the column exists', async () => {
        const run = vi.fn(async (r: any) => ({ data: r, error: null }));
        expect(await withOptionalEmoji({ name: 'A' }, '🏝️', run)).toEqual({ name: 'A', emoji: '🏝️' });
    });

    it('retries without emoji when the column is missing and flags it', async () => {
        const run = vi.fn()
            .mockResolvedValueOnce({ data: null, error: { code: 'PGRST204', message: "Could not find the 'emoji' column of 'trips'" } })
            .mockResolvedValueOnce({ data: { name: 'A' }, error: null });
        expect(await withOptionalEmoji({ name: 'A' }, '🏝️', run)).toEqual({ name: 'A', _emojiSkipped: true });
        expect(run.mock.calls[1][0]).toEqual({ name: 'A' });
    });

    it('rethrows other errors', async () => {
        const run = vi.fn(async () => ({ data: null, error: { code: '23505', message: 'dup' } }));
        await expect(withOptionalEmoji({ name: 'A' }, '', run)).rejects.toMatchObject({ code: '23505' });
    });
});
