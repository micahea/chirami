# Contributing

Thanks for helping. For anything bigger than a small fix, please open an issue first so nobody's work is wasted.

## What fits
Chirami helps people get back to what they were doing. New ideas should make that quicker or calmer. These don't fit:
- blocking websites
- streaks, scores or overdue counts
- folders, tags or other sorting
- anything that sends data to a server

## Run it
```
npm ci
npm run dev      # rebuilds dist on save; then reload the extension in Chrome
npm run build    # checks types, then makes dist and dist-firefox
npx playwright install chromium   # first time only
npm test         # runs the built extension in Chromium
```

## Where things are
- `src/background.ts`: shortcut, small window, way back
- `src/inject/`: what appears inside web pages
- `src/palette.tsx`: the thought box
- `src/popup.tsx`: the toolbar panel
- `src/shared/`: storage, types, address detection
- `scripts/firefox.mjs`: makes the Firefox version

## Good to know
- Functions in `src/inject/` are sent to the page as text, so each one must be self-contained: no imports or outside helpers.
- Each thought has its own storage key, so two saves at once can't overwrite each other.
- The automatic tests cover Chromium only. If you change anything in `background.ts` or `inject/`, please try it in Firefox too and say so in your pull request.

By contributing, you agree that your work is released under GPL-3.0.
