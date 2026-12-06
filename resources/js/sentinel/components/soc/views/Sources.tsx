import { useMemo, useState, type FormEvent } from 'react';
import { CirclePlus, KeyRound, Server, ShieldCheck } from 'lucide-react';

import { Button } from '../../ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../ui/dialog';
import { Input } from '../../ui/input';
import { Label } from '../../ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../ui/table';
import { DetailSheet } from '../DetailSheet';
import { DetailRow, EmptyState, FilterSelect, PageHeader, SearchInput, StatusBadge } from '../primitives';
import { createDemoToken, useSentinelState, type NewSource } from '../../../features/sentinel/StateProvider';
import { isDocumentationIp } from '../../../features/sentinel/ip';
import { formatDateTime, formatNumber } from '../../../features/sentinel/format';
import type { MonitoredSource, SourceType } from '../../../features/sentinel/types';

const sourceTypes: SourceType[] = [
    'Linux Server',
    'Windows Server',
    'Web Application',
    'API Service',
    'Other Authorized System',
];
const environments: MonitoredSource['environment'][] = ['Production', 'Staging', 'Development'];

function SourceForm({
    source,
    onSave,
    onCancel,
}: {
    source: MonitoredSource | null;
    onSave: (value: NewSource) => void;
    onCancel: () => void;
}) {
    const [name, setName] = useState(source?.name ?? '');
    const [type, setType] = useState<SourceType>(source?.type ?? 'Linux Server');
    const [environment, setEnvironment] = useState<MonitoredSource['environment']>(source?.environment ?? 'Production');
    const [ipAddress, setIpAddress] = useState(source?.ipAddress ?? '');
    const [ipError, setIpError] = useState('');

    const submit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!name.trim()) return;
        if (!isDocumentationIp(ipAddress)) {
            setIpError('Use a documentation-only IPv4 address such as 192.0.2.10.');
            return;
        }
        onSave({ name: name.trim(), type, environment, ipAddress: ipAddress.trim() });
    };

    return (
        <form onSubmit={submit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2 sm:col-span-2">
                    <Label htmlFor="source-name">Source name</Label>
                    <Input
                        id="source-name"
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        required
                        placeholder="e.g. edge-gateway-02"
                    />
                </div>
                <div className="space-y-2">
                    <p className="text-sm font-medium">Source type</p>
                    <FilterSelect
                        value={type}
                        onValueChange={(value) => setType(value as SourceType)}
                        options={sourceTypes.map((item) => ({ value: item, label: item }))}
                        placeholder="Source type"
                        ariaLabel="Source type"
                        className="w-full"
                    />
                </div>
                <div className="space-y-2">
                    <p className="text-sm font-medium">Environment</p>
                    <FilterSelect
                        value={environment}
                        onValueChange={(value) => setEnvironment(value as MonitoredSource['environment'])}
                        options={environments.map((item) => ({ value: item, label: item }))}
                        placeholder="Environment"
                        ariaLabel="Source environment"
                        className="w-full"
                    />
                </div>
                <div className="space-y-2 sm:col-span-2">
                    <Label htmlFor="source-ip">Documentation-only IP address</Label>
                    <Input
                        id="source-ip"
                        value={ipAddress}
                        onChange={(event) => {
                            setIpAddress(event.target.value);
                            setIpError('');
                        }}
                        placeholder="192.0.2.10"
                        aria-invalid={Boolean(ipError)}
                    />
                    {ipError ? (
                        <p role="alert" className="text-xs text-severity-critical">
                            {ipError}
                        </p>
                    ) : (
                        <p className="text-[10px] text-muted-foreground">
                            Only reserved example addresses are accepted in this demo.
                        </p>
                    )}
                </div>
            </div>
            <DialogFooter>
                <Button type="button" variant="outline" onClick={onCancel}>
                    Cancel
                </Button>
                <Button type="submit">{source ? 'Save changes' : 'Register source'}</Button>
            </DialogFooter>
        </form>
    );
}

export function Sources() {
    const { sources, addSource, updateSource } = useSentinelState();
    const [query, setQuery] = useState('');
    const [status, setStatus] = useState('all');
    const [type, setType] = useState('all');
    const [dialogOpen, setDialogOpen] = useState(false);
    const [editing, setEditing] = useState<MonitoredSource | null>(null);
    const [createdToken, setCreatedToken] = useState('');
    const [tokenSourceId, setTokenSourceId] = useState('');
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const selected = sources.find((source) => source.id === selectedId) ?? null;

    const visibleSources = useMemo(() => {
        const term = query.trim().toLowerCase();
        return sources.filter(
            (source) =>
                (!term ||
                    `${source.id} ${source.name} ${source.ipAddress} ${source.environment}`
                        .toLowerCase()
                        .includes(term)) &&
                (status === 'all' || source.status === status) &&
                (type === 'all' || source.type === type),
        );
    }, [sources, query, status, type]);

    const closeForm = () => {
        setDialogOpen(false);
        setEditing(null);
        setCreatedToken('');
    };
    const handleSave = (value: NewSource) => {
        if (editing) {
            updateSource(editing.id, value);
            closeForm();
            return;
        }
        const created = addSource(value);
        setTokenSourceId(created.source.id);
        setCreatedToken(created.token);
    };
    const rotateToken = (source: MonitoredSource) => {
        const token = createDemoToken();
        updateSource(source.id, { tokenStatus: 'Active', maskedToken: `demo_••••••••${token.slice(-4)}` });
        setTokenSourceId(source.id);
        setCreatedToken(token);
    };

    return (
        <>
            <PageHeader
                title="Monitored sources"
                description="Review the status and event flow of authorized infrastructure and applications."
                actions={
                    <Button
                        onClick={() => {
                            setEditing(null);
                            setCreatedToken('');
                            setDialogOpen(true);
                        }}
                    >
                        <CirclePlus className="size-4" />
                        Register source
                    </Button>
                }
            />
            <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
                <div className="rounded-sm border border-border bg-card p-3">
                    <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Registered</p>
                    <p className="mt-1 text-xl font-semibold tabular-nums">{sources.length}</p>
                </div>
                <div className="rounded-sm border border-border bg-card p-3">
                    <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Healthy</p>
                    <p className="mt-1 text-xl font-semibold tabular-nums">
                        {sources.filter((source) => source.status === 'Healthy').length}
                    </p>
                </div>
                <div className="rounded-sm border border-border bg-card p-3">
                    <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Warning</p>
                    <p className="mt-1 text-xl font-semibold tabular-nums">
                        {sources.filter((source) => source.status === 'Warning').length}
                    </p>
                </div>
                <div className="rounded-sm border border-border bg-card p-3">
                    <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Offline</p>
                    <p className="mt-1 text-xl font-semibold tabular-nums">
                        {sources.filter((source) => source.status === 'Offline').length}
                    </p>
                </div>
            </div>
            <div className="mb-4 flex flex-wrap items-center gap-2 rounded-sm border border-border bg-card p-3">
                <SearchInput
                    value={query}
                    onChange={setQuery}
                    placeholder="Search sources, IDs, or IP addresses"
                    className="w-full sm:max-w-[340px]"
                />
                <FilterSelect
                    value={status}
                    onValueChange={setStatus}
                    options={[
                        { value: 'all', label: 'All health states' },
                        ...['Healthy', 'Warning', 'Offline'].map((value) => ({ value, label: value })),
                    ]}
                    placeholder="Health"
                    className="w-full sm:w-[170px]"
                />
                <FilterSelect
                    value={type}
                    onValueChange={setType}
                    options={[
                        { value: 'all', label: 'All source types' },
                        ...sourceTypes.map((value) => ({ value, label: value })),
                    ]}
                    placeholder="Source type"
                    className="w-full sm:w-[200px]"
                />
            </div>
            <div className="overflow-hidden rounded-sm border border-border bg-card">
                <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
                    <div>
                        <p className="text-sm font-semibold">Source inventory</p>
                        <p className="mt-0.5 text-[10px] text-muted-foreground">
                            {visibleSources.length} matching sources
                        </p>
                    </div>
                    <Server className="size-4 text-muted-foreground" />
                </div>
                {visibleSources.length ? (
                    <div className="overflow-x-auto">
                        <Table className="min-w-[1080px]">
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Source</TableHead>
                                    <TableHead>Type</TableHead>
                                    <TableHead>Environment</TableHead>
                                    <TableHead>IP address</TableHead>
                                    <TableHead>Connection</TableHead>
                                    <TableHead>Last event</TableHead>
                                    <TableHead>Total events</TableHead>
                                    <TableHead>Credential</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {visibleSources.map((source) => (
                                    <TableRow
                                        key={source.id}
                                        className="cursor-pointer"
                                        onClick={() => setSelectedId(source.id)}
                                    >
                                        <TableCell className="max-w-[200px]">
                                            <button
                                                type="button"
                                                className="block max-w-full text-left"
                                                onClick={(event) => {
                                                    event.stopPropagation();
                                                    setSelectedId(source.id);
                                                }}
                                            >
                                                <span className="block truncate text-xs font-medium">
                                                    {source.name}
                                                </span>
                                                <span className="text-[10px] text-muted-foreground">{source.id}</span>
                                            </button>
                                        </TableCell>
                                        <TableCell className="text-xs text-muted-foreground">{source.type}</TableCell>
                                        <TableCell className="text-xs text-muted-foreground">
                                            {source.environment}
                                        </TableCell>
                                        <TableCell className="font-mono text-[10px] text-muted-foreground">
                                            {source.ipAddress}
                                        </TableCell>
                                        <TableCell>
                                            <StatusBadge value={source.status} />
                                        </TableCell>
                                        <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                                            {formatDateTime(source.lastEvent)}
                                        </TableCell>
                                        <TableCell className="tabular-nums text-xs">
                                            {formatNumber(source.totalEvents)}
                                        </TableCell>
                                        <TableCell>
                                            <StatusBadge value={source.tokenStatus} />
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                ) : (
                    <EmptyState
                        title="No sources match this view"
                        description="Try a different search or health filter, or register a demonstration source."
                    />
                )}
            </div>
            <Dialog
                open={dialogOpen}
                onOpenChange={(open) => {
                    if (!open) closeForm();
                    else setDialogOpen(true);
                }}
            >
                <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-xl">
                    {createdToken ? (
                        <>
                            <DialogHeader>
                                <DialogTitle>Demo token created</DialogTitle>
                                <DialogDescription>
                                    This fictional credential is shown once in this creation flow.
                                </DialogDescription>
                            </DialogHeader>
                            <div className="space-y-3 rounded-sm border border-border bg-muted/30 p-4">
                                <p className="text-xs font-medium">
                                    {sources.find((source) => source.id === tokenSourceId)?.name ?? 'Source'} ·
                                    demonstration token
                                </p>
                                <code className="block break-all rounded-sm bg-background p-3 font-mono text-xs">
                                    {createdToken}
                                </code>
                                <p className="text-[10px] text-muted-foreground">
                                    Save it now if needed. The source list stores only a masked value.
                                </p>
                            </div>
                            <DialogFooter>
                                <Button onClick={closeForm}>Done</Button>
                            </DialogFooter>
                        </>
                    ) : (
                        <>
                            <DialogHeader>
                                <DialogTitle>{editing ? 'Edit source' : 'Register a source'}</DialogTitle>
                                <DialogDescription>
                                    All records and credentials created here are fictional demo data.
                                </DialogDescription>
                            </DialogHeader>
                            <SourceForm
                                key={editing?.id ?? 'new-source'}
                                source={editing}
                                onSave={handleSave}
                                onCancel={closeForm}
                            />
                        </>
                    )}
                </DialogContent>
            </Dialog>
            <DetailSheet
                open={selected !== null}
                onOpenChange={(open) => {
                    if (!open) {
                        setSelectedId(null);
                        setCreatedToken('');
                    }
                }}
                title={selected?.name ?? 'Source details'}
                description={selected ? `${selected.id} · ${selected.type}` : 'Source configuration'}
            >
                {selected ? (
                    <div className="space-y-5">
                        <div className="flex flex-wrap items-center gap-2">
                            <StatusBadge value={selected.status} />
                            <StatusBadge value={selected.environment} />
                        </div>
                        <dl className="divide-y divide-border">
                            <DetailRow label="Source ID">{selected.id}</DetailRow>
                            <DetailRow label="Type">{selected.type}</DetailRow>
                            <DetailRow label="Environment">{selected.environment}</DetailRow>
                            <DetailRow label="IP address">
                                <span className="font-mono text-xs">{selected.ipAddress}</span>
                            </DetailRow>
                            <DetailRow label="Last event">{formatDateTime(selected.lastEvent)}</DetailRow>
                            <DetailRow label="Total events">{formatNumber(selected.totalEvents)}</DetailRow>
                            <DetailRow label="Credential status">{selected.tokenStatus}</DetailRow>
                            <DetailRow label="Masked token">
                                <span className="font-mono text-xs">{selected.maskedToken}</span>
                            </DetailRow>
                        </dl>
                        {createdToken && tokenSourceId === selected.id ? (
                            <div className="space-y-2 rounded-sm border border-border bg-muted/30 p-3">
                                <p className="text-xs font-medium">One-time demo token</p>
                                <code className="block break-all font-mono text-xs">{createdToken}</code>
                                <p className="text-[10px] text-muted-foreground">
                                    This token will disappear when the panel closes.
                                </p>
                            </div>
                        ) : null}
                        <div className="flex flex-wrap gap-2">
                            <Button
                                variant="outline"
                                onClick={() => {
                                    setEditing(selected);
                                    setSelectedId(null);
                                    setDialogOpen(true);
                                }}
                            >
                                <ShieldCheck className="size-4" />
                                Edit source
                            </Button>
                            <Button variant="outline" onClick={() => rotateToken(selected)}>
                                <KeyRound className="size-4" />
                                Generate demo token
                            </Button>
                            {selected.tokenStatus === 'Active' ? (
                                <Button
                                    variant="destructive"
                                    onClick={() => {
                                        updateSource(selected.id, {
                                            tokenStatus: 'Revoked',
                                            maskedToken: 'demo_••••••••revoked',
                                        });
                                        setCreatedToken('');
                                    }}
                                >
                                    Revoke token
                                </Button>
                            ) : null}
                        </div>
                    </div>
                ) : null}
            </DetailSheet>
        </>
    );
}
