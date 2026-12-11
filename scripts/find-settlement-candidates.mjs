import { createClient } from '@supabase/supabase-js';

// Finds transaction pairs that look like one economic event split into an
// expense row and a later reimbursement/income row (lending money, fronting
// a bill, gold trading via a contact), and proposes linking them via
// linked_transaction_id so spending reports net them out.
//
// Matching is by date proximity + amount closeness, NOT by matching contact -
// the expense side is often paid to a vendor while the income side comes
// back from individual people repaying their share, so the two legs of one
// settlement frequently have different contacts. Same-contact pairs still
// score higher and sort first, but cross-contact pairs are shown too.
//
// This script NEVER links anything by itself - it only prints candidates,
// ranked best-match-first. Review the printed pairs, then re-run with
// --apply to link the ones you confirmed are real.

const env = process.env;
const supabaseUrl = env.SUPABASE_URL || env.VITE_SUPABASE_URL;
const supabaseServiceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY;

const required = {
    SUPABASE_URL: supabaseUrl,
    SUPABASE_SERVICE_ROLE_KEY: supabaseServiceRoleKey,
};

const missing = Object.entries(required)
    .filter(([, value]) => !value)
    .map(([key]) => key);

if (missing.length > 0) {
    console.error('Missing required env vars: ' + missing.join(', '));
    console.error('The service role key is needed to scan across all users; find it in Supabase project settings > API.');
    process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
});

const DAYS_WINDOW = 30;
const AMOUNT_TOLERANCE = 0.25;
const DEFAULT_LIMIT = 50;

function formatAmount(amount) {
    return Number(amount).toLocaleString('vi-VN');
}

// Contact is "who this specific transaction's counterparty is" (who I paid /
// who paid me), not a settlement key: the expense side is often paid to a
// vendor while the income side comes back from individual people repaying
// their share, so two legs of the same settlement frequently have DIFFERENT
// contacts. Matching same-contact-only misses that pattern entirely, so this
// no longer filters on contact - it scores it instead, so same-contact pairs
// (higher confidence) sort above cross-contact ones, and pure coincidences
// (no contact info on either side, could be anything) sort last.
function scorePair({ expense, income, daysApart }) {
    let score = 0;
    if (expense.contact_id && income.contact_id) {
        score += expense.contact_id === income.contact_id ? 3 : 0;
    } else {
        score -= 1; // no contact signal on at least one side - weaker confidence
    }
    const larger = Math.max(Number(expense.amount), Number(income.amount));
    const diffRatio = Math.abs(Number(income.amount) - Number(expense.amount)) / larger;
    score += (1 - diffRatio / AMOUNT_TOLERANCE) * 2; // 0 (at the tolerance edge) to 2 (exact match)
    score += (1 - daysApart / DAYS_WINDOW) * 1; // 0 (at the window edge) to 1 (same day)
    return score;
}

async function findCandidates() {
    const { data: expenseRows, error: expenseError } = await supabase
        .from('transactions')
        .select('id, user_id, contact_id, date, amount, description')
        .eq('type', 'expense');
    if (expenseError) throw expenseError;

    const { data: incomeRows, error: incomeError } = await supabase
        .from('transactions')
        .select('id, user_id, contact_id, date, amount, description, linked_transaction_id')
        .eq('type', 'income');
    if (incomeError) throw incomeError;

    const { data: contacts, error: contactError } = await supabase
        .from('contacts')
        .select('id, name');
    if (contactError) throw contactError;
    const contactNameById = new Map(contacts.map((c) => [c.id, c.name]));

    const alreadySettledExpenseIds = new Set(
        incomeRows.filter((i) => i.linked_transaction_id).map((i) => i.linked_transaction_id),
    );

    const pairs = [];
    for (const expense of expenseRows) {
        if (alreadySettledExpenseIds.has(expense.id)) continue;
        const expenseDate = new Date(expense.date);
        for (const income of incomeRows) {
            if (income.linked_transaction_id) continue;
            if (income.user_id !== expense.user_id) continue;
            if (!expense.contact_id && !income.contact_id) continue; // no signal at all on either side - too noisy to be worth showing
            const incomeDate = new Date(income.date);
            const daysApart = Math.round((incomeDate - expenseDate) / (1000 * 60 * 60 * 24));
            if (daysApart < 0 || daysApart > DAYS_WINDOW) continue;
            const larger = Math.max(Number(expense.amount), Number(income.amount));
            const diff = Math.abs(Number(income.amount) - Number(expense.amount));
            if (diff > larger * AMOUNT_TOLERANCE) continue;
            const pair = {
                expense,
                income,
                daysApart,
                sameContact: !!expense.contact_id && expense.contact_id === income.contact_id,
                expenseContactName: contactNameById.get(expense.contact_id) || null,
                incomeContactName: contactNameById.get(income.contact_id) || null,
            };
            pair.score = scorePair(pair);
            pairs.push(pair);
        }
    }

    pairs.sort((a, b) => b.score - a.score);
    return pairs;
}

function printCandidates(pairs, { limit, showAll }) {
    if (pairs.length === 0) {
        console.log('No settlement candidates found.');
        return;
    }
    const shown = showAll ? pairs : pairs.slice(0, limit);
    console.log(`Found ${pairs.length} candidate pair(s), showing ${shown.length} (best match first). Nothing has been changed.`);
    if (!showAll && pairs.length > shown.length) {
        console.log(`Use --all to see the rest, or --limit N to change how many are shown.`);
    }
    console.log('');
    shown.forEach((pair, index) => {
        const contactLine = pair.sameContact
            ? `Contact: ${pair.expenseContactName} (same on both sides)`
            : `Contact: ${pair.expenseContactName || 'none'} (expense) -> ${pair.incomeContactName || 'none'} (income) - DIFFERENT, double-check`;
        console.log(`${index + 1}. score=${pair.score.toFixed(1)}  ${contactLine}  (${pair.daysApart} day(s) apart)`);
        console.log(`   Expense  ${pair.expense.date}  ${formatAmount(pair.expense.amount)}đ  "${pair.expense.description || ''}"  id=${pair.expense.id}`);
        console.log(`   Income   ${pair.income.date}  ${formatAmount(pair.income.amount)}đ  "${pair.income.description || ''}"  id=${pair.income.id}`);
        console.log(`   To link: --apply ${pair.income.id}:${pair.expense.id}`);
        console.log('');
    });
}

async function applyPairs(pairSpecs) {
    for (const spec of pairSpecs) {
        const [incomeId, expenseId] = spec.split(':').map((s) => s.trim());
        if (!incomeId || !expenseId) {
            console.error(`Skipping malformed pair "${spec}" - expected incomeId:expenseId`);
            continue;
        }
        const { error } = await supabase
            .from('transactions')
            .update({ linked_transaction_id: expenseId, updated_at: new Date().toISOString() })
            .eq('id', incomeId);
        if (error) {
            console.error(`Failed to link ${incomeId} -> ${expenseId}: ${error.message}`);
        } else {
            console.log(`Linked income ${incomeId} -> expense ${expenseId}`);
        }
    }
}

async function verifyMonth(year, month) {
    const from = `${year}-${String(month).padStart(2, '0')}-01`;
    const toDate = new Date(Number(year), Number(month), 0);
    const to = toDate.toISOString().slice(0, 10);

    const { data: rawRows, error: rawError } = await supabase
        .from('transactions')
        .select('amount, category_id, categories:category_id(name)')
        .eq('type', 'expense')
        .gte('date', from)
        .lte('date', to);
    if (rawError) throw rawError;

    const { data: netRows, error: netError } = await supabase
        .from('transactions_net')
        .select('net_amount, category_id, categories:category_id(name)')
        .eq('type', 'expense')
        .gte('date', from)
        .lte('date', to);
    if (netError) throw netError;

    const rawTotal = rawRows.reduce((s, r) => s + Number(r.amount), 0);
    const netTotal = netRows.reduce((s, r) => s + Number(r.net_amount), 0);

    console.log(`Expense totals for ${year}-${String(month).padStart(2, '0')}:`);
    console.log(`  Raw (unsettled):  ${formatAmount(rawTotal)}đ`);
    console.log(`  Net (settled out): ${formatAmount(netTotal)}đ`);
    console.log(`  Difference:        ${formatAmount(rawTotal - netTotal)}đ removed as pass-through\n`);

    const byCategory = new Map();
    rawRows.forEach((r) => {
        const key = r.categories?.name || 'Uncategorized';
        byCategory.set(key, { raw: (byCategory.get(key)?.raw || 0) + Number(r.amount), net: byCategory.get(key)?.net || 0 });
    });
    netRows.forEach((r) => {
        const key = r.categories?.name || 'Uncategorized';
        const entry = byCategory.get(key) || { raw: 0, net: 0 };
        entry.net += Number(r.net_amount);
        byCategory.set(key, entry);
    });
    console.log('By category (raw -> net):');
    [...byCategory.entries()]
        .filter(([, v]) => v.raw !== v.net)
        .sort((a, b) => (b[1].raw - b[1].net) - (a[1].raw - a[1].net))
        .forEach(([name, v]) => {
            console.log(`  ${name}: ${formatAmount(v.raw)}đ -> ${formatAmount(v.net)}đ`);
        });
}

const args = process.argv.slice(2);
const applyIndex = args.indexOf('--apply');
const verifyIndex = args.indexOf('--verify');

if (verifyIndex !== -1) {
    const year = args[verifyIndex + 1];
    const month = args[verifyIndex + 2];
    if (!year || !month) {
        console.error('Usage: node scripts/find-settlement-candidates.mjs --verify <year> <month>');
        process.exit(1);
    }
    await verifyMonth(year, month);
} else if (applyIndex !== -1) {
    const pairSpecs = (args[applyIndex + 1] || '').split(',').filter(Boolean);
    if (pairSpecs.length === 0) {
        console.error('Usage: node scripts/find-settlement-candidates.mjs --apply incomeId:expenseId[,incomeId:expenseId,...]');
        process.exit(1);
    }
    await applyPairs(pairSpecs);
} else {
    const showAll = args.includes('--all');
    const limitIndex = args.indexOf('--limit');
    const limit = limitIndex !== -1 ? Number(args[limitIndex + 1]) || DEFAULT_LIMIT : DEFAULT_LIMIT;
    const pairs = await findCandidates();
    printCandidates(pairs, { limit, showAll });
}
