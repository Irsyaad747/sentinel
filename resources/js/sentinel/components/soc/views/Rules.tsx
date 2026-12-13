import { useMemo, useState } from 'react';
import { router, usePage } from '@inertiajs/react';
import { BookOpenCheck } from 'lucide-react';

import { Button } from '../../ui/button';
import { Switch } from '../../ui/switch';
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
import type { DetectionRule, EventCategory, Severity } from '../../../features/sentinel/types';

interface RulesPageProps {
    [key: string]: unknown;
    rules?: RuleRow[];
    auth?: {
        permissions?: {
            manageRules?: boolean;
        };
    };
}

interface RuleRow extends DetectionRule {
    databaseId: number;
}

const categories: EventCategory[] = ['Authentication', 'Network', 'Application', 'System', 'Access Control'];
const severities: Severity[] = ['Critical', 'High', 'Medium', 'Low', 'Informational'];

export function Rules() {
    const page = usePage<RulesPageProps>();
    const rules = page.props.rules ?? [];
    const canManageRules = page.props.auth?.permissions?.manageRules === true;
    const [query, setQuery] = useState('');
    const [severity, setSeverity] = useState('all');
    const [category, setCategory] = useState('all');
    const [pendingId, setPendingId] = useState<string | null>(null);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const selected = rules.find((rule) => rule.id === selectedId) ?? null;

    const visibleRules = useMemo(() => {
        const term = query.trim().toLowerCase();
        return rules.filter(
            (rule) =>
                (!term || `${rule.name} ${rule.description} ${rule.logic}`.toLowerCase().includes(term)) &&
                (severity === 'all' || rule.severity === severity) &&
                (category === 'all' || rule.category === category),
        );
    }, [rules, query, severity, category]);

    const setRuleEnabled = (rule: RuleRow, enabled: boolean) => {
        if (!canManageRules || pendingId) return;
        setPendingId(rule.id);
        router.post(
            `/rules/${rule.databaseId}/activation`,
            { is_enabled: enabled },
            {
                preserveScroll: true,
                onFinish: () => setPendingId(null),
            },
        );
    };

    return (
        <>
            <PageHeader
                title="Detection rules"
                description="Review the deterministic rules evaluating events from registered security sources."
            />
            <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div className="rounded-sm border border-border bg-card p-3">
                    <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Total rules</p>
                    <p className="mt-1 text-xl font-semibold tabular-nums">{rules.length}</p>
                </div>
                <div className="rounded-sm border border-border bg-card p-3">
                    <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Enabled</p>
                    <p className="mt-1 text-xl font-semibold tabular-nums">
                        {rules.filter((rule) => rule.enabled).length}
                    </p>
                </div>
                <div className="col-span-2 rounded-sm border border-border bg-card p-3 sm:col-span-1">
                    <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Total matches</p>
                    <p className="mt-1 text-xl font-semibold tabular-nums">
                        {formatNumber(rules.reduce((sum, rule) => sum + rule.triggerCount, 0))}
                    </p>
                </div>
            </div>
            <div className="mb-4 flex flex-wrap items-center gap-2 rounded-sm border border-border bg-card p-3">
                <SearchInput
                    value={query}
                    onChange={setQuery}
                    placeholder="Search rules or logic"
                    className="w-full sm:max-w-[300px]"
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
                <FilterSelect
                    value={category}
                    onValueChange={setCategory}
                    options={[
                        { value: 'all', label: 'All categories' },
                        ...categories.map((item) => ({ value: item, label: item })),
                    ]}
                    placeholder="Category"
                    className="w-full sm:w-[170px]"
                />
            </div>
            <div className="overflow-hidden rounded-sm border border-border bg-card">
                <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
                    <div>
                        <p className="text-sm font-semibold">Rule library</p>
                        <p className="mt-0.5 text-[10px] text-muted-foreground">{visibleRules.length} matching rules</p>
                    </div>
                    <BookOpenCheck className="size-4 text-muted-foreground" />
                </div>
                {visibleRules.length ? (
                    <div className="overflow-x-auto">
                        <Table className="min-w-[900px]">
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Rule</TableHead>
                                    <TableHead>Severity</TableHead>
                                    <TableHead>Category</TableHead>
                                    <TableHead>Detection logic</TableHead>
                                    <TableHead>Matches</TableHead>
                                    <TableHead>Last matched</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead className="w-[70px]">Enabled</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {visibleRules.map((rule) => (
                                    <TableRow key={rule.id}>
                                        <TableCell className="max-w-[230px]">
                                            <button
                                                type="button"
                                                onClick={() => setSelectedId(rule.id)}
                                                className="block max-w-full text-left"
                                            >
                                                <span className="block truncate text-xs font-medium text-foreground">
                                                    {rule.name}
                                                </span>
                                                <span className="text-[10px] text-muted-foreground">{rule.id}</span>
                                            </button>
                                        </TableCell>
                                        <TableCell>
                                            <SeverityBadge severity={rule.severity} />
                                        </TableCell>
                                        <TableCell className="text-xs text-muted-foreground">{rule.category}</TableCell>
                                        <TableCell className="max-w-[280px] truncate text-xs text-muted-foreground">
                                            {rule.logic}
                                        </TableCell>
                                        <TableCell className="tabular-nums text-xs">
                                            {formatNumber(rule.triggerCount)}
                                        </TableCell>
                                        <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                                            {formatDateTime(rule.lastTriggered)}
                                        </TableCell>
                                        <TableCell>
                                            <StatusBadge value={rule.enabled ? 'Enabled' : 'Disabled'} />
                                        </TableCell>
                                        <TableCell>
                                            <Switch
                                                checked={rule.enabled}
                                                disabled={!canManageRules || pendingId !== null}
                                                onCheckedChange={(checked) => setRuleEnabled(rule, checked)}
                                                aria-label={`${rule.enabled ? 'Disable' : 'Enable'} ${rule.name}`}
                                            />
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                ) : (
                    <EmptyState
                        title={rules.length ? 'No detection rules found' : 'No detection rules configured'}
                        description={
                            rules.length
                                ? 'Try another search or category.'
                                : 'Apply the detection-rule database migration to seed the built-in rules.'
                        }
                    />
                )}
            </div>
            <DetailSheet
                open={selected !== null}
                onOpenChange={(open) => {
                    if (!open) setSelectedId(null);
                }}
                title={selected?.name ?? 'Rule details'}
                description={selected ? `${selected.id} · ${selected.category}` : 'Detection rule details'}
            >
                {selected ? (
                    <div className="space-y-5">
                        <div className="flex flex-wrap items-center gap-2">
                            <SeverityBadge severity={selected.severity} />
                            <StatusBadge value={selected.enabled ? 'Enabled' : 'Disabled'} />
                        </div>
                        <p className="text-sm leading-6 text-muted-foreground">{selected.description}</p>
                        <dl className="divide-y divide-border">
                            <DetailRow label="Rule ID">{selected.id}</DetailRow>
                            <DetailRow label="Category">{selected.category}</DetailRow>
                            <DetailRow label="Match count">{formatNumber(selected.triggerCount)}</DetailRow>
                            <DetailRow label="Last matched">{formatDateTime(selected.lastTriggered)}</DetailRow>
                            <DetailRow label="Detection logic">{selected.logic}</DetailRow>
                        </dl>
                        {canManageRules ? (
                            <Button
                                variant="outline"
                                disabled={pendingId !== null}
                                onClick={() => setRuleEnabled(selected, !selected.enabled)}
                            >
                                {selected.enabled ? 'Disable rule' : 'Enable rule'}
                            </Button>
                        ) : null}
                    </div>
                ) : null}
            </DetailSheet>
        </>
    );
}
