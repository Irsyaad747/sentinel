import type { ReactNode } from 'react';
import { Search } from 'lucide-react';

import { Badge } from '../ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Input } from '../ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { cn } from '../../lib/utils';
import type { Severity } from '../../features/sentinel/types';

export function PageHeader({
    title,
    description,
    actions,
}: {
    title: string;
    description: string;
    actions?: ReactNode;
}) {
    return (
        <div className="mb-6 flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
                <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Security operations
                </p>
                <h1 className="text-2xl font-semibold text-foreground">{title}</h1>
                <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p>
            </div>
            {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
        </div>
    );
}

export function Panel({
    title,
    description,
    action,
    children,
    className,
}: {
    title: string;
    description?: string;
    action?: ReactNode;
    children: ReactNode;
    className?: string;
}) {
    return (
        <Card className={cn('min-w-0 overflow-hidden border-border shadow-none', className)}>
            <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0 px-4 pb-3 pt-4 sm:px-5">
                <div className="min-w-0">
                    <CardTitle className="text-sm font-semibold">{title}</CardTitle>
                    {description ? <CardDescription className="mt-1 text-xs">{description}</CardDescription> : null}
                </div>
                {action ? <div className="shrink-0">{action}</div> : null}
            </CardHeader>
            <CardContent className="px-4 pb-4 sm:px-5 sm:pb-5">{children}</CardContent>
        </Card>
    );
}

const severityStyles: Record<Severity, string> = {
    Critical: 'bg-severity-critical/10 text-severity-critical',
    High: 'bg-severity-high/10 text-severity-high',
    Medium: 'bg-severity-medium/15 text-severity-medium',
    Low: 'bg-severity-low/10 text-severity-low',
    Informational: 'bg-severity-info/10 text-severity-info',
};

export function SeverityBadge({ severity }: { severity: Severity }) {
    return (
        <Badge
            variant="outline"
            className={cn(
                'whitespace-nowrap border-transparent px-2 py-0.5 text-[11px] font-medium',
                severityStyles[severity],
            )}
        >
            {severity}
        </Badge>
    );
}

export function StatusBadge({ value }: { value: string }) {
    const normalized = value.toLowerCase();
    const style =
        normalized === 'healthy' ||
        normalized === 'resolved' ||
        normalized === 'contained' ||
        normalized === 'active' ||
        normalized === 'enabled' ||
        normalized === 'allowed'
            ? 'bg-status-positive/10 text-status-positive'
            : normalized === 'warning' || normalized === 'new' || normalized === 'open'
              ? 'bg-status-warning/10 text-status-warning'
              : normalized === 'offline' ||
                  normalized === 'revoked' ||
                  normalized === 'disabled' ||
                  normalized === 'denied' ||
                  normalized === 'blocked'
                ? 'bg-status-negative/10 text-status-negative'
                : normalized === 'investigating' ||
                    normalized === 'assigned' ||
                    normalized === 'acknowledged' ||
                    normalized === 'observed'
                  ? 'bg-status-info/10 text-status-info'
                  : 'bg-muted text-muted-foreground';
    return (
        <Badge
            variant="outline"
            className={cn('whitespace-nowrap border-transparent px-2 py-0.5 text-[11px] font-medium', style)}
        >
            {value}
        </Badge>
    );
}

export function MetricCard({
    label,
    value,
    note,
    icon: Icon,
    tone = 'neutral',
}: {
    label: string;
    value: string;
    note: ReactNode;
    icon: React.ComponentType<{ className?: string }>;
    tone?: 'neutral' | 'critical' | 'positive' | 'warning';
}) {
    const toneClass =
        tone === 'critical'
            ? 'text-severity-critical'
            : tone === 'positive'
              ? 'text-status-positive'
              : tone === 'warning'
                ? 'text-status-warning'
                : 'text-muted-foreground';
    return (
        <Card className="border-border shadow-none">
            <CardContent className="p-4 sm:p-5">
                <div className="flex items-start justify-between gap-3">
                    <p className="text-sm font-medium text-muted-foreground">{label}</p>
                    <Icon className={cn('size-4 shrink-0', toneClass)} aria-hidden="true" />
                </div>
                <div className="mt-3 flex items-end justify-between gap-2">
                    <p className="text-2xl font-semibold leading-none tabular-nums text-foreground">{value}</p>
                    <p className="text-xs text-muted-foreground">{note}</p>
                </div>
            </CardContent>
        </Card>
    );
}

export function SearchInput({
    value,
    onChange,
    placeholder = 'Search…',
    className,
}: {
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    className?: string;
}) {
    return (
        <div className={cn('relative', className)}>
            <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
            />
            <Input
                value={value}
                onChange={(event) => onChange(event.target.value)}
                placeholder={placeholder}
                className="pl-9"
                aria-label={placeholder}
            />
        </div>
    );
}

export interface SelectOption {
    value: string;
    label: string;
}

export function FilterSelect({
    value,
    onValueChange,
    options,
    placeholder,
    className,
    ariaLabel,
    disabled,
}: {
    value: string;
    onValueChange: (value: string) => void;
    options: SelectOption[];
    placeholder: string;
    className?: string;
    ariaLabel?: string;
    disabled?: boolean;
}) {
    return (
        <Select value={value} onValueChange={onValueChange} disabled={disabled}>
            <SelectTrigger className={cn('w-full sm:w-[160px]', className)} aria-label={ariaLabel ?? placeholder}>
                <SelectValue placeholder={placeholder} />
            </SelectTrigger>
            <SelectContent>
                {options.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                        {option.label}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
}

export function EmptyState({ title, description }: { title: string; description: string }) {
    return (
        <div className="flex min-h-40 flex-col items-center justify-center px-6 py-10 text-center">
            <div className="mb-3 grid size-9 place-items-center rounded-full bg-muted text-muted-foreground">
                <Search className="size-4" aria-hidden="true" />
            </div>
            <p className="text-sm font-medium text-foreground">{title}</p>
            <p className="mt-1 max-w-sm text-xs text-muted-foreground">{description}</p>
        </div>
    );
}

export function DetailRow({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div className="grid grid-cols-[116px_minmax(0,1fr)] gap-3 border-b border-border py-3 last:border-0">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="min-w-0 break-words text-sm text-foreground">{children}</dd>
        </div>
    );
}
