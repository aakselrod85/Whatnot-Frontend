# Rips scene — Christmas mode

A second way to draw the `ripsScene` layout element. The original (Olympus) scene is untouched:
`RipsSceneElement.tsx` renders `ChristmasScene` only when the element has `theme: 'christmas'`.

## Turning it on

Controls page → **Rips scene** element → **Theme** → *Christmas — North Pole*. Back to
*Olympus (original)* restores the old view exactly; each theme keeps its own settings while the
other is showing.

Recommended box: full width, **498 px tall** (the art's own height at 1080 wide — one image pixel per
stream pixel). Taller boxes are fine: the extra height below the art is filled with a slow cloud bank.

| Option | What it does |
|---|---|
| Time | Run the day/night cycle, or hold midday / sunset / night |
| One day lasts | Minutes per full day (default 40). Longer = less change per second on stream |
| Weather | Built-in changing forecast, or always clear / light cloud / snowing |
| Calm mode | No snow or sparks, still banners, half-speed clouds — for a struggling encoder |
| Toggles | Snow, clouds, low mist, northern lights, banner sway, sparks, smoke, Christmas lights |

Fires, lantern glows and the Christmas lights come on together at dusk and go out after sunrise.

Preview without a stream: `/obs/setup/rips_christmas` (URL parameters are listed at the top of that
page's source; `?bare=1` gives the bare scene for a capture or an OBS test source).

## Files

- `recipe.ts` — the options above, their defaults, `mergeChristmas`
- `engine.ts` — forecast, sky colours, light state: pure functions of the time
- `ChristmasScene.tsx` / `.css` — the layers and the one animation loop
- `assets.ts` — art manifest (`public/images/rips_scene/christmas/`)

Time comes from the wall clock, and the forecast is seeded by the day number, so reloading the
browser source lands on the same moment and weather.

## Art

- `plate-day.webp` / `plate-night.webp` — the scene with the sky cut out, 1080 x 498. The price text
  painted on the cabinet has been blanked: live prices are meant to come from the `priceSign` element
  placed over it.
- `cloud-*.webp`, `cloud-bank.webp` — cut from the channel's own cloud paintings by
  `scripts/build_christmas_clouds.py`.
- `lights.webp` — the bulbs; a transparent overlay faded in with the fires.
- The flames are the existing `/videos/rips_scene/FireStilish.webm`, played once and drawn to three
  small canvases.
