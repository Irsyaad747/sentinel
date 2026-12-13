import { useState } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import {
    Area,
    AreaChart,
    CartesianGrid,
    Cell,
    Pie,
    PieChart,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts';
import { Activity, AlertTriangle, CircleHelp, Server, ShieldAlert } from 'lucide-react';

import { Button } from '../../ui/button';
import { Progress } from '../../ui/progress';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../ui/table';
import { DetailRow, FilterSelect, MetricCard, PageHeader, Panel, SeverityBadge, StatusBadge } from '../primitives';
import { DetailSheet } from '../DetailSheet';
import { formatDateTime, formatNumber, formatTime } from '../../../features/sentinel/format';
import type { DashboardEvent, Severity, TimeRange } from '../../../features/sentinel/types';

const rangeOptions = [
    { value: '24h', label: 'Last 24 hours' },
    { value: '7d', label: 'Last 7 days' },
    { value: '30d', label: 'Last 30 days' },
];
const chartSeverityColors = [
    'var(--severity-critical)',
    'var(--severity-high)',
    'var(--severity-medium)',
    'var(--severity-low)',
    'var(--severity-info)',
];
const severityDotStyles: Record<Severity, string> = {
    Critical: 'bg-severity-critical',
    High: 'bg-severity-high',
    Medium: 'bg-severity-medium',
    Low: 'bg-severity-low',
    Informational: 'bg-severity-info',
};
function EventDetail({
    event,
    open,
    onOpenChange,
}: {
    event: DashboardEvent | null;
    open: boolean;
    onOpenChange: (open: boolean) => void;
}) {
    return (
        <DetailSheet
            open={open}
            onOpenChange={onOpenChange}
            title={event?.eventType ?? 'Event details'}
            description={event ? `${event.id} · ${formatDateTime(event.timestamp)}` : 'Security event details'}
        >
            {event ? (
                <div className="space-y-5">
                    <SeverityBadge severity={event.severity} />
                    <dl className="divide-y divide-border">
                        <DetailRow label="Event ID">{event.id}</DetailRow>
                        <DetailRow label="Timestamp">{formatDateTime(event.timestamp)}</DetailRow>
                        <DetailRow label="Source">{event.source}</DetailRow>
                        <DetailRow label="Description">{event.description}</DetailRow>
                    </dl>
                    <section>
                        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            Raw event payload
                        </h3>
                        <pre className="max-h-72 overflow-auto rounded-sm border border-border bg-muted/50 p-3 font-mono text-[11px] leading-5 text-foreground">
                            {JSON.stringify(event.rawPayload ?? {}, null, 2)}
                        </pre>
                    </section>
                </div>
            ) : null}
        </DetailSheet>
    );
}

export function Overview() {
    const {
        range,
        metrics,
        trend,
        severityDistribution,
        categoryDistribution,
        recentEvents,
        recentAlerts,
        sourceHealth,
    } = usePage<{
        range: TimeRange;
        metrics: {
            totalEvents: number;
            eventsToday: number;
            criticalEvents: number;
            highEvents: number;
            openAlerts: number;
            criticalAlerts: number;
            activeIncidents: number;
            registeredSources: number;
            healthySources: number;
            warningSources: number;
            offlineSources: number;
        };
        trend: { label: string; events: number }[];
        severityDistribution: { name: string; value: number }[];
        categoryDistribution: { name: string; value: number; percentage: number }[];
        recentEvents: DashboardEvent[];
        recentAlerts: {
            id: string;
            title: string;
            severity: Severity;
            status: string;
            lastSeen: string;
            source: string;
        }[];
        sourceHealth: { id: string; name: string; status: 'Healthy' | 'Warning' | 'Offline' }[];
    }>().props;
    const [selectedEvent, setSelectedEvent] = useState<DashboardEvent | null>(null);

    return (
        <>
            <PageHeader
                title="Operational overview"
                description="Security activity and monitoring health from persisted PostgreSQL records."
                actions={
                    <FilterSelect
                        value={range}
                        onValueChange={(value) =>
                            router.get(
                                '/',
                                { range: value },
                                { preserveState: true, preserveScroll: true, replace: true },
                            )
                        }
                        options={rangeOptions}
                        placeholder="Time range"
                        ariaLabel="Overview time range"
                        className="w-[150px]"
                    />
                }
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <MetricCard
                    label="Total events"
                    value={formatNumber(metrics.totalEvents)}
                    note={`in selected ${range} period`}
                    icon={Activity}
                    tone="neutral"
                />
                <MetricCard
                    label="Events today"
                    value={formatNumber(metrics.eventsToday)}
                    note="since local database day start"
                    icon={Activity}
                    tone="neutral"
                />
                <MetricCard
                    label="Critical events"
                    value={formatNumber(metrics.criticalEvents)}
                    note={`plus ${formatNumber(metrics.highEvents)} high in range`}
                    icon={ShieldAlert}
                    tone="critical"
                />
                <MetricCard
                    label="Open alerts"
                    value={formatNumber(metrics.openAlerts)}
                    note={`${formatNumber(metrics.criticalAlerts)} critical`}
                    icon={ShieldAlert}
                    tone="critical"
                />
                <MetricCard
                    label="Active incidents"
                    value={formatNumber(metrics.activeIncidents)}
                    note="open or in progress"
                    icon={AlertTriangle}
                    tone="warning"
                />
                <MetricCard
                    label="Registered sources"
                    value={formatNumber(metrics.registeredSources)}
                    note={`${formatNumber(metrics.healthySources)} healthy`}
                    icon={Server}
                    tone="positive"
                />
                <MetricCard
                    label="Warning sources"
                    value={formatNumber(metrics.warningSources)}
                    note="last seen 5–60 min ago"
                    icon={Server}
                    tone="warning"
                />
                <MetricCard
                    label="Offline sources"
                    value={formatNumber(metrics.offlineSources)}
                    note="inactive or unseen for 1+ hour"
                    icon={Server}
                    tone="critical"
                />
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.8fr)_minmax(300px,0.9fr)]">
                <Panel
                    title="Security events over time"
                    description="Persisted event volume by hour or day in the selected range."
                    action={
                        <span className="hidden items-center gap-4 text-[10px] text-muted-foreground sm:flex">
                            <span className="inline-flex items-center gap-1.5">
                                <span className="size-2 rounded-full bg-chart-1" />
                                Events
                            </span>
                        </span>
                    }
                >
                    <div className="h-[248px] w-full sm:h-[285px]">
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={trend} margin={{ top: 8, right: 6, left: -20, bottom: 0 }}>
                                <defs>
                                    <linearGradient id="events-fill" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.18} />
                                        <stop offset="95%" stopColor="var(--chart-1)" stopOpacity={0.01} />
                                    </linearGradient>
                                </defs>
                                <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 4" />
                                <XAxis
                                    dataKey="label"
                                    tick={{ fill: 'var(--muted-foreground)', fontSize: 10 }}
                                    axisLine={false}
                                    tickLine={false}
                                    tickMargin={10}
                                />
                                <YAxis
                                    tick={{ fill: 'var(--muted-foreground)', fontSize: 10 }}
                                    axisLine={false}
                                    tickLine={false}
                                    tickMargin={8}
                                    width={34}
                                />
                                <Tooltip cursor={{ stroke: 'var(--border)' }} />
                                <Area
                                    type="monotone"
                                    dataKey="events"
                                    stroke="var(--chart-1)"
                                    strokeWidth={2}
                                    fill="url(#events-fill)"
                                    activeDot={{ r: 4 }}
                                />
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>
                </Panel>
                <Panel title="Severity distribution" description={`Events in the selected ${range} range.`}>
                    <div className="grid grid-cols-[128px_minmax(0,1fr)] items-center gap-3 sm:grid-cols-[144px_minmax(0,1fr)] xl:grid-cols-1">
                        <div className="h-[156px] w-full xl:h-[150px]">
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie
                                        data={severityDistribution}
                                        dataKey="value"
                                        nameKey="name"
                                        innerRadius="58%"
                                        outerRadius="78%"
                                        paddingAngle={2}
                                        stroke="var(--card)"
                                        strokeWidth={2}
                                    >
                                        {severityDistribution.map((item, index) => (
                                            <Cell
                                                key={item.name}
                                                fill={chartSeverityColors[index] ?? 'var(--severity-info)'}
                                            />
                                        ))}
                                    </Pie>
                                    <Tooltip />
                                </PieChart>
                            </ResponsiveContainer>
                        </div>
                        <div className="space-y-2">
                            {severityDistribution.map((item) => (
                                <div key={item.name} className="flex items-center justify-between gap-2 text-xs">
                                    <span className="flex min-w-0 items-center gap-2 text-muted-foreground">
                                        <span
                                            className={`size-2 shrink-0 rounded-full ${severityDotStyles[item.name as Severity]}`}
                                        />
                                        <span className="truncate">{item.name}</span>
                                    </span>
                                    <span className="font-medium tabular-nums text-foreground">
                                        {formatNumber(item.value)}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </div>
                </Panel>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)_minmax(240px,0.7fr)]">
                <Panel title="Top event categories" description="Share of classified security activity.">
                    <div className="space-y-3.5">
                        {categoryDistribution.map((category) => (
                            <div key={category.name}>
                                <div className="mb-1.5 flex items-center justify-between gap-3 text-xs">
                                    <span className="truncate text-muted-foreground">{category.name}</span>
                                    <span className="tabular-nums text-foreground">{category.value}%</span>
                                </div>
                                <Progress value={category.percentage} className="h-1.5" />
                            </div>
                        ))}
                    </div>
                </Panel>
                <Panel
                    title="Recent security events"
                    description="Latest records from monitored sources."
                    action={
                        <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" asChild>
                            <Link href="/events">All events</Link>
                        </Button>
                    }
                >
                    <div className="-mx-2 overflow-x-auto sm:mx-0">
                        <Table className="min-w-[530px]">
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Event</TableHead>
                                    <TableHead>Source</TableHead>
                                    <TableHead>Time</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {recentEvents.map((event) => (
                                    <TableRow
                                        key={event.id}
                                        className="cursor-pointer"
                                        onClick={() => setSelectedEvent(event)}
                                    >
                                        <TableCell className="max-w-[185px]">
                                            <button
                                                type="button"
                                                className="block max-w-full text-left"
                                                onClick={() => setSelectedEvent(event)}
                                            >
                                                <span className="block truncate text-xs font-medium text-foreground">
                                                    {event.eventType}
                                                </span>
                                                <span className="text-[10px] text-muted-foreground">{event.id}</span>
                                            </button>
                                        </TableCell>
                                        <TableCell className="text-xs text-muted-foreground">{event.source}</TableCell>
                                        <TableCell className="text-xs text-muted-foreground">
                                            {formatTime(event.timestamp)}
                                        </TableCell>
                                    </TableRow>
                                ))}
                                {recentEvents.length === 0 ? (
                                    <TableRow>
                                        <TableCell
                                            colSpan={3}
                                            className="py-8 text-center text-xs text-muted-foreground"
                                        >
                                            No security events have been ingested yet.
                                        </TableCell>
                                    </TableRow>
                                ) : null}
                            </TableBody>
                        </Table>
                    </div>
                </Panel>
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1">
                    <Panel
                        title="Priority alerts"
                        description="Unresolved high-priority items."
                        action={
                            <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" asChild>
                                <Link href="/alerts">Queue</Link>
                            </Button>
                        }
                    >
                        <div className="space-y-3">
                            {recentAlerts.slice(0, 3).map((alert) => (
                                <Link
                                    key={alert.id}
                                    href="/alerts"
                                    className="block border-b border-border pb-3 last:border-0 last:pb-0"
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <SeverityBadge severity={alert.severity} />
                                        <span className="text-[10px] text-muted-foreground">
                                            {formatTime(alert.lastSeen)}
                                        </span>
                                    </div>
                                    <p className="mt-2 line-clamp-2 text-xs font-medium text-foreground">
                                        {alert.title}
                                    </p>
                                    <p className="mt-1 truncate text-[10px] text-muted-foreground">
                                        {alert.source} · {alert.status}
                                    </p>
                                    <StatusBadge value={alert.status} />
                                </Link>
                            ))}
                            {recentAlerts.length === 0 ? (
                                <p className="text-xs text-muted-foreground">No unresolved alerts.</p>
                            ) : null}
                        </div>
                    </Panel>
                    <Panel
                        title="Source health"
                        description={`${formatNumber(metrics.registeredSources)} registered sources`}
                        action={
                            <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" asChild>
                                <Link href="/sources">Manage</Link>
                            </Button>
                        }
                    >
                        <div className="space-y-2.5">
                            {sourceHealth.map((source) => (
                                <div key={source.id} className="flex items-center justify-between gap-2">
                                    <div className="flex min-w-0 items-center gap-2">
                                        <span
                                            className={`size-1.5 shrink-0 rounded-full ${source.status === 'Healthy' ? 'bg-status-positive' : source.status === 'Warning' ? 'bg-status-warning' : 'bg-status-negative'}`}
                                        />
                                        <span className="truncate text-xs text-foreground">{source.name}</span>
                                    </div>
                                    <span className="text-[10px] text-muted-foreground">{source.status}</span>
                                </div>
                            ))}
                            {sourceHealth.length === 0 ? (
                                <p className="text-xs text-muted-foreground">No registered sources.</p>
                            ) : null}
                        </div>
                    </Panel>
                </div>
            </div>
            <EventDetail
                event={selectedEvent}
                open={selectedEvent !== null}
                onOpenChange={(open) => {
                    if (!open) setSelectedEvent(null);
                }}
            />
            <p className="mt-5 flex items-center gap-1.5 text-[10px] text-muted-foreground">
                <CircleHelp className="size-3" />
                Event categories are inferred from event-type prefixes; source health uses last-seen thresholds.
            </p>
        </>
    );
}
