import { Head, useForm } from '@inertiajs/react';
import { useState, type FormEvent } from 'react';
import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail, ShieldCheck } from 'lucide-react';

interface LoginForm {
    email: string;
    password: string;
    remember: boolean;
}

export default function Login() {
    const [showPassword, setShowPassword] = useState(false);

    const { data, setData, post, processing, errors, reset } = useForm<LoginForm>({
        email: '',
        password: '',
        remember: false,
    });

    const submit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();

        post('/login', {
            onFinish: () => reset('password'),
        });
    };

    return (
        <>
            <Head title="Sign In — Sentinel" />

            <main className="relative flex min-h-screen items-center justify-center bg-background px-5 py-12 text-foreground">
                <div className="w-full max-w-md">
                    <div className="mb-9 flex items-center gap-3">
                        <div className="flex size-12 items-center justify-center rounded-xl border border-border bg-card">
                            <ShieldCheck className="size-6" />
                        </div>

                        <div>
                            <h1 className="text-xl font-bold tracking-tight">SENTINEL</h1>
                            <p className="text-xs text-muted-foreground">Security Operations Center</p>
                        </div>
                    </div>

                    <section className="rounded-2xl border border-border bg-card p-7 shadow-sm sm:p-9">
                        <div className="mb-8">
                            <div className="mb-3 inline-flex items-center rounded-full border border-border px-3 py-1 text-xs text-muted-foreground">
                                Authorized Personnel Only
                            </div>

                            <h2 className="text-2xl font-semibold tracking-tight">Welcome back</h2>

                            <p className="mt-2 text-sm text-muted-foreground">
                                Sign in to access your security workspace.
                            </p>
                        </div>

                        <form onSubmit={submit} className="space-y-5">
                            <div className="space-y-2">
                                <label htmlFor="email" className="text-sm font-medium">
                                    Email address
                                </label>

                                <div className="relative">
                                    <Mail className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />

                                    <input
                                        id="email"
                                        type="email"
                                        autoComplete="username"
                                        placeholder="analyst@example.com"
                                        value={data.email}
                                        onChange={(event) => setData('email', event.target.value)}
                                        required
                                        autoFocus
                                        className="h-11 w-full rounded-lg border border-border bg-background pl-10 pr-4 text-sm outline-none transition focus:ring-2 focus:ring-ring"
                                    />
                                </div>

                                {errors.email && <p className="text-xs text-destructive">{errors.email}</p>}
                            </div>

                            <div className="space-y-2">
                                <label htmlFor="password" className="text-sm font-medium">
                                    Password
                                </label>

                                <div className="relative">
                                    <LockKeyhole className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />

                                    <input
                                        id="password"
                                        type={showPassword ? 'text' : 'password'}
                                        autoComplete="current-password"
                                        placeholder="Enter your password"
                                        value={data.password}
                                        onChange={(event) => setData('password', event.target.value)}
                                        required
                                        className="h-11 w-full rounded-lg border border-border bg-background pl-10 pr-11 text-sm outline-none transition focus:ring-2 focus:ring-ring"
                                    />

                                    <button
                                        type="button"
                                        onClick={() => setShowPassword((previous) => !previous)}
                                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                                    >
                                        {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                                    </button>
                                </div>

                                {errors.password && <p className="text-xs text-destructive">{errors.password}</p>}
                            </div>

                            <label className="flex cursor-pointer items-center gap-2 text-sm text-muted-foreground">
                                <input
                                    type="checkbox"
                                    checked={data.remember}
                                    onChange={(event) => setData('remember', event.target.checked)}
                                    className="size-4 rounded border-border accent-primary"
                                />
                                Remember me
                            </label>

                            <button
                                type="submit"
                                disabled={processing}
                                className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                                {processing ? 'Authenticating...' : 'Sign in'}
                                {!processing && <ArrowRight className="size-4" />}
                            </button>
                        </form>
                    </section>

                    <p className="mt-7 text-center text-xs text-muted-foreground">
                        Sentinel Security Monitoring Platform
                    </p>

                    <p className="mt-2 text-center text-xs text-muted-foreground">
                        Protected workspace. Access restricted to authorized users.
                    </p>
                </div>
            </main>
        </>
    );
}
