import type { ReactNode } from 'react';

import { AppShell } from '../components/soc/AppShell';

export function SentinelLayout({ children }: { children: ReactNode }) {
    return <AppShell>{children}</AppShell>;
}
