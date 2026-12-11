import React, { useRef, useState } from 'react';
import { useSlidingIndicator } from '@/lib/motion';
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom';

import { useT } from '@/hooks/useTranslation';
import { useSettingsStore } from '@/stores/settingsStore';
import { useAuthStore } from '@/stores/authStore';
import { supabase } from '@/lib/supabase';

import { 
    Squares2X2Icon, 
    WalletIcon as WalletHero, 
    ArrowsRightLeftIcon, 
    TagIcon, 
    ChartBarIcon, 
    TrophyIcon,
    ExclamationTriangleIcon,
    GlobeAmericasIcon as GlobeHero,
    Cog6ToothIcon,
    Bars3Icon,
    XMarkIcon,
    SunIcon,
    MoonIcon,
    ArrowRightOnRectangleIcon,
    PlusIcon,
    UsersIcon,
    ChevronDoubleLeftIcon,
    ChevronDoubleRightIcon,
} from '@heroicons/react/24/outline';

const navItems = [
    { name: 'dashboard', path: '/', icon: Squares2X2Icon },
    { name: 'wallets', path: '/wallets', icon: WalletHero },
    { name: 'transactions', path: '/transactions', icon: ArrowsRightLeftIcon },
    { name: 'categories', path: '/categories', icon: TagIcon },
    { name: 'budgets', path: '/budgets', icon: ChartBarIcon },
    { name: 'goals', path: '/goals', icon: TrophyIcon },
    { name: 'debts', path: '/debts', icon: ExclamationTriangleIcon },
    { name: 'contacts', path: '/contacts', icon: UsersIcon },
    { name: 'travel', path: '/travel', icon: GlobeHero },
    { name: 'settings', path: '/settings', icon: Cog6ToothIcon },
];

const mobileTabs = ['dashboard', 'transactions', 'wallets'];

function NavItem({ item, label, onClick, collapsed = false }) {
    return (
        <NavLink
            to={item.path}
            end={item.path === '/'}
            onClick={onClick}
            title={collapsed ? label : undefined}
            aria-label={collapsed ? label : undefined}
            className={({ isActive }) =>
                `group relative z-[1] flex items-center gap-3 rounded-full p-1.5 text-sm transition-colors ${collapsed ? 'justify-center' : 'pr-4'} ${
                    isActive ? 'font-medium text-foreground' : 'text-muted-foreground hover:bg-card/60 hover:text-foreground'
                }`
            }
        >
            {({ isActive }) => (
                <>
                    <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors ${
                            isActive ? 'bg-foreground text-background' : 'bg-card text-foreground'
                        }`}
                    >
                        <item.icon className="h-4 w-4" />
                    </span>
                    {!collapsed && label}
                </>
            )}
        </NavLink>
    );
}

function RoundButton({ label, onClick, children, className = '' }) {
    return (
        <button
            type="button"
            onClick={onClick}
            title={label}
            aria-label={label}
            className={`flex h-10 w-10 items-center justify-center rounded-full bg-card text-muted-foreground transition-colors hover:text-foreground ${className}`}
        >
            {children}
        </button>
    );
}

export function AppShell() {
    const t = useT();
    const navigate = useNavigate();
    const location = useLocation();
    const navRef = useRef(null);
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
    const { theme, setTheme, sidebarCollapsed: collapsed, setSidebarCollapsed } = useSettingsStore();
    const navPillRef = useSlidingIndicator(navRef, 'a[aria-current="page"]', [location.pathname, collapsed]);
    const { user, clearAuth } = useAuthStore();

    const toggleTheme = () => setTheme(theme === 'dark' ? 'light' : 'dark');
    const themeLabel = theme === 'dark' ? t('common.lightMode') : t('common.darkMode');

    const handleLogout = async () => {
        await supabase.auth.signOut();
        clearAuth();
    };

    const openNewTransaction = () => {
        setIsMobileMenuOpen(false);
        navigate('/transactions', { state: { openTransaction: 'new' } });
    };

    const initial = (user?.email || 'U').charAt(0).toUpperCase();

    return (
        <div className="flex h-[100dvh] bg-background text-foreground overflow-hidden">
            {/* Sidebar (tablet and up) */}
            <aside className={`hidden shrink-0 flex-col py-6 transition-[width] duration-200 md:flex ${collapsed ? 'w-[76px] px-3' : 'w-60 px-4'}`}>
                <div className={`flex items-center gap-2.5 ${collapsed ? 'flex-col' : 'px-2'}`}>
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-foreground text-background">
                        <span className="h-2.5 w-2.5 rounded-full bg-primary" />
                    </div>
                    {!collapsed && <span className="text-lg font-semibold tracking-tight">Budgetify</span>}
                    <button
                        type="button"
                        onClick={() => setSidebarCollapsed(!collapsed)}
                        aria-label={t(collapsed ? 'shell.expand' : 'shell.collapse')}
                        title={t(collapsed ? 'shell.expand' : 'shell.collapse')}
                        aria-expanded={!collapsed}
                        className={`flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-card hover:text-foreground ${collapsed ? 'mt-1' : 'ml-auto'}`}
                    >
                        {collapsed ? <ChevronDoubleRightIcon className="h-4 w-4" /> : <ChevronDoubleLeftIcon className="h-4 w-4" />}
                    </button>
                </div>

                <nav ref={navRef} className={`relative flex-1 space-y-1 overflow-y-auto ${collapsed ? 'mt-5' : 'mt-8'}`} aria-label={t('shell.main')}>
                    {/* the active page's card springs between links on navigation */}
                    <span ref={navPillRef} aria-hidden="true" className="pointer-events-none absolute left-0 top-0 rounded-full bg-card opacity-0 shadow-[0_1px_2px_rgba(0,0,0,0.04)]" />
                    {navItems.map((item) => (
                        <NavItem key={item.path} item={item} label={t(`nav.${item.name}`)} collapsed={collapsed} />
                    ))}
                </nav>

                <div className="mt-4 space-y-3">
                    <div className={`flex items-center gap-2.5 rounded-full bg-card p-1.5 ${collapsed ? 'justify-center' : 'pr-3'}`} title={collapsed ? (user?.email || t('shell.user')) : undefined}>
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-3 text-sm font-semibold text-primary">{initial}</span>
                        {!collapsed && <p className="min-w-0 truncate text-xs text-muted-foreground">{user?.email || t('shell.user')}</p>}
                    </div>
                    <div className={`flex gap-2 ${collapsed ? 'flex-col items-center' : ''}`}>
                        <RoundButton label={themeLabel} onClick={toggleTheme}>
                            {theme === 'dark' ? <SunIcon className="h-5 w-5" /> : <MoonIcon className="h-5 w-5" />}
                        </RoundButton>
                        <RoundButton label={t('common.logout')} onClick={handleLogout} className="hover:!text-destructive">
                            <ArrowRightOnRectangleIcon className="h-5 w-5" />
                        </RoundButton>
                    </div>
                </div>
            </aside>

            {/* Mobile header */}
            <header className="md:hidden fixed inset-x-0 top-0 z-50 flex h-14 items-center justify-between bg-background/85 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] backdrop-blur-md">
                <div className="flex items-center gap-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-foreground">
                        <span className="h-2 w-2 rounded-full bg-primary" />
                    </div>
                    <span className="font-semibold tracking-tight">Budgetify</span>
                </div>
                <RoundButton label={themeLabel} onClick={toggleTheme} className="h-9 w-9">
                    {theme === 'dark' ? <SunIcon className="h-5 w-5" /> : <MoonIcon className="h-5 w-5" />}
                </RoundButton>
            </header>

            {/* Mobile "more" menu */}
            {isMobileMenuOpen && (
                <div id="mobile-nav" className="md:hidden fixed inset-0 z-40 flex flex-col bg-background pt-14 pb-[calc(5rem+env(safe-area-inset-bottom))]">
                    <nav className="flex-1 space-y-1 overflow-y-auto p-4" aria-label={t('shell.allPages')}>
                        {navItems.map((item) => (
                            <NavItem key={item.path} item={item} label={t(`nav.${item.name}`)} onClick={() => setIsMobileMenuOpen(false)} />
                        ))}
                    </nav>
                    <div className="flex items-center gap-3 px-4 pb-4">
                        <div className="flex min-w-0 flex-1 items-center gap-2.5 rounded-full bg-card p-1.5 pr-3">
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-3 text-sm font-semibold text-primary">{initial}</span>
                            <p className="min-w-0 truncate text-xs text-muted-foreground">{user?.email || t('shell.user')}</p>
                        </div>
                        <button
                            type="button"
                            onClick={handleLogout}
                            className="flex h-11 items-center gap-2 rounded-full bg-destructive/10 px-4 text-sm font-medium text-destructive"
                        >
                            <ArrowRightOnRectangleIcon className="h-5 w-5" />
                            {t('common.logout')}
                        </button>
                    </div>
                </div>
            )}

            {/* Mobile tab bar */}
            <nav
                className="md:hidden fixed inset-x-0 bottom-0 z-50 border-t border-border bg-background/90 pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] backdrop-blur-md"
                aria-label={t('shell.quickNav')}
            >
                <div className="grid h-16 grid-cols-5 items-center">
                    {mobileTabs.slice(0, 2).map((name) => {
                        const item = navItems.find((n) => n.name === name);
                        return <TabLink key={name} item={item} label={t(`nav.${name}`)} onClick={() => setIsMobileMenuOpen(false)} />;
                    })}
                    <div className="flex justify-center">
                        <button
                            type="button"
                            onClick={openNewTransaction}
                            aria-label={t('transactions.addTransaction')}
                            className="flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg shadow-primary/30 active:scale-95"
                        >
                            <PlusIcon className="h-6 w-6" />
                        </button>
                    </div>
                    <TabLink item={navItems.find((n) => n.name === 'wallets')} label={t('nav.wallets')} onClick={() => setIsMobileMenuOpen(false)} />
                    <button
                        type="button"
                        onClick={() => setIsMobileMenuOpen((open) => !open)}
                        aria-label={t(isMobileMenuOpen ? 'shell.closeMenu' : 'shell.openMenu')}
                        aria-expanded={isMobileMenuOpen}
                        aria-controls="mobile-nav"
                        className={`flex flex-col items-center gap-1 text-[11px] ${isMobileMenuOpen ? 'text-foreground' : 'text-muted-foreground'}`}
                    >
                        {isMobileMenuOpen ? <XMarkIcon className="h-6 w-6" /> : <Bars3Icon className="h-6 w-6" />}
                        {t('shell.menu')}
                    </button>
                </div>
            </nav>

            {/* Main content */}
            <main className="flex-1 flex flex-col min-w-0 overflow-hidden relative">
                <div className="flex-1 overflow-y-auto pt-14 md:pt-0">
                    <div className="mx-auto max-w-[1400px] px-4 pt-4 pb-[calc(6rem+env(safe-area-inset-bottom))] md:px-8 md:py-8">
                        {/* keyed by path so each page eases in on navigation */}
                        <div key={location.pathname} className="page-in">
                            <Outlet />
                        </div>
                    </div>
                </div>
            </main>
        </div>
    );
}

function TabLink({ item, label, onClick }) {
    return (
        <NavLink
            to={item.path}
            end={item.path === '/'}
            onClick={onClick}
            className={({ isActive }) => `flex flex-col items-center gap-1 text-[11px] ${isActive ? 'text-foreground font-medium' : 'text-muted-foreground'}`}
        >
            <item.icon className="h-6 w-6" />
            {label}
        </NavLink>
    );
}
