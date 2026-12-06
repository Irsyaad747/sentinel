import { useState } from 'react';
import {
    Bell,
    Check,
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
import { Switch } from '../../ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../ui/table';
import { FilterSelect, PageHeader, Panel } from '../primitives';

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

function LocalToggle({
    title,
    description,
    defaultChecked = false,
}: {
    title: string;
    description: string;
    defaultChecked?: boolean;
}) {
    const [checked, setChecked] = useState(defaultChecked);
    return (
        <div className="flex items-center justify-between gap-4 border-b border-border py-3 last:border-0">
            <div className="min-w-0">
                <p className="text-sm font-medium">{title}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
            </div>
            <Switch checked={checked} onCheckedChange={setChecked} aria-label={title} />
        </div>
    );
}

function SectionContent({ section }: { section: SectionId }) {
    const [saved, setSaved] = useState(false);
    const [workspaceName, setWorkspaceName] = useState('Northstar Operations');
    const [timezone, setTimezone] = useState('UTC');
    const [profileName, setProfileName] = useState('Morgan Lee');
    const [profileEmail, setProfileEmail] = useState('morgan.lee@example.invalid');
    const [retention, setRetention] = useState('90');

    if (section === 'general')
        return (
            <Panel
                title="Workspace settings"
                description="Local presentation preferences for this demonstration workspace."
            >
                <div className="max-w-xl space-y-4">
                    <div className="space-y-2">
                        <Label htmlFor="workspace-name">Workspace name</Label>
                        <Input
                            id="workspace-name"
                            value={workspaceName}
                            onChange={(event) => {
                                setWorkspaceName(event.target.value);
                                setSaved(false);
                            }}
                        />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="workspace-timezone">Timezone</Label>
                        <FilterSelect
                            value={timezone}
                            onValueChange={(value) => {
                                setTimezone(value);
                                setSaved(false);
                            }}
                            options={[
                                { value: 'UTC', label: 'UTC' },
                                { value: 'America/Los_Angeles', label: 'Pacific Time' },
                                { value: 'Europe/London', label: 'London' },
                            ]}
                            placeholder="Timezone"
                            ariaLabel="Workspace timezone"
                            className="w-full"
                        />
                    </div>
                    <div className="flex items-center gap-3">
                        <Button onClick={() => setSaved(true)}>Save locally</Button>
                        {saved ? (
                            <span className="flex items-center gap-1 text-xs text-status-positive">
                                <Check className="size-3.5" />
                                Saved in this view
                            </span>
                        ) : null}
                    </div>
                </div>
            </Panel>
        );
    if (section === 'profile')
        return (
            <Panel title="User profile" description="Profile details used in the prototype interface.">
                <div className="max-w-xl space-y-4">
                    <div className="flex items-center gap-3 border-b border-border pb-4">
                        <Avatar className="size-12">
                            <AvatarFallback className="bg-secondary text-sm font-semibold">ML</AvatarFallback>
                        </Avatar>
                        <div>
                            <p className="text-sm font-medium">Security analyst</p>
                            <p className="text-xs text-muted-foreground">Workspace member · Demo profile</p>
                        </div>
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="profile-name">Display name</Label>
                        <Input
                            id="profile-name"
                            value={profileName}
                            onChange={(event) => {
                                setProfileName(event.target.value);
                                setSaved(false);
                            }}
                        />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="profile-email">Email address</Label>
                        <Input
                            id="profile-email"
                            type="email"
                            value={profileEmail}
                            onChange={(event) => {
                                setProfileEmail(event.target.value);
                                setSaved(false);
                            }}
                        />
                    </div>
                    <div className="flex items-center gap-3">
                        <Button onClick={() => setSaved(true)}>Save locally</Button>
                        {saved ? (
                            <span className="flex items-center gap-1 text-xs text-status-positive">
                                <Check className="size-3.5" />
                                Saved in this view
                            </span>
                        ) : null}
                    </div>
                </div>
            </Panel>
        );
    if (section === 'users')
        return (
            <Panel title="Workspace users" description="Illustrative members and access states for this prototype.">
                <div className="overflow-x-auto">
                    <Table className="min-w-[550px]">
                        <TableHeader>
                            <TableRow>
                                <TableHead>User</TableHead>
                                <TableHead>Role</TableHead>
                                <TableHead>Access</TableHead>
                                <TableHead>Last active</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {[
                                {
                                    initials: 'ML',
                                    name: 'Morgan Lee',
                                    email: 'morgan.lee@example.invalid',
                                    role: 'Security analyst',
                                    access: 'Active',
                                    last: 'Now',
                                },
                                {
                                    initials: 'JP',
                                    name: 'Jordan Patel',
                                    email: 'jordan.patel@example.invalid',
                                    role: 'Administrator',
                                    access: 'Active',
                                    last: 'Today',
                                },
                                {
                                    initials: 'AR',
                                    name: 'Alex Rivera',
                                    email: 'alex.rivera@example.invalid',
                                    role: 'Infrastructure admin',
                                    access: 'Active',
                                    last: 'Today',
                                },
                                {
                                    initials: 'CK',
                                    name: 'Casey Kim',
                                    email: 'casey.kim@example.invalid',
                                    role: 'Security analyst',
                                    access: 'Invited',
                                    last: 'Pending',
                                },
                            ].map((person) => (
                                <TableRow key={person.email}>
                                    <TableCell>
                                        <div className="flex items-center gap-2.5">
                                            <Avatar className="size-7">
                                                <AvatarFallback className="bg-secondary text-[9px]">
                                                    {person.initials}
                                                </AvatarFallback>
                                            </Avatar>
                                            <div>
                                                <p className="text-xs font-medium">{person.name}</p>
                                                <p className="text-[10px] text-muted-foreground">{person.email}</p>
                                            </div>
                                        </div>
                                    </TableCell>
                                    <TableCell className="text-xs text-muted-foreground">{person.role}</TableCell>
                                    <TableCell>
                                        <span className="rounded-sm bg-muted px-2 py-1 text-[10px]">
                                            {person.access}
                                        </span>
                                    </TableCell>
                                    <TableCell className="text-xs text-muted-foreground">{person.last}</TableCell>
                                </TableRow>
                            ))}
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
            <Panel
                title="Notification preferences"
                description="Choose which local prototype notifications appear in the workspace."
            >
                <div className="max-w-2xl">
                    <LocalToggle
                        title="Critical and high-severity alerts"
                        description="Show notifications when priority alerts enter the queue."
                        defaultChecked
                    />
                    <LocalToggle
                        title="Incident assignment changes"
                        description="Show updates when an incident owner changes."
                        defaultChecked
                    />
                    <LocalToggle
                        title="Source health changes"
                        description="Show a notice when a simulated source becomes unavailable."
                    />
                    <LocalToggle
                        title="Daily operations summary"
                        description="Include a daily summary in the notification preview."
                    />
                </div>
            </Panel>
        );
    if (section === 'retention')
        return (
            <Panel
                title="Event retention"
                description="Prototype retention selections only; no event records are deleted."
            >
                <div className="max-w-xl space-y-4">
                    <div className="space-y-2">
                        <Label htmlFor="retention-period">Retention period</Label>
                        <FilterSelect
                            value={retention}
                            onValueChange={(value) => {
                                setRetention(value);
                                setSaved(false);
                            }}
                            options={[
                                { value: '30', label: '30 days' },
                                { value: '90', label: '90 days' },
                                { value: '180', label: '180 days' },
                                { value: '365', label: '365 days' },
                            ]}
                            placeholder="Retention"
                            ariaLabel="Event retention period"
                            className="w-full"
                        />
                    </div>
                    <div className="rounded-sm border border-border bg-muted/30 p-3 text-xs leading-5 text-muted-foreground">
                        Selected demonstration retention:{' '}
                        <span className="font-medium text-foreground">{retention} days</span>. This value is held only
                        in the current page view.
                    </div>
                    <div className="flex items-center gap-3">
                        <Button onClick={() => setSaved(true)}>Save locally</Button>
                        {saved ? (
                            <span className="flex items-center gap-1 text-xs text-status-positive">
                                <Check className="size-3.5" />
                                Saved in this view
                            </span>
                        ) : null}
                    </div>
                </div>
            </Panel>
        );
    return (
        <Panel
            title="Security configuration"
            description="Illustrative control preferences; no authentication or policy enforcement is connected."
        >
            <div className="max-w-2xl">
                <LocalToggle
                    title="Require multi-factor authentication"
                    description="Show the intended MFA policy for workspace users."
                    defaultChecked
                />
                <LocalToggle
                    title="Notify on privileged role changes"
                    description="Flag administrative role changes for review."
                    defaultChecked
                />
                <LocalToggle
                    title="Restrict source credentials to demo values"
                    description="Keep all generated tokens visibly marked as fictional."
                    defaultChecked
                />
                <LocalToggle
                    title="Require approval for rule changes"
                    description="Indicate that detection rule changes would require review."
                />
            </div>
            <div className="mt-4 flex items-center gap-2 rounded-sm border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
                <KeyRound className="size-4 shrink-0" />
                No real credentials or security settings are configured by this prototype.
            </div>
        </Panel>
    );
}

export function Settings() {
    const [section, setSection] = useState<SectionId>('general');
    return (
        <>
            <PageHeader
                title="Settings"
                description="Explore workspace preferences and access controls in this local prototype."
                actions={
                    <span className="flex items-center gap-1.5 rounded-sm border border-border bg-card px-2 py-1 text-[10px] text-muted-foreground">
                        <span className="size-1.5 rounded-full bg-status-warning" />
                        DEMO DATA
                    </span>
                }
            />
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-[230px_minmax(0,1fr)]">
                <nav
                    aria-label="Settings sections"
                    className="flex gap-1 overflow-x-auto border-b border-border pb-2 lg:block lg:space-y-1 lg:overflow-visible lg:border-0 lg:pb-0"
                >
                    {sections.map((item) => {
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
                    <SectionContent key={section} section={section} />
                </div>
            </div>
        </>
    );
}
