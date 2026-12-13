export type Severity = 'Critical' | 'High' | 'Medium' | 'Low' | 'Informational';
export type EventCategory = 'Authentication' | 'Network' | 'Application' | 'System' | 'Access Control';
export type EventOutcome = 'Allowed' | 'Denied' | 'Blocked' | 'Observed';
export type AlertStatus = 'New' | 'Acknowledged' | 'Assigned' | 'Resolved';
export type IncidentStatus = 'Open' | 'Investigating' | 'Contained' | 'Resolved';
export type SourceStatus = 'Healthy' | 'Warning' | 'Offline';
export type SourceType =
    | 'Linux Server'
    | 'Windows Server'
    | 'Web Application'
    | 'API Service'
    | 'Other Authorized System';

export interface SecurityEvent {
    id: string;
    databaseId?: number;
    timestamp: string;
    severity: Severity;
    eventType: string;
    description: string;
    category: EventCategory;
    source: string;
    sourceIp: string;
    outcome: EventOutcome;
    actor: string;
    metadata: Record<string, unknown>;
    rawPayload: Record<string, unknown>;
}

export interface DashboardEvent {
    id: string;
    databaseId: number;
    timestamp: string;
    severity: Severity;
    eventType: string;
    description: string;
    source: string;
    rawPayload: Record<string, unknown> | null;
}

export interface DetectionRule {
    id: string;
    name: string;
    description: string;
    severity: Severity;
    category: EventCategory;
    logic: string;
    enabled: boolean;
    triggerCount: number;
    lastTriggered: string;
}

export interface AlertRecord {
    id: string;
    title: string;
    description: string;
    ruleName: string;
    severity: Severity;
    source: string;
    firstSeen: string;
    lastSeen: string;
    status: AlertStatus;
    assignedAnalyst: string;
    relatedEventId: string;
    relatedIncidentId: string | null;
}

export interface IncidentActivity {
    timestamp: string;
    actor: string;
    action: string;
    note?: string | null;
}

export interface IncidentRecord {
    id: string;
    databaseId?: number;
    title: string;
    summary: string;
    severity: Severity;
    status: IncidentStatus;
    assignedAnalyst: string;
    assignedAnalystId?: number | null;
    createdAt: string;
    updatedAt: string;
    relatedAlertIds: string[];
    activities: IncidentActivity[];
    notes: string[];
    evidence?: string[];
}

export interface MonitoredSource {
    /** Numeric PostgreSQL ID used for protected source management routes. */
    databaseId?: number;
    /** Human-readable Sentinel source identifier, e.g. SRC-001. */
    id: string;
    name: string;
    type: SourceType;
    environment: 'Production' | 'Staging' | 'Development';
    ipAddress: string;
    status: SourceStatus;
    lastEvent: string;
    totalEvents: number;
    tokenStatus: 'Active' | 'Revoked' | 'Missing';
    maskedToken: string;
}

export interface AuditEntry {
    id: string;
    databaseId: number;
    timestamp: string;
    actor: string;
    action: string;
    resource: string;
    ipAddress: string;
    summary: string;
    metadata: Record<string, unknown> | null;
}

export interface TrendPoint {
    label: string;
    events: number;
    baseline: number;
}

export type TimeRange = '24h' | '7d' | '30d';
