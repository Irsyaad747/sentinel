# Sentinel Inertia UI integration pack

This pack adapts the Lovable Sentinel UI source into the existing Laravel Rust + Inertia React project. It does **not** replace the backend, `package.json`, `vite.config.ts`, `resources/js/app.tsx`, `.env`, or database configuration.

## Included

- Eight Inertia page entry points in `resources/js/pages/Sentinel/`
- Reusable Sentinel shell and page views
- Mock data and local prototype state
- Only the shadcn/Radix UI components used by these pages
- Tailwind CSS v4 theme stylesheet
- TanStack Router imports converted to Inertia `Link`, `usePage`, and `router.visit`
- A persistent layout so local demo state is preserved while navigating between Inertia pages

## 1. Copy

Extract the archive into the **root of the existing Laravel Rust project** (the folder containing `Cargo.toml` and `package.json`). Merge the `resources` folders when Windows asks. The archive intentionally contains only `resources/js/sentinel/`, `resources/js/pages/Sentinel/`, and `resources/css/app.css`. It does not contain or overwrite `package.json`, `vite.config.ts`, `resources/js/app.tsx`, `.env`, or any backend files.

## 2. Install only the UI dependencies

Run this from the Sentinel project root:

```powershell
npm install @radix-ui/react-avatar@^1.1.11 @radix-ui/react-dialog@^1.1.15 @radix-ui/react-dropdown-menu@^2.1.16 @radix-ui/react-label@^2.1.8 @radix-ui/react-progress@^1.1.8 @radix-ui/react-select@^2.2.6 @radix-ui/react-switch@^1.2.6 @radix-ui/react-slot@^1.2.4 class-variance-authority@^0.7.1 clsx@^2.1.1 lucide-react@^0.575.0 recharts@^2.15.4 tailwind-merge@^3.5.0 tw-animate-css@^1.3.4
```

This preserves the existing Laravel Rust package scripts and Vite Plus setup.

## 3. Backend page name

The initial Inertia page name for the dashboard is:

```text
Sentinel/Overview
```

The existing `src/http/handlers/welcome.rs` can be changed to render that component after the UI files are copied:

```rust
use laravel::inertia::{self, Page, props};

pub async fn show() -> Page {
    inertia::render("Sentinel/Overview", props! {})
}
```

This changes only the rendered page name. Keep the existing `src/routes/web.rs` route `/` for the first integration test. Add the other seven Rust web routes after `/` works.

## 4. Checks

After copying and installing dependencies, run:

```powershell
npm run types:check
npm run check
npm run build
```

Then run the existing full development command:

```powershell
npm run dev
```

Visit `http://localhost:8000` if that is the server URL printed by the Laravel Rust process.

## 5. Important prototype boundary

The UI currently uses fictional local mock data. Actions such as acknowledging alerts, changing rules, creating incidents, and registering sources update React state only. They do not yet write to PostgreSQL and must not be represented as real monitoring data. Backend persistence, authentication/authorization, event ingestion, and detection logic will be implemented in later phases.

## 6. Navigation conversion

The Lovable prototype used TanStack Router. This pack removes that router dependency from the Sentinel UI and uses Inertia navigation. Do not install or configure TanStack Router in the Laravel Rust app.
