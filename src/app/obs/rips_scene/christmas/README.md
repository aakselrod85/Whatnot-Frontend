# Rips scene — Christmas mode

A second way to draw the `ripsScene` layout element. The original (Olympus) scene is untouched:
`RipsSceneElement.tsx` renders `ChristmasScene` only when the element has `theme: 'christmas'`.

## Turning it on

Controls page → **Rips scene** element → **Theme** → *Christmas — North Pole*. Back to
*Olympus (original)* restores the old view exactly; each theme keeps its own settings while the
other is showing.

Recommended box: full width, **498 px tall**. The scenery is drawn at *Scenery size* (default 90%) of
the width, centred and sitting on the box's bottom edge; everything above it is open sky with its own
drifting clouds, so the top of the stream (under Whatnot's header) is sky, not scenery. A taller box just
adds more sky. The thin side margins at 90% are mirrored copies of the plate's edges, lit like the art;
tall phones (aspect-fill) crop about 95 stream px off each side, so they are rarely seen. Anything laid
over the art (the `priceSign` on the cabinet) must be re-aligned after changing the scenery size.

| Option | What it does |
|---|---|
| Time | Run the day/night cycle, or hold midday / sunset / night |
| One day lasts | Minutes per full day/night cycle (default 5). Clouds cross at their own pace whatever this is |
| Weather | Built-in forecast (each day is clear, fair, cloudy, overcast or snowy, changing overnight), or always clear / light cloud / snowing |
| Calm mode | No snow or sparks, still banners, half-speed clouds — for a struggling encoder |
| Scenery size | 75-100% of the width (default 90%). Smaller = more sky on top, and crisper art (source is 1024 px wide) |
| Toggles | Snow, clouds, northern lights, banner sway, sparks, smoke, Christmas lights |

Fires, lantern glows and the Christmas lights come on together at dusk and go out after sunrise.

Preview without a stream: `/obs/setup/rips_christmas` (URL parameters are listed at the top of that
page's source; `?bare=1` gives the bare scene for a capture or an OBS test source; the board with the Christmas tiles
and frescoes is shown under the scene, `?sold=12` pre-sells cells; `?px=1` is pixel-exact, one stream px per
screen px — on a retina screen the normal view doubles every pixel and looks softer than the stream).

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

## Clouds

Travelling cloud banks (the prototype's system): six rings of tiles on huge circles, arcing over the
mountain or dipping as a bowl, two of them passing in front of the mountain but behind the furniture.
Each slot picks its tile for the next pass while off-screen, from the forecast for the moment it will
be mid-screen, so weather arrives as clouds moving in, never fading. Each tile has a white, warm (low
sun) and night paint, cross-faded with the light. The sun and moon dim when a cloud is really in
front of them (read from small alpha maps of the tiles), not from a guess.

Tiles: `node scripts/rips-tiles/christmas-clouds/build.cjs`. The full and front banks are the
prototype's paintings with soft ends; the broken and few banks are composed from whole clouds
(`cloud-1..8.webp`) — cutting them out of a bigger bank is what made the old ones look cut out.
Clouds follow the scene clock (a paused preview clock stops them) but always cross at their real
pace: a cloud takes minutes to cross, so the forecast gives each DAY one character (clear, fair,
cloudy, overcast, snowy) instead of changing weather several times a day, which clouds could not show.
Clear nights bring the northern lights. At noon the sun passes just behind the summit and dims briefly.
