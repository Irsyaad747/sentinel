import { useState } from 'react';
import { Link } from '@inertiajs/react';
import {
    Area,
    AreaChart,
    CartesianGrid,
    Cell,
    Line,
    Pie,
    PieChart,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts';
import { Activity, AlertTriangle, ArrowUpRight, CircleHelp, Server, ShieldAlert } from 'lucide-react';

import { Button } from '../../ui/button';
import { Progress } from '../../ui/progress';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../ui/table';
import { DetailRow, FilterSelect, MetricCard, PageHeader, Panel, SeverityBadge, StatusBadge } from '../primitives';
import { DetailSheet } from '../DetailSheet';
import { categoryDistribution, eventTrends, mockEvents, severityDistribution } from '../../../features/sentinel/data';
import { formatDateTime, formatNumber, formatTime } from '../../../features/sentinel/format';
import { useSentinelState } from '../../../features/sentinel/StateProvider';
import type { SecurityEvent, Severity, TimeRange } from '../../../features/sentinel/types';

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
const eventTotals: Record<TimeRange, string> = { '24h': '18,420', '7d': '112,840', '30d': '482,190' };

function EventDetail({
    event,
    open,
    onOpenChange,
}: {
    event: SecurityEvent | null;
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
                    <div className="flex flex-wrap items-center gap-2">
                        <SeverityBadge severity={event.severity} />
                        <StatusBadge value={event.outcome} />
                    </div>
                    <dl className="divide-y divide-border">
                        <DetailRow label="Event ID">{event.id}</DetailRow>
                        <DetailRow label="Timestamp">{formatDateTime(event.timestamp)}</DetailRow>
                        <DetailRow label="Category">{event.category}</DetailRow>
                        <DetailRow label="Source">{event.source}</DetailRow>
                        <DetailRow label="Source IP">
                            <span className="font-mono text-xs">{event.sourceIp}</span>
                        </DetailRow>
                        <DetailRow label="Actor">{event.actor}</DetailRow>
                        <DetailRow label="Outcome">{event.outcome}</DetailRow>
                        <DetailRow label="Description">{event.description}</DetailRow>
                    </dl>
                    <section>
                        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            Event metadata
                        </h3>
                        <div className="grid grid-cols-2 gap-2">
                            {Object.entries(event.metadata).map(([key, value]) => (
                                <div key={key} className="rounded-sm border border-border px-3 py-2">
                                    <p className="text-[10px] text-muted-foreground">{key}</p>
                                    <p className="mt-1 break-words text-xs font-medium text-foreground">
                                        {String(value)}
                                    </p>
                                </div>
                            ))}
                        </div>
                    </section>
                    <section>
                        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            Raw event payload
                        </h3>
                        <pre className="max-h-72 overflow-auto rounded-sm border border-border bg-muted/50 p-3 font-mono text-[11px] leading-5 text-foreground">
                            {JSON.stringify(event.rawPayload, null, 2)}
                        </pre>
                    </section>
                </div>
            ) : null}
        </DetailSheet>
    );
}

export function Overview() {
    const [range, setRange] = useState<TimeRange>('24h');
    const [selectedEvent, setSelectedEvent] = useState<SecurityEvent | null>(null);
    const { alerts, incidents, sources } = useSentinelState();
    const unresolvedPriority = alerts.filter(
        (alert) => alert.status !== 'Resolved' && (alert.severity === 'Critical' || alert.severity === 'High'),
    ).length;
    const activeIncidents = incidents.filter((incident) => incident.status !== 'Resolved').length;
    const activeSources = sources.filter((source) => source.status !== 'Offline').length;
    const recentAlerts = alerts.filter((alert) => alert.status !== 'Resolved').slice(0, 4);
    const trend = eventTrends[range];

    return (
        <>
            <PageHeader
                title="Operational overview"
                description="A live-style view of security activity across this simulated workspace."
                actions={
                    <>
                        <span className="hidden items-center gap-1.5 rounded-sm border border-border bg-card px-2 py-1 text-[10px] font-semibold tracking-wide text-muted-foreground sm:inline-flex">
                            <span className="size-1.5 rounded-full bg-status-warning" />
                            DEMO DATA
                        </span>
                        <FilterSelect
                            value={range}
                            onValueChange={(value) => setRange(value as TimeRange)}
                            options={rangeOptions}
                            placeholder="Time range"
                            ariaLabel="Overview time range"
                            className="w-[150px]"
                        />
                    </>
                }
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <MetricCard
                    label="Total events"
                    value={eventTotals[range]}
                    note={
                        <span
                            aria-label="12.8 percent above the previous period"
                            className="inline-flex items-center gap-1 text-status-positive"
                        >
                            <ArrowUpRight className="size-3" />
                            12.8% vs prior
                        </span>
                    }
                    icon={Activity}
                    tone="neutral"
                />
                <MetricCard
                    label="Critical alerts"
                    value={String(unresolvedPriority)}
                    note="unresolved high + critical"
                    icon={ShieldAlert}
                    tone="critical"
                />
                <MetricCard
                    label="Active incidents"
                    value={String(activeIncidents)}
                    note="open or in progress"
                    icon={AlertTriangle}
                    tone="warning"
                />
                <MetricCard
                    label="Monitored sources"
                    value={`${activeSources} / ${sources.length}`}
                    note="connected / registered"
                    icon={Server}
                    tone="positive"
                />
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.8fr)_minmax(300px,0.9fr)]">
                <Panel
                    title="Security events over time"
                    description="Observed activity compared with the previous period."
                    action={
                        <span className="hidden items-center gap-4 text-[10px] text-muted-foreground sm:flex">
                            <span className="inline-flex items-center gap-1.5">
                                <span className="size-2 rounded-full bg-chart-1" />
                                Events
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                                <span className="size-2 rounded-full bg-chart-2" />
                                Previous period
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
                                <Line
                                    type="monotone"
                                    dataKey="baseline"
                                    stroke="var(--chart-2)"
                                    strokeWidth={1.5}
                                    strokeDasharray="4 4"
                                    dot={false}
                                />
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>
                </Panel>
                <Panel title="Severity distribution" description="Events classified during the selected range.">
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
                                    <TableHead>IP address</TableHead>
                                    <TableHead>Time</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {mockEvents.slice(0, 5).map((event) => (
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
                                        <TableCell className="font-mono text-[10px] text-muted-foreground">
                                            {event.sourceIp}
                                        </TableCell>
                                        <TableCell className="text-xs text-muted-foreground">
                                            {formatTime(event.timestamp)}
                                        </TableCell>
                                    </TableRow>
                                ))}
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
                                </Link>
                            ))}
                            {recentAlerts.length === 0 ? (
                                <p className="text-xs text-muted-foreground">No unresolved alerts.</p>
                            ) : null}
                        </div>
                    </Panel>
                    <Panel
                        title="Source health"
                        description={`${sources.length} registered sources`}
                        action={
                            <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" asChild>
                                <Link href="/sources">Manage</Link>
                            </Button>
                        }
                    >
                        <div className="space-y-2.5">
                            {sources.slice(0, 4).map((source) => (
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
                All activity and infrastructure shown here are fictional demonstration records.
            </p>
        </>
    );
}
