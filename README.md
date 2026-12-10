# Kālacakra Maṇḍala Palace — interactive 3D

## Guide (voice guide, top right)

`guide.js` + `guide.css` add a small round button in the top-right corner, collapsed on load and opened only on click (a docked 340 px panel on desktop; a bottom sheet at ≤700 px). The big **Tap to talk** button starts a live two-way voice conversation: the Cloudflare Worker in `GUIDE_ENDPOINT` mints a short-lived xAI token at `POST /session`, and the browser streams the microphone to the xAI Voice Agent and plays its spoken replies, with a small live transcript. Speaking over the guide interrupts it; **Tap to end** closes the mic. If live voice is unavailable, it falls back to a hands-free loop (browser speech recognition → answer → spoken reply → listening again). Typing stays available below. The guide answers from this site and the highest yogic view (Kālacakra completion stage, Six Yogas, Bardo, Dzogchen) to help prepare for the dissolution of the elements and death. The xAI key stays on the Worker and is never in this repo. Tests: `test_guide.py`, `test_voice.py`.

## Deep links (v8)

Shareable routes (single-page app on GitHub Pages):
- Wind Map: https://aiyogiwake.github.io/kalachakra-mandala/#windmap — also `/windmap/` and `/windmap.html` redirect here
- Collapse of Time: https://aiyogiwake.github.io/kalachakra-mandala/#collapse — also `/collapse/` and `/collapse.html`
- Query form also works: `?tab=windmap` or `?tab=collapse`
- Path-style unknown URLs hit `404.html`, which remaps known tab paths onto the hash routes above

Layout: Collapsing the Wheel of Time long notes (sourced arithmetic + user synthesis) are accordion toggles, collapsed by default, with a one-line synthesis banner kept visible. Narrow phones (≤420px) use a ☰ menu showing the current tab name.

## Collapsing the Wheel of Time (v7)

New tab exploring a **user-synthesis** reading of Kālacakra as collapsing the wheel of time by closing the gap between brief central-channel windows. Sourced arithmetic (Changkya / Kilty; Berzin): 56¼ central winds of each 1,800-breath shift ≈ 1 m 52.5 s per hour; 675 central winds/day. The 4 min/hour figure and “close the gap = collapse of time” reading are flagged as interpretive. Click-only Close the gap animation; cross-links to Clear Light yoga (stage 6) and the bindu.


A single-page Three.js (WebGL) experience of the Kalachakra mandala palace.

**Live:** https://aiyogiwake.github.io/kalachakra-mandala/

- **Six Yogas dissolution nav** (upper left): six manual stages, then the emanation bloom, then **Phowa**, the final release: the bindu rises up the central axis and out through the 200-hasta roof tip, the palace dissolves into light, and the water thread lifts away. Nothing auto-plays; each click dissolves the palace to that stage only. The bindu glows brighter with each deeper stage.
- **Emanation threads**: clicking a shakti plays its multi-phase particle sequence. It goes from intention, through its own phase and the next phases of its field, to the field's climax, then hands off into the next field (light → earth closes the loop). You can step back and forward, pause, and read a caption for each phase. Every field also has a **Play the whole thread** button.
- **Expandable explanations** for every element: a plain account plus a clearly labelled imagined “Longchenpa in modern times” metaphor, and references.
- **The Human Maṇḍala — Three Kāyas**: a holographic seated figure showing the channels, wheels, drops and the kati channel. It steps through tummo one click at a time, ending with phowa (the drop leaving through the crown). This is an educational overview only, and these practices need empowerment and a qualified teacher.
- **Linked phowa**: clicking Phowa on the palace also runs the figure's phowa, and the figure's phowa step also runs the palace's. Both share one progress clock across tabs, and Re-manifest or Reset figure resets both.
- **Thögal: the four visions** (Human Maṇḍala tab), one click each: Direct Perception of the Ultimate Nature, Increasing Experience, Perfection of Intrinsic Awareness, and Dissolution of Phenomena, then the Rainbow Body. Karmic imprints appear as turning sentient geometry (a metaphor) that slows, stops and dissolves one form at a time into galactic vortexes and a moonlit night sky. There are thigle and vajra chains, five-light mandalas that fold back into the heart, and a full-spectrum breakthrough. The body thins into rainbow light that gathers on the same ground the phowa drop reaches.
- **Purpose of Kālacakra**: an imagined, clearly labelled dialogue between H.H. the Dalai Lama and Longchenpa. **References** lists real works only, with links that were checked.
- **Palace**: Body 200×200 hasta (four gates), Speech 100×100 raised 100, Mind 50×50 raised 50, Exalted Wisdom 25×25 raised 25, Great Bliss on a green lotus (Kālacakra & Viśvamātā, eight shaktis). Roof tip at 200 hasta: a cube of time. 1 hasta ≈ 6 ft.
- **Six elemental disks** beneath: earth, water, fire, wind, space, consciousness.
- **Eight elemental fields** in a closed, non-hierarchical orbit (earth → water → fire → desire → ether → mind → air → light → earth), 8 shaktis each = 64 clickable bija nodes. Each one turns into its own animated particle form when you hover or select it.
- **Aṣṭamātṛkā ring** of the eight mothers.
- **Emanation cascade**: bija → ḍākinī → Buddha family → planet → nakshatra, drawn as animated particle streams.
- Orbit/zoom, field isolation, 2D plan ↔ 3D extrusion slider.
- **24-Hour Pranic Wind Map** (default hero tab): twelve two-hour shifts × 1,800 breaths = 21,600 / day, twelve navel zodiac channels, left/right nostril primacy, clickable scrubber and dawn window (4:30–8:30 AM). Limb→hour path is labelled **interpretive schematic**.

The palace proportions, floors, disks, dissolution signs, five families, the eight Great-Bliss shaktis and the Aṣṭamātṛkā names follow commonly published descriptions. The per-shakti bijas, descriptive names and the ḍākinī/family/planet/nakshatra assignments are an artistic, interpretive mapping made for this visualization.

Static files only: `index.html`, `main.js`, `data.js`, `forms.js`, `chains.js`, `teachings.js`, `human.js`, `thogal3d.js`, `ascension.js`, `windmap.js`. Three.js loads from the unpkg CDN through an import map. To run it locally: `python3 -m http.server`.

## v4 — crisp labels, thögal in depth, elemental signatures
- **Labels** are now an HTML overlay (`#labels3d`), projected from 3D every frame: crisp at any zoom/DPR, never passed through bloom, backplate + text-shadow, serif titles / sans labels / Noto Sans Devanagari for bījas, distance fade, screen-space de-overlap (nudge with leader line, else hide), clickable where the 3D object was. The 64 bīja syllables are crisp gold HTML text on the nodes.
- **Thögal** (`thogal3d.js`): five-shell fresnel thigle in a deep field, double-helix beaded vajra chains on swaying catenaries, the crystal kati tube with light streaming from the eyes into the visions, true 3D polyhedra (stellated / nested, fresnel faces, luminous cores) inside thick 3D galactic vortexes, five-coloured 3D maṇḍala palaces (5 near in vision II, 40 on the sky sphere in III), a 360° full-spectrum burst at the breakthrough, fold-back of everything into the heart along curved paths, and a volumetric five-light sparkling rainbow body. Moonlit silver-blue, fog/haze depth layering. Geometry, not digits. Still click-only.
- **Fields** each have a particle signature (interpretive): earth crystalline grains, water droplets with refraction rim, fire rising teardrop embers, desire heartbeat-pulsing glow, ether sparse hollow rings, mind filament sparks with synaptic links, air streaked swirling wisps, light prismatic twinkling stars; node rings follow elemental yantra-like shapes.
- **64 forms**: 6400 smaller, crisper, DPR-aware points in the field's own point shape; several look-alikes redrawn (wind streamlines, afterglow shells, clear-light orb, aurora rays, galaxy arms, dream ripples, tree forms always half-grown). Contact sheet: `shots/v4-forms-contact-sheet.png`.
- `?fixedstep` URL flag: deterministic 30 fps virtual clock for screenshot capture only.

## v5 — Ascension (click-only, interpretive)
New `ascension.js`. Palace tab → **Ascension** panel (also reachable from the Human tab via ⇡ Ascension):
1. Rising from the table · 2. Crossing Kailash — stardust · 3. Lifting the sadhus · 4. The galaxy vortex — plus Back, Replay, Reset, Focus.
Each click plays one eased step and holds; nothing advances and the camera never moves by itself. Mount Kailash and Lake Manasarovar are **symbolic** models; the italic lines are an **imagined** voice in the spirit of Longchenpa, not quotations. The bindu and its glare are untouched.
References: Wikipedia — Mount Kailash, Mount Meru, Lake Manasarovar.

## v6 — 24-Hour Pranic Wind Map + layout
- New default hero tab **24-Hour Pranic Wind Map** (`windmap.js`): circular 24h / 12-shift ring around a holographic figure, scrubber (6-minute steps), dawn slots for the next four hours after 4:30 AM, cross-links into Six Yogas stages and elemental fields.
- **Sourced:** 1,800 breaths per two-hour shift, twelve shifts, twelve navel zodiac channels, 21,600 breaths/day, alternating nostril primacy — Alexander Berzin / Study Buddhism (Armageddon parallels page + Internal Kalachakra). Links checked.
- **Interpretive (bannered):** fixed clock → limb mappings (shoulder/elbow/wrist/hip/chest…), pre-dawn left-channel dominance at 4:30 AM, dawn earth→water timing, ground/secret-place entry. No claimed discrepancies among root tantra / Vimalaprabhā / later manuals without checked passages.
- **Layout:** Explain drawer closed by default (desktop side / phone bottom sheet); expandables collapsed; Wind Map is the opening view; phone wind controls start collapsed with an expand handle. Verified at 390×844 and 1440×900.
