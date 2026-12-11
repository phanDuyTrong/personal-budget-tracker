import React, { useMemo, useState } from 'react';
import { useTrend } from '@/features/dashboard/hooks';
import { useSettingsStore } from '@/stores/settingsStore';
import { useDateFormat, useFormatAmount, useT } from '@/hooks/useTranslation';
import { Panel, Skeleton, Tile } from '@/components/ui';
import { ResponsiveContainer, BarChart, Bar, Cell, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import { Select, SelectItem } from "@/components/ui/compat";
import { ArrowDownLeftIcon, ArrowUpRightIcon } from '@heroicons/react/24/outline';

// Design tokens from index.css; --chart-1 follows the user's accent color.
// Expense is the series people watch, so it gets the accent; income sits
// behind it in the warm neutral.
const COLORS = {
    netWorth: 'var(--foreground)',
    income: 'var(--primary-3)',
    expense: 'var(--chart-1)',
    positive: 'var(--success)',
    negative: 'var(--destructive)',
};

const CHART_MARGIN = { top: 8, right: 0, left: 0, bottom: 0 };

const PERIODS = ['day', 'week', 'month', 'year'];

const ChartTooltip = ({ active, payload, label, fmtMasked, t }) => {
    if (!active || !payload || payload.length === 0) return null;
    const point = payload[0].payload;
    const net = point.income - point.expense;
    const rows = [
        { name: t('trend.netWorth'), color: COLORS.netWorth, value: point.netWorth },
        { name: t('trend.income'), color: COLORS.income, value: point.income },
        { name: t('trend.expense'), color: COLORS.expense, value: point.expense },
        { name: t('trend.netCashFlow'), color: net >= 0 ? COLORS.positive : COLORS.negative, value: net },
    ];
    return (
        <div className="rounded-2xl border border-border bg-popover text-popover-foreground p-4 shadow-xl min-w-[220px]">
            <p className="font-semibold mb-1">{label}</p>
            {point.isCurrent && (
                <p className="text-xs font-medium text-warning mb-3">{t('trend.inProgress')}</p>
            )}
            <div className="space-y-2 border-t border-border pt-3">
                {rows.map((row) => (
                    <div key={row.name} className="flex justify-between items-center text-xs gap-6">
                        <div className="flex items-center gap-2">
                            <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: row.color }} />
                            <span className="text-muted-foreground">{row.name}</span>
                        </div>
                        <span className="font-semibold tabular-nums">{fmtMasked(row.value)}</span>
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

export function TrendChart({ className = '' }) {
    const gid = 'trend' + React.useId().replace(/[^a-zA-Z0-9_-]/g, '');
    const [period, setPeriod] = useState('month');
    const { data: rawTrend, isLoading } = useTrend(period);
    const { hideBalances } = useSettingsStore();
    const fmt = useFormatAmount();
    const t = useT();
    const fmtDate = useDateFormat();
    // Month labels follow the app language rather than the browser's.
    const trendData = useMemo(() => (period === 'month' && rawTrend
        ? rawTrend.map((d) => ({ ...d, label: fmtDate(d.dateForSort, 'MMM yy') }))
        : rawTrend), [rawTrend, period, fmtDate]);

    const fmtMasked = (amount) => (hideBalances ? '***' : fmt(amount));
    const fmtAxis = (value) => {
        if (hideBalances) return '';
        const abs = Math.abs(value);
        if (abs >= 1e9) return `${+(abs / 1e9).toFixed(1)}b`;
        if (abs >= 1e6) return `${+(abs / 1e6).toFixed(1)}m`;
        if (abs >= 1e3) return `${+(abs / 1e3).toFixed(0)}k`;
        return `${value}`;
    };

    const totals = useMemo(() => (trendData || []).reduce(
        (acc, d) => ({ income: acc.income + d.income, expense: acc.expense + d.expense }),
        { income: 0, expense: 0 },
    ), [trendData]);

    const yTicks = useMemo(() => {
        if (!trendData || trendData.length === 0) return undefined;
        const max = Math.max(...trendData.flatMap((d) => [d.income, d.expense]), 1);
        const step = niceStep(max, 3);
        return [0, step, step * 2, step * 3];
    }, [trendData]);

    return (
        <Panel
            className={className}
            title={t('trend.title')}
            subtitle={t('trend.subtitle')}
            actions={
                <Select
                    aria-label={t('trend.period')}
                    size="sm"
                    className="w-32"
                    triggerClassName="rounded-full border-transparent"
                    selectedKeys={[period]}
                    onSelectionChange={(keys) => setPeriod(Array.from(keys)[0])}
                >
                    {PERIODS.map((p) => (
                        <SelectItem key={p} textValue={t(`trend.periods.${p}`)}>{t(`trend.periods.${p}`)}</SelectItem>
                    ))}
                </Select>
            }
        >
            <Tile className="flex flex-1 flex-col">
                <div className="grid grid-cols-2 gap-2">
                    {[
                        { label: t('trend.totalIncome'), value: totals.income, Icon: ArrowDownLeftIcon, tone: 'bg-success/10 text-success' },
                        { label: t('trend.totalSpent'), value: totals.expense, Icon: ArrowUpRightIcon, tone: 'bg-destructive/10 text-destructive' },
                    ].map(({ label, value, Icon, tone }) => (
                        <div key={label} className="flex min-w-0 items-center gap-3 rounded-2xl bg-muted/60 p-3">
                            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${tone}`}><Icon className="h-4 w-4" /></span>
                            <div className="min-w-0">
                                <p className="text-xs text-muted-foreground">{label}</p>
                                <p className="truncate text-base font-semibold tabular-nums tracking-tight sm:text-xl" title={fmtMasked(value)}>{fmtMasked(value)}</p>
                            </div>
                        </div>
                    ))}
                </div>

                {isLoading ? (
                    <Skeleton className="mt-5 h-[240px] w-full rounded-2xl" />
                ) : !trendData || trendData.length === 0 ? (
                    <div className="mt-5 flex h-[240px] items-center justify-center text-sm text-muted-foreground">
                        {t('trend.notEnough')}
                    </div>
                ) : (
                    <>
                        <div className="mt-5 h-[240px] w-full">
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={trendData} margin={CHART_MARGIN} barGap={4} barCategoryGap="22%">
                                    <defs>
                                        <linearGradient id={`${gid}-in`} x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="0%" style={{ stopColor: 'var(--primary-2)' }} />
                                            <stop offset="100%" style={{ stopColor: COLORS.income }} />
                                        </linearGradient>
                                        <linearGradient id={`${gid}-out`} x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="0%" style={{ stopColor: COLORS.expense }} />
                                            <stop offset="100%" style={{ stopColor: `color-mix(in oklab, ${COLORS.expense} 62%, var(--card))` }} />
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="4 4" />
                                    <XAxis
                                        dataKey="label"
                                        axisLine={false}
                                        tickLine={false}
                                        tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
                                        dy={6}
                                        interval="preserveStartEnd"
                                    />
                                    <YAxis
                                        width={40}
                                        ticks={yTicks}
                                        domain={yTicks ? [0, yTicks[3]] : undefined}
                                        tickFormatter={fmtAxis}
                                        axisLine={false}
                                        tickLine={false}
                                        tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
                                    />
                                    <Tooltip content={<ChartTooltip fmtMasked={fmtMasked} t={t} />} cursor={{ fill: 'var(--muted)', radius: 12 }} />
                                    <Bar dataKey="income" name={t('trend.income')} fill={`url(#${gid}-in)`} radius={[999, 999, 999, 999]} maxBarSize={22}>
                                        {trendData.map((d) => <Cell key={d.label} fillOpacity={d.isCurrent ? 0.6 : 1} />)}
                                    </Bar>
                                    <Bar dataKey="expense" name={t('trend.expense')} fill={`url(#${gid}-out)`} radius={[999, 999, 999, 999]} maxBarSize={22}>
                                        {trendData.map((d) => <Cell key={d.label} fillOpacity={d.isCurrent ? 0.6 : 1} />)}
                                    </Bar>
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: COLORS.expense }} />{t('trend.spent')}</span>
                            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: COLORS.income }} />{t('trend.income')}</span>
                            {trendData.some((d) => d.isCurrent) && <span className="ml-auto">{t(`trend.fadedHint.${period}`)}</span>}
                        </div>
                    </>
                )}
            </Tile>
        </Panel>
    );
}
