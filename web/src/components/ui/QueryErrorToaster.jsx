import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useToast } from './useToast';

// Failed queries used to render as empty states, which looks like "no data".
// Surface them once per burst (several queries usually fail together) with a retry.
export function QueryErrorToaster({ quietMs = 8000 }) {
    const client = useQueryClient();
    const toast = useToast();
    const lastShown = useRef(0);

    useEffect(() => client.getQueryCache().subscribe((event) => {
        if (event.type !== 'updated' || event.action?.type !== 'error') return;
        const now = Date.now();
        if (now - lastShown.current < quietMs) return;
        lastShown.current = now;
        toast("Couldn't load your data. Check your connection.", 'error', {
            duration: 8000,
            actionLabel: 'Retry',
            onAction: () => client.refetchQueries({ type: 'active' }),
        });
    }), [client, toast, quietMs]);

    return null;
}
