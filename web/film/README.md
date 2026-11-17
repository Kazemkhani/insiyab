# The opening films

The 38-second screen walkthrough remains available with `render.sh`. The 60-second comic cut uses the same live Three.js scene renderer and bundled map, followed by a QR code into the interactive product. It is an opening to the demonstration, not a replacement for it.

```sh
node web/build.mjs --bundle fixtures --out /tmp/insiyab-film-site
bash web/film/render-comic.sh /tmp/insiyab-film-site ~/work/insiyab-run/film/plain ~/work/insiyab-run/film/plain-audio
python3 web/film/verify-comic.py /tmp/insiyab-film-site ~/work/insiyab-run/film/plain ~/work/insiyab-run/film/plain-audio
```

The plain-words cut (17 November, evening) goes into `film/plain/`, with its sound in `film/plain-audio/`. The earlier cut stays at `film/comic/Insiyab-comic.mp4`, which is the file the deploy copies, until someone has checked the new one and swaps it in.

`prepare-comic.mjs` reads the built bundle and the supplied `cues.json` and normalized soundtrack. It refuses a site worker whose first step is not a measured stop in the network (the film's stop scenes are that step), and an office worker whose second step is not a simulated offer with points (the reward panel says SIMULATED OFFER and draws the points). It refuses narration that brings back a retired claim (people waiting, a live reading of the day, a bigger bus running almost empty, buses in the wrong place) and a turn at the cut that is not word for word. It makes no paid requests. `capture-comic.py` records four local scenes (the stop, the bus at the stop, the passenger offer, the map) with external networking off. `comic.jsx` builds 1,800 frames at 1920×1080, 30 fps; each panel arrives just before its line in `cues.json`. Generated media stays outside git. The verifier checks the encoded streams, decoded audio headroom, the silent cut and that no line runs into the next, saves one frame from the middle of every line (plus the rule that closes the problem and the end card) to open, and supplies bad input to check rejection.

The supplied sound belongs to `tools/make_film_sound.py` and `docs/FILM-SCRIPT.md`: fourteen lines, two of them (the turn at the cut, and the name at the end) kept from the earlier recording. Captions are the spoken words, timed to the cues. The export uses 0.7 playback gain to leave headroom after AAC encoding. Audio headroom is checked mechanically. Pronunciation, balance and the dramatic effect still need a human listen.

The problem half is a story, not a measurement: the stop and the bus are the bundle's scene, used once in daylight and once with an evening shade, and the trips against the timetable are a drawing with no figure, labelled "a drawing, not a measurement". The only figure in the film is the offer's points, from the bundle, marked simulated. The end card says it was built in Dataiku on RTA's own day only when the bundle says `fixture: false`; on stand-in data it says so, and every frame keeps the stand-in banner. Every map frame credits the archived public network and OpenStreetMap.

The interactive guide is the default site entry. The film is a separate local MP4; it does not autoplay over the product or add a runtime network dependency.
