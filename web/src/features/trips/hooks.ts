import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { getRequiredUser } from '@/lib/auth';

// ── Trips ────────────────────────────────────────────────────────
export const useTrips = () => useQuery({
    queryKey: ['trips'],
    queryFn: async () => {
        const { data, error } = await supabase.from('trips').select('*').order('start_date', { ascending: false });
        if (error) throw error;
        return data;
    },
});

export const useTripsWithCost = () => useQuery({
    queryKey: ['trips', 'with-cost'],
    queryFn: async () => {
        const { data: trips, error } = await supabase.from('trips').select('*').order('start_date', { ascending: false });
        if (error) throw error;
        if (!trips || trips.length === 0) return [];
        const tripIds = trips.map(t => t.id);
        const { data: txs } = await supabase.from('transactions_net')
            .select('trip_id, amount:net_amount')
            .in('trip_id', tripIds)
            .eq('type', 'expense');
        const costMap: Record<string, number> = {};
        (txs || []).forEach(tx => {
            costMap[tx.trip_id] = (costMap[tx.trip_id] || 0) + Number(tx.amount);
        });
        return trips.map(t => ({ ...t, total_cost: costMap[t.id] || 0 }));
    },
});

export const useTripTransactions = (tripId: string | null | undefined) => useQuery({
    queryKey: ['transactions', 'trip', tripId],
    enabled: !!tripId,
    queryFn: async () => {
        // Fetches from the net-aware view so KPI/category totals below can use
        // net_amount (settled pass-through excluded) while row display keeps amount.
        const { data, error } = await supabase.from('transactions_net')
            .select('*, wallet:wallets!wallet_id(id,name), category:categories(id,name,icon,color,parent_id), contact:contacts(id,name)')
            .eq('trip_id', tripId)
            .order('created_at', { ascending: false });
        if (error) throw error;
        return data || [];
    },
});

// trips.emoji comes from migration 20261210000000. Until it is applied, PostgREST rejects the
// unknown column (PGRST204): save the trip without it and flag the result so the UI can say so.
export async function withOptionalEmoji(row: any, emoji: string | undefined, run: (r: any) => PromiseLike<{ data: any; error: any }>) {
    const first = await run({ ...row, emoji: emoji || null });
    if (!first.error) return first.data;
    if (first.error?.code === 'PGRST204' && /emoji/.test(first.error?.message || '')) {
        const retry = await run(row);
        if (retry.error) throw retry.error;
        return { ...retry.data, _emojiSkipped: Boolean(emoji) };
    }
    throw first.error;
}

export const useTripMutations = () => {
    const qc = useQueryClient();
    const inv = () => {
        qc.invalidateQueries({ queryKey: ['trips'] });
        qc.invalidateQueries({ queryKey: ['trips', 'with-cost'] });
        qc.invalidateQueries({ queryKey: ['transactions'] });
        qc.invalidateQueries({ queryKey: ['dashboard'] });
    };
    const create = useMutation({
        mutationFn: async (d: any) => {
            const user = await getRequiredUser('You must be signed in to create a trip.');
            const row: any = {
                user_id: user.id,
                name: d.name,
                destination: d.destination || null,
                start_date: d.startDate,
                end_date: d.endDate,
            };
            return withOptionalEmoji(row, d.emoji, (r) => supabase.from('trips').insert(r).select().single());
        }, onSuccess: inv,
    });
    const update = useMutation({
        mutationFn: async ({ id, ...d }: any) => {
            const row: any = {
                name: d.name,
                destination: d.destination || null,
                start_date: d.startDate,
                end_date: d.endDate,
            };
            return withOptionalEmoji(row, d.emoji, (r) => supabase.from('trips').update(r).eq('id', id).select().single());
        }, onSuccess: inv,
    });
    const remove = useMutation({
        mutationFn: async (id: string) => {
            // Unlink transactions before deleting trip
            const { error: unlinkError } = await supabase
                .from('transactions')
                .update({ trip_id: null })
                .eq('trip_id', id);
            if (unlinkError) throw unlinkError;
            const { error } = await supabase.from('trips').delete().eq('id', id);
            if (error) throw error;
        },
        onSuccess: inv,
    });
    return { create, update, remove };
};
