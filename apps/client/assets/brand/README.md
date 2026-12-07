# MyPad brand assets

Approved direction: a notepad and pen in lilac (`#E2BEF7`) on plum (`#440844`).

`mark.svg` is the editable symbol. Run `node scripts/generate-brand.mjs` from
`apps/client` to regenerate the SVG wrappers and PNG exports using Playwright.
The renderer uses Chromium, or installed Microsoft Edge as a fallback.

- `icon.png`: full-bleed 1024 px launcher icon; the operating system supplies its mask.
- `adaptive-foreground.png`: transparent Android foreground with mask-safe padding.
- `logo.png`: rounded 256 px icon for the application header.
- `favicon.png`: rounded 64 px browser icon.

The header wordmark uses the platform sans-serif font. Its color switches to
lilac in dark mode to retain contrast.
