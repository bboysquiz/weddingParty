# Wedding party — current Figma layouts

Source: the user's current [Figma file](https://www.figma.com/design/7LJLg75gtm6tpoP8fdUoe4/), inspected and exported through Chrome, without Figma MCP. Only the wedding layouts were exported; the dance-school CRM is excluded. The two downloaded ZIP archives in `S:\Downloads Chrome` were extracted into `current-text` and `current-outlined`.

| Screen width | Figma frame | Native size |
| --- | --- | --- |
| 320–374 | 291 | 373 × 4816 |
| 375–413 | 290 | 413 × 4986 |
| 414–639 | 289 | 639 × 5514 |
| 640–767 | 292 | 767 × 5819 |
| 768–1023 | 293 | 1023 × 6850 |
| 1024–1279 | 294 | 1279 × 6865 |
| 1280–1439 | 295 | 1439 × 6986 |
| 1440–1919 | 296 | 1919 × 7185 |

`node scripts/import-wedding-variants.mjs` extracts and deduplicates the 12 original embedded images by SHA-256 into `public/figma/current-images`. It generates the eight SVG assets in `public/figma/variants` and geometry in `src/design/variants.json`, preserving Figma's exported paths, fills, gradients, filters and blending. `current-measurements.json` contains browser-measured SVG geometry for the interactive controls. Externalized reference SVGs are stored in `current-references` and `current-outlined-references`.

Static text, including Nautica lettering, uses Figma's exported outlines. Editable name text and live countdown digits use local Helvetica Neue Roman. The timer retains the original SVG text coordinates, size, letter spacing and gradients. Font file source: [EverGoebbels/HelveticaNeue, HelveticaNeue-Roman.otf](https://github.com/EverGoebbels/HelveticaNeue/blob/main/HelveticaNeue-Roman.otf).

Within each range, text and foreground elements keep their native size and are centered. Only the background width changes; image-pattern transforms preserve photo proportions. The layout switches to the corresponding Figma frame at each breakpoint. Above 1919 px the largest layout continues with wider backgrounds. Below 320 px the smallest composition scales proportionally. These rules follow the user's clarification for the current layouts.

The user subsequently requested aurora-like movement on all curtain transitions. `src/aurora.ts` animates the four existing Figma texture rectangles per layout (`16_37_30` and `13_20_55` layers). A continuously moving, one-dimensional SVG displacement field bends each vertical streak coherently. A scalar envelope returns displacement to zero at both seams; clipping preserves the bounds. The opaque animated body is inset 4 px inside the anchored edges, with the original artwork underneath to prevent subpixel filter gaps without a translucent ghost layer. Turbulence alpha is made opaque before arithmetic composition so the displacement field cannot introduce transparent gaps. Each displacement pass is capped at 90% of the texture height to preserve vertical pixel order. The user requested double deformation: deformationMultiplier is 2, applied through two bounded passes to keep the stronger result free of folds and gaps. No image files, colors or layout coordinates are replaced. The motion is updated on every animation frame. A shared wall-clock phase continues across scrolling and responsive SVG rebuilds, with no entrance fade or restart. User-tuned amplitude (258, 0.71) and speed divisors (including 0.8) are preserved. Offscreen textures skip rendering work without resetting their phase. Hidden tabs and `prefers-reduced-motion: reduce` stop the effect; reduced motion displays the original artwork.

The countdown ends at **25 July 2027, 16:00 Moscow time** and stays at zero afterwards. The map opens Yandex Maps for «Сезоны в Social Club», ул. Рубинштейна, 40/11, Санкт-Петербург. Contact links are `@bboysquiz` and `@osa_anne`.

The form requires a nonblank name and an attendance choice. Submit opens `@bboysquiz` with a prepared message; the guest sends it in Telegram. This uses Telegram's [public username link with draft text](https://core.telegram.org/api/links#public-username-links). It does not automatically deliver a message through a bot or server.

Run `npm run dev` to preview or `npm run build` to produce `dist`.

Scroll parallax: `src/parallax.ts` wraps the existing foreground layers, preserving the Figma artwork and background transforms. Text and its associated foreground details move vertically by up to 64 SVG units in either direction, with a damped response to scroll. `maxOffset` sets the amplitude and `smoothing` controls how quickly the movement follows scrolling. Timer values and labels share one anchor; the name, underline, attendance options and submit control share another. HTML hit areas receive the same displacement as their SVG artwork. Animation frames run only while scrolling or settling, stop in hidden tabs, and reset to the exact original positions with reduced motion. Browser verification covered all eight native layout widths and 300 px: no horizontal overflow, matching HTML/SVG offsets, a synchronized timer and form, preserved entered name across layout changes, and a successful input hit test. The 767 px reduced-motion raster comparison has zero differing pixels.

Validation: production build and TypeScript check; exact raster comparison of all eight layouts at their native dimensions, excluding the live countdown digit regions (zero differing static pixels, recorded in `current-verification.json`); responsive geometry at all range boundaries and 2560 px with no horizontal overflow; mobile form rendering, validation and intercepted Telegram draft URL, including Cyrillic and special characters. Test submissions were not sent to Telegram.

Animation validation: all eight layouts contain four animated transitions with no horizontal overflow; mobile rendering checked in Chrome. Reduced-motion raster comparison at 1919 px has zero differing pixels. Active bottom and inverted transitions were compared against Figma: all changed pixels remain inside their corresponding texture rectangles. The earlier static comparison results describe the artwork before animation and the reduced-motion presentation.

The superseded Frame 7 source exports remain in this directory. Its generated assets are archived in `archive-frame-7`; they are not included in the website build. Browser measurement/comparison helpers are in `qa`, outside the production public directory.

Seam correction: at fractional device scales, image pattern tiles receive vertical padding with a compensating content offset; background gradients bleed 2 px behind adjacent artwork, including rotated gradients. This prevents opposite-edge sampling and antialiased dark seams. Integral device scales keep the original exported patterns and gradient bounds. Verified in Chrome at DPR 1.1 and 1.25 (normal and inverted transitions); native 767 px reduced-motion comparison still has zero differing pixels. Deformation multiplier remains 2.
