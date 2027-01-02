# Repository Guidelines

## Project Structure & Module Organization

MK3 Solutions is a Next.js App Router application for Mustak, Mushahid, and Mujahid business documents. Pages and API handlers live in `src/app/`, with forms under each issuer's route and save/PDF endpoints under `api/`. Shared forms and navigation live in `src/components/`, with earnings cards in `Homepagecardstotalearning/`. Use `src/lib/mongodb.ts` for database connections. The shared PDFMake renderer lives in `src/lib/bill-pdfs/`.

## Build, Test, and Development Commands

Use Node.js 20.9+ and npm:

- `npm ci`: install locked dependencies.
- `npm run dev`: start development with Turbopack.
- `npm run build`: create the production build.
- `npm run start`: serve an existing production build.
- `npm run lint`: run configured ESLint rules.
- `npx tsc --noEmit`: check TypeScript.

Configure `.env.local` before database-dependent work; see `README.md`.

## Coding Style & Naming Conventions

Use TypeScript, functional React components, and explicit API payload types. Prefer two-space indentation, matching surrounding formatting in existing files. Components use PascalCase (`ClientDetails.tsx`); App Router entrypoints use `page.tsx`, `layout.tsx`, and `route.ts`. Import shared modules through `@/*`, which maps to `src/*`. Keep Tailwind classes consistent with neighboring UI. ESLint declares Next.js Core Web Vitals and TypeScript rules; no separate formatter is configured.

## Testing Guidelines

There is no test script, framework, coverage threshold, or established test naming convention. Run lint, type checking, and a production build as applicable. Use a development database to check all issuers' forms, validation, totals, PDF layouts, QR verification, and quotation prefill. Document reproducible checks in the PR. Include long descriptions and a bill that spans more than one page.

## Commit & Pull Request Guidelines

History uses informal messages and descriptive fixes such as `Fix ReferenceError in mustak proforma invoice PDF route`; no strict prefix convention is established. Prefer concise, imperative messages identifying the workflow. PRs should explain the change, link relevant issues, report validation and known failures, and include screenshots or sample PDFs for visual changes.

## Configuration & Document Integrity

Never commit credentials or `.env.local`. Preserve the existing `WEBSITE_DEPLOYEMENT` spelling. Check field changes across forms, save APIs, PDF templates, and verification views for all issuers. Proforma records share invoice collections. Signed-in PDF requests without a bill ID select the latest active record. Files in `public/credentials/` are directly accessible.
