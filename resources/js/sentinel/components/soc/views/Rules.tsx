import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { BookOpenCheck, CirclePlus } from 'lucide-react';

import { Button } from '../../ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../ui/dialog';
import { Input } from '../../ui/input';
import { Label } from '../../ui/label';
import { Switch } from '../../ui/switch';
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

import { formatDateTime, formatNumber } from '../../../features/sentinel/format';
import { useSentinelState, type NewRule } from '../../../features/sentinel/StateProvider';
import type { DetectionRule, EventCategory, Severity } from '../../../features/sentinel/types';

const categories: EventCategory[] = ['Authentication', 'Network', 'Application', 'System', 'Access Control'];
const severities: Severity[] = ['Critical', 'High', 'Medium', 'Low', 'Informational'];

function RuleForm({
    rule,
    onSave,
    onCancel,
}: {
    rule: DetectionRule | null;
    onSave: (value: NewRule) => void;
    onCancel: () => void;
}) {
    const [name, setName] = useState(rule?.name ?? '');
    const [description, setDescription] = useState(rule?.description ?? '');
    const [logic, setLogic] = useState(rule?.logic ?? '');
    const [category, setCategory] = useState<EventCategory>(rule?.category ?? 'Authentication');
    const [severity, setSeverity] = useState<Severity>(rule?.severity ?? 'Medium');
    const [enabled, setEnabled] = useState(rule?.enabled ?? true);

    useEffect(() => {
        setName(rule?.name ?? '');
        setDescription(rule?.description ?? '');
        setLogic(rule?.logic ?? '');
        setCategory(rule?.category ?? 'Authentication');
        setSeverity(rule?.severity ?? 'Medium');
        setEnabled(rule?.enabled ?? true);
    }, [rule]);

    const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!name.trim() || !description.trim() || !logic.trim()) return;
        onSave({
            name: name.trim(),
            description: description.trim(),
            logic: logic.trim(),
            category,
            severity,
            enabled,
        });
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2 sm:col-span-2">
                    <Label htmlFor="rule-name">Rule name</Label>
                    <Input
                        id="rule-name"
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        required
                        placeholder="e.g. Unusual token access"
                    />
                </div>
                <div className="space-y-2">
                    <p className="text-sm font-medium">Category</p>
                    <FilterSelect
                        value={category}
                        onValueChange={(value) => setCategory(value as EventCategory)}
                        options={categories.map((item) => ({ value: item, label: item }))}
                        placeholder="Category"
                        ariaLabel="Rule category"
                        className="w-full"
                    />
                </div>
                <div className="space-y-2">
                    <p className="text-sm font-medium">Severity</p>
                    <FilterSelect
                        value={severity}
                        onValueChange={(value) => setSeverity(value as Severity)}
                        options={severities.map((item) => ({ value: item, label: item }))}
                        placeholder="Severity"
                        ariaLabel="Rule severity"
                        className="w-full"
                    />
                </div>
                <div className="space-y-2 sm:col-span-2">
                    <Label htmlFor="rule-description">Description</Label>
                    <Textarea
                        id="rule-description"
                        value={description}
                        onChange={(event) => setDescription(event.target.value)}
                        required
                        rows={2}
                        placeholder="What activity should this rule identify?"
                    />
                </div>
                <div className="space-y-2 sm:col-span-2">
                    <Label htmlFor="rule-logic">Detection logic summary</Label>
                    <Textarea
                        id="rule-logic"
                        value={logic}
                        onChange={(event) => setLogic(event.target.value)}
                        required
                        rows={3}
                        placeholder="Describe the conditions that trigger this rule."
                    />
                </div>
                <div className="flex items-center justify-between rounded-sm border border-border px-3 py-2 sm:col-span-2">
                    <div>
                        <Label htmlFor="rule-enabled">Rule status</Label>
                        <p className="mt-0.5 text-[10px] text-muted-foreground">
                            {enabled ? 'Enabled for this prototype' : 'Paused in this prototype'}
                        </p>
                    </div>
                    <Switch
                        id="rule-enabled"
                        checked={enabled}
                        onCheckedChange={setEnabled}
                        aria-label="Enable detection rule"
                    />
                </div>
            </div>
            <DialogFooter>
                <Button type="button" variant="outline" onClick={onCancel}>
                    Cancel
                </Button>
                <Button type="submit">{rule ? 'Save changes' : 'Create rule'}</Button>
            </DialogFooter>
        </form>
    );
}

export function Rules() {
    const { rules, addRule, updateRule } = useSentinelState();
    const [query, setQuery] = useState('');
    const [severity, setSeverity] = useState('all');
    const [category, setCategory] = useState('all');
    const [dialogOpen, setDialogOpen] = useState(false);
    const [editing, setEditing] = useState<DetectionRule | null>(null);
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

    const openNewRule = () => {
        setEditing(null);
        setDialogOpen(true);
    };
    const openEditRule = (rule: DetectionRule) => {
        setEditing(rule);
        setDialogOpen(true);
    };
    const saveRule = (value: NewRule) => {
        if (editing) updateRule(editing.id, value);
        else addRule(value);
        setDialogOpen(false);
        setEditing(null);
    };

    return (
        <>
            <PageHeader
                title="Detection rules"
                description="Review the logic that correlates simulated activity into security alerts."
                actions={
                    <Button onClick={openNewRule}>
                        <CirclePlus className="size-4" />
                        Create rule
                    </Button>
                }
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
                    <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Triggers, 24 hours</p>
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
                                    <TableHead>Triggers</TableHead>
                                    <TableHead>Last triggered</TableHead>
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
                                                onCheckedChange={(checked) => updateRule(rule.id, { enabled: checked })}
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
                        title="No detection rules found"
                        description="Try another search or category, or create a new rule."
                    />
                )}
            </div>
            <Dialog
                open={dialogOpen}
                onOpenChange={(open) => {
                    setDialogOpen(open);
                    if (!open) setEditing(null);
                }}
            >
                <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl">
                    <DialogHeader>
                        <DialogTitle>{editing ? 'Edit detection rule' : 'Create detection rule'}</DialogTitle>
                        <DialogDescription>Configure a demonstration rule for the local prototype.</DialogDescription>
                    </DialogHeader>
                    <RuleForm
                        key={editing?.id ?? 'new-rule'}
                        rule={editing}
                        onSave={saveRule}
                        onCancel={() => setDialogOpen(false)}
                    />
                </DialogContent>
            </Dialog>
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
                            <DetailRow label="Trigger count">{formatNumber(selected.triggerCount)}</DetailRow>
                            <DetailRow label="Last triggered">{formatDateTime(selected.lastTriggered)}</DetailRow>
                            <DetailRow label="Description">{selected.description}</DetailRow>
                            <DetailRow label="Detection logic">{selected.logic}</DetailRow>
                        </dl>
                        <div className="flex flex-wrap gap-2">
                            <Button variant="outline" onClick={() => openEditRule(selected)}>
                                Edit rule
                            </Button>
                            <Button
                                variant="outline"
                                onClick={() => updateRule(selected.id, { enabled: !selected.enabled })}
                            >
                                {selected.enabled ? 'Disable rule' : 'Enable rule'}
                            </Button>
                        </div>
                    </div>
                ) : null}
            </DetailSheet>
        </>
    );
}
