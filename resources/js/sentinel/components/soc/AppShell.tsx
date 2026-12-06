import { useEffect, useState, type ReactNode } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import {
    Activity,
    AlertTriangle,
    Bell,
    BookOpenCheck,
    ChevronDown,
    Command,
    FileClock,
    LayoutDashboard,
    LogOut,
    Menu,
    PanelLeftClose,
    PanelLeftOpen,
    Search,
    Server,
    Settings2,
    Shield,
} from 'lucide-react';

import { Avatar, AvatarFallback } from '../ui/avatar';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '../ui/dropdown-menu';
import { Input } from '../ui/input';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '../ui/sheet';

import { cn } from '../../lib/utils';
import { mockEvents } from '../../features/sentinel/data';
import { useSentinelState } from '../../features/sentinel/StateProvider';

/* =========================================================
   TYPES
========================================================= */

interface SentinelPermissions {
    viewDashboard: boolean;
    viewEvents: boolean;
    viewRules: boolean;
    manageRules: boolean;
    viewAlerts: boolean;
    triageAlerts: boolean;
    viewIncidents: boolean;
    investigateIncidents: boolean;
    viewSources: boolean;
    manageSources: boolean;
    viewAuditLogs: boolean;
    manageUsers: boolean;
    manageSettings: boolean;
}

interface SentinelUser {
    id: number;
    name: string;
    email: string;
    role: string;
    isActive: boolean;
}

interface SentinelSharedProps {
    [key: string]: unknown;

    auth?: {
        user: SentinelUser | null;
        permissions: SentinelPermissions;
    };
}

/* =========================================================
   DEFAULT PERMISSIONS
   Fail-closed: akses tidak diberikan jika props belum tersedia.
========================================================= */

const defaultPermissions: SentinelPermissions = {
    viewDashboard: false,
    viewEvents: false,
    viewRules: false,
    manageRules: false,
    viewAlerts: false,
    triageAlerts: false,
    viewIncidents: false,
    investigateIncidents: false,
    viewSources: false,
    manageSources: false,
    viewAuditLogs: false,
    manageUsers: false,
    manageSettings: false,
};

/* =========================================================
   NAVIGATION
========================================================= */

const mainLinks = [
    {
        title: 'Overview',
        to: '/',
        icon: LayoutDashboard,
    },
    {
        title: 'Security Events',
        to: '/events',
        icon: Activity,
    },
    {
        title: 'Detection Rules',
        to: '/rules',
        icon: BookOpenCheck,
    },
    {
        title: 'Alerts',
        to: '/alerts',
        icon: AlertTriangle,
    },
    {
        title: 'Incidents',
        to: '/incidents',
        icon: Shield,
    },
    {
        title: 'Sources',
        to: '/sources',
        icon: Server,
    },
    {
        title: 'Audit Logs',
        to: '/audit',
        icon: FileClock,
    },
] as const;

const settingsLink = {
    title: 'Settings',
    to: '/settings',
    icon: Settings2,
} as const;

const allLinks = [...mainLinks, settingsLink] as const;

const titleByPath: Record<string, string> = Object.fromEntries(allLinks.map((item) => [item.to, item.title]));

/* =========================================================
   HELPERS
========================================================= */

function canAccessPath(path: string, permissions: SentinelPermissions): boolean {
    switch (path) {
        case '/':
            return permissions.viewDashboard;

        case '/events':
            return permissions.viewEvents;

        case '/rules':
            return permissions.viewRules;

        case '/alerts':
            return permissions.viewAlerts;

        case '/incidents':
            return permissions.viewIncidents;

        case '/sources':
            return permissions.viewSources;

        case '/audit':
            return permissions.viewAuditLogs;

        case '/settings':
            return permissions.manageSettings;

        default:
            return false;
    }
}

function getInitials(name?: string | null): string {
    if (!name?.trim()) {
        return 'NA';
    }

    return name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part.charAt(0))
        .join('')
        .toUpperCase();
}

function getRoleLabel(role?: string): string {
    switch (role?.toLowerCase()) {
        case 'super_admin':
            return 'Super Administrator';

        case 'admin':
            return 'Administrator';

        case 'security_analyst':
            return 'Security Analyst';

        default:
            return 'User';
    }
}

/* =========================================================
   BRAND
========================================================= */

function BrandMark({ compact = false }: { compact?: boolean }) {
    return (
        <div className="flex min-w-0 items-center gap-3">
            <div className="grid size-9 shrink-0 place-items-center rounded-md bg-primary text-primary-foreground">
                <Shield className="size-[18px]" aria-hidden="true" />
            </div>

            {!compact && (
                <div className="min-w-0">
                    <p className="truncate text-[15px] font-semibold leading-5 text-sidebar-foreground">Sentinel</p>

                    <p className="truncate text-[10px] leading-4 text-muted-foreground">Security Operations Center</p>
                </div>
            )}
        </div>
    );
}

/* =========================================================
   NAVIGATION LINKS
========================================================= */

function NavigationLinks({ collapsed = false, onSelect }: { collapsed?: boolean; onSelect?: () => void }) {
    const page = usePage<SentinelSharedProps>();

    const pathname = page.url.split('?')[0] || '/';

    const permissions = page.props.auth?.permissions ?? defaultPermissions;

    const renderLink = (item: (typeof allLinks)[number]) => {
        if (!canAccessPath(item.to, permissions)) {
            return null;
        }

        const active = pathname === item.to;
        const Icon = item.icon;

        return (
            <Link
                key={item.to}
                href={item.to}
                onClick={onSelect}
                title={collapsed ? item.title : undefined}
                aria-label={item.title}
                aria-current={active ? 'page' : undefined}
                className={cn(
                    'group flex h-9 items-center gap-3 rounded-sm px-2.5 text-sm transition-colors',
                    active
                        ? 'bg-sidebar-accent font-medium text-sidebar-accent-foreground'
                        : 'text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
                    collapsed && 'justify-center px-0',
                )}
            >
                <Icon className="size-4 shrink-0" aria-hidden="true" />

                {!collapsed && <span className="truncate">{item.title}</span>}
            </Link>
        );
    };

    return (
        <div className="flex min-h-0 flex-1 flex-col gap-1 px-2.5">
            {!collapsed ? (
                <p className="px-2.5 pb-2 pt-5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Workspace
                </p>
            ) : (
                <div className="h-4" />
            )}

            {mainLinks.map(renderLink)}

            {permissions.manageSettings && (
                <>
                    {!collapsed ? (
                        <p className="px-2.5 pb-2 pt-6 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                            System
                        </p>
                    ) : (
                        <div className="my-3 border-t border-sidebar-border" />
                    )}

                    {renderLink(settingsLink)}
                </>
            )}
        </div>
    );
}

/* =========================================================
   USER IDENTITY
========================================================= */

function UserIdentity({ compact = false }: { compact?: boolean }) {
    const page = usePage<SentinelSharedProps>();

    const user = page.props.auth?.user;

    const initials = getInitials(user?.name);
    const roleLabel = getRoleLabel(user?.role);

    return (
        <div
            className={cn(
                'flex items-center gap-2.5 border-t border-sidebar-border px-3 py-3',
                compact && 'justify-center px-0',
            )}
        >
            <Avatar className="size-8 shrink-0">
                <AvatarFallback className="bg-secondary text-[11px] font-semibold text-secondary-foreground">
                    {initials}
                </AvatarFallback>
            </Avatar>

            {!compact && (
                <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-sidebar-foreground">
                        {user?.name ?? 'Unknown user'}
                    </p>

                    <p className="truncate text-[10px] text-muted-foreground">{roleLabel}</p>
                </div>
            )}

            {!compact && <ChevronDown className="size-3 text-muted-foreground" aria-hidden="true" />}
        </div>
    );
}

/* =========================================================
   SIDEBAR
========================================================= */

function SidebarBody({ collapsed = false, onSelect }: { collapsed?: boolean; onSelect?: () => void }) {
    return (
        <div className="flex h-full flex-col">
            <div
                className={cn(
                    'flex h-16 items-center border-b border-sidebar-border px-4',
                    collapsed && 'justify-center px-0',
                )}
            >
                <BrandMark compact={collapsed} />
            </div>

            <div className="flex min-h-0 flex-1 flex-col py-2">
                <NavigationLinks collapsed={collapsed} onSelect={onSelect} />
            </div>

            <UserIdentity compact={collapsed} />
        </div>
    );
}

/* =========================================================
   GLOBAL SEARCH
========================================================= */

function GlobalSearch({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
    const [query, setQuery] = useState('');

    const page = usePage<SentinelSharedProps>();

    const permissions = page.props.auth?.permissions ?? defaultPermissions;

    const normalized = query.trim().toLowerCase();

    const navResults = allLinks.filter(
        (item) => canAccessPath(item.to, permissions) && item.title.toLowerCase().includes(normalized),
    );

    const eventResults =
        permissions.viewEvents && normalized.length > 1
            ? mockEvents
                  .filter((event) =>
                      `${event.id} ${event.eventType} ${event.source} ${event.sourceIp}`
                          .toLowerCase()
                          .includes(normalized),
                  )
                  .slice(0, 3)
            : [];

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-xl gap-3 p-4 sm:p-5">
                <DialogHeader>
                    <DialogTitle>Search Sentinel</DialogTitle>

                    <DialogDescription>Find a workspace section or a simulated security event.</DialogDescription>
                </DialogHeader>

                <div className="relative">
                    <Search
                        className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                        aria-hidden="true"
                    />

                    <Input
                        autoFocus
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        className="pl-9"
                        placeholder="Search sections, events, or sources"
                        aria-label="Search sections, events, or sources"
                    />
                </div>

                <div className="max-h-72 overflow-y-auto">
                    <p className="px-2 py-2 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                        Sections
                    </p>

                    {navResults.length > 0 ? (
                        navResults.map((item) => (
                            <Button key={item.to} variant="ghost" className="h-9 w-full justify-start" asChild>
                                <Link href={item.to} onClick={() => onOpenChange(false)}>
                                    <item.icon className="size-4" />
                                    {item.title}
                                </Link>
                            </Button>
                        ))
                    ) : (
                        <p className="px-2 py-2 text-xs text-muted-foreground">No matching sections.</p>
                    )}

                    {eventResults.length > 0 && (
                        <>
                            <p className="px-2 py-2 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                                Simulated events
                            </p>

                            {eventResults.map((event) => (
                                <Button
                                    key={event.id}
                                    variant="ghost"
                                    className="h-auto w-full justify-start py-2 text-left"
                                    asChild
                                >
                                    <Link href="/events" onClick={() => onOpenChange(false)}>
                                        <Activity className="size-4 shrink-0" />

                                        <span className="min-w-0">
                                            <span className="block truncate text-xs">{event.eventType}</span>

                                            <span className="block text-[10px] text-muted-foreground">
                                                {event.id} · {event.source}
                                            </span>
                                        </span>
                                    </Link>
                                </Button>
                            ))}
                        </>
                    )}
                </div>

                <div className="flex items-center gap-1 border-t border-border pt-3 text-[10px] text-muted-foreground">
                    <Command className="size-3" />
                    Local demo search
                </div>
            </DialogContent>
        </Dialog>
    );
}

/* =========================================================
   TOP BAR
========================================================= */

function TopBar({
    collapsed,
    onToggle,
    onMenuOpen,
}: {
    collapsed: boolean;
    onToggle: () => void;
    onMenuOpen: () => void;
}) {
    const page = usePage<SentinelSharedProps>();

    const pathname = page.url.split('?')[0] || '/';

    const user = page.props.auth?.user;

    const permissions = page.props.auth?.permissions ?? defaultPermissions;

    const { alerts } = useSentinelState();

    const [searchOpen, setSearchOpen] = useState(false);

    const pageTitle = titleByPath[pathname] ?? 'Sentinel';

    const initials = getInitials(user?.name);

    const roleLabel = getRoleLabel(user?.role);

    const activeAlerts = alerts.filter((alert) => alert.status !== 'Resolved').length;

    useEffect(() => {
        const handleShortcut = (event: KeyboardEvent) => {
            if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
                event.preventDefault();
                setSearchOpen(true);
            }
        };

        window.addEventListener('keydown', handleShortcut);

        return () => {
            window.removeEventListener('keydown', handleShortcut);
        };
    }, []);

    return (
        <>
            <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-border bg-background/95 px-3 backdrop-blur-sm sm:px-5 lg:px-7">
                {/* LEFT SECTION */}
                <div className="flex min-w-0 items-center gap-2 sm:gap-3">
                    <Button
                        variant="ghost"
                        size="icon"
                        className="md:hidden"
                        onClick={onMenuOpen}
                        aria-label="Open navigation"
                    >
                        <Menu className="size-4" />
                    </Button>

                    <Button
                        variant="ghost"
                        size="icon"
                        className="hidden md:inline-flex"
                        onClick={onToggle}
                        aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'}
                        title={collapsed ? 'Expand navigation' : 'Collapse navigation'}
                    >
                        {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
                    </Button>

                    <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-foreground">{pageTitle}</p>

                        <p className="hidden text-[10px] text-muted-foreground sm:block">
                            Sentinel Workspace
                            <span className="px-1">/</span>
                            {pageTitle}
                        </p>
                    </div>
                </div>

                {/* RIGHT SECTION */}
                <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                    {/* DESKTOP SEARCH */}
                    <Button
                        variant="outline"
                        size="sm"
                        className="hidden h-8 gap-2 px-2.5 text-xs text-muted-foreground sm:inline-flex"
                        onClick={() => setSearchOpen(true)}
                    >
                        <Search className="size-3.5" />

                        <span>Search</span>

                        <kbd className="hidden rounded-sm border border-border px-1 text-[9px] lg:inline">Ctrl K</kbd>
                    </Button>

                    {/* MOBILE SEARCH */}
                    <Button
                        variant="ghost"
                        size="icon"
                        className="sm:hidden"
                        onClick={() => setSearchOpen(true)}
                        aria-label="Search"
                    >
                        <Search className="size-4" />
                    </Button>

                    {/* DEMO INDICATOR */}
                    <span
                        aria-label="DEMO DATA"
                        title="DEMO DATA"
                        className="inline-flex items-center gap-1 rounded-sm border border-border bg-card px-1.5 py-1 text-[8px] font-semibold tracking-wide text-muted-foreground md:gap-1.5 md:px-2 md:text-[9px]"
                    >
                        <span className="size-1.5 rounded-full bg-status-warning" />

                        <span className="md:hidden">DEMO</span>

                        <span className="hidden md:inline">DEMO DATA</span>
                    </span>

                    {/* NOTIFICATIONS */}
                    {permissions.viewAlerts && (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon" className="relative" aria-label="Notifications">
                                    <Bell className="size-4" />

                                    {activeAlerts > 0 && (
                                        <span className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-severity-critical" />
                                    )}
                                </Button>
                            </DropdownMenuTrigger>

                            <DropdownMenuContent align="end" className="w-72">
                                <DropdownMenuLabel className="flex items-center justify-between">
                                    <span>Notifications</span>

                                    <span className="text-[10px] font-normal text-muted-foreground">
                                        {activeAlerts} open
                                    </span>
                                </DropdownMenuLabel>

                                <DropdownMenuSeparator />

                                {alerts.length > 0 ? (
                                    alerts.slice(0, 3).map((alert) => (
                                        <DropdownMenuItem key={alert.id} asChild>
                                            <Link href="/alerts">
                                                <span className="mr-2 size-1.5 shrink-0 rounded-full bg-severity-high" />

                                                <span className="min-w-0">
                                                    <span className="block truncate text-xs">{alert.title}</span>

                                                    <span className="block text-[10px] text-muted-foreground">
                                                        {alert.id}
                                                    </span>
                                                </span>
                                            </Link>
                                        </DropdownMenuItem>
                                    ))
                                ) : (
                                    <p className="px-2 py-3 text-xs text-muted-foreground">
                                        No notifications available.
                                    </p>
                                )}

                                <DropdownMenuSeparator />

                                <DropdownMenuItem asChild>
                                    <Link href="/alerts" className="text-xs font-medium">
                                        View alerts
                                    </Link>
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    )}

                    {/* USER PROFILE */}
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="ghost" className="h-8 gap-2 px-1.5" aria-label="Open profile menu">
                                <Avatar className="size-7">
                                    <AvatarFallback className="bg-secondary text-[10px] font-semibold text-secondary-foreground">
                                        {initials}
                                    </AvatarFallback>
                                </Avatar>

                                <span className="hidden max-w-32 truncate text-xs font-medium sm:inline">
                                    {user?.name ?? 'Unknown user'}
                                </span>

                                <ChevronDown className="hidden size-3 text-muted-foreground sm:block" />
                            </Button>
                        </DropdownMenuTrigger>

                        <DropdownMenuContent align="end" className="w-52">
                            <DropdownMenuLabel>
                                <span className="block truncate text-xs">{user?.name ?? 'Unknown user'}</span>

                                <span className="block truncate text-[10px] font-normal text-muted-foreground">
                                    {roleLabel}
                                </span>

                                {user?.email && (
                                    <span className="block truncate text-[10px] font-normal text-muted-foreground">
                                        {user.email}
                                    </span>
                                )}
                            </DropdownMenuLabel>

                            <DropdownMenuSeparator />

                            {permissions.manageSettings && (
                                <DropdownMenuItem asChild>
                                    <Link href="/settings">
                                        <Settings2 className="mr-2 size-4" />
                                        Profile and settings
                                    </Link>
                                </DropdownMenuItem>
                            )}

                            {permissions.viewAuditLogs && (
                                <DropdownMenuItem asChild>
                                    <Link href="/audit">
                                        <FileClock className="mr-2 size-4" />
                                        Audit activity
                                    </Link>
                                </DropdownMenuItem>
                            )}

                            <DropdownMenuSeparator />

                            <DropdownMenuItem
                                className="text-destructive focus:text-destructive"
                                onSelect={() => router.post('/logout')}
                            >
                                <LogOut className="mr-2 size-4" />
                                Log out
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
            </header>

            <GlobalSearch open={searchOpen} onOpenChange={setSearchOpen} />
        </>
    );
}

/* =========================================================
   APP SHELL
========================================================= */

export function AppShell({ children }: { children: ReactNode }) {
    const [collapsed, setCollapsed] = useState(false);
    const [mobileOpen, setMobileOpen] = useState(false);

    return (
        <div className="min-h-svh bg-background text-foreground">
            {/* DESKTOP SIDEBAR */}
            <aside
                className={cn(
                    'fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-sidebar-border bg-sidebar transition-[width] duration-200 md:flex',
                    collapsed ? 'w-[76px]' : 'w-60',
                )}
            >
                <SidebarBody collapsed={collapsed} />
            </aside>

            {/* MOBILE SIDEBAR */}
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
                <SheetContent side="left" className="w-[280px] p-0">
                    <SheetHeader className="sr-only">
                        <SheetTitle>Sentinel navigation</SheetTitle>

                        <SheetDescription>Choose a workspace section.</SheetDescription>
                    </SheetHeader>

                    <SidebarBody onSelect={() => setMobileOpen(false)} />
                </SheetContent>
            </Sheet>

            {/* MAIN CONTENT */}
            <div className={cn('min-h-svh transition-[padding] duration-200', collapsed ? 'md:pl-[76px]' : 'md:pl-60')}>
                <TopBar
                    collapsed={collapsed}
                    onToggle={() => setCollapsed((value) => !value)}
                    onMenuOpen={() => setMobileOpen(true)}
                />

                <main className="mx-auto w-full max-w-[1640px] px-3 py-5 sm:px-5 sm:py-6 lg:px-7 lg:py-7">
                    {children}
                </main>
            </div>
        </div>
    );
}
