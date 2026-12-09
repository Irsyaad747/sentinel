import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { router, useForm, usePage } from '@inertiajs/react';
import { Check, CirclePlus, Copy, KeyRound, RefreshCw, Server, ShieldOff } from 'lucide-react';

import { Button } from '../../ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../ui/dialog';
import { Input } from '../../ui/input';
import { Label } from '../../ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../ui/table';
import { DetailSheet } from '../DetailSheet';
import { DetailRow, EmptyState, FilterSelect, PageHeader, SearchInput, StatusBadge } from '../primitives';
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

type SourceFormData = {
    name: string;
    source_type: SourceType;
    environment: MonitoredSource['environment'];
    ip_address: string;
};

interface SourcesPageProps {
    [key: string]: unknown;
    sources?: MonitoredSource[];
    auth?: {
        permissions?: {
            manageSources?: boolean;
        };
    };
}

interface SourceFlashData {
    source_token?: unknown;
    source_token_source_id?: unknown;
    source_token_title?: unknown;
    source_token_warning?: unknown;
    toast?: unknown;
}

function SourceForm({ onCancel }: { onCancel: () => void }) {
    const form = useForm<SourceFormData>({
        name: '',
        source_type: 'Linux Server',
        environment: 'Production',
        ip_address: '',
    });

    const submit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();

        if (!form.data.name.trim()) {
            form.setError('name', 'Source name is required.');
            return;
        }

        if (!isDocumentationIp(form.data.ip_address)) {
            form.setError('ip_address', 'Use a documentation-only IPv4 address such as 192.0.2.10.');
            return;
        }

        form.transform((data) => ({
            ...data,
            name: data.name.trim(),
            ip_address: data.ip_address.trim(),
        }));

        form.post('/sources', {
            preserveScroll: true,
        });
    };

    return (
        <form onSubmit={submit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2 sm:col-span-2">
                    <Label htmlFor="source-name">Source name</Label>
                    <Input
                        id="source-name"
                        value={form.data.name}
                        onChange={(event) => form.setData('name', event.target.value)}
                        aria-invalid={Boolean(form.errors.name)}
                        required
                        placeholder="e.g. edge-gateway-02"
                    />
                    {form.errors.name ? (
                        <p role="alert" className="text-xs text-severity-critical">
                            {form.errors.name}
                        </p>
                    ) : null}
                </div>
                <div className="space-y-2">
                    <p className="text-sm font-medium">Source type</p>
                    <FilterSelect
                        value={form.data.source_type}
                        onValueChange={(value) => form.setData('source_type', value as SourceType)}
                        options={sourceTypes.map((item) => ({ value: item, label: item }))}
                        placeholder="Source type"
                        ariaLabel="Source type"
                        className="w-full"
                    />
                    {form.errors.source_type ? (
                        <p role="alert" className="text-xs text-severity-critical">
                            {form.errors.source_type}
                        </p>
                    ) : null}
                </div>
                <div className="space-y-2">
                    <p className="text-sm font-medium">Environment</p>
                    <FilterSelect
                        value={form.data.environment}
                        onValueChange={(value) => form.setData('environment', value as MonitoredSource['environment'])}
                        options={environments.map((item) => ({ value: item, label: item }))}
                        placeholder="Environment"
                        ariaLabel="Source environment"
                        className="w-full"
                    />
                    {form.errors.environment ? (
                        <p role="alert" className="text-xs text-severity-critical">
                            {form.errors.environment}
                        </p>
                    ) : null}
                </div>
                <div className="space-y-2 sm:col-span-2">
                    <Label htmlFor="source-ip">Documentation-only IP address</Label>
                    <Input
                        id="source-ip"
                        value={form.data.ip_address}
                        onChange={(event) => {
                            form.setData('ip_address', event.target.value);
                            form.clearErrors('ip_address');
                        }}
                        placeholder="192.0.2.10"
                        aria-invalid={Boolean(form.errors.ip_address)}
                        required
                    />
                    {form.errors.ip_address ? (
                        <p role="alert" className="text-xs text-severity-critical">
                            {form.errors.ip_address}
                        </p>
                    ) : (
                        <p className="text-[10px] text-muted-foreground">
                            Only reserved example addresses are accepted in this demo environment.
                        </p>
                    )}
                </div>
            </div>
            <DialogFooter>
                <Button type="button" variant="outline" onClick={onCancel} disabled={form.processing}>
                    Cancel
                </Button>
                <Button type="submit" disabled={form.processing}>
                    {form.processing ? 'Registering…' : 'Register source'}
                </Button>
            </DialogFooter>
        </form>
    );
}

export function Sources() {
    const page = usePage<SourcesPageProps>();
    const sources = page.props.sources ?? [];
    const canManageSources = page.props.auth?.permissions?.manageSources === true;
    const flash = page.flash as unknown as SourceFlashData;
    const flashToken = typeof flash?.source_token === 'string' ? flash.source_token : '';
    const flashSourceId = typeof flash?.source_token_source_id === 'string' ? flash.source_token_source_id : '';
    const flashTokenTitle =
        typeof flash?.source_token_title === 'string' ? flash.source_token_title : 'One-time source token';
    const flashTokenWarning =
        typeof flash?.source_token_warning === 'string'
            ? flash.source_token_warning
            : 'This secret is displayed only once. Copy it now and store it securely.';
    const flashToast = typeof flash?.toast === 'string' ? flash.toast : '';

    const [query, setQuery] = useState('');
    const [status, setStatus] = useState('all');
    const [type, setType] = useState('all');
    const [dialogOpen, setDialogOpen] = useState(false);
    const [createdToken, setCreatedToken] = useState('');
    const [tokenSourceId, setTokenSourceId] = useState('');
    const [copied, setCopied] = useState(false);
    const [copyError, setCopyError] = useState('');
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [revokeDialogOpen, setRevokeDialogOpen] = useState(false);
    const [actionProcessing, setActionProcessing] = useState(false);
    const [actionError, setActionError] = useState('');
    const selected = sources.find((source) => source.id === selectedId) ?? null;

    useEffect(() => {
        if (!flashToken) return;

        setCreatedToken(flashToken);
        setTokenSourceId(flashSourceId);
        setCopied(false);
        setCopyError('');
        setDialogOpen(true);
    }, [flashToken, flashSourceId]);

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
        setCreatedToken('');
        setTokenSourceId('');
        setCopied(false);
        setCopyError('');
    };

    const copyToken = async () => {
        try {
            await navigator.clipboard.writeText(createdToken);
            setCopied(true);
            setCopyError('');
        } catch {
            setCopied(false);
            setCopyError('Clipboard access was blocked. Select and copy the token manually.');
        }
    };

    const rotateToken = () => {
        if (!selected || typeof selected.databaseId !== 'number' || !canManageSources || actionProcessing) return;

        setActionError('');
        router.post(
            `/sources/${selected.databaseId}/tokens`,
            {},
            {
                preserveScroll: true,
                onStart: () => setActionProcessing(true),
                onFinish: () => setActionProcessing(false),
                onError: () => setActionError('Token rotation failed. Check your access and try again.'),
            },
        );
    };

    const revokeToken = () => {
        if (!selected || typeof selected.databaseId !== 'number' || !canManageSources || actionProcessing) return;

        setRevokeDialogOpen(false);
        setActionError('');
        router.delete(`/sources/${selected.databaseId}/tokens`, {
            preserveScroll: true,
            onStart: () => setActionProcessing(true),
            onFinish: () => setActionProcessing(false),
            onError: () => setActionError('Token revocation failed. Check your access and try again.'),
        });
    };

    return (
        <>
            <PageHeader
                title="Monitored sources"
                description="Review the status and event flow of authorized infrastructure and applications."
                actions={
                    canManageSources ? (
                        <Button
                            onClick={() => {
                                setCreatedToken('');
                                setTokenSourceId('');
                                setDialogOpen(true);
                            }}
                        >
                            <CirclePlus className="size-4" />
                            Register source
                        </Button>
                    ) : null
                }
            />
            {flashToast && !flashToken ? (
                <div
                    role="status"
                    className="mb-4 rounded-sm border border-border bg-card px-3 py-2 text-xs text-muted-foreground"
                >
                    {flashToast}
                </div>
            ) : null}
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
                        title="No sources registered"
                        description={
                            canManageSources
                                ? 'Register an authorized source to begin monitoring its event flow.'
                                : 'No monitored sources are available yet.'
                        }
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
                                <DialogTitle>{flashTokenTitle}</DialogTitle>
                                <DialogDescription>{flashTokenWarning}</DialogDescription>
                            </DialogHeader>
                            <div className="space-y-3 rounded-sm border border-border bg-muted/30 p-4">
                                <p className="text-xs font-medium">
                                    {sources.find((source) => source.id === tokenSourceId)?.name ??
                                        tokenSourceId ??
                                        'New source'}
                                </p>
                                <code className="block break-all rounded-sm bg-background p-3 font-mono text-xs">
                                    {createdToken}
                                </code>
                                <div className="flex flex-wrap items-center gap-2">
                                    <Button type="button" size="sm" onClick={() => void copyToken()}>
                                        {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
                                        {copied ? 'Copied' : 'Copy token'}
                                    </Button>
                                    {copyError ? (
                                        <p role="alert" className="text-xs text-severity-critical">
                                            {copyError}
                                        </p>
                                    ) : null}
                                </div>
                                <p className="text-[10px] text-muted-foreground">
                                    The database stores only the token identifier and SHA-256 digest. The plaintext
                                    cannot be retrieved later.
                                </p>
                            </div>
                            <DialogFooter>
                                <Button onClick={closeForm}>Done</Button>
                            </DialogFooter>
                        </>
                    ) : (
                        <>
                            <DialogHeader>
                                <DialogTitle>Register a source</DialogTitle>
                                <DialogDescription>
                                    Register infrastructure or an application that you are authorized to monitor.
                                </DialogDescription>
                            </DialogHeader>
                            <SourceForm onCancel={closeForm} />
                        </>
                    )}
                </DialogContent>
            </Dialog>
            <DetailSheet
                open={selected !== null}
                onOpenChange={(open) => {
                    if (!open) setSelectedId(null);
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
                        <div className="rounded-sm border border-border bg-muted/30 p-3">
                            <div className="flex items-center gap-2 text-xs font-medium">
                                <KeyRound className="size-3.5 text-muted-foreground" />
                                Credential controls
                            </div>
                            <p className="mt-1 text-[10px] leading-relaxed text-muted-foreground">
                                Rotate a credential to replace the current token. Revocation immediately disables all
                                active tokens for this source.
                            </p>
                            {canManageSources ? (
                                <div className="mt-3 flex flex-wrap gap-2">
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        onClick={rotateToken}
                                        disabled={actionProcessing || typeof selected.databaseId !== 'number'}
                                    >
                                        <RefreshCw className="size-3.5" />
                                        {actionProcessing
                                            ? 'Processing…'
                                            : selected.tokenStatus === 'Active'
                                              ? 'Rotate token'
                                              : 'Issue token'}
                                    </Button>
                                    {selected.tokenStatus === 'Active' ? (
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="destructive"
                                            onClick={() => setRevokeDialogOpen(true)}
                                            disabled={actionProcessing || typeof selected.databaseId !== 'number'}
                                        >
                                            <ShieldOff className="size-3.5" />
                                            Revoke token
                                        </Button>
                                    ) : null}
                                </div>
                            ) : null}
                            {actionError ? (
                                <p role="alert" className="mt-2 text-xs text-severity-critical">
                                    {actionError}
                                </p>
                            ) : null}
                        </div>
                    </div>
                ) : null}
            </DetailSheet>
            <Dialog open={revokeDialogOpen} onOpenChange={setRevokeDialogOpen}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Revoke source token?</DialogTitle>
                        <DialogDescription>
                            This will immediately revoke all active tokens for {selected?.name ?? 'this source'}. The
                            source will remain registered, but agents using revoked credentials will no longer be able
                            to authenticate.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setRevokeDialogOpen(false)}
                            disabled={actionProcessing}
                        >
                            Cancel
                        </Button>
                        <Button type="button" variant="destructive" onClick={revokeToken} disabled={actionProcessing}>
                            {actionProcessing ? 'Revoking…' : 'Revoke token'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}
