import React, { useState } from 'react';
import { Link, useNavigate, Navigate } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/stores/authStore';
import { EyeIcon, EyeSlashIcon, ShieldCheckIcon } from '@heroicons/react/24/outline';
import { Button } from "@/components/ui/compat";
import { Input } from "@/components/ui/compat";
import { Card } from "@/components/ui/compat";
import { useT } from '@/hooks/useTranslation';

function AuthLayout({ title, subtitle, children }) {
    const { user, isReady } = useAuthStore();
    const t = useT();

    if (!isReady) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-background">
                <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
            </div>
        );
    }
    
    // Automatically redirect to dashboard if user is already authenticated or mocked
    if (user) {
        return <Navigate to="/" replace />;
    }

    return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-background relative overflow-hidden">
            <div className="w-full max-w-md relative z-10 space-y-8">
                <div className="text-center space-y-4">
                    <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-foreground">
                        <span className="h-3.5 w-3.5 rounded-full bg-primary" />
                    </div>
                    <div className="space-y-1">
                        <h1 className="text-3xl font-semibold text-foreground tracking-tight">{title}</h1>
                        <p className="text-sm font-medium text-muted-foreground">{subtitle}</p>
                    </div>
                </div>
                <Card className="rounded-[28px] p-6 sm:p-8">
                    {children}
                </Card>
                <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
                    <ShieldCheckIcon className="h-4 w-4" />
                    {t('auth.secure')}
                </div>
            </div>
        </div>
    );
}

export function Login() {
    const [form, setForm] = useState({ email: '', password: '' });
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [showPw, setShowPw] = useState(false);
    const { setAuth } = useAuthStore();
    const navigate = useNavigate();
    const t = useT();

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true); setError('');
        const { data, error: err } = await supabase.auth.signInWithPassword({ email: form.email, password: form.password });
        if (err) { setError(err.message); setLoading(false); return; }
        setAuth(data.user, data.session);
        navigate('/');
        setLoading(false);
    };

    return (
        <AuthLayout title={t('auth.loginTitle')} subtitle={t('auth.loginSubtitle')}>
            <form onSubmit={handleSubmit} className="space-y-6">
                <Input 
                    type="email" 
                    label={t('auth.email')}
                    placeholder="you@example.com" 
                    value={form.email}
                    onValueChange={v => setForm(f => ({ ...f, email: v }))} 
                    required
                    variant="flat"
                    className="font-bold"
                />
                
                <Input 
                    type={showPw ? 'text' : 'password'} 
                    label={t('auth.password')}
                    placeholder="••••••••" 
                    value={form.password}
                    onValueChange={v => setForm(f => ({ ...f, password: v }))} 
                    required
                    variant="flat"
                    className="font-bold"
                    endContent={
                        <button type="button" onClick={() => setShowPw(s => !s)} aria-label={showPw ? t('auth.hidePassword') : t('auth.showPassword')} className="text-muted-foreground hover:text-foreground rounded-md focus-visible:outline-2 focus-visible:outline-primary">
                            {showPw ? <EyeSlashIcon className="h-5 w-5" /> : <EyeIcon className="h-5 w-5" />}
                        </button>
                    }
                />

                {error && <p role="alert" className="text-sm font-medium text-center text-danger">{error}</p>}
                
                <Button 
                    type="submit" 
                    isLoading={loading}
                    color="primary"
                    className="w-full font-semibold text-lg py-7 rounded-2xl shadow-xl shadow-primary/20"
                >
                    {t('auth.signIn')}
                </Button>
            </form>
            <div className="pt-6 border-t border-border mt-6">
                <p className="text-center text-sm font-medium text-muted-foreground">
                    {t('auth.noAccount')}{' '}
                    <Link to="/register" className="font-semibold text-primary hover:underline">{t('auth.register')}</Link>
                </p>
            </div>
        </AuthLayout>
    );
}

export function Register() {
    const [form, setForm] = useState({ email: '', password: '', fullName: '' });
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [showPw, setShowPw] = useState(false);
    const { setAuth } = useAuthStore();
    const navigate = useNavigate();
    const t = useT();

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true); setError('');
        const { data, error: err } = await supabase.auth.signUp({
            email: form.email,
            password: form.password,
            options: { data: { full_name: form.fullName } },
        });
        if (err) { setError(err.message); setLoading(false); return; }
        setAuth(data.user, data.session);
        navigate('/');
        setLoading(false);
    };

    return (
        <AuthLayout title={t('auth.registerTitle')} subtitle={t('auth.registerSubtitle')}>
            <form onSubmit={handleSubmit} className="space-y-6">
                <Input 
                    label={t('auth.fullName')}
                    placeholder="Nguyễn Văn A" 
                    value={form.fullName}
                    onValueChange={v => setForm(f => ({ ...f, fullName: v }))} 
                    variant="flat"
                    className="font-bold"
                />
                <Input 
                    type="email" 
                    label={t('auth.email')}
                    placeholder="you@example.com" 
                    value={form.email}
                    onValueChange={v => setForm(f => ({ ...f, email: v }))} 
                    required
                    variant="flat"
                    className="font-bold"
                />
                <Input 
                    type={showPw ? 'text' : 'password'} 
                    label={t('auth.password')}
                    placeholder={t('auth.passwordHint')} 
                    value={form.password}
                    onValueChange={v => setForm(f => ({ ...f, password: v }))} 
                    required
                    variant="flat"
                    className="font-bold"
                    endContent={
                        <button type="button" onClick={() => setShowPw(s => !s)} aria-label={showPw ? t('auth.hidePassword') : t('auth.showPassword')} className="text-muted-foreground hover:text-foreground rounded-md focus-visible:outline-2 focus-visible:outline-primary">
                            {showPw ? <EyeSlashIcon className="h-5 w-5" /> : <EyeIcon className="h-5 w-5" />}
                        </button>
                    }
                />
                {error && <p role="alert" className="text-sm font-medium text-center text-danger">{error}</p>}
                
                <Button 
                    type="submit" 
                    isLoading={loading}
                    color="primary"
                    className="w-full font-semibold text-lg py-7 rounded-2xl shadow-xl shadow-primary/20"
                >
                    {t('auth.createAccount')}
                </Button>
            </form>
            <div className="pt-6 border-t border-border mt-6">
                <p className="text-center text-sm font-medium text-muted-foreground">
                    {t('auth.hasAccount')}{' '}
                    <Link to="/login" className="font-semibold text-primary hover:underline">{t('auth.signIn')}</Link>
                </p>
            </div>
        </AuthLayout>
    );
}
