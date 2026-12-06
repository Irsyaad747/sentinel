import type { ReactNode } from 'react';

import { AppShell } from '../components/soc/AppShell';
import { SentinelStateProvider } from '../features/sentinel/StateProvider';

export function SentinelLayout({ children }: { children: ReactNode }) {
    return (
        <SentinelStateProvider>
            <AppShell>{children}</AppShell>
        </SentinelStateProvider>
    );
}
