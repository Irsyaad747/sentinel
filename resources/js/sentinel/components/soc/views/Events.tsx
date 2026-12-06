import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, CircleX, Download } from 'lucide-react';

import { Button } from '../../ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../ui/table';
import { DetailSheet } from '../DetailSheet';
import {
    DetailRow,
    EmptyState,
    FilterSelect,
    PageHeader,
    SearchInput,
    SeverityBadge,
    StatusBadge,
} from '../primitives';
import { mockEvents } from '../../../features/sentinel/data';
import { formatDateTime } from '../../../features/sentinel/format';
import type { EventCategory, SecurityEvent, Severity } from '../../../features/sentinel/types';

type SortKey = 'timestamp' | 'severity' | 'eventType' | 'source';
const severityOrder: Record<Severity, number> = { Critical: 0, High: 1, Medium: 2, Low: 3, Informational: 4 };
const allValue = 'all';
const severityOptions = ['Critical', 'High', 'Medium', 'Low', 'Informational'].map((value) => ({
    value,
    label: value,
}));
const categories: EventCategory[] = ['Authentication', 'Network', 'Application', 'System', 'Access Control'];

function downloadEvents(events: SecurityEvent[]) {
    const columns = [
        'id',
        'timestamp',
        'severity',
        'eventType',
        'description',
        'category',
        'source',
        'sourceIp',
        'outcome',
    ] as const;
    const csv = [
        columns.join(','),
        ...events.map((event) => columns.map((column) => JSON.stringify(event[column])).join(',')),
    ].join('\n');
    const file = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(file);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'sentinel-demo-security-events.csv';
    anchor.click();
    URL.revokeObjectURL(url);
}

function EventDrawer({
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
                    <div className="flex flex-wrap gap-2">
                        <SeverityBadge severity={event.severity} />
                        <StatusBadge value={event.outcome} />
                    </div>
                    <p className="text-sm leading-6 text-muted-foreground">{event.description}</p>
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
                    </dl>
                    <section>
                        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            Event metadata
                        </h3>
                        <dl className="grid grid-cols-2 gap-2">
                            {Object.entries(event.metadata).map(([key, value]) => (
                                <div key={key} className="rounded-sm border border-border p-3">
                                    <dt className="text-[10px] text-muted-foreground">{key}</dt>
                                    <dd className="mt-1 break-words text-xs font-medium text-foreground">
                                        {String(value)}
                                    </dd>
                                </div>
                            ))}
                        </dl>
                    </section>
                    <section>
                        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            Raw JSON payload
                        </h3>
                        <pre className="max-h-80 overflow-auto rounded-sm border border-border bg-muted/50 p-3 font-mono text-[11px] leading-5">
                            {JSON.stringify(event.rawPayload, null, 2)}
                        </pre>
                    </section>
                </div>
            ) : null}
        </DetailSheet>
    );
}

export function Events() {
    const [query, setQuery] = useState('');
    const [severity, setSeverity] = useState(allValue);
    const [category, setCategory] = useState(allValue);
    const [source, setSource] = useState(allValue);
    const [dateRange, setDateRange] = useState(allValue);
    const [sortKey, setSortKey] = useState<SortKey>('timestamp');
    const [ascending, setAscending] = useState(false);
    const [page, setPage] = useState(1);
    const [selected, setSelected] = useState<SecurityEvent | null>(null);
    const pageSize = 7;

    const sources = [...new Set(mockEvents.map((event) => event.source))];
    const filtered = useMemo(() => {
        const term = query.trim().toLowerCase();
        const now = Math.max(...mockEvents.map((event) => new Date(event.timestamp).getTime()));
        const windowMs =
            dateRange === '24h'
                ? 24 * 60 * 60 * 1000
                : dateRange === '7d'
                  ? 7 * 24 * 60 * 60 * 1000
                  : 30 * 24 * 60 * 60 * 1000;
        const matches = mockEvents.filter((event) => {
            const textMatches =
                !term ||
                `${event.id} ${event.eventType} ${event.description} ${event.source} ${event.sourceIp} ${event.actor}`
                    .toLowerCase()
                    .includes(term);
            return (
                textMatches &&
                (severity === allValue || event.severity === severity) &&
                (category === allValue || event.category === category) &&
                (source === allValue || event.source === source) &&
                (dateRange === allValue || new Date(event.timestamp).getTime() >= now - windowMs)
            );
        });
        return matches.sort((left, right) => {
            let compared = 0;
            if (sortKey === 'severity') compared = severityOrder[left.severity] - severityOrder[right.severity];
            else compared = String(left[sortKey]).localeCompare(String(right[sortKey]));
            return ascending ? compared : -compared;
        });
    }, [query, severity, category, source, dateRange, sortKey, ascending]);

    const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
    const visibleEvents = filtered.slice((page - 1) * pageSize, page * pageSize);
    const setFilter = (setter: (value: string) => void) => (value: string) => {
        setter(value);
        setPage(1);
    };
    const sortButton = (title: string, key: SortKey) => (
        <Button
            variant="ghost"
            size="sm"
            className="h-7 px-1.5 text-[11px]"
            onClick={() => {
                if (sortKey === key) setAscending((value) => !value);
                else {
                    setSortKey(key);
                    setAscending(false);
                }
            }}
        >
            {title}
            {sortKey === key ? ascending ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" /> : null}
        </Button>
    );

    return (
        <>
            <PageHeader
                title="Security events"
                description="Search, filter, and inspect security telemetry from authorized demonstration sources."
                actions={
                    <Button variant="outline" size="sm" onClick={() => setQuery('')}>
                        <CircleX className="size-3.5" />
                        Reset filters
                    </Button>
                }
            />
            <div className="mb-4 flex flex-wrap items-center gap-2 rounded-sm border border-border bg-card p-3">
                <SearchInput
                    value={query}
                    onChange={(value) => {
                        setQuery(value);
                        setPage(1);
                    }}
                    placeholder="Search events, source, IP, actor"
                    className="w-full sm:max-w-[300px]"
                />
                <FilterSelect
                    value={severity}
                    onValueChange={setFilter(setSeverity)}
                    options={[{ value: allValue, label: 'All severities' }, ...severityOptions]}
                    placeholder="Severity"
                    className="w-full sm:w-[145px]"
                />
                <FilterSelect
                    value={category}
                    onValueChange={setFilter(setCategory)}
                    options={[
                        { value: allValue, label: 'All categories' },
                        ...categories.map((value) => ({ value, label: value })),
                    ]}
                    placeholder="Category"
                    className="w-full sm:w-[165px]"
                />
                <FilterSelect
                    value={source}
                    onValueChange={setFilter(setSource)}
                    options={[
                        { value: allValue, label: 'All sources' },
                        ...sources.map((value) => ({ value, label: value })),
                    ]}
                    placeholder="Source"
                    className="w-full sm:w-[180px]"
                />
                <FilterSelect
                    value={dateRange}
                    onValueChange={setFilter(setDateRange)}
                    options={[
                        { value: allValue, label: 'Any time' },
                        { value: '24h', label: 'Last 24 hours' },
                        { value: '7d', label: 'Last 7 days' },
                        { value: '30d', label: 'Last 30 days' },
                    ]}
                    placeholder="Date range"
                    className="w-full sm:w-[145px]"
                />
            </div>
            <div className="overflow-hidden rounded-sm border border-border bg-card">
                <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
                    <div>
                        <p className="text-sm font-semibold">Event stream</p>
                        <p className="mt-0.5 text-[10px] text-muted-foreground">{filtered.length} matching records</p>
                    </div>
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => downloadEvents(filtered)}
                        disabled={filtered.length === 0}
                    >
                        <Download className="size-3.5" />
                        Export view
                    </Button>
                </div>
                {filtered.length ? (
                    <>
                        <div className="overflow-x-auto">
                            <Table className="min-w-[1000px]">
                                <TableHeader>
                                    <TableRow>
                                        <TableHead className="w-[118px]">Event ID</TableHead>
                                        <TableHead>{sortButton('Timestamp', 'timestamp')}</TableHead>
                                        <TableHead>{sortButton('Severity', 'severity')}</TableHead>
                                        <TableHead>{sortButton('Event type', 'eventType')}</TableHead>
                                        <TableHead>Description</TableHead>
                                        <TableHead>{sortButton('Source', 'source')}</TableHead>
                                        <TableHead>Source IP</TableHead>
                                        <TableHead>Outcome</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {visibleEvents.map((event) => (
                                        <TableRow
                                            key={event.id}
                                            className="cursor-pointer"
                                            onClick={() => setSelected(event)}
                                        >
                                            <TableCell>
                                                <Button
                                                    variant="link"
                                                    className="h-auto p-0 font-mono text-[11px]"
                                                    onClick={(click) => {
                                                        click.stopPropagation();
                                                        setSelected(event);
                                                    }}
                                                >
                                                    {event.id}
                                                </Button>
                                            </TableCell>
                                            <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                                                {formatDateTime(event.timestamp)}
                                            </TableCell>
                                            <TableCell>
                                                <SeverityBadge severity={event.severity} />
                                            </TableCell>
                                            <TableCell className="whitespace-nowrap text-xs font-medium">
                                                {event.eventType}
                                            </TableCell>
                                            <TableCell className="max-w-[260px] truncate text-xs text-muted-foreground">
                                                {event.description}
                                            </TableCell>
                                            <TableCell className="text-xs">{event.source}</TableCell>
                                            <TableCell className="font-mono text-[10px] text-muted-foreground">
                                                {event.sourceIp}
                                            </TableCell>
                                            <TableCell>
                                                <StatusBadge value={event.outcome} />
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                        <div className="flex flex-col gap-2 border-t border-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                            <p className="text-xs text-muted-foreground">
                                Showing {filtered.length ? (page - 1) * pageSize + 1 : 0}–
                                {Math.min(page * pageSize, filtered.length)} of {filtered.length}
                            </p>
                            <div className="flex items-center gap-2">
                                <span className="text-xs text-muted-foreground">
                                    Page {page} of {pageCount}
                                </span>
                                <Button
                                    variant="outline"
                                    size="icon"
                                    className="size-8"
                                    aria-label="Previous page"
                                    onClick={() => setPage((value) => Math.max(1, value - 1))}
                                    disabled={page <= 1}
                                >
                                    <ChevronLeft className="size-4" />
                                </Button>
                                <Button
                                    variant="outline"
                                    size="icon"
                                    className="size-8"
                                    aria-label="Next page"
                                    onClick={() => setPage((value) => Math.min(pageCount, value + 1))}
                                    disabled={page >= pageCount}
                                >
                                    <ChevronRight className="size-4" />
                                </Button>
                            </div>
                        </div>
                    </>
                ) : (
                    <EmptyState
                        title="No events match these filters"
                        description="Adjust the search term or filters to see more simulated records."
                    />
                )}
            </div>
            <EventDrawer
                event={selected}
                open={selected !== null}
                onOpenChange={(open) => {
                    if (!open) setSelected(null);
                }}
            />
        </>
    );
}
