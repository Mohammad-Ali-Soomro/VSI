# P01 visual foundation

The [Wispr Flow DESIGN.md reference](https://www.webdesignhot.com/design.md/wispr-flow/) was retrieved and inspected on 2026-10-10. Inspiration is limited to its warm paper, contrasting serif/sans typography, restrained palette and flat tonal treatment. VSI has original composition, copy, mark, SVG routing and concept diagrams; no third-party logo, photography or product screenshot is used.

## Tokens

| Purpose                 | Value                                |
| ----------------------- | ------------------------------------ |
| Canvas                  | `#ffffeb`                            |
| Primary text            | `#1a1a1a`                            |
| Secondary text          | `#59605b`                            |
| Accent                  | `#f0d7ff`                            |
| Deep field / focus      | `#034f46`                            |
| Decorative ochre        | `#b17b2e`                            |
| Tonal surface           | `#f4f4e5`                            |
| Hairline                | `#1a1a1a2b`                          |
| UI type                 | Figtree 400/500/600                  |
| Display type            | EB Garamond 400, with italic accents |
| Interactive transitions | 200ms                                |
| Initial diagram reveal  | 450ms, once                          |

Type scales and responsive breakpoints live in `src/app/globals.css`. Native links navigate; buttons change local presentation state. Mobile navigation is an inline disclosure, not a modal, so it does not trap focus. Escape closes it and restores toggle focus. Concept tabs support arrows, Home and End. A skip link, visible focus, landmarks and reduced-motion overrides are provided.

## Asset licenses

EB Garamond and Figtree are distributed under SIL Open Font License 1.1. Their license notices are retained in `public/licenses/`. Lucide icons use ISC licensing via their package. No stock assets or remotely hotlinked images are included.

## Reproducible visual review

Run `pnpm build` and `pnpm test:e2e`. Each viewport project writes homepage, preview and 404 PNGs under its corresponding `test-results/` folder. Review complete pages at 1440, 768 and 390 CSS pixels. Automated axe results supplement, but do not replace, visual inspection and human accessibility review.

## P03 operator workbench

The existing reference tokens now support a 240px collapsible navigation rail, compact topbar, URL breadcrumbs, editorial page headers, inline metadata and audit rows. Tablet uses a narrower rail; mobile uses a native modal drawer. A small original SVG topology illustrates empty states. Native dialogs provide keyboard containment and focus restoration; reduced motion disables modal entry animation. Onboarding deliberately separates the available create operation from the planned discovery, blueprint and simulation steps. Reproduce signed-in screenshots with pnpm test:workspace.
