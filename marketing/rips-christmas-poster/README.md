# RIPS Christmas Edition poster

Show cover for the Mount Olympus RIPS **Christmas Edition** stream.

**Ready to use:** `rips-christmas-poster.png` (1560×2340, 2:3).
The dark silhouette in the middle is a placeholder: put the streamer's cut-out photo over it,
and replace `@Streamername` on the name plate.

The background is built from the stream's own North Pole scene art
(`public/images/rips_scene/christmas/`): the mountain, lake and village with the cupboard removed,
the lantern posts extended down both sides, and the scene's cloud bank across the bottom of the photo.

## Rebuilding

```bash
marketing/rips-christmas-poster/render.sh
```

- `build-scenery.cjs` makes the background layers (`scenery.png`, `clouds.png`) at 2× from the scene art.
- `poster.html` is the layout (title, ribbon, cards, name plate, northern lights, snow); edit text or
  positions there. Layout units are poster pixels at 780×1170.
- `render.sh` runs both and screenshots the page with headless Chrome at 2× into `rips-christmas-poster.png`.

Needs `npm install` (for `sharp`) and Google Chrome (set `CHROME=` if it isn't in `/Applications`).
Nothing here is loaded by the app.
