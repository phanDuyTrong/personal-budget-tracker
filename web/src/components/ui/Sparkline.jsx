import React from 'react';
import { Area, AreaChart, ResponsiveContainer } from 'recharts';

// Axis-less trend line with a soft fill, for stat tiles.
export function Sparkline({ data, dataKey, color = 'var(--chart-1)', fill, height = 56 }) {
    const fillColor = fill || color;
    const id = React.useId().replace(/[^a-zA-Z0-9_-]/g, '');
    if (!data || data.length < 2) return <div style={{ height }} />;
    return (
        <div style={{ height }} aria-hidden="true">
            <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
                    <defs>
                        <linearGradient id={`spark-${id}`} x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" style={{ stopColor: fillColor, stopOpacity: 0.4 }} />
                            <stop offset="75%" style={{ stopColor: fillColor, stopOpacity: 0.06 }} />
                            <stop offset="100%" style={{ stopColor: fillColor, stopOpacity: 0 }} />
                        </linearGradient>
                    </defs>
                    <Area type="monotone" dataKey={dataKey} stroke={color} strokeWidth={2} fill={`url(#spark-${id})`} isAnimationActive={false} />
                </AreaChart>
            </ResponsiveContainer>
        </div>
    );
}
