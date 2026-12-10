// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { AmountInput } from '@/components/ui';
import { useSettingsStore } from '@/stores/settingsStore';

afterEach(cleanup);

function Controlled({ initial }) {
    const [value, setValue] = React.useState(initial);
    return <AmountInput aria-label="amount" value={value} onChange={(e) => setValue(e.target.value)} />;
}

// Type like a browser does: change the DOM value, put the caret where the edit
// left it, then fire the input event React listens to.
function browserEdit(input, nextValue, caret) {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(input, nextValue);
    input.setSelectionRange(caret, caret);
    input.dispatchEvent(new Event('input', { bubbles: true }));
}

describe('AmountInput caret (VND)', () => {
    it('keeps the caret next to the deleted digit instead of jumping to the end', () => {
        useSettingsStore.setState({ currency: 'VND' });
        render(<Controlled initial="1234567" />);
        const input = screen.getByLabelText('amount');
        expect(input.value).toBe('1.234.567');
        input.focus();
        // caret after "5" (index 7), Backspace removes it
        browserEdit(input, '1.234.67', 6);
        expect(input.value).toBe('123.467');
        expect(input.selectionStart).toBe(5); // between "4" and "6"
    });

    it('Backspace right after a thousands dot deletes the digit before it', () => {
        useSettingsStore.setState({ currency: 'VND' });
        render(<Controlled initial="1234567" />);
        const input = screen.getByLabelText('amount');
        input.focus();
        input.setSelectionRange(2, 2); // "1.|234.567"
        fireEvent.keyDown(input, { key: 'Backspace' });
        expect(input.selectionStart).toBe(1); // default action now removes "1", not the dot
    });

    it('uses the numeric keypad for VND', () => {
        useSettingsStore.setState({ currency: 'VND' });
        render(<Controlled initial="" />);
        expect(screen.getByLabelText('amount').getAttribute('inputmode')).toBe('numeric');
    });
});
