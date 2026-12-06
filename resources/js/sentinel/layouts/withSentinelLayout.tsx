import type { ComponentType, ReactNode } from 'react';

import { SentinelLayout } from './SentinelLayout';

type LayoutCapablePage = ComponentType & {
    layout?: (page: ReactNode) => ReactNode;
};

export function withSentinelLayout<T extends ComponentType>(Page: T): T {
    const page = Page as T & LayoutCapablePage;
    page.layout = (content) => <SentinelLayout>{content}</SentinelLayout>;
    return Page;
}
