// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { CountUp } from '../index';

afterEach(cleanup);

describe('CountUp', () => {
    it('renders the final formatted value straight away for assistive tech', () => {
        const { getByText } = render(<CountUp value={1234} format={(n) => `${Math.round(n)} đ`} />);
        expect(getByText('1234 đ', { selector: '.sr-only' })).toBeTruthy();
    });

    it('shows masked values as-is (no counting through ***)', () => {
        const { container } = render(<CountUp value={500} format={() => '***'} />);
        expect(container.textContent).toContain('***');
    });
});
