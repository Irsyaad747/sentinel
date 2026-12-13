import { useMemo, useState } from 'react';
import { router, usePage } from '@inertiajs/react';
import { AlertTriangle, ShieldCheck } from 'lucide-react';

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
import { formatDateTime, formatNumber } from '../../../features/sentinel/format';
import type { AlertRecord, AlertStatus, Severity } from '../../../features/sentinel/types';

interface AnalystOption {
    id: number;
    name: string;
}

interface AlertRow extends AlertRecord {
    databaseId: number;
    assignedAnalystId: number | null;
    occurrenceCount: number;
}

interface AlertsPageProps {
    [key: string]: unknown;
    alerts?: AlertRow[];
    analysts?: AnalystOption[];
    auth?: {
        permissions?: {
            triageAlerts?: boolean;
        };
    };
}

const statuses: AlertStatus[] = ['New', 'Acknowledged', 'Assigned', 'Resolved'];
const severities: Severity[] = ['Critical', 'High', 'Medium', 'Low', 'Informational'];

export function Alerts() {
    const page = usePage<AlertsPageProps>();
    const alerts = page.props.alerts ?? [];
    const analysts = page.props.analysts ?? [];
    const canTriage = page.props.auth?.permissions?.triageAlerts === true;
    const [query, setQuery] = useState('');
    const [status, setStatus] = useState('all');
    const [severity, setSeverity] = useState('all');
    const [pendingId, setPendingId] = useState<number | null>(null);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const selected = alerts.find((alert) => alert.id === selectedId) ?? null;

    const visibleAlerts = useMemo(() => {
        const term = query.trim().toLowerCase();
        return alerts.filter(
            (alert) =>
                (!term ||
                    `${alert.id} ${alert.title} ${alert.description} ${alert.source} ${alert.ruleName} ${alert.assignedAnalyst}`
                        .toLowerCase()
                        .includes(term)) &&
                (status === 'all' || alert.status === status) &&
                (severity === 'all' || alert.severity === severity),
        );
    }, [alerts, query, status, severity]);

    const submitAction = (alert: AlertRow, action: 'acknowledgements' | 'resolutions', data = {}) => {
        if (!canTriage || pendingId !== null) return;
        setPendingId(alert.databaseId);
        router.post(`/alerts/${alert.databaseId}/${action}`, data, {
            preserveScroll: true,
            onFinish: () => setPendingId(null),
        });
    };

    const assignAlert = (alert: AlertRow, value: string) => {
        if (!canTriage || pendingId !== null || alert.status === 'Resolved') return;
        const assignedTo = value === 'unassigned' ? null : Number(value);
        if (assignedTo !== null && !Number.isSafeInteger(assignedTo)) return;
        setPendingId(alert.databaseId);
        router.post(
            `/alerts/${alert.databaseId}/assignments`,
            { assigned_to: assignedTo },
            {
                preserveScroll: true,
                onFinish: () => setPendingId(null),
            },
        );
    };

    return (
        <>
            <PageHeader
                title="Alert triage"
                description="Review detections generated from persisted security events and manage their response state."
            />
            <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
                {statuses.map((item) => (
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
                                {alerts.filter((alert) => alert.status === item).length}
                            </span>
                        </span>
                    </Button>
                ))}
            </div>
            <div className="mb-4 flex flex-wrap items-center gap-2 rounded-sm border border-border bg-card p-3">
                <SearchInput
                    value={query}
                    onChange={setQuery}
                    placeholder="Search alerts, rules, or sources"
                    className="w-full sm:max-w-[340px]"
                />
                <FilterSelect
                    value={status}
                    onValueChange={setStatus}
                    options={[
                        { value: 'all', label: 'All statuses' },
                        ...statuses.map((item) => ({ value: item, label: item })),
                    ]}
                    placeholder="Status"
                    className="w-full sm:w-[155px]"
                />
                <FilterSelect
                    value={severity}
                    onValueChange={setSeverity}
                    options={[
                        { value: 'all', label: 'All severities' },
                        ...severities.map((item) => ({ value: item, label: item })),
                    ]}
                    placeholder="Severity"
                    className="w-full sm:w-[155px]"
                />
            </div>
            <div className="overflow-hidden rounded-sm border border-border bg-card">
                <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
                    <div>
                        <p className="text-sm font-semibold">Alert queue</p>
                        <p className="mt-0.5 text-[10px] text-muted-foreground">
                            {visibleAlerts.length} matching alerts · latest 500
                        </p>
                    </div>
                    <AlertTriangle className="size-4 text-severity-high" />
                </div>
                {visibleAlerts.length ? (
                    <div className="overflow-x-auto">
                        <Table className="min-w-[1100px]">
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Alert</TableHead>
                                    <TableHead>Severity</TableHead>
                                    <TableHead>Detection rule</TableHead>
                                    <TableHead>Source</TableHead>
                                    <TableHead>Occurrences</TableHead>
                                    <TableHead>Last seen</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead>Assigned analyst</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {visibleAlerts.map((alert) => (
                                    <TableRow
                                        key={alert.id}
                                        className="cursor-pointer"
                                        onClick={() => setSelectedId(alert.id)}
                                    >
                                        <TableCell className="max-w-[250px]">
                                            <button
                                                type="button"
                                                className="block max-w-full text-left"
                                                onClick={(event) => {
                                                    event.stopPropagation();
                                                    setSelectedId(alert.id);
                                                }}
                                            >
                                                <span className="block truncate text-xs font-medium">
                                                    {alert.title}
                                                </span>
                                                <span className="text-[10px] text-muted-foreground">{alert.id}</span>
                                            </button>
                                        </TableCell>
                                        <TableCell>
                                            <SeverityBadge severity={alert.severity} />
                                        </TableCell>
                                        <TableCell className="text-xs text-muted-foreground">
                                            {alert.ruleName}
                                        </TableCell>
                                        <TableCell className="text-xs">{alert.source}</TableCell>
                                        <TableCell className="tabular-nums text-xs">
                                            {formatNumber(alert.occurrenceCount)}
                                        </TableCell>
                                        <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                                            {formatDateTime(alert.lastSeen)}
                                        </TableCell>
                                        <TableCell>
                                            <StatusBadge value={alert.status} />
                                        </TableCell>
                                        <TableCell className="text-xs text-muted-foreground">
                                            {alert.assignedAnalyst}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                ) : (
                    <EmptyState
                        title={alerts.length ? 'No alerts match this view' : 'No alerts to triage'}
                        description={
                            alerts.length
                                ? 'Try a different filter or search term.'
                                : 'Alerts will appear when enabled detection rules match persisted events.'
                        }
                    />
                )}
            </div>
            <DetailSheet
                open={selected !== null}
                onOpenChange={(open) => {
                    if (!open) setSelectedId(null);
                }}
                title={selected?.title ?? 'Alert details'}
                description={selected ? `${selected.id} · ${selected.ruleName}` : 'Alert investigation details'}
            >
                {selected ? (
                    <div className="space-y-5">
                        <div className="flex flex-wrap gap-2">
                            <SeverityBadge severity={selected.severity} />
                            <StatusBadge value={selected.status} />
                        </div>
                        <p className="text-sm leading-6 text-muted-foreground">{selected.description}</p>
                        <dl className="divide-y divide-border">
                            <DetailRow label="Alert ID">{selected.id}</DetailRow>
                            <DetailRow label="Detection rule">{selected.ruleName}</DetailRow>
                            <DetailRow label="Related source">{selected.source}</DetailRow>
                            <DetailRow label="Occurrences">{formatNumber(selected.occurrenceCount)}</DetailRow>
                            <DetailRow label="First seen">{formatDateTime(selected.firstSeen)}</DetailRow>
                            <DetailRow label="Last seen">{formatDateTime(selected.lastSeen)}</DetailRow>
                            <DetailRow label="Related event">{selected.relatedEventId}</DetailRow>
                        </dl>
                        {canTriage ? (
                            <>
                                <div className="space-y-2">
                                    <label htmlFor="alert-analyst" className="text-xs font-medium">
                                        Assigned analyst
                                    </label>
                                    <FilterSelect
                                        value={selected.assignedAnalystId?.toString() ?? 'unassigned'}
                                        onValueChange={(value) => assignAlert(selected, value)}
                                        options={[
                                            { value: 'unassigned', label: 'Unassigned' },
                                            ...analysts.map((analyst) => ({
                                                value: analyst.id.toString(),
                                                label: analyst.name,
                                            })),
                                        ]}
                                        placeholder="Assign analyst"
                                        ariaLabel="Assign alert to analyst"
                                        className="w-full"
                                        disabled={pendingId !== null || selected.status === 'Resolved'}
                                    />
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    {selected.status === 'New' ? (
                                        <Button
                                            variant="outline"
                                            disabled={pendingId !== null}
                                            onClick={() => submitAction(selected, 'acknowledgements')}
                                        >
                                            <ShieldCheck className="size-4" />
                                            Acknowledge
                                        </Button>
                                    ) : null}
                                    {selected.status !== 'Resolved' ? (
                                        <Button
                                            variant="outline"
                                            disabled={pendingId !== null}
                                            onClick={() => submitAction(selected, 'resolutions')}
                                        >
                                            Resolve alert
                                        </Button>
                                    ) : null}
                                </div>
                            </>
                        ) : null}
                    </div>
                ) : null}
            </DetailSheet>
        </>
    );
}
