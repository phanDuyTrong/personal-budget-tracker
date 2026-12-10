import React, { useMemo, useState } from 'react';
import { useTrend } from '@/features/dashboard/hooks';
import { useSettingsStore } from '@/stores/settingsStore';
import { useFormatAmount } from '@/hooks/useTranslation';
import { CardTitle, Skeleton } from '@/components/ui';
import {
    ResponsiveContainer, ComposedChart, Line, Bar, Cell, XAxis, YAxis, CartesianGrid, Tooltip,
} from 'recharts';
import { Tabs, Tab } from "@heroui/tabs";

// Literal colors on purpose: the previous `var(--color-primary)` was never
// defined anywhere, so the net worth line rendered transparent.
const COLORS = {
    netWorth: '#FF5722',
    income: '#10b981',
    expense: '#ef4444',
};

const X_AXIS_PADDING = { left: 44, right: 44 };
const CHART_MARGIN = { top: 16, right: 8, left: 0, bottom: 0 };

const PERIODS = [
    { id: 'day', label: 'Daily' },
    { id: 'week', label: 'Weekly' },
    { id: 'month', label: 'Monthly' },
    { id: 'year', label: 'Yearly' },
];

const PERIOD_NOUN = { day: 'day', week: 'week', month: 'month', year: 'year' };

const ChartTooltip = ({ active, payload, label, fmtMasked }) => {
    if (!active || !payload || payload.length === 0) return null;
    const point = payload[0].payload;
    const net = point.income - point.expense;
    const rows = [
        { name: 'Net Worth', color: COLORS.netWorth, value: point.netWorth },
        { name: 'Income', color: COLORS.income, value: point.income },
        { name: 'Expense', color: COLORS.expense, value: point.expense },
        { name: 'Net Cash Flow', color: net >= 0 ? COLORS.income : COLORS.expense, value: net },
    ];
    return (
        <div className="glass-modal backdrop-blur-2xl p-5 rounded-[1.5rem] shadow-2xl min-w-[240px]">
            <p className="font-black mb-1 text-neutral-900 dark:text-white tracking-tight">{label}</p>
            {point.isCurrent && (
                <p className="text-[10px] font-bold uppercase tracking-widest text-warning mb-3">In progress</p>
            )}
            <div className="space-y-3 border-t border-white/10 dark:border-neutral-800/20 pt-3">
                {rows.map((row) => (
                    <div key={row.name} className="flex justify-between items-center text-xs gap-6">
                        <div className="flex items-center gap-2">
                            <div className="w-3 h-3 rounded-full shadow-sm" style={{ backgroundColor: row.color }} />
                            <span className="text-neutral-500 font-bold uppercase tracking-widest text-[10px]">{row.name}</span>
                        </div>
                        <span className="font-black tabular-nums text-neutral-900 dark:text-white">{fmtMasked(row.value)}</span>
                    </div>
                ))}
            </div>
        </div>
    );
};

// Round the cash-flow axis to a clean step (1/1.5/2/2.5/3/4/5 x 10^n) so ticks read
// 0, 10m, 20m, 30m instead of 0, 13.2m, 26.4m, 39.6m.
function niceStep(max, divisions) {
    const raw = max / divisions;
    const magnitude = 10 ** Math.floor(Math.log10(raw));
    const normalized = raw / magnitude;
    const factor = [1, 1.5, 2, 2.5, 3, 4, 5, 10].find((f) => normalized <= f) ?? 10;
    return factor * magnitude;
}

export function TrendChart() {
    const [period, setPeriod] = useState('month');
    const { data: trendData, isLoading } = useTrend(period);
    const { hideBalances } = useSettingsStore();
    const fmt = useFormatAmount();

    const fmtMasked = (amount) => (hideBalances ? '***' : fmt(amount));
    const fmtAxis = (value) => {
        if (hideBalances) return '***';
        const abs = Math.abs(value);
        const sign = value < 0 ? '-' : '';
        if (abs >= 1e9) return `${sign}${+(abs / 1e9).toFixed(1)}b`;
        if (abs >= 1e6) return `${sign}${+(abs / 1e6).toFixed(1)}m`;
        if (abs >= 1e3) return `${sign}${+(abs / 1e3).toFixed(0)}k`;
        return `${value}`;
    };

    // Net worth (tens of millions) and monthly cash flow (a few millions) live on
    // different scales, so they get separate axes. To keep the line from running
    // through the bars, the bars are squeezed into the lower part of the plot and
    // the net worth line into the upper part.
    const scales = useMemo(() => {
        if (!trendData || trendData.length === 0) return null;
        const flowMax = Math.max(...trendData.flatMap((d) => [d.income, d.expense]), 1);
        const worth = trendData.map((d) => d.netWorth);
        const min = Math.min(...worth);
        const max = Math.max(...worth);
        const range = max - min || Math.abs(max) * 0.1 || 1;
        const span = range / 0.4; // net worth occupies the band from 55% to 95% of the height
        const lo = min - 0.55 * span;
        const flowStep = niceStep(flowMax / 0.5, 3); // bars stay within the lower half
        return {
            flowDomain: [0, flowStep * 3],
            flowTicks: [0, flowStep, flowStep * 2, flowStep * 3],
            worthDomain: [lo, lo + span],
            worthTicks: [min, (min + max) / 2, max],
        };
    }, [trendData]);

    const noun = PERIOD_NOUN[period];

    return (
        <div className="flex flex-col glass-card w-full rounded-[2.5rem] backdrop-blur-xl shadow-sm overflow-hidden">
            <div className="p-6 sm:p-8 w-full text-left">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 mb-6">
                    <div>
                        <CardTitle>Cash Flow & Net Worth</CardTitle>
                        <p className="text-sm font-medium text-neutral-500 mt-1">Track your income, expenses, and overall balance over time</p>
                    </div>

                    <Tabs
                        selectedKey={period}
                        onSelectionChange={setPeriod}
                        variant="flat"
                        size="md"
                        color="primary"
                        classNames={{ cursor: "dark:!bg-neutral-800" }}
                    >
                        {PERIODS.map((p) => (
                            <Tab key={p.id} title={p.label} />
                        ))}
                    </Tabs>
                </div>

                {isLoading ? (
                    <Skeleton className="h-[420px] w-full rounded-[2rem]" />
                ) : !trendData || trendData.length === 0 ? (
                    <div className="w-full h-[300px] flex flex-col items-center justify-center text-neutral-400 py-12">
                        <div className="w-16 h-16 rounded-[1.5rem] bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center mb-4 opacity-20">
                            <span className="text-2xl">📊</span>
                        </div>
                        <p className="font-bold uppercase tracking-widest text-[10px]">Not enough data to display trend</p>
                    </div>
                ) : (
                    <>
                        <div className="flex flex-wrap items-center justify-end gap-x-5 gap-y-1 mb-2 text-[10px] font-black uppercase tracking-widest text-neutral-500">
                            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: COLORS.income }} />Income</span>
                            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: COLORS.expense }} />Expense</span>
                            <span className="flex items-center gap-1.5"><span className="w-4 h-0.5 rounded-full" style={{ backgroundColor: COLORS.netWorth }} />Net Worth (right axis)</span>
                        </div>
                        <div className="h-[420px] w-full">
                            <ResponsiveContainer width="100%" height="100%">
                                <ComposedChart data={trendData} margin={CHART_MARGIN} barGap={4}>
                                    <defs>
                                        <linearGradient id="barIncome" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="0%" stopColor={COLORS.income} stopOpacity={1} />
                                            <stop offset="100%" stopColor={COLORS.income} stopOpacity={0.55} />
                                        </linearGradient>
                                        <linearGradient id="barExpense" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="0%" stopColor={COLORS.expense} stopOpacity={1} />
                                            <stop offset="100%" stopColor={COLORS.expense} stopOpacity={0.55} />
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid yAxisId="left" strokeDasharray="3 3" vertical={false} stroke="currentColor" className="text-neutral-200 dark:text-neutral-800/60" />
                                    <XAxis
                                        dataKey="label"
                                        scale="point"
                                        padding={X_AXIS_PADDING}
                                        axisLine={false}
                                        tickLine={false}
                                        tick={{ fontSize: 10, fontWeight: 700, fill: 'currentColor' }}
                                        className="text-neutral-400 uppercase tracking-widest"
                                        dy={8}
                                    />
                                    <YAxis
                                        yAxisId="left"
                                        width={52}
                                        domain={scales.flowDomain}
                                        ticks={scales.flowTicks}
                                        allowDataOverflow
                                        tickFormatter={fmtAxis}
                                        axisLine={false}
                                        tickLine={false}
                                        tick={{ fontSize: 10, fontWeight: 700, fill: 'currentColor' }}
                                        className="text-neutral-400"
                                    />
                                    <YAxis
                                        yAxisId="right"
                                        orientation="right"
                                        width={56}
                                        domain={scales.worthDomain}
                                        ticks={scales.worthTicks}
                                        allowDataOverflow
                                        tickFormatter={fmtAxis}
                                        axisLine={false}
                                        tickLine={false}
                                        tick={{ fontSize: 10, fontWeight: 800, fill: COLORS.netWorth }}
                                    />
                                    <Tooltip content={<ChartTooltip fmtMasked={fmtMasked} />} cursor={{ fill: 'rgba(120,120,120,0.08)', radius: 8 }} />
                                    <Bar yAxisId="left" dataKey="income" name="Income" fill="url(#barIncome)" radius={[8, 8, 2, 2]} barSize={22}>
                                        {trendData.map((d) => <Cell key={d.label} fillOpacity={d.isCurrent ? 0.5 : 1} />)}
                                    </Bar>
                                    <Bar yAxisId="left" dataKey="expense" name="Expense" fill="url(#barExpense)" radius={[8, 8, 2, 2]} barSize={22}>
                                        {trendData.map((d) => <Cell key={d.label} fillOpacity={d.isCurrent ? 0.5 : 1} />)}
                                    </Bar>
                                    <Line
                                        yAxisId="right"
                                        type="monotone"
                                        dataKey="netWorth"
                                        name="Net Worth"
                                        stroke={COLORS.netWorth}
                                        strokeWidth={3}
                                        dot={{ r: 4, strokeWidth: 2, stroke: '#fff', fill: COLORS.netWorth }}
                                        activeDot={{ r: 7, strokeWidth: 3, stroke: '#fff', fill: COLORS.netWorth }}
                                    />
                                </ComposedChart>
                            </ResponsiveContainer>
                        </div>
                        {trendData.some((d) => d.isCurrent) && (
                            <p className="text-[10px] font-bold text-neutral-400 mt-2">Faded bars are the current {noun}, still in progress.</p>
                        )}
                    </>
                )}
            </div>
        </div>
    );
}
