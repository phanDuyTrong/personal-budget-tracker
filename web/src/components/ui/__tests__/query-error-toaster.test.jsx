// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { ToastProvider } from '@/components/ui/Toast';
import { QueryErrorToaster } from '@/components/ui/QueryErrorToaster';

function Failing({ k }) {
    useQuery({ queryKey: [k], queryFn: () => Promise.reject(new Error('boom')), retry: false });
    return null;
}

function setup(children) {
    const client = new QueryClient();
    return render(
        <QueryClientProvider client={client}>
            <ToastProvider>
                <QueryErrorToaster />
                {children}
            </ToastProvider>
        </QueryClientProvider>,
    );
}

describe('QueryErrorToaster', () => {
    afterEach(cleanup);

    it('shows one toast with a retry action when queries fail', async () => {
        setup(<><Failing k="a" /><Failing k="b" /></>);
        expect(await screen.findByText(/Couldn't load your data/)).toBeTruthy();
        expect(screen.getAllByText(/Couldn't load your data/)).toHaveLength(1);
        expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy();
    });
});
