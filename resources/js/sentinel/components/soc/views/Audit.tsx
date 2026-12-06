import { useMemo, useState } from 'react';
import { ClipboardCheck, FileClock } from 'lucide-react';

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../ui/table';
import { DetailSheet } from '../DetailSheet';
import { DetailRow, EmptyState, FilterSelect, PageHeader, SearchInput } from '../primitives';
import { mockAuditEntries } from '../../../features/sentinel/data';
import { formatDateTime } from '../../../features/sentinel/format';
import type { AuditEntry } from '../../../features/sentinel/types';

export function Audit() {
    const [query, setQuery] = useState('');
    const [actor, setActor] = useState('all');
    const [action, setAction] = useState('all');
    const [timeRange, setTimeRange] = useState('all');
    const [selected, setSelected] = useState<AuditEntry | null>(null);
    const actors = [...new Set(mockAuditEntries.map((entry) => entry.actor))];
    const actions = [...new Set(mockAuditEntries.map((entry) => entry.action))];

    const visibleEntries = useMemo(() => {
        const term = query.trim().toLowerCase();
        const now = new Date('2026-12-06T09:00:00Z').getTime();
        const windowMs = timeRange === '24h' ? 24 * 60 * 60 * 1000 : 7 * 24 * 60 * 60 * 1000;
        return mockAuditEntries.filter((entry) => {
            const matchesText =
                !term ||
                `${entry.id} ${entry.actor} ${entry.action} ${entry.resource} ${entry.ipAddress} ${entry.summary}`
                    .toLowerCase()
                    .includes(term);
            return (
                matchesText &&
                (actor === 'all' || entry.actor === actor) &&
                (action === 'all' || entry.action === action) &&
                (timeRange === 'all' || new Date(entry.timestamp).getTime() >= now - windowMs)
            );
        });
    }, [query, actor, action, timeRange]);

    return (
        <>
            <PageHeader
                title="Audit logs"
                description="Review administrator and system actions recorded in the simulated workspace."
                actions={
                    <span className="flex items-center gap-1.5 rounded-sm border border-border bg-card px-2 py-1 text-[10px] text-muted-foreground">
                        <span className="size-1.5 rounded-full bg-status-warning" />
                        DEMO DATA
                    </span>
                }
            />
            <div className="mb-4 flex flex-wrap items-center gap-2 rounded-sm border border-border bg-card p-3">
                <SearchInput
                    value={query}
                    onChange={setQuery}
                    placeholder="Search actor, action, resource, IP"
                    className="w-full sm:max-w-[340px]"
                />
                <FilterSelect
                    value={timeRange}
                    onValueChange={setTimeRange}
                    options={[
                        { value: 'all', label: 'Any time' },
                        { value: '24h', label: 'Last 24 hours' },
                        { value: '7d', label: 'Last 7 days' },
                    ]}
                    placeholder="Time range"
                    className="w-full sm:w-[155px]"
                />
                <FilterSelect
                    value={actor}
                    onValueChange={setActor}
                    options={[
                        { value: 'all', label: 'All actors' },
                        ...actors.map((value) => ({ value, label: value })),
                    ]}
                    placeholder="Actor"
                    className="w-full sm:w-[165px]"
                />
                <FilterSelect
                    value={action}
                    onValueChange={setAction}
                    options={[
                        { value: 'all', label: 'All actions' },
                        ...actions.map((value) => ({ value, label: value })),
                    ]}
                    placeholder="Action type"
                    className="w-full sm:w-[190px]"
                />
            </div>
            <div className="overflow-hidden rounded-sm border border-border bg-card">
                <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
                    <div>
                        <p className="text-sm font-semibold">Activity history</p>
                        <p className="mt-0.5 text-[10px] text-muted-foreground">
                            {visibleEntries.length} matching records
                        </p>
                    </div>
                    <FileClock className="size-4 text-muted-foreground" />
                </div>
                {visibleEntries.length ? (
                    <div className="overflow-x-auto">
                        <Table className="min-w-[900px]">
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Timestamp</TableHead>
                                    <TableHead>Actor</TableHead>
                                    <TableHead>Action</TableHead>
                                    <TableHead>Target resource</TableHead>
                                    <TableHead>IP address</TableHead>
                                    <TableHead>Action summary</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {visibleEntries.map((entry) => (
                                    <TableRow
                                        key={entry.id}
                                        className="cursor-pointer"
                                        onClick={() => setSelected(entry)}
                                    >
                                        <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                                            {formatDateTime(entry.timestamp)}
                                        </TableCell>
                                        <TableCell className="text-xs font-medium">{entry.actor}</TableCell>
                                        <TableCell>
                                            <span className="rounded-sm bg-muted px-2 py-1 font-mono text-[10px]">
                                                {entry.action}
                                            </span>
                                        </TableCell>
                                        <TableCell className="font-mono text-[10px] text-muted-foreground">
                                            {entry.resource}
                                        </TableCell>
                                        <TableCell className="font-mono text-[10px] text-muted-foreground">
                                            {entry.ipAddress}
                                        </TableCell>
                                        <TableCell className="max-w-[280px] truncate text-xs text-muted-foreground">
                                            {entry.summary}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                ) : (
                    <EmptyState
                        title="No audit records match this view"
                        description="Adjust the time range, actor, action type, or search term."
                    />
                )}
            </div>
            <DetailSheet
                open={selected !== null}
                onOpenChange={(open) => {
                    if (!open) setSelected(null);
                }}
                title={selected?.action ?? 'Audit record'}
                description={
                    selected
                        ? `${selected.id} · ${formatDateTime(selected.timestamp)}`
                        : 'Administrator activity record'
                }
            >
                {selected ? (
                    <div className="space-y-4">
                        <div className="flex items-center gap-2 rounded-sm border border-border bg-muted/30 p-3">
                            <ClipboardCheck className="size-4 text-status-positive" />
                            <p className="text-xs text-muted-foreground">
                                This record is part of the local demonstration activity history.
                            </p>
                        </div>
                        <dl className="divide-y divide-border">
                            <DetailRow label="Record ID">{selected.id}</DetailRow>
                            <DetailRow label="Timestamp">{formatDateTime(selected.timestamp)}</DetailRow>
                            <DetailRow label="Actor">{selected.actor}</DetailRow>
                            <DetailRow label="Action type">
                                <span className="font-mono text-xs">{selected.action}</span>
                            </DetailRow>
                            <DetailRow label="Target resource">
                                <span className="font-mono text-xs">{selected.resource}</span>
                            </DetailRow>
                            <DetailRow label="IP address">
                                <span className="font-mono text-xs">{selected.ipAddress}</span>
                            </DetailRow>
                            <DetailRow label="Summary">{selected.summary}</DetailRow>
                        </dl>
                    </div>
                ) : null}
            </DetailSheet>
        </>
    );
}
