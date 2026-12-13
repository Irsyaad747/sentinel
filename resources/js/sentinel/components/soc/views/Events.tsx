import { useEffect, useState } from 'react';
import { router, usePage } from '@inertiajs/react';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, CircleX, Download, Search } from 'lucide-react';

import { Button } from '../../ui/button';
import { Input } from '../../ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../ui/table';
import { DetailSheet } from '../DetailSheet';
import { DetailRow, EmptyState, FilterSelect, PageHeader, SeverityBadge, StatusBadge } from '../primitives';
import { formatDateTime } from '../../../features/sentinel/format';
import type { SecurityEvent, Severity } from '../../../features/sentinel/types';

type Filters = {
    search: string;
    severity: string;
    sourceId: string;
    eventType: string;
    category: string;
    from: string;
    to: string;
    page: number;
    sort: string;
    direction: string;
};
type SourceOption = { id: number; name: string };
type Pagination = { page: number; perPage: number; total: number; lastPage: number };
type EventPageProps = {
    events: SecurityEvent[];
    sources: SourceOption[];
    filters: Filters;
    pagination: Pagination;
    selectedEvent: SecurityEvent | null;
    workspace?: { timezone: string };
};

const categories = ['Authentication', 'Network', 'Application', 'System', 'Access Control'];
const severities: Severity[] = ['Critical', 'High', 'Medium', 'Low', 'Informational'];
const all = 'all';

function exportEvents(events: SecurityEvent[]) {
    const fields: (keyof SecurityEvent)[] = [
        'id',
        'timestamp',
        'severity',
        'eventType',
        'description',
        'category',
        'source',
        'sourceIp',
        'outcome',
    ];
    const csv = [
        fields.join(','),
        ...events.map((event) => fields.map((field) => JSON.stringify(event[field] ?? '')).join(',')),
    ].join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'sentinel-security-events.csv';
    anchor.click();
    URL.revokeObjectURL(url);
}

function EventDrawer({
    event,
    onClose,
    timeZone,
}: {
    event: SecurityEvent | null;
    onClose: () => void;
    timeZone: string;
}) {
    return (
        <DetailSheet
            open={event !== null}
            onOpenChange={(open) => {
                if (!open) onClose();
            }}
            title={event?.eventType ?? 'Event details'}
            description={event ? `${event.id} · ${formatDateTime(event.timestamp, timeZone)}` : 'Security event details'}
        >
            {event ? (
                <div className="space-y-5">
                    <div className="flex gap-2">
                        <SeverityBadge severity={event.severity} />
                        <StatusBadge value={event.outcome} />
                    </div>
                    <p className="text-sm leading-6 text-muted-foreground">{event.description}</p>
                    <dl className="divide-y divide-border">
                        <DetailRow label="Event ID">{event.id}</DetailRow>
                        <DetailRow label="Received">{formatDateTime(event.timestamp, timeZone)}</DetailRow>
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
                            Raw event payload
                        </h3>
                        <pre className="max-h-96 overflow-auto rounded-sm border border-border bg-muted/50 p-3 font-mono text-[11px] leading-5">
                            {JSON.stringify(event.rawPayload, null, 2)}
                        </pre>
                    </section>
                </div>
            ) : null}
        </DetailSheet>
    );
}

function queryParams(filters: Filters) {
    return {
        search: filters.search || undefined,
        severity: filters.severity || undefined,
        source_id: filters.sourceId || undefined,
        event_type: filters.eventType || undefined,
        category: filters.category || undefined,
        from: filters.from ? new Date(filters.from).toISOString() : undefined,
        to: filters.to ? new Date(filters.to).toISOString() : undefined,
        page: filters.page,
        sort: filters.sort,
        direction: filters.direction,
    };
}

function dateInputValue(value: string) {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    const pad = (part: number) => String(part).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function formFilters(filters: Filters): Filters {
    return { ...filters, from: dateInputValue(filters.from), to: dateInputValue(filters.to) };
}

export function Events() {
    const { events, sources, filters, pagination, selectedEvent, workspace } = usePage<EventPageProps>().props;
    const timeZone = workspace?.timezone ?? 'UTC';
    const [draft, setDraft] = useState(formFilters(filters));

    useEffect(() => setDraft(formFilters(filters)), [filters]);

    const visit = (next: Filters, includeEvent?: number) => {
        router.get(
            '/events',
            { ...queryParams(next), event: includeEvent },
            { preserveState: true, preserveScroll: true, replace: true },
        );
    };
    const setFilter = (key: keyof Filters, value: string) =>
        setDraft((current) => ({ ...current, [key]: value, page: 1 }));
    const selectEvent = (event: SecurityEvent) => {
        const databaseId = (event as SecurityEvent & { databaseId: number }).databaseId;
        visit(filters, databaseId);
    };
    const closeDrawer = () => visit(filters);
    const sortBy = (sort: string) => {
        const direction = filters.sort === sort && filters.direction === 'desc' ? 'asc' : 'desc';
        visit({ ...filters, sort, direction, page: 1 });
    };
    const sortButton = (label: string, key: string) => (
        <Button variant="ghost" size="sm" className="h-7 px-1.5 text-[11px]" onClick={() => sortBy(key)}>
            {label}
            {filters.sort === key ? (
                filters.direction === 'asc' ? (
                    <ArrowUp className="size-3" />
                ) : (
                    <ArrowDown className="size-3" />
                )
            ) : null}
        </Button>
    );

    return (
        <>
            <PageHeader
                title="Security events"
                description="Search and investigate telemetry received from registered security sources."
                actions={
                    <Button variant="outline" size="sm" onClick={() => exportEvents(events)} disabled={!events.length}>
                        <Download className="size-3.5" />
                        Export page
                    </Button>
                }
            />
            <form
                className="mb-4 grid gap-2 rounded-sm border border-border bg-card p-3 sm:grid-cols-2 xl:grid-cols-4"
                onSubmit={(submit) => {
                    submit.preventDefault();
                    visit({ ...draft, page: 1 });
                }}
            >
                <div className="flex gap-2 sm:col-span-2">
                    <Input
                        value={draft.search}
                        onChange={(event) => setFilter('search', event.target.value)}
                        placeholder="Search event, source, message"
                        aria-label="Search security events"
                    />
                    <Button type="submit" size="icon" aria-label="Search">
                        <Search className="size-4" />
                    </Button>
                    <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        aria-label="Reset filters"
                        onClick={() => {
                            const reset = {
                                search: '',
                                severity: '',
                                sourceId: '',
                                eventType: '',
                                category: '',
                                from: '',
                                to: '',
                                page: 1,
                                sort: 'received_at',
                                direction: 'desc',
                            };
                            setDraft(reset);
                            visit(reset);
                        }}
                    >
                        <CircleX className="size-4" />
                    </Button>
                </div>
                <FilterSelect
                    value={draft.severity || all}
                    onValueChange={(value) => {
                        const next = { ...draft, severity: value === all ? '' : value, page: 1 };
                        setDraft(next);
                        visit(next);
                    }}
                    options={[
                        { value: all, label: 'All severities' },
                        ...severities.map((value) => ({ value, label: value })),
                    ]}
                    placeholder="Severity"
                />
                <FilterSelect
                    value={draft.category || all}
                    onValueChange={(value) => {
                        const next = { ...draft, category: value === all ? '' : value, page: 1 };
                        setDraft(next);
                        visit(next);
                    }}
                    options={[
                        { value: all, label: 'All categories' },
                        ...categories.map((value) => ({ value, label: value })),
                    ]}
                    placeholder="Category"
                />
                <FilterSelect
                    value={draft.sourceId || all}
                    onValueChange={(value) => {
                        const next = { ...draft, sourceId: value === all ? '' : value, page: 1 };
                        setDraft(next);
                        visit(next);
                    }}
                    options={[
                        { value: all, label: 'All sources' },
                        ...sources.map((source) => ({ value: String(source.id), label: source.name })),
                    ]}
                    placeholder="Source"
                />
                <Input
                    value={draft.eventType}
                    onChange={(event) => setFilter('eventType', event.target.value)}
                    placeholder="Event type"
                    aria-label="Filter by event type"
                />
                <label className="grid gap-1 text-xs text-muted-foreground">
                    From
                    <Input
                        type="datetime-local"
                        value={draft.from}
                        onChange={(event) => setFilter('from', event.target.value)}
                        aria-label="Start date and time"
                    />
                </label>
                <label className="grid gap-1 text-xs text-muted-foreground">
                    To
                    <Input
                        type="datetime-local"
                        value={draft.to}
                        onChange={(event) => setFilter('to', event.target.value)}
                        aria-label="End date and time"
                    />
                </label>
            </form>

            <section className="overflow-hidden rounded-sm border border-border bg-card">
                <div className="flex items-center justify-between border-b border-border px-4 py-3">
                    <div>
                        <p className="text-sm font-semibold">Event stream</p>
                        <p className="mt-0.5 text-[10px] text-muted-foreground">{pagination.total} matching records</p>
                    </div>
                    <span className="text-xs text-muted-foreground">Newest events are shown first</span>
                </div>
                {events.length ? (
                    <>
                        <div className="overflow-x-auto">
                            <Table className="min-w-[960px]">
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Event ID</TableHead>
                                        <TableHead>{sortButton('Timestamp', 'received_at')}</TableHead>
                                        <TableHead>{sortButton('Severity', 'severity')}</TableHead>
                                        <TableHead>{sortButton('Event type', 'event_type')}</TableHead>
                                        <TableHead>Description</TableHead>
                                        <TableHead>{sortButton('Source', 'source')}</TableHead>
                                        <TableHead>Outcome</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {events.map((event) => (
                                        <TableRow
                                            key={(event as SecurityEvent & { databaseId: number }).databaseId}
                                            className="cursor-pointer"
                                            onClick={() => selectEvent(event)}
                                        >
                                            <TableCell className="font-mono text-[11px]">{event.id}</TableCell>
                                            <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                                                {formatDateTime(event.timestamp, timeZone)}
                                            </TableCell>
                                            <TableCell>
                                                <SeverityBadge severity={event.severity} />
                                            </TableCell>
                                            <TableCell className="text-xs font-medium">{event.eventType}</TableCell>
                                            <TableCell className="max-w-[280px] truncate text-xs text-muted-foreground">
                                                {event.description}
                                            </TableCell>
                                            <TableCell className="text-xs">{event.source}</TableCell>
                                            <TableCell>
                                                <StatusBadge value={event.outcome} />
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                        <footer className="flex items-center justify-between border-t border-border px-4 py-3">
                            <span className="text-xs text-muted-foreground">
                                Showing {(pagination.page - 1) * pagination.perPage + 1}–
                                {Math.min(pagination.page * pagination.perPage, pagination.total)} of {pagination.total}
                            </span>
                            <div className="flex items-center gap-2">
                                <span className="text-xs">
                                    Page {pagination.page} of {pagination.lastPage}
                                </span>
                                <Button
                                    variant="outline"
                                    size="icon"
                                    aria-label="Previous page"
                                    disabled={pagination.page <= 1}
                                    onClick={() => visit({ ...filters, page: pagination.page - 1 })}
                                >
                                    <ChevronLeft className="size-4" />
                                </Button>
                                <Button
                                    variant="outline"
                                    size="icon"
                                    aria-label="Next page"
                                    disabled={pagination.page >= pagination.lastPage}
                                    onClick={() => visit({ ...filters, page: pagination.page + 1 })}
                                >
                                    <ChevronRight className="size-4" />
                                </Button>
                            </div>
                        </footer>
                    </>
                ) : (
                    <EmptyState title="No security events found" description="Try adjusting the search or filters." />
                )}
            </section>
            <EventDrawer event={selectedEvent} onClose={closeDrawer} timeZone={timeZone} />
        </>
    );
}
