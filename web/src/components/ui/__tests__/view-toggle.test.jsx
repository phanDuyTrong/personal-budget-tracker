// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { ViewToggle, useViewMode } from '@/components/ui';
import { useSettingsStore } from '@/stores/settingsStore';

function Harness({ page }) {
    const [mode, setMode] = useViewMode(page);
    return (
        <>
            <ViewToggle value={mode} onChange={setMode} />
            <span data-testid="mode">{mode}</span>
        </>
    );
}

describe('ViewToggle / useViewMode', () => {
    afterEach(cleanup);
    beforeEach(() => {
        localStorage.clear();
        useSettingsStore.setState({ viewModes: {} });
    });

    it('defaults to grid and remembers list per page in localStorage', () => {
        render(<Harness page="wallets" />);
        expect(screen.getByTestId('mode').textContent).toBe('grid');
        fireEvent.click(screen.getByRole('tab', { name: 'List view' }));
        expect(screen.getByTestId('mode').textContent).toBe('list');
        const saved = JSON.parse(localStorage.getItem('bm-settings'));
        expect(saved.state.viewModes).toEqual({ wallets: 'list' });
    });

    it('keeps each page independent', () => {
        useSettingsStore.setState({ viewModes: { budgets: 'list' } });
        render(<Harness page="categories" />);
        expect(screen.getByTestId('mode').textContent).toBe('grid');
    });
});
