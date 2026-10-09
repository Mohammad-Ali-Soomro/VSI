# Decisions

## 2026-10-10 — P01

### Approved by the current task

- Implement only the repository bootstrap and premium visual foundation. Next checkpoint is tenant auth and data; discovery and execution are deferred.
- Next.js App Router, React, strict TypeScript, Tailwind, lucide-react, Zod, Vitest and Playwright. Use pnpm and a checked-in lockfile. No secondary service.
- External actions remain disabled, including after any future prototype approval screen.
- Use the supplied editorial design direction as inspiration; build original illustrations and honest preview copy.
- Deliver a single atomic P01 commit on `main` and push only after confidentiality and remote checks.

### Engineering choices for this milestone

- The folder initially had guidance and private references, but no Git repository or application. Initialize Git in place and preserve existing files. Remote metadata confirms private visibility, empty repository and default branch `main`.
- Use a concept explorer at `/preview` for working CTAs. Its four steps describe planned behavior and never accept or save business data. No simulated approval claims to authorize anything.
- Reserve `(auth)`, `(app)` and `lib/domain` with `.gitkeep`; do not implement future milestones early.
- Bundle OFL fonts through Fontsource instead of fetching fonts during builds or at runtime.
- Use native accessible elements and shadcn-style `cva`/`cn` button variants. No complex headless component dependency is needed for P01.
- Use CSS transitions and a single 450ms SVG route reveal, disabled for reduced motion. No perpetual animation.
- Use TypeScript 6.0.x to stay inside the parser's supported range. ESLint 10 was evaluated, but current Next.js transitive plugins advertise compatibility only through ESLint 9. Pin ESLint 9.39.5 and retain its deprecation warning as an upgrade follow-up. No peer overrides or forced incompatible install.
- Prototype metadata disables search indexing. Hosting, production audience, branding approval and commercial readiness remain unapproved.

### Proposed, not approved

- Colors and typography are a P01 visual proposal, not final brand standards.
- Workflow examples communicate intended concepts, not approved business rules.
