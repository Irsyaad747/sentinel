import { useState } from 'react';
import { Form, Link, usePage } from '@inertiajs/react';
import {
    Bell,
    ChevronRight,
    CircleUserRound,
    KeyRound,
    ListChecks,
    Network,
    Settings2,
    ShieldCheck,
    Users,
} from 'lucide-react';

import { Avatar, AvatarFallback } from '../../ui/avatar';
import { Button } from '../../ui/button';
import { Input } from '../../ui/input';
import { Label } from '../../ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../ui/table';
import { PageHeader, Panel } from '../primitives';

const sections = [
    { id: 'general', title: 'General Settings', icon: Settings2 },
    { id: 'profile', title: 'User Profile', icon: CircleUserRound },
    { id: 'users', title: 'User Management', icon: Users },
    { id: 'roles', title: 'Roles and Permissions', icon: ListChecks },
    { id: 'notifications', title: 'Notification Preferences', icon: Bell },
    { id: 'retention', title: 'Event Retention', icon: Network },
    { id: 'security', title: 'Security Configuration', icon: ShieldCheck },
] as const;

type SectionId = (typeof sections)[number]['id'];

type ManagedUser = {
    id: number;
    name: string;
    email: string;
    role: string;
    isActive: boolean;
    createdAt: string;
};

type CurrentUser = {
    id: number;
    name: string;
    email: string;
    role: string;
};

type SystemSettings = {
    workspaceName: string;
    timezone: string;
    retentionDays: number;
};

function SectionContent({
    section,
    users,
    currentUser,
    systemSettings,
}: {
    section: SectionId;
    users: ManagedUser[];
    currentUser: CurrentUser;
    systemSettings: SystemSettings;
}) {
    if (section === 'general')
        return (
            <Panel
                title="Workspace settings"
                description="Set the workspace identity and the timezone used for event timestamps."
            >
                <Form action="/settings/general" method="post" className="max-w-xl space-y-4">
                    {({ errors, processing }) => (
                        <>
                            <div className="space-y-2">
                                <Label htmlFor="workspace-name">Workspace name</Label>
                                <Input
                                    id="workspace-name"
                                    name="workspace_name"
                                    defaultValue={systemSettings.workspaceName}
                                    required
                                    maxLength={120}
                                />
                                {errors.workspace_name ? (
                                    <p className="text-xs text-destructive">{errors.workspace_name}</p>
                                ) : null}
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="workspace-timezone">Timezone</Label>
                                <select
                                    id="workspace-timezone"
                                    name="timezone"
                                    defaultValue={systemSettings.timezone}
                                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                                >
                                    <option value="UTC">UTC</option>
                                    <option value="America/Los_Angeles">Pacific Time</option>
                                    <option value="Europe/London">London</option>
                                </select>
                                {errors.timezone ? <p className="text-xs text-destructive">{errors.timezone}</p> : null}
                            </div>
                            <Button type="submit" disabled={processing}>
                                {processing ? 'Saving…' : 'Save workspace settings'}
                            </Button>
                        </>
                    )}
                </Form>
            </Panel>
        );
    if (section === 'profile')
        return (
            <div className="space-y-4">
                <Panel
                    title="Your profile"
                    description="Update the identity details associated with your Sentinel account."
                >
                    <Form action="/profile" method="post" className="max-w-xl space-y-4">
                        {({ errors, processing }) => (
                            <>
                                <div className="flex items-center gap-3 border-b border-border pb-4">
                                    <Avatar className="size-12">
                                        <AvatarFallback className="bg-secondary text-sm font-semibold">
                                            {currentUser.name
                                                .split(/\s+/)
                                                .map((part) => part[0])
                                                .join('')
                                                .slice(0, 2)
                                                .toUpperCase()}
                                        </AvatarFallback>
                                    </Avatar>
                                    <div>
                                        <p className="text-sm font-medium">
                                            {currentUser.role === 'admin' ? 'Administrator' : 'Security analyst'}
                                        </p>
                                        <p className="text-xs text-muted-foreground">{currentUser.email}</p>
                                    </div>
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="profile-name">Display name</Label>
                                    <Input
                                        id="profile-name"
                                        name="name"
                                        defaultValue={currentUser.name}
                                        autoComplete="name"
                                        required
                                        maxLength={120}
                                    />
                                    {errors.name ? <p className="text-xs text-destructive">{errors.name}</p> : null}
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="profile-email">Email address</Label>
                                    <Input
                                        id="profile-email"
                                        name="email"
                                        type="email"
                                        defaultValue={currentUser.email}
                                        autoComplete="email"
                                        required
                                        maxLength={254}
                                    />
                                    {errors.email ? <p className="text-xs text-destructive">{errors.email}</p> : null}
                                </div>
                                <Button type="submit" disabled={processing}>
                                    {processing ? 'Saving…' : 'Save profile'}
                                </Button>
                            </>
                        )}
                    </Form>
                </Panel>
                <Panel title="Change password" description="Confirm your current password before choosing a new one.">
                    <Form action="/profile/password" method="post" className="grid max-w-xl gap-4">
                        {({ errors, processing }) => (
                            <>
                                <div className="space-y-2">
                                    <Label htmlFor="current-password">Current password</Label>
                                    <Input
                                        id="current-password"
                                        name="current_password"
                                        type="password"
                                        autoComplete="current-password"
                                        required
                                    />
                                    {errors.current_password ? (
                                        <p className="text-xs text-destructive">{errors.current_password}</p>
                                    ) : null}
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="new-password">New password</Label>
                                    <Input
                                        id="new-password"
                                        name="password"
                                        type="password"
                                        autoComplete="new-password"
                                        minLength={12}
                                        maxLength={72}
                                        required
                                    />
                                    {errors.password ? (
                                        <p className="text-xs text-destructive">{errors.password}</p>
                                    ) : null}
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="new-password-confirmation">Confirm new password</Label>
                                    <Input
                                        id="new-password-confirmation"
                                        name="password_confirmation"
                                        type="password"
                                        autoComplete="new-password"
                                        minLength={12}
                                        maxLength={72}
                                        required
                                    />
                                </div>
                                <div>
                                    <Button type="submit" disabled={processing}>
                                        {processing ? 'Updating…' : 'Change password'}
                                    </Button>
                                </div>
                            </>
                        )}
                    </Form>
                </Panel>
            </div>
        );
    if (section === 'users')
        return (
            <Panel title="Workspace users" description="Accounts currently registered in Sentinel.">
                <Form action="/settings/users" method="post" className="mb-6 grid max-w-3xl gap-3 sm:grid-cols-2">
                    {({ errors, processing }) => (
                        <>
                            <div className="space-y-1.5">
                                <Label htmlFor="new-user-name">Name</Label>
                                <Input id="new-user-name" name="name" autoComplete="name" required maxLength={120} />
                                {errors.name ? <p className="text-xs text-destructive">{errors.name}</p> : null}
                            </div>
                            <div className="space-y-1.5">
                                <Label htmlFor="new-user-email">Email</Label>
                                <Input id="new-user-email" name="email" type="email" autoComplete="email" required />
                                {errors.email ? <p className="text-xs text-destructive">{errors.email}</p> : null}
                            </div>
                            <div className="space-y-1.5">
                                <Label htmlFor="new-user-role">Role</Label>
                                <select
                                    id="new-user-role"
                                    name="role"
                                    defaultValue="security_analyst"
                                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                                >
                                    <option value="security_analyst">Security analyst</option>
                                    <option value="admin">Administrator</option>
                                </select>
                                {errors.role ? <p className="text-xs text-destructive">{errors.role}</p> : null}
                            </div>
                            <div className="space-y-1.5">
                                <Label htmlFor="new-user-password">Initial password</Label>
                                <Input
                                    id="new-user-password"
                                    name="password"
                                    type="password"
                                    autoComplete="new-password"
                                    minLength={12}
                                    maxLength={72}
                                    required
                                />
                                {errors.password ? <p className="text-xs text-destructive">{errors.password}</p> : null}
                            </div>
                            <div className="space-y-1.5">
                                <Label htmlFor="new-user-password-confirmation">Confirm password</Label>
                                <Input
                                    id="new-user-password-confirmation"
                                    name="password_confirmation"
                                    type="password"
                                    autoComplete="new-password"
                                    minLength={12}
                                    maxLength={72}
                                    required
                                />
                            </div>
                            <div className="flex items-end">
                                <Button type="submit" disabled={processing}>
                                    {processing ? 'Creating…' : 'Create account'}
                                </Button>
                            </div>
                        </>
                    )}
                </Form>
                <div className="overflow-x-auto">
                    <Table className="min-w-[550px]">
                        <TableHeader>
                            <TableRow>
                                <TableHead>User</TableHead>
                                <TableHead>Role</TableHead>
                                <TableHead>Access</TableHead>
                                <TableHead>Created</TableHead>
                                <TableHead>Manage</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {users.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={5} className="py-8 text-center text-xs text-muted-foreground">
                                        No user accounts found.
                                    </TableCell>
                                </TableRow>
                            ) : (
                                users.map((person) => (
                                    <TableRow key={person.id}>
                                        <TableCell>
                                            <div className="flex items-center gap-2.5">
                                                <Avatar className="size-7">
                                                    <AvatarFallback className="bg-secondary text-[9px]">
                                                        {person.name
                                                            .split(/\s+/)
                                                            .map((part) => part[0])
                                                            .join('')
                                                            .slice(0, 2)
                                                            .toUpperCase()}
                                                    </AvatarFallback>
                                                </Avatar>
                                                <div>
                                                    <p className="text-xs font-medium">{person.name}</p>
                                                    <p className="text-[10px] text-muted-foreground">{person.email}</p>
                                                </div>
                                            </div>
                                        </TableCell>
                                        <TableCell className="text-xs text-muted-foreground">
                                            {person.role === 'admin' ? 'Administrator' : 'Security analyst'}
                                        </TableCell>
                                        <TableCell>
                                            <span className="rounded-sm bg-muted px-2 py-1 text-[10px]">
                                                {person.isActive ? 'Active' : 'Inactive'}
                                            </span>
                                        </TableCell>
                                        <TableCell className="text-xs text-muted-foreground">
                                            {new Date(person.createdAt).toLocaleDateString()}
                                        </TableCell>
                                        <TableCell>
                                            <Form
                                                action={`/settings/users/${person.id}`}
                                                method="post"
                                                className="grid min-w-64 gap-2"
                                            >
                                                {({ errors, processing }) => (
                                                    <>
                                                        <Input
                                                            name="name"
                                                            aria-label={`Name for ${person.email}`}
                                                            defaultValue={person.name}
                                                            required
                                                            maxLength={120}
                                                            className="h-8 text-xs"
                                                        />
                                                        <Input
                                                            name="email"
                                                            type="email"
                                                            aria-label={`Email for ${person.email}`}
                                                            defaultValue={person.email}
                                                            required
                                                            className="h-8 text-xs"
                                                        />
                                                        <div className="flex gap-2">
                                                            <select
                                                                name="role"
                                                                defaultValue={person.role}
                                                                aria-label={`Role for ${person.email}`}
                                                                className="h-8 min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-xs"
                                                            >
                                                                <option value="security_analyst">Analyst</option>
                                                                <option value="admin">Administrator</option>
                                                            </select>
                                                            <select
                                                                name="is_active"
                                                                defaultValue={String(person.isActive)}
                                                                aria-label={`Access for ${person.email}`}
                                                                className="h-8 min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-xs"
                                                            >
                                                                <option value="true">Active</option>
                                                                <option value="false">Inactive</option>
                                                            </select>
                                                        </div>
                                                        {Object.values(errors).length > 0 ? (
                                                            <p className="text-xs text-destructive">
                                                                Check the account fields and try again.
                                                            </p>
                                                        ) : null}
                                                        <Button type="submit" size="sm" disabled={processing}>
                                                            {processing ? 'Saving…' : 'Save changes'}
                                                        </Button>
                                                    </>
                                                )}
                                            </Form>
                                            {currentUser.id !== person.id ? (
                                                <Form
                                                    action={`/settings/users/${person.id}/password`}
                                                    method="post"
                                                    className="mt-2 grid min-w-64 gap-2 border-t border-border pt-2"
                                                >
                                                    {({ errors, processing }) => (
                                                        <>
                                                            <Input
                                                                name="password"
                                                                type="password"
                                                                aria-label={`New password for ${person.email}`}
                                                                autoComplete="new-password"
                                                                placeholder="Set new password (12+ characters)"
                                                                minLength={12}
                                                                maxLength={72}
                                                                required
                                                                className="h-8 text-xs"
                                                            />
                                                            <Input
                                                                name="password_confirmation"
                                                                type="password"
                                                                aria-label={`Confirm new password for ${person.email}`}
                                                                autoComplete="new-password"
                                                                placeholder="Confirm new password"
                                                                minLength={12}
                                                                maxLength={72}
                                                                required
                                                                className="h-8 text-xs"
                                                            />
                                                            {errors.password ? (
                                                                <p className="text-xs text-destructive">
                                                                    {errors.password}
                                                                </p>
                                                            ) : null}
                                                            <Button
                                                                type="submit"
                                                                size="sm"
                                                                variant="outline"
                                                                disabled={processing}
                                                            >
                                                                {processing ? 'Resetting…' : 'Reset password'}
                                                            </Button>
                                                        </>
                                                    )}
                                                </Form>
                                            ) : null}
                                        </TableCell>
                                    </TableRow>
                                ))
                            )}
                        </TableBody>
                    </Table>
                </div>
            </Panel>
        );
    if (section === 'roles')
        return (
            <Panel
                title="Roles and permissions"
                description="Example role capabilities shown for review; no access rules are enforced here."
            >
                <div className="overflow-x-auto">
                    <Table className="min-w-[620px]">
                        <TableHeader>
                            <TableRow>
                                <TableHead>Capability</TableHead>
                                <TableHead>Administrator</TableHead>
                                <TableHead>Security analyst</TableHead>
                                <TableHead>Infrastructure admin</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {[
                                { capability: 'View security events', values: ['Yes', 'Yes', 'Yes'] },
                                { capability: 'Manage detection rules', values: ['Yes', 'Yes', 'Limited'] },
                                { capability: 'Manage incidents', values: ['Yes', 'Yes', 'Limited'] },
                                { capability: 'Register sources', values: ['Yes', 'No', 'Yes'] },
                                { capability: 'Review audit history', values: ['Yes', 'Yes', 'Yes'] },
                                { capability: 'Change workspace settings', values: ['Yes', 'No', 'No'] },
                            ].map((row) => (
                                <TableRow key={row.capability}>
                                    <TableCell className="text-xs font-medium">{row.capability}</TableCell>
                                    {row.values.map((value, index) => (
                                        <TableCell
                                            key={`${row.capability}-${index}`}
                                            className="text-xs text-muted-foreground"
                                        >
                                            {value}
                                        </TableCell>
                                    ))}
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </div>
            </Panel>
        );
    if (section === 'notifications')
        return (
            <Panel title="Alert notifications" description="Alert records and triage actions are available in the Alerts workspace.">
                <div className="flex items-start gap-3 rounded-sm border border-border bg-muted/30 p-4">
                    <Bell className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                    <div>
                        <p className="text-sm font-medium">Delivery channels are not configured</p>
                        <p className="mt-1 text-xs leading-5 text-muted-foreground">
                            Sentinel does not send email, SMS, or push notifications. This page intentionally has no
                            non-functional preference switches. Review current alerts in the Alerts workspace.
                        </p>
                        <Button className="mt-3" variant="outline" size="sm" asChild>
                            <Link href="/alerts">Open alerts</Link>
                        </Button>
                    </div>
                </div>
            </Panel>
        );
    if (section === 'retention')
        return (
            <Panel title="Event retention" description="Persist and enforce the security event retention period.">
                <Form action="/settings/retention" method="post" className="max-w-xl space-y-4">
                    {({ errors, processing }) => (
                        <>
                            <div className="space-y-2">
                                <Label htmlFor="retention-period">Retention period</Label>
                                <select
                                    id="retention-period"
                                    name="retention_days"
                                    defaultValue={String(systemSettings.retentionDays)}
                                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                                >
                                    <option value="30">30 days</option>
                                    <option value="90">90 days</option>
                                    <option value="180">180 days</option>
                                    <option value="365">365 days</option>
                                </select>
                                {errors.retention_days ? (
                                    <p className="text-xs text-destructive">{errors.retention_days}</p>
                                ) : null}
                            </div>
                            <p className="text-xs leading-5 text-muted-foreground">
                                Sentinel checks this policy daily at 02:00. Each run removes at most 1,000 expired events
                                that are not referenced by alerts; related alert evidence and audit history are retained.
                                The scheduler must be running for cleanup to execute.
                            </p>
                            <Button type="submit" disabled={processing}>
                                {processing ? 'Saving…' : 'Save retention preference'}
                            </Button>
                        </>
                    )}
                </Form>
            </Panel>
        );
    return (
        <Panel
            title="Security configuration"
            description="Controls currently enforced by the application."
        >
            <ul className="max-w-2xl space-y-2 text-xs leading-5 text-muted-foreground">
                <li>Administrator and analyst actions are checked by server-side authorization policies.</li>
                <li>Passwords are hashed by the framework and must meet the enforced minimum length.</li>
                <li>Source credentials are stored as token hashes and are shown only once when issued.</li>
                <li>User, source, alert, incident, and settings changes are written to the audit log.</li>
            </ul>
            <div className="mt-4 flex items-center gap-2 rounded-sm border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
                <KeyRound className="size-4 shrink-0" />
                MFA and multi-person approval are not implemented; do not assume these controls are active.
            </div>
        </Panel>
    );
}

export function Settings() {
    const {
        users = [],
        currentUser,
        systemSettings,
        profileOnly = false,
    } = usePage<{
        users?: ManagedUser[];
        currentUser: CurrentUser;
        systemSettings: SystemSettings;
        profileOnly?: boolean;
    }>().props;
    const [section, setSection] = useState<SectionId>(profileOnly ? 'profile' : 'general');
    const visibleSections = profileOnly ? sections.filter((item) => item.id === 'profile') : sections;
    return (
        <>
            <PageHeader
                title={profileOnly ? 'Your profile' : 'Settings'}
                description={
                    profileOnly
                        ? 'Manage your account details and password.'
                        : 'Manage workspace preferences and access controls.'
                }
                actions={
                    !profileOnly ? (
                        <span className="flex items-center gap-1.5 rounded-sm border border-border bg-card px-2 py-1 text-[10px] text-muted-foreground">
                            <span className="size-1.5 rounded-full bg-status-warning" />
                            SETTINGS
                        </span>
                    ) : undefined
                }
            />
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-[230px_minmax(0,1fr)]">
                <nav
                    aria-label="Settings sections"
                    className="flex gap-1 overflow-x-auto border-b border-border pb-2 lg:block lg:space-y-1 lg:overflow-visible lg:border-0 lg:pb-0"
                >
                    {visibleSections.map((item) => {
                        const Icon = item.icon;
                        return (
                            <Button
                                key={item.id}
                                variant={section === item.id ? 'secondary' : 'ghost'}
                                size="sm"
                                className="h-9 shrink-0 justify-start gap-2.5 px-2.5 text-xs lg:w-full"
                                onClick={() => setSection(item.id)}
                                aria-current={section === item.id ? 'page' : undefined}
                            >
                                <Icon className="size-4" />
                                {item.title}
                                <ChevronRight className="ml-auto hidden size-3 lg:block" />
                            </Button>
                        );
                    })}
                </nav>
                <div className="min-w-0">
                    <SectionContent
                        key={section}
                        section={section}
                        users={users}
                        currentUser={currentUser}
                        systemSettings={systemSettings}
                    />
                </div>
            </div>
        </>
    );
}
