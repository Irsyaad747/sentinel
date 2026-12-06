import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

import { analysts, mockAlerts, mockIncidents, mockRules, mockSources } from './data';
import type { AlertRecord, DetectionRule, IncidentRecord, MonitoredSource, SourceType } from './types';

type NewSource = Pick<MonitoredSource, 'name' | 'type' | 'environment' | 'ipAddress'>;
type NewRule = Omit<DetectionRule, 'id' | 'triggerCount' | 'lastTriggered'>;

interface SentinelState {
    alerts: AlertRecord[];
    incidents: IncidentRecord[];
    rules: DetectionRule[];
    sources: MonitoredSource[];
    updateAlert: (id: string, patch: Partial<AlertRecord>) => void;
    updateIncident: (id: string, patch: Partial<IncidentRecord>) => void;
    addIncidentNote: (id: string, note: string) => void;
    createIncidentFromAlert: (alert: AlertRecord) => string;
    addRule: (rule: NewRule) => void;
    updateRule: (id: string, patch: Partial<DetectionRule>) => void;
    addSource: (source: NewSource) => { source: MonitoredSource; token: string };
    updateSource: (id: string, patch: Partial<MonitoredSource>) => void;
    analysts: string[];
}

const SentinelStateContext = createContext<SentinelState | null>(null);

export function SentinelStateProvider({ children }: { children: ReactNode }) {
    const [alerts, setAlerts] = useState(mockAlerts);
    const [incidents, setIncidents] = useState(mockIncidents);
    const [rules, setRules] = useState(mockRules);
    const [sources, setSources] = useState(mockSources);

    const value = useMemo<SentinelState>(
        () => ({
            alerts,
            incidents,
            rules,
            sources,
            analysts,
            updateAlert: (id, patch) =>
                setAlerts((current) => current.map((alert) => (alert.id === id ? { ...alert, ...patch } : alert))),
            updateIncident: (id, patch) =>
                setIncidents((current) =>
                    current.map((incident) => (incident.id === id ? { ...incident, ...patch } : incident)),
                ),
            addIncidentNote: (id, note) =>
                setIncidents((current) =>
                    current.map((incident) => {
                        if (incident.id !== id) return incident;
                        return {
                            ...incident,
                            notes: [...incident.notes, note],
                            updatedAt: new Date().toISOString(),
                            activities: [
                                ...incident.activities,
                                {
                                    timestamp: new Date().toISOString(),
                                    actor: 'Morgan Lee',
                                    action: 'Investigation note added',
                                },
                            ],
                        };
                    }),
                ),
            createIncidentFromAlert: (alert) => {
                const existing = incidents.find((incident) => incident.relatedAlertIds.includes(alert.id));
                if (existing) return existing.id;
                const sequence = incidents.length + 19;
                const id = `INC-2026-${String(sequence).padStart(3, '0')}`;
                const timestamp = new Date().toISOString();
                const created: IncidentRecord = {
                    id,
                    title: alert.title,
                    summary: alert.description,
                    severity: alert.severity,
                    status: 'Open',
                    assignedAnalyst: alert.assignedAnalyst,
                    createdAt: timestamp,
                    updatedAt: timestamp,
                    relatedAlertIds: [alert.id],
                    activities: [{ timestamp, actor: 'Morgan Lee', action: 'Incident created from alert' }],
                    notes: [],
                    evidence: [`${alert.relatedEventId} · related event`, `${alert.source} · monitored source`],
                };
                setIncidents((current) => [created, ...current]);
                setAlerts((current) =>
                    current.map((item) =>
                        item.id === alert.id ? { ...item, relatedIncidentId: id, status: 'Assigned' } : item,
                    ),
                );
                return id;
            },
            addRule: (rule) =>
                setRules((current) => [
                    {
                        ...rule,
                        id: `DET-${String(current.length + 1).padStart(3, '0')}`,
                        triggerCount: 0,
                        lastTriggered: 'Never',
                    },
                    ...current,
                ]),
            updateRule: (id, patch) =>
                setRules((current) => current.map((rule) => (rule.id === id ? { ...rule, ...patch } : rule))),
            addSource: (source) => {
                const token = `demo_sentinel_${Math.random().toString(36).slice(2, 10)}`;
                const created: MonitoredSource = {
                    ...source,
                    id: `SRC-${String(sources.length + 1).padStart(3, '0')}`,
                    status: 'Healthy',
                    lastEvent: new Date().toISOString(),
                    totalEvents: 0,
                    tokenStatus: 'Active',
                    maskedToken: `demo_••••••••${token.slice(-4)}`,
                };
                setSources((current) => [created, ...current]);
                return { source: created, token };
            },
            updateSource: (id, patch) =>
                setSources((current) => current.map((source) => (source.id === id ? { ...source, ...patch } : source))),
        }),
        [alerts, incidents, rules, sources],
    );

    return <SentinelStateContext.Provider value={value}>{children}</SentinelStateContext.Provider>;
}

export function useSentinelState() {
    const value = useContext(SentinelStateContext);
    if (!value) throw new Error('useSentinelState must be used within SentinelStateProvider.');
    return value;
}

export function createDemoToken() {
    return `demo_sentinel_${Math.random().toString(36).slice(2, 10)}`;
}

export type { NewRule, NewSource, SourceType };
