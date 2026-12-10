import React, { useCallback, useState } from 'react';
import { XMarkIcon, CheckCircleIcon, ExclamationCircleIcon, InformationCircleIcon } from '@heroicons/react/24/outline';
import { ToastContext } from './toast-context';

export function ToastProvider({ children }) {
    const [toasts, setToasts] = useState([]);

    const add = useCallback((message, type = 'info', options = 3500) => {
        const duration = typeof options === 'number' ? options : (options.duration ?? 3500);
        const id = Math.random().toString(36);
        setToasts((current) => [
            ...current,
            { id, message, type, actionLabel: options.actionLabel, onAction: options.onAction },
        ]);
        setTimeout(() => setToasts((current) => current.filter((item) => item.id !== id)), duration);
    }, []);

    const remove = (id) => setToasts((current) => current.filter((item) => item.id !== id));

    const iconColorMap = {
        success: { bg: 'rgba(34,197,94,0.12)', color: '#22c55e' },
        error: { bg: 'rgba(239,68,68,0.12)', color: '#ef4444' },
        info: { bg: 'rgba(59,130,246,0.12)', color: '#3b82f6' },
    };

    const icons = {
        success: <CheckCircleIcon className="h-5 w-5" />,
        error: <ExclamationCircleIcon className="h-5 w-5" />,
        info: <InformationCircleIcon className="h-5 w-5" />,
    };

    return (
        <ToastContext.Provider value={add}>
            {children}
            <div
                role="region"
                aria-label="Notifications"
                aria-live="polite"
                className="pointer-events-none fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] left-4 right-4 z-[100] space-y-2 sm:bottom-6 sm:left-auto sm:right-6 sm:w-full sm:max-w-sm"
            >
                {toasts.map((toast) => {
                    const { bg, color } = iconColorMap[toast.type] || iconColorMap.info;
                    return (
                        <div
                            key={toast.id}
                            role={toast.type === 'error' ? 'alert' : 'status'}
                            className="toast-in pointer-events-auto flex items-center gap-3 rounded-2xl border border-border bg-popover p-3 pr-3.5 shadow-xl"
                        >
                            <div style={{ background: bg, color }} className="shrink-0 rounded-full p-2">
                                {icons[toast.type]}
                            </div>
                            <span className="flex-1 text-sm font-medium text-foreground">
                                {toast.message}
                            </span>
                            {toast.actionLabel && (
                                <button
                                    onClick={() => {
                                        toast.onAction?.();
                                        remove(toast.id);
                                    }}
                                    className="shrink-0 rounded-full bg-foreground px-3 py-1.5 text-xs font-medium text-background transition-opacity hover:opacity-85"
                                >
                                    {toast.actionLabel}
                                </button>
                            )}
                            <button
                                onClick={() => remove(toast.id)}
                                aria-label="Dismiss notification"
                                className="shrink-0 text-muted-foreground transition-colors hover:text-foreground"
                            >
                                <XMarkIcon className="h-5 w-5" />
                            </button>
                        </div>
                    );
                })}
            </div>
        </ToastContext.Provider>
    );
}
