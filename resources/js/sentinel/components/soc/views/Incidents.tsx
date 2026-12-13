import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import { FileText, Plus, ShieldAlert } from 'lucide-react';

import { Button } from '../../ui/button';
import { Label } from '../../ui/label';
import { Textarea } from '../../ui/textarea';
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
import { formatDateTime } from '../../../features/sentinel/format';
import type { IncidentRecord, IncidentStatus } from '../../../features/sentinel/types';

const incidentStatuses: IncidentStatus[] = ['Open', 'Investigating', 'Contained', 'Resolved'];

function IncidentDetail({
    incident,
    open,
    onOpenChange,
}: {
    incident: IncidentRecord | null;
    open: boolean;
    onOpenChange: (open: boolean) => void;
}) {
    const { analysts } = usePage<{ analysts: { id: number; name: string }[] }>().props;
    const [note, setNote] = useState('');
    useEffect(() => setNote(''), [incident?.id]);

    if (!incident)
        return (
            <DetailSheet
                open={open}
                onOpenChange={onOpenChange}
                title="Incident details"
                description="Investigation record"
            />
        );

    const save = (status: IncidentStatus, assignedTo: number | null) =>
        router.post(`/incidents/${incident.databaseId}`, { status, assigned_to: assignedTo }, { preserveScroll: true });
    const submitNote = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!note.trim()) return;
        router.post(`/incidents/${incident.databaseId}/notes`, { note: note.trim() }, { preserveScroll: true });
        setNote('');
    };

    return (
        <DetailSheet
            open={open}
            onOpenChange={onOpenChange}
            title={incident.title}
            description={`${incident.id} · ${formatDateTime(incident.createdAt)}`}
        >
            <div className="space-y-5">
                <div className="flex flex-wrap gap-2">
                    <SeverityBadge severity={incident.severity} />
                    <StatusBadge value={incident.status} />
                </div>
                <p className="text-sm leading-6 text-muted-foreground">{incident.summary}</p>
                <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-2">
                        <p className="text-xs font-medium">Workflow status</p>
                        <FilterSelect
                            value={incident.status}
                            onValueChange={(value) => save(value as IncidentStatus, incident.assignedAnalystId ?? null)}
                            options={incidentStatuses.map((value) => ({ value, label: value }))}
                            placeholder="Status"
                            ariaLabel="Update incident status"
                            className="w-full"
                        />
                    </div>
                    <div className="space-y-2">
                        <p className="text-xs font-medium">Assigned analyst</p>
                        <FilterSelect
                            value={incident.assignedAnalystId ? String(incident.assignedAnalystId) : 'none'}
                            onValueChange={(value) => save(incident.status, value === 'none' ? null : Number(value))}
                            options={[
                                { value: 'none', label: 'Unassigned' },
                                ...analysts.map(({ id, name }) => ({ value: String(id), label: name })),
                            ]}
                            placeholder="Assign analyst"
                            ariaLabel="Assign incident analyst"
                            className="w-full"
                        />
                    </div>
                </div>
                <dl className="divide-y divide-border">
                    <DetailRow label="Incident ID">{incident.id}</DetailRow>
                    <DetailRow label="Created">{formatDateTime(incident.createdAt)}</DetailRow>
                    <DetailRow label="Last updated">{formatDateTime(incident.updatedAt)}</DetailRow>
                    <DetailRow label="Assigned analyst">{incident.assignedAnalyst}</DetailRow>
                </dl>
                <section>
                    <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Related alerts
                    </h3>
                    {incident.relatedAlertIds.length ? (
                        <div className="space-y-2">
                            {incident.relatedAlertIds.map((id) => {
                                return (
                                    <Link
                                        key={id}
                                        href="/alerts"
                                        className="flex items-center justify-between gap-2 rounded-sm border border-border px-3 py-2 text-xs hover:bg-accent"
                                    >
                                        <span className="min-w-0 truncate">{id}</span>
                                        <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                                            {id}
                                        </span>
                                    </Link>
                                );
                            })}
                        </div>
                    ) : (
                        <p className="text-xs text-muted-foreground">No related alerts linked.</p>
                    )}
                </section>
                <section>
                    <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Activity timeline
                    </h3>
                    <div className="space-y-0 border-l border-border pl-4">
                        {incident.activities.map((activity, index) => (
                            <div key={`${activity.timestamp}-${index}`} className="relative pb-4 last:pb-0">
                                <span className="absolute -left-[21px] top-1 size-2 rounded-full border border-background bg-status-info" />
                                <p className="text-xs font-medium text-foreground">{activity.action}</p>
                                <p className="mt-1 text-[10px] text-muted-foreground">
                                    {activity.actor} · {formatDateTime(activity.timestamp)}
                                </p>
                            </div>
                        ))}
                    </div>
                </section>
                <section>
                    <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Investigation notes
                    </h3>
                    <div className="space-y-2">
                        {incident.activities.filter((item) => item.note).length ? (
                            incident.activities
                                .filter((item) => item.note)
                                .map((item, index) => (
                                    <div
                                        key={`${incident.id}-note-${index}`}
                                        className="rounded-sm border border-border bg-muted/30 p-3 text-xs leading-5 text-foreground"
                                    >
                                        {item.note}
                                    </div>
                                ))
                        ) : (
                            <p className="text-xs text-muted-foreground">No notes recorded yet.</p>
                        )}
                    </div>
                    <form onSubmit={submitNote} className="mt-3 space-y-2">
                        <Label htmlFor="incident-note" className="sr-only">
                            Add investigation note
                        </Label>
                        <Textarea
                            id="incident-note"
                            value={note}
                            onChange={(event) => setNote(event.target.value)}
                            placeholder="Add an investigation note"
                            rows={3}
                        />
                        <Button type="submit" size="sm" disabled={!note.trim()}>
                            <Plus className="size-3.5" />
                            Add note
                        </Button>
                    </form>
                </section>
                <section>
                    <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Evidence references
                    </h3>
                    <div className="space-y-2">
                        {(incident.evidence ?? []).map((item) => (
                            <div
                                key={item}
                                className="flex items-center gap-2 rounded-sm border border-border px-3 py-2 text-xs"
                            >
                                <FileText className="size-3.5 shrink-0 text-muted-foreground" />
                                <span className="break-all">{item}</span>
                            </div>
                        ))}
                    </div>
                </section>
            </div>
        </DetailSheet>
    );
}

export function Incidents() {
    const { incidents } = usePage<{ incidents: IncidentRecord[] }>().props;
    const [query, setQuery] = useState('');
    const [status, setStatus] = useState('all');
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const selected = incidents.find((incident) => incident.id === selectedId) ?? null;
    const visibleIncidents = useMemo(() => {
        const term = query.trim().toLowerCase();
        return incidents.filter(
            (incident) =>
                (!term ||
                    `${incident.id} ${incident.title} ${incident.summary} ${incident.assignedAnalyst}`
                        .toLowerCase()
                        .includes(term)) &&
                (status === 'all' || incident.status === status),
        );
    }, [incidents, query, status]);

    return (
        <>
            <PageHeader
                title="Incident management"
                description="Track investigations, review evidence, and maintain a clear response timeline."
                actions={
                    <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                            const title = window.prompt('Incident title');
                            if (!title?.trim()) return;
                            const description = window.prompt('Investigation summary');
                            if (!description?.trim()) return;
                            router.post('/incidents', { title, description, severity: 'Medium', alert_id: null });
                        }}
                    >
                        <Plus className="size-3.5" /> New incident
                    </Button>
                }
            />
            <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
                {incidentStatuses.map((item) => (
                    <Button
                        key={item}
                        type="button"
                        variant="ghost"
                        aria-pressed={status === item}
                        onClick={() => setStatus(status === item ? 'all' : item)}
                        className={`h-auto w-full justify-start rounded-sm border bg-card p-3 text-left ${status === item ? 'border-ring' : 'border-border'}`}
                    >
                        <span>
                            <span className="block text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                                {item}
                            </span>
                            <span className="mt-1 block text-xl font-semibold tabular-nums text-foreground">
                                {incidents.filter((incident) => incident.status === item).length}
                            </span>
                        </span>
                    </Button>
                ))}
            </div>
            <div className="mb-4 flex flex-wrap items-center gap-2 rounded-sm border border-border bg-card p-3">
                <SearchInput
                    value={query}
                    onChange={setQuery}
                    placeholder="Search incidents or assignees"
                    className="w-full sm:max-w-[340px]"
                />
                <FilterSelect
                    value={status}
                    onValueChange={setStatus}
                    options={[
                        { value: 'all', label: 'All statuses' },
                        ...incidentStatuses.map((value) => ({ value, label: value })),
                    ]}
                    placeholder="Status"
                    className="w-full sm:w-[170px]"
                />
            </div>
            <div className="overflow-hidden rounded-sm border border-border bg-card">
                <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
                    <div>
                        <p className="text-sm font-semibold">Incident register</p>
                        <p className="mt-0.5 text-[10px] text-muted-foreground">
                            {visibleIncidents.length} matching incidents
                        </p>
                    </div>
                    <ShieldAlert className="size-4 text-muted-foreground" />
                </div>
                {visibleIncidents.length ? (
                    <div className="overflow-x-auto">
                        <Table className="min-w-[900px]">
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Incident</TableHead>
                                    <TableHead>Severity</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead>Assigned analyst</TableHead>
                                    <TableHead>Created</TableHead>
                                    <TableHead>Last updated</TableHead>
                                    <TableHead>Related alerts</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {visibleIncidents.map((incident) => (
                                    <TableRow
                                        key={incident.id}
                                        className="cursor-pointer"
                                        onClick={() => setSelectedId(incident.id)}
                                    >
                                        <TableCell className="max-w-[260px]">
                                            <button
                                                type="button"
                                                className="block max-w-full text-left"
                                                onClick={(event) => {
                                                    event.stopPropagation();
                                                    setSelectedId(incident.id);
                                                }}
                                            >
                                                <span className="block truncate text-xs font-medium">
                                                    {incident.title}
                                                </span>
                                                <span className="text-[10px] text-muted-foreground">{incident.id}</span>
                                            </button>
                                        </TableCell>
                                        <TableCell>
                                            <SeverityBadge severity={incident.severity} />
                                        </TableCell>
                                        <TableCell>
                                            <StatusBadge value={incident.status} />
                                        </TableCell>
                                        <TableCell className="text-xs text-muted-foreground">
                                            {incident.assignedAnalyst}
                                        </TableCell>
                                        <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                                            {formatDateTime(incident.createdAt)}
                                        </TableCell>
                                        <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                                            {formatDateTime(incident.updatedAt)}
                                        </TableCell>
                                        <TableCell className="tabular-nums text-xs text-muted-foreground">
                                            {incident.relatedAlertIds.length}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                ) : (
                    <EmptyState title="No incidents match this view" description="Try another status or search term." />
                )}
            </div>
            <IncidentDetail
                incident={selected}
                open={selected !== null}
                onOpenChange={(open) => {
                    if (!open) setSelectedId(null);
                }}
            />
        </>
    );
}
