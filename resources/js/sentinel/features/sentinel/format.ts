export function formatDateTime(value: string, timeZone = 'UTC') {
    if (value === 'Never') return value;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
        timeZone,
    }).format(date);
}

export function formatNumber(value: number) {
    return new Intl.NumberFormat('en-US').format(value);
}

export function formatTime(value: string, timeZone = 'UTC') {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return new Intl.DateTimeFormat('en-US', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone }).format(date);
}
