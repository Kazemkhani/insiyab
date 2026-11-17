# The one-minute film: script, panels and sound

Amir asked on 17 November for a one-minute problem-and-solution film: told as a story, drawn like a comic, with motion graphics, the 3D scenes, a voice and sound effects. He then set its shape: the problem fast, packed and tense; then our answer arrives and the tension goes out of it, as if the stress were lifted off the viewer. Lane 2 built the picture (`web/film/`, Remotion). Lane 1 wrote the first script and made the sound.

On the evening of 17 November the words were remade in plain English, because Amir said of the film, the site and the story page: "make the English much easier to understand ... right now it's just mumbo jumbo". The same pass carried out lane 1's request of 14:35 that day: the problem is now the evening, and the bigger-bus beat is gone (see rule 3). The words follow the plain-words standard that the site and the story page follow, so the film uses the same words as the screens.

The film is a teaser for the pitch in `docs/PITCH-SCRIPT.md`: it sets the scene and hands over. It does not explain the product.

The words and their timings below are a copy. The source is `LINES` in `tools/make_film_sound.py`: change a word there, rebuild, and copy it here.

## Three rules it keeps

1. **It opens the pitch and hands over to the live product. It never replaces it.** Marsad lost fourteen points the day a film stood in for the product. The last panel is the QR code and the address.
2. **The voice says no number.** A number on a panel is read from the bundle when the film is built, exactly as the site does, so one recording serves the stand-in day and RTA's real day, and no invented number is ever spoken as a result. In this cut the only number on a panel is the offer's Khutwa points, marked SIMULATED OFFER. While the bundle is stand-in data, every frame carries STAND-IN DATA, NOT A RESULT.
3. **Nobody is a villain, and nothing is claimed that the records do not hold.** The driver, the planner and the timetable did nothing wrong. Claims caught and removed so far: the full bus and the empty one were never at the same minute; the forecast was never of fullness two hours ahead; the product replays one day and is not live, so the voice says "replays"; RTA can already see how full a bus is; a door that stayed shut does not prove nobody was waiting, and the data counts people getting on, not people waiting, so "people waiting" stays out. On 17 November the real day showed the bigger-bus beat to be untrue at the peak: at 18:00 the planning rule finds 118 routes short of buses and 2 with room, so the room is at other hours, not on another route at the same time. Every line and caption about a bigger bus running almost empty, or buses in the wrong place, is gone, and `web/film/prepare-comic.mjs` refuses narration that brings any of these back.

## The shape: tension, a cut, and release

| | 0:00 to 0:29, the problem | 0:29, the cut | 0:29 to 1:00, the answer |
|---|---|---|---|
| Picture | Four quick panels at his stop: morning, then the same stop in evening shade. Then a drawing of one bus's trips against the timetable that builds faster and faster, ending on the rule in the over colour. | Every panel but one drops away. Paper. | One panel at a time, wide, held. The flow colour. Room around everything. |
| Sound | A pulse that quickens from 56 beats a minute to 150. A drone a semitone out of tune with itself. A clock ticking faster. A rising noise. A crowded bus, then traffic. | One short low blow, then true silence for a third of a second. | A chord in tune. One soft tick a second. The voice with air around it. |
| Voice | The same calm man throughout. He does not hurry when the picture does: that is what makes the first half tense, and it is why the second half feels like relief and not like a second film. | | |

## The film, line by line

Each panel arrives 0.2 seconds before its line (the map at the line's start, the end card 0.8 seconds after line 13 ends), so the picture follows the cues of whatever recording is mixed. The caption under every panel is the spoken line, word for word. Lines 8 and 14 keep their earlier recordings.

| Line | Starts | Panel | Headline on the panel | Voice and caption |
|---|---|---|---|---|
| 1 | 0:00.6 | His stop, from behind, the stop's name from the bundle. No bus. Slow push in. | The same bus, every day. | "Every day, he waits for the same bus." |
| 2 | 0:04.6 | The same stop in daylight: his bus pulls in. | Morning: on time. (flow colour) | "In the morning, it comes on time." |
| 3 | 0:08.6 | The same stop in evening shade. No bus. He is still waiting. | Evening: late. (over colour) | "In the evening, the same bus, on the same timetable, comes late." |
| 4 | 0:13.8 | The same bus, in evening shade, pulls in at last: the same crowd as the morning, because it is the same scene. | The same crowd. | "It is not more people. It is the same crowd." |
| 5 | 0:17.8 | The drawing. Three rows: the timetable (trip, break, trip, break, trip), the morning (the same, in the flow colour), and the evening, whose first trip grows past its planned end in the over colour. | The evening trip takes longer. | "The evening trip simply takes longer than the timetable allows." |
| 6 | 0:22.4 | The timetable's break is marked "a short break"; the evening trip has run right through it. | A short break cannot make it up. | "The bus gets only a short break between trips." |
| 7 | 0:25.6 | A dashed line where the next trip should start; the evening's next trip starts after it, marked "next trip starts late", and runs long too. Then the trip after that starts late. | A short break cannot make it up, then "A late trip makes the next trip late." (over colour, no voice, from 0:27.8) | "So its next trip starts late too." |
| 8 | 0:29.6 | The cut. Everything drops away to paper. | A timetable is a plan. The day can be different. | "Nobody did anything wrong. The timetable was written before the day happened." |
| 9 | 0:35.0 | The name, in Latin and Arabic, over the map with the buses moving. | Insiyab انسياب, and under it "The day, replayed on a map." | "Insiyab replays the day." |
| 10 | 0:38.0 | A calm drawing: planned trip time, the timetable; under it the forecast trip time draws itself longer, "the forecast, said before the trip leaves". | A forecast, before each trip. | "It forecasts how long each trip will really take." |
| 11 | 0:41.8 | The difference is bracketed: "more time needed here". | Where the timetable needs more time. Under it: "For the planner, who writes the timetable." | "It tells the planner where the timetable needs more time." |
| 12 | 0:46.0 | Two buttons, Accept and Set aside, and "Nothing changes by itself." | The planner decides. | "The planner decides what changes." |
| 13 | 0:49.2 | The office worker at her stop, a bus with room. SIMULATED OFFER, the points from the bundle, "Voluntary. Extra walking is optional. No seat is reserved." | A choice for the passenger. Under it: "Another bus with room." | "Passengers who choose a bus with room can be thanked for it." |
| 14 | 0:58.4 | The end card, from about 0:53.7: the name, the QR code and the address. Under the name, from the bundle's flag: "Built in Dataiku on RTA's own day. Scan to try it." only when the bundle says `fixture: false`; otherwise "Shown on stand-in data. Scan to try it." | Insiyab انسياب | "Insiyab." |

The small source line under each panel says what it is: "Fictional passenger · a drawing, not a measurement" on the stop panels; "A drawing, not a measurement." on both drawings; the network and OpenStreetMap credit on the map, with "Invented day, not live." on stand-in data; "Simulated passenger offer" on the offer.

Why the picture is made this way. The 3D scenes have no time of day, and the stand-in bundle has no evening lateness to draw (none of its trips leaves 5 or more minutes late, at any hour), so a lateness panel drawn from the stand-in bundle would contradict the voice. The stop and the bus are therefore the bundle's own scene used twice, once with an evening shade, and the cause is a drawing with no figure in it, labelled as a drawing. The real figures are on the first screen the presenter opens after the film.

## The sound

Made by `tools/make_film_sound.py` (`voice`, `effects`, `mix`). The voice is ElevenLabs' "Frederick Surrey", a calm British man. A line's file is named by its place in `LINES`, so for this cut the two kept recordings are copied in under their new numbers before `voice` runs (the turn at the cut, `vo-07.mp3` of the earlier cut, becomes `vo-08.mp3`; the name, `vo-13.mp3`, becomes `vo-14.mp3`), and only the twelve changed lines are asked for: 543 characters. The five recorded effects (the street at dawn, the bus arriving, the crowded bus, the city at rush hour, the bus leaving) are reused unchanged; only their starts moved, so the bus is heard arriving at the morning panel and the crowd at the evening one. The pulse, the drone, the clock, the rise, the cut, the chord and the steady tick are made by the tool itself. The key for this cut is the one Amir gave for the film, kept in `~/.config/insiyab/elevenlabs.env` and passed with `--key-file`; it is never printed or written into the repository.

```sh
mkdir -p ~/work/insiyab-run/film/plain-audio
cp ~/work/insiyab-run/film/audio/{fx-*.mp3,*.wav,SOURCES.md} ~/work/insiyab-run/film/plain-audio/     # the effects, unchanged
cp ~/work/insiyab-run/film/audio/vo-07.mp3 ~/work/insiyab-run/film/plain-audio/vo-08.mp3               # the turn, word for word
cp ~/work/insiyab-run/film/audio/vo-13.mp3 ~/work/insiyab-run/film/plain-audio/vo-14.mp3               # "Insiyab."
python3 tools/make_film_sound.py voice --key-file ~/.config/insiyab/elevenlabs.env --out ~/work/insiyab-run/film/plain-audio
python3 tools/make_film_sound.py mix --out ~/work/insiyab-run/film/plain-audio
```

The earlier cut's sound stays in `~/work/insiyab-run/film/audio/` and its film in `~/work/insiyab-run/film/comic/`, untouched: the deploy copies `film/comic/Insiyab-comic.mp4` until the new film has been checked and swapped in.

| File (in the audio folder) | What it is |
|---|---|
| `soundtrack.wav` | the whole 60 seconds, mixed: lay it under the picture and nothing else is needed |
| `stem-voice.wav`, `stem-effects.wav` | the same, apart, if the picture needs the voice or the effects alone |
| `cues.json` | the start and end of every line and the time of every effect, for cutting the picture to the sound |
| `vo-01.mp3` to `vo-14.mp3` | the lines, one a file, so one can be redone alone |
| `fx-*.mp3` | the five recorded effects |
| the `.wav` effects | made on this laptop from tones and noise: no licence involved |

What the mix must show, measured and not judged by ear: every line ends before the next begins (the tool prints CLASH otherwise, and the verifier checks it again); the quarter of a second before the voice returns after the cut is silent; nothing clips.

## State at this commit

The words, the picture code and the checks are written and committed. Not yet done when this was written: the twelve changed lines are not recorded, so no plain-words soundtrack, `cues.json` or film exists yet. Free space on the laptop was 2.4 GB, under the 3 GB the brief set before anything is written outside the repository, so the work stopped there. The commands above and in `web/film/README.md` finish it.

**Needs ears, always:** how the voice says "Insiyab" (lines 9 and 14); whether the effects still fit their new places; the balance between voice and effects. A person must listen before the film is shown.

## Who does what

| Part | Who |
|---|---|
| The panels, the motion, the 3D shots, the build (`web/film/`) | Lane 2 |
| This script; the sound; a check that the film says nothing the bundle does not | Lane 1 |
| Listening to it; where it sits in the pitch | A person, and lane 4 |
