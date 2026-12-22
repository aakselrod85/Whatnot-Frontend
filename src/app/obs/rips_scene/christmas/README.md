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
over the art must be re-aligned after changing the scenery size.

| Option | What it does |
|---|---|
| Time | Run the day/night cycle, or hold midday / sunset / night |
| One day lasts | Minutes per full day/night cycle (default 5). Clouds cross at their own pace whatever this is |
| Weather | Built-in forecast (each day is clear, fair, cloudy, overcast or snowy, changing overnight), or always clear / light cloud / snowing |
| Calm mode | No snow or sparks, still banners, half-speed clouds — for a struggling encoder |
| Scenery size | 75-100% of the width (default 90%). Smaller = more sky on top, and crisper art (source is 1024 px wide) |
| Toggles | Snow, clouds, northern lights, banner sway, sparks, smoke, Christmas lights |
| Price cupboard | On/off, 1-12 rows of plaques (follow the series' price ranges by default, with the live prices drawn on the plaques by the scene; text size 50-200%), row height 70-180%, size 50-150%, left/right and up/down nudge. Default: 3 rows, exactly where it was painted. More or taller rows grow it upward (only the plaques' plain middle band, between the rivets, stretches); size scales the whole cupboard and keeps its feet in place. **Back to its spot** resets row height, size, text size and nudge |

Fires, lantern glows and the Christmas lights come on together at dusk and go out after sunrise.

Preview without a stream: `/obs/setup/rips_christmas` (cupboard: `?rows=1..12` (`0` = off), `?rh=` row height, `?cs=` size, `?cx=`/`?cy=` nudge; URL parameters are listed at the top of that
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

- `plate-day.webp` / `plate-night.webp` — the scene with the sky cut out, 1080 x 498, **without the
  price cupboard**: the background behind it is quilted from the same rows beside it. The same script
  also puts back the far ridge on either side of both banners, where the sky cut-out had taken a box
  out of the mountain's foot (the masks are mended to match).
- `cup-top-*`, `cup-row-*`, `cup-base-*` (day and night), `cup-lights.webp` — the price cupboard as a
  stack (`XM_CUP` in `assets.ts`, put together by `composeCupboard` in `cupboard.ts`): the top (crest, garland, first row's pillar capitals), a
  row of blank plaques repeated 1-12 times, and the base (last row's pillar feet, counter, doors). It is
  drawn after the front clouds with its own copies of the plate's light layers, so it is lit like the
  art wherever it stands; the garland's bulbs come on with the other Christmas lights. The scene draws the series'
  price ranges (label and count) on the plaques itself, under the light layers.
- `cup-1-*` … `cup-4-*` (`-day`, `-night`, `-lights`) — the ready-made cupboard at 1-4 rows and the
  painted row height, 284 px wide and 252 / 290 / 328 / 366 px tall. The scene uses these as they are
  whenever row height is 100%; it only builds the cupboard from the pieces (`cupboard.ts`, on a canvas,
  once per change) for any other row height.
- Plates, cupboard pieces, ready-made cupboards, `lights.webp`, `bg-mask.webp`, `mountain-mask.webp` and `scene-alpha.png` are
  built by `node scripts/rips-tiles/christmas-cupboard/build.cjs` from the original art with the
  cupboard painted in (`scripts/rips-tiles/christmas-cupboard/source/`). Lossless WebP.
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

## Cupboard in OBS

Nothing to set up: the cupboard is drawn inside the Rips scene's browser source and changed from the
controls page (Rips scene → Price cupboard). It is lit with the scene, and clouds pass behind it.

To use a ready-made one OUTSIDE the scene instead (turn the scene's cupboard off), add
`public/images/rips_scene/christmas/cup-<rows>-day.webp` as an OBS Image source, scaled to the scenery
size (default 90%), with its bottom-centre at the cupboard's spot. In stream px, for a scene box at
(`X`, `Y`), `W` wide and `H` tall, at scenery size `k` (0.9 by default):

- scale: `k * W / 1080` (0.9 for a full-width box)
- left: `X + W * (1 - k) / 2 + 400 * k * W / 1080`
- bottom: `Y + H - (498 - 476) * k * W / 1080`

Full-width box at the top, default 90%: left **414**, bottom **H − 19.8** (478.2 for the recommended
498 px box, 620.2 for the 640 px default box), scale **90%**. A static image does not follow the day
and night; the scene's own cupboard does.

