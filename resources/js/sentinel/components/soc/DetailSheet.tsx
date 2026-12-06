import type { ReactNode } from 'react';

import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '../ui/sheet';

export function DetailSheet({
    open,
    onOpenChange,
    title,
    description,
    children,
    className,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    title: string;
    description: string;
    children?: ReactNode;
    className?: string;
}) {
    return (
        <Sheet open={open} onOpenChange={onOpenChange}>
            <SheetContent
                side="right"
                className={`flex w-full flex-col overflow-y-auto p-0 sm:max-w-xl [&>button]:z-20 ${className ?? ''}`}
            >
                <SheetHeader className="sticky top-0 z-10 border-b border-border bg-background px-5 py-5 text-left sm:px-6">
                    <SheetTitle className="pr-8 text-base">{title}</SheetTitle>
                    <SheetDescription className="pr-8 text-xs">{description}</SheetDescription>
                </SheetHeader>
                <div className="flex-1 px-5 py-5 sm:px-6">{children}</div>
            </SheetContent>
        </Sheet>
    );
}
