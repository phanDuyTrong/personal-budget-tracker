// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { AmountInput, ConfirmModal } from '@/components/ui';
import { Autocomplete, AutocompleteItem } from '@/components/ui/compat';
import { useSettingsStore } from '@/stores/settingsStore';
import { viFilter } from '@/lib/filters';

afterEach(cleanup);

describe('AmountInput (VND)', () => {
    const setup = () => {
        useSettingsStore.setState({ currency: 'VND' });
        const onChange = vi.fn();
        render(<AmountInput value="" onChange={onChange} aria-label="amount" />);
        return { onChange, input: screen.getByLabelText('amount') };
    };
    const lastRaw = (onChange) => onChange.mock.calls.at(-1)[0].target.value;

    it('keeps a typed zero', () => {
        const { onChange, input } = setup();
        fireEvent.change(input, { target: { value: '0' } });
        expect(lastRaw(onChange)).toBe('0');
    });
    it('strips thousands separators from pasted VND', () => {
        const { onChange, input } = setup();
        fireEvent.change(input, { target: { value: '1.234.567' } });
        expect(lastRaw(onChange)).toBe('1234567');
    });
    it('emits empty string when cleared', () => {
        useSettingsStore.setState({ currency: 'VND' });
        const onChange = vi.fn();
        render(<AmountInput value="500" onChange={onChange} aria-label="amount" />);
        fireEvent.change(screen.getByLabelText('amount'), { target: { value: '' } });
        expect(lastRaw(onChange)).toBe('');
    });
});

describe('ConfirmModal', () => {
    it('ignores a second confirm while the first is pending', async () => {
        let resolve;
        const onConfirm = vi.fn(() => new Promise((r) => { resolve = r; }));
        render(<ConfirmModal open title="Delete?" description="x" onConfirm={onConfirm} onCancel={() => {}} />);
        const confirm = screen.getByRole('button', { name: /delete/i });
        await act(async () => { fireEvent.click(confirm); });
        await act(async () => { fireEvent.click(confirm); });
        expect(onConfirm).toHaveBeenCalledTimes(1);
        expect(confirm.disabled).toBe(true);
        await act(async () => { resolve(); });
    });
});

describe('Autocomplete with viFilter', () => {
    it('matches Vietnamese labels typed without diacritics and selects on Enter', () => {
        const onSelectionChange = vi.fn();
        render(
            <Autocomplete aria-label="category" selectedKey={null} onSelectionChange={onSelectionChange} defaultFilter={viFilter}>
                <AutocompleteItem key="utilities" textValue="Điện nước">Điện nước</AutocompleteItem>
                <AutocompleteItem key="food" textValue="Ăn uống">Ăn uống</AutocompleteItem>
            </Autocomplete>,
        );
        const input = screen.getByRole('combobox', { name: 'category' });
        fireEvent.focus(input);
        fireEvent.change(input, { target: { value: 'dien' } });
        const options = screen.getAllByRole('option');
        expect(options.map((o) => o.textContent)).toEqual(['Điện nước']);
        fireEvent.keyDown(input, { key: 'Enter' });
        expect(onSelectionChange).toHaveBeenCalledWith('utilities');
    });
});
