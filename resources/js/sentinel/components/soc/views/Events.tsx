import { Link, router } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Download } from 'lucide-react';

import { Button } from '../../ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../ui/table';
import { DetailSheet } from '../DetailSheet';
import { DetailRow, EmptyState, FilterSelect, PageHeader, SearchInput, SeverityBadge } from '../primitives';
import type { Severity } from '../../../features/sentinel/types';

type EventRecord = {
    id: number;
    source_id: number;
    source_name: string;
    event_id: string;
    event_type: string;
    severity: Severity;
    message: string;
    received_at: string;
};
type EventDetail = EventRecord & { payload: Record<string, unknown> | null };
type PageLink = { url: string | null; label: string; active: boolean };
type Props = {
    events?: { data: EventRecord[]; total: number; current_page: number; last_page: number; links: PageLink[] };
    sources?: { id: number; name: string }[];
    event_types?: string[];
    filters?: {
        q?: string;
        severity?: string;
        source_id?: number;
        event_type?: string;
        from?: string;
        to?: string;
        sort?: string;
        direction?: string;
    };
};

export function Events({
    events = { data: [], total: 0, current_page: 1, last_page: 1, links: [] },
    sources = [],
    event_types = [],
    filters = {},
}: Props) {
    const [query, setQuery] = useState(filters.q ?? '');
    const [selected, setSelected] = useState<EventRecord | null>(null);
    const [detail, setDetail] = useState<EventDetail | null>(null);
    const [detailState, setDetailState] = useState<'loading' | 'ready' | 'error'>('loading');
    const [loading, setLoading] = useState(false);

    useEffect(() => setQuery(filters.q ?? ''), [filters.q]);
    useEffect(() => {
        if (!selected) {
            setDetail(null);
            return;
        }

        const controller = new AbortController();
        setDetail(null);
        setDetailState('loading');
        fetch(`/events/${selected.id}`, {
            headers: { Accept: 'application/json' },
            signal: controller.signal,
        })
            .then((response) => {
                if (!response.ok) throw new Error('Event details could not be loaded.');
                return response.json() as Promise<EventDetail>;
            })
            .then((event) => {
                setDetail(event);
                setDetailState('ready');
            })
            .catch((error: unknown) => {
                if (error instanceof DOMException && error.name === 'AbortError') return;
                setDetailState('error');
            });

        return () => controller.abort();
    }, [selected]);
    useEffect(() => {
        const timeout = window.setTimeout(() => {
            if (query !== (filters.q ?? '')) visit({ q: query || undefined });
        }, 300);
        return () => window.clearTimeout(timeout);
    }, [query]);

    function visit(changes: Record<string, string | number | undefined>) {
        const next = {
            q: filters.q || undefined,
            severity: filters.severity || undefined,
            source_id: filters.source_id || undefined,
            event_type: filters.event_type || undefined,
            from: filters.from || undefined,
            to: filters.to || undefined,
            sort: filters.sort || undefined,
            direction: filters.direction || undefined,
            ...changes,
            page: undefined,
        };
        setLoading(true);
        router.get('/events', next, {
            preserveState: true,
            preserveScroll: true,
            onFinish: () => setLoading(false),
        });
    }

    const selectOptions = (items: { value: string; label: string }[]) => items;
    const currentSort = filters.sort ?? 'received_at';
    const sortControl = (label: string, key: string) => (
        <button
            className="inline-flex items-center gap-1"
            onClick={() =>
                visit({
                    sort: key,
                    direction: currentSort === key && filters.direction !== 'asc' ? 'asc' : 'desc',
                })
            }
        >
            {label}
            {currentSort === key ? (
                filters.direction === 'asc' ? (
                    <ArrowUp className="size-3" />
                ) : (
                    <ArrowDown className="size-3" />
                )
            ) : null}
        </button>
    );
    const exportCurrentPage = () => {
        const columns = ['event_id', 'received_at', 'severity', 'event_type', 'message', 'source_name'];
        const csvCell = (value: string) => {
            const safe = /^\s*[=+\-@]/.test(value) ? `'${value}` : value;
            return `"${safe.replaceAll('"', '""')}"`;
        };
        const rows = events.data.map((event) =>
            [event.event_id, event.received_at, event.severity, event.event_type, event.message, event.source_name]
                .map(csvCell)
                .join(','),
        );
        const blob = new Blob([[columns.map(csvCell).join(','), ...rows].join('\n')], {
            type: 'text/csv;charset=utf-8',
        });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = 'sentinel-security-events.csv';
        anchor.click();
        URL.revokeObjectURL(url);
    };

    return (
        <>
            <PageHeader
                title="Security events"
                description="Search and investigate security telemetry received from registered sources."
            />
            <div className="mb-4 flex flex-wrap items-center gap-2 rounded-sm border border-border bg-card p-3">
                <SearchInput
                    value={query}
                    onChange={setQuery}
                    placeholder="Search ID, type, message, source"
                    className="w-full sm:max-w-[280px]"
                />
                <FilterSelect
                    value={filters.severity ?? 'all'}
                    onValueChange={(value) => visit({ severity: value === 'all' ? undefined : value })}
                    options={selectOptions([
                        { value: 'all', label: 'All severities' },
                        ...['Critical', 'High', 'Medium', 'Low', 'Informational'].map((value) => ({
                            value,
                            label: value,
                        })),
                    ])}
                    placeholder="Severity"
                />
                <FilterSelect
                    value={filters.source_id?.toString() ?? 'all'}
                    onValueChange={(value) => visit({ source_id: value === 'all' ? undefined : Number(value) })}
                    options={selectOptions([
                        { value: 'all', label: 'All sources' },
                        ...sources.map((source) => ({ value: String(source.id), label: source.name })),
                    ])}
                    placeholder="Source"
                />
                <FilterSelect
                    value={filters.event_type ?? 'all'}
                    onValueChange={(value) => visit({ event_type: value === 'all' ? undefined : value })}
                    options={selectOptions([
                        { value: 'all', label: 'All event types' },
                        ...event_types.map((value) => ({ value, label: value })),
                    ])}
                    placeholder="Event type"
                />
                <label className="flex items-center gap-2 text-xs text-muted-foreground">
                    From{' '}
                    <input
                        aria-label="From date"
                        type="date"
                        value={filters.from ?? ''}
                        onChange={(event) => visit({ from: event.target.value || undefined })}
                        className="h-9 rounded-sm border border-border bg-background px-2 text-foreground"
                    />
                </label>
                <label className="flex items-center gap-2 text-xs text-muted-foreground">
                    To{' '}
                    <input
                        aria-label="To date"
                        type="date"
                        value={filters.to ?? ''}
                        onChange={(event) => visit({ to: event.target.value || undefined })}
                        className="h-9 rounded-sm border border-border bg-background px-2 text-foreground"
                    />
                </label>
                <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                        setQuery('');
                        router.get('/events');
                    }}
                >
                    Reset
                </Button>
            </div>
            <div className="overflow-hidden rounded-sm border border-border bg-card">
                <div className="flex items-center justify-between border-b border-border px-4 py-3">
                    <div>
                        <p className="text-sm font-semibold">Event stream</p>
                        <p className="mt-0.5 text-[10px] text-muted-foreground">{events.total} matching records</p>
                    </div>
                    <div className="flex items-center gap-3">
                        {loading ? (
                            <span role="status" className="text-xs text-muted-foreground">
                                Loading…
                            </span>
                        ) : null}
                        <Button variant="outline" size="sm" onClick={exportCurrentPage} disabled={!events.data.length}>
                            <Download className="size-3.5" />
                            Export page
                        </Button>
                    </div>
                </div>
                {events.data.length ? (
                    <>
                        <div className="overflow-x-auto">
                            <Table className="min-w-[850px]">
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Event ID</TableHead>
                                        <TableHead>{sortControl('Received', 'received_at')}</TableHead>
                                        <TableHead>{sortControl('Severity', 'severity')}</TableHead>
                                        <TableHead>{sortControl('Event type', 'event_type')}</TableHead>
                                        <TableHead>Message</TableHead>
                                        <TableHead>{sortControl('Source', 'source')}</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {events.data.map((event) => (
                                        <TableRow
                                            key={event.id}
                                            className="cursor-pointer"
                                            onClick={() => setSelected(event)}
                                        >
                                            <TableCell className="font-mono text-xs">{event.event_id}</TableCell>
                                            <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                                                {new Date(event.received_at).toLocaleString()}
                                            </TableCell>
                                            <TableCell>
                                                <SeverityBadge severity={event.severity} />
                                            </TableCell>
                                            <TableCell className="text-xs">{event.event_type}</TableCell>
                                            <TableCell className="max-w-[280px] truncate text-xs text-muted-foreground">
                                                {event.message}
                                            </TableCell>
                                            <TableCell className="text-xs">{event.source_name}</TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                        <nav
                            aria-label="Event pages"
                            className="flex flex-wrap justify-end gap-1 border-t border-border p-3"
                        >
                            {events.links.map((link, index) => (
                                <Link
                                    key={`${link.label}-${index}`}
                                    href={link.url ?? '#'}
                                    preserveState
                                    preserveScroll
                                    aria-current={link.active ? 'page' : undefined}
                                    className={`grid size-8 place-items-center rounded-sm border border-border text-xs ${link.active ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'} ${link.url ? '' : 'pointer-events-none opacity-40'}`}
                                >
                                    {link.label.includes('Previous') ? (
                                        <ChevronLeft className="size-4" />
                                    ) : link.label.includes('Next') ? (
                                        <ChevronRight className="size-4" />
                                    ) : (
                                        link.label.replaceAll('&laquo;', '').replaceAll('&raquo;', '')
                                    )}
                                </Link>
                            ))}
                        </nav>
                    </>
                ) : (
                    <EmptyState
                        title="No events found"
                        description="No stored security events match the current search and filters."
                    />
                )}
            </div>
            <DetailSheet
                open={selected !== null}
                onOpenChange={(open) => {
                    if (!open) setSelected(null);
                }}
                title={selected?.event_type ?? 'Event details'}
                description={
                    selected ? `${selected.event_id} · ${new Date(selected.received_at).toLocaleString()}` : ''
                }
            >
                {selected ? (
                    <div className="space-y-5">
                        {detailState === 'loading' ? (
                            <p role="status" className="text-sm text-muted-foreground">
                                Loading event details…
                            </p>
                        ) : detailState === 'error' || !detail ? (
                            <p role="alert" className="text-sm text-destructive">
                                Could not load event details. Close the panel and try again.
                            </p>
                        ) : (
                            <>
                                <SeverityBadge severity={detail.severity} />
                                <p className="text-sm leading-6 text-muted-foreground">{detail.message}</p>
                                <dl className="divide-y divide-border">
                                    <DetailRow label="Database ID">{detail.id}</DetailRow>
                                    <DetailRow label="Event ID">{detail.event_id}</DetailRow>
                                    <DetailRow label="Source">
                                        {detail.source_name} (#{detail.source_id})
                                    </DetailRow>
                                    <DetailRow label="Received">
                                        {new Date(detail.received_at).toLocaleString()}
                                    </DetailRow>
                                </dl>
                                <section>
                                    <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                        Raw payload
                                    </h3>
                                    <pre className="max-h-80 overflow-auto rounded-sm border border-border bg-muted/50 p-3 font-mono text-[11px] leading-5">
                                        {JSON.stringify(detail.payload, null, 2) ?? 'No payload'}
                                    </pre>
                                </section>
                            </>
                        )}
                    </div>
                ) : null}
            </DetailSheet>
        </>
    );
}
