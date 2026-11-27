/** Call theatre: five people on the map with calling, talking, reported, sent and received states.
 *  Staff call BEFORE the decision (unacknowledged phase); controller speaks at decided;
 *  relay sweep drives sent-received. Demo mode only. Zero network calls.
 *  onRoleTalked(role) is called after each staff member finishes talking; used by
 *  briefing.mjs to add their report row to ONE BRIEFING before the decision. */
import maplibregl from 'maplibre-gl';

export const DRILL_WORDS = {
  driver:  'Driver says the bus is not ready to go and expects to return about twenty minutes late.',
  depot:   'Depot says a standby bus with a driver is likely available for route 310, but not fully confirmed. They estimate it could be ready in about fifteen minutes, though that number is a guess.',
  station: 'Station supervisor says the departure board can be checked and it is still showing the old time, not an updated one.',
  planning:'Planner recommends yes, route 310 at 18:00 should go on the timetable-review list.',
  controller:'I choose: send the standby bus.',
};

// Illustrative positions (not from GPS/roster; labelled as such), set around the alert in degrees [lon, lat].
// They are spread wide enough that, once the map fits them (fitPeople), no two people share screen space.
// The driver is the stalled bus's driver, so sits on the alert, lifted clear of the stall ring by DRIVER_LIFT.
const SPREAD = {
  driver:     [ 0.000,  0.000],
  depot:      [ 0.075,  0.020], // east
  station:    [-0.055, -0.045], // south-west
  planning:   [ 0.050, -0.045], // south-east
  controller: [-0.035,  0.070], // north-west
};
const DRIVER_LIFT = 26; // px: stall ring is 32 px and pulses to 1.4x, so its top reaches 22 px above the bus
const ILLUSTRATIVE = {driver:'on route 310 (illustrative)', depot:'illustrative location',
  station:'illustrative location', planning:'illustrative location', controller:'illustrative location'};
const LABEL = {driver:'Driver', depot:'Depot', station:'Station',
  planning:'Planning desk', controller:'Duty controller'};
const ICON = {driver:'driver', depot:'depot', station:'station', planning:'planning', controller:'controller'};
const TALK_DELAY_MS = {driver:0, depot:800, station:1600, planning:2400}; // stagger per role

function makeEl(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
}
function makeMarkerEl(role) {
  const wrap = makeEl('div','theatre-marker');
  wrap.dataset.person = role; wrap.dataset.state = 'hidden';
  // Ring contains the icon (flex-centered; no position:absolute needed)
  const ring = makeEl('div','marker-ring'); ring.setAttribute('aria-hidden','true');
  const img = document.createElement('img');
  img.src = `icons/${ICON[role]}.svg`; img.alt = ''; img.width = 44; img.height = 44;
  ring.append(img);
  // Label: only the role name. Illustrative note moved to the shared map legend.
  const lbl = makeEl('div','marker-label');
  const name = makeEl('span','marker-name', LABEL[role]);
  lbl.append(name);
  const wave = makeEl('div','voice-wave'); wave.setAttribute('aria-hidden','true');
  for (let i=0;i<5;i++) wave.append(document.createElement('span'));
  const bubble = makeEl('div','speech-bubble');
  bubble.setAttribute('role','log'); bubble.setAttribute('aria-live','polite');
  // No per-marker source-note; shared legend (#theatre-legend) carries the label.
  wrap.append(ring, lbl, wave, bubble);
  return wrap;
}

function streamWords(bubble, text, reduced) {
  // Visual word-by-word stream. State transitions (reported, onRoleTalked) are
  // driven by a separate later() call in startStaffCalls at the same scheduler
  // depth as the talking timer; this lets them fire within one Playwright
  // fake-clock fast_forward regardless of how many word timeouts are queued.
  if (reduced.matches) { const w = text.split(' '); bubble.textContent = (w.length > 10 ? '… ' : '') + w.slice(-10).join(' '); return; }
  const words = text.split(' ');
  for (let i = 0; i < words.length; i++) {
    setTimeout(() => { const shown = words.slice(Math.max(0, i - 9), i + 1).join(' '); bubble.textContent = (i > 9 ? '… ' : '') + shown; }, (i + 1) * 180);
  }
}

/** Collision avoidance for marker labels (deferred one tick after state changes).
 *  Runs 3 iterative repulsion passes so overlapping labels spread apart horizontally.
 *  Uses getBoundingClientRect() which forces a synchronous layout on each call.
 *  Uses setTimeout(fn,1) rather than requestAnimationFrame so Playwright's fake clock
 *  can fire it in tests with a small fast_forward (rAF is not clock-controlled). */
function resolveMarkerLabelCollisions(markers) {
  setTimeout(() => {
    const items = [];
    for (const m of Object.values(markers)) {
      if (!m.added) continue;
      const st = m.el.dataset.state;
      if (['hidden','calling'].includes(st)) continue; // the only states whose name is not shown
      const lbl = m.el.querySelector('.marker-label');
      if (lbl) items.push({ lbl, dx: 0 });
    }
    if (items.length < 2) return;
    for (const it of items) { it.lbl.style.transform = ''; it.dx = 0; }
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < items.length; i++) {
        for (let j = i + 1; j < items.length; j++) {
          const a = items[i].lbl.getBoundingClientRect();
          const b = items[j].lbl.getBoundingClientRect();
          const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
          const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          if (ox > 1 && oy > 1) {
            const push = ox / 2 + 5;
            const aCX = (a.left + a.right) / 2, bCX = (b.left + b.right) / 2;
            if (aCX <= bCX) { items[i].dx -= push; items[j].dx += push; }
            else            { items[i].dx += push; items[j].dx -= push; }
            items[i].lbl.style.transform = `translateX(${items[i].dx}px)`;
            items[j].lbl.style.transform = `translateX(${items[j].dx}px)`;
          }
        }
      }
    }
  });
}

export function mountTheatre(map, alert, onRoleTalked, setFocus = () => {}) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const markers = {};
  const legend = document.getElementById('theatre-legend');
  let lastPhase = null, lastRoles = {}, theatreTimers = [], panDone = false, followMap = null, settleMap = null;

  const LOCS = Object.fromEntries(Object.entries(SPREAD).map(([r, [dx, dy]]) => [r, [alert.lon + dx, alert.lat + dy]]));
  for (const role of Object.keys(LOCS)) {
    const el = makeMarkerEl(role);
    const mk = new maplibregl.Marker({element: el, anchor: 'bottom', offset: role === 'driver' ? [0, -DRIVER_LIFT] : [0, 0]})
      .setLngLat(LOCS[role]);
    markers[role] = {el, mk, added: false};
  }
  // Re-place the speaking person's bubble whenever the map moves (the fit animation, or a presenter dragging).
  function follow() {
    if (followMap) return;
    // The bubble follows every frame. The controller's nudge waits for the camera to settle: re-measuring it
    // on every frame let the icon hop between spots mid-animation.
    followMap = () => { if (speaking) placeBubble(speaking); };
    settleMap = () => { if (markers.controller.added) clearControllerSpot(); if (speaking) placeBubble(speaking); };
    map.on('move', followMap); map.on('moveend', settleMap);
  }

  function show(role) {
    const m = markers[role];
    if (!m.added) {
      m.mk.addTo(map); m.added = true;
      if (legend) legend.hidden = false; // reveal shared legend on first marker
    }
    // Only set to 'calling' if the marker is still hidden; a marker that reached
    // 'decided' (controller) must not regress when relaying starts.
    if (m.el.dataset.state === 'hidden') m.el.dataset.state = 'calling';
  }
  // Only the person speaking right now shows a bubble; their full words are in the briefing panel.
  let speaking = null;
  function setState(role, state) {
    markers[role].el.dataset.state = state;
    if (state === 'talking' || state === 'decided') {
      if (speaking && speaking !== role && markers[speaking]) delete markers[speaking].el.dataset.speaking;
      speaking = role; markers[role].el.dataset.speaking = '1';
      setTimeout(() => placeBubble(role), 1);
    } else if (speaking === role) { delete markers[role].el.dataset.speaking; speaking = null; }
  }
  function bubble(role) { return markers[role].el.querySelector('.speech-bubble'); }
  // The bubble's final box (260 x 64 px) is tried above, right, below and left of the controller;
  // the first side that touches no other marker wins. Marker positions depend on the map, so no fixed side is safe.
  // The control centre's position is illustrative, so if its icon lands on another person's marker
  // it is nudged (screen offset only) to the nearest clear spot.
  function clearControllerSpot() {
    const m = markers.controller; m.mk.setOffset([0, 0]);
    const others = Object.entries(markers).filter(([r, o]) => r !== 'controller' && o.added && o.el.isConnected)
      .map(([, o]) => o.el.getBoundingClientRect());
    const c = m.el.getBoundingClientRect();
    const stage = (m.el.closest('.map-stage') || document.body).getBoundingClientRect();
    const note = document.getElementById('map-note');
    const topLimit = note && note.offsetWidth ? note.getBoundingClientRect().bottom + 4 : stage.top + 4;
    const onMap = (dx, dy) => c.left + dx >= stage.left + 4 && c.right + dx <= stage.right - 4 && c.top + dy >= topLimit && c.bottom + dy <= stage.bottom - 4;
    const clear = (dx, dy) => onMap(dx, dy) && !others.some(o => c.left + dx < o.right && c.right + dx > o.left && c.top + dy < o.bottom && c.bottom + dy > o.top);
    if (clear(0, 0)) return;
    for (const d of [70, 110, 150]) for (const [dx, dy] of [[d,0],[0,-d],[-d,0],[0,d],[d,-d],[-d,-d],[d,d],[-d,d]])
      if (clear(dx, dy)) { m.mk.setOffset([dx, dy]); return; }
  }
  function placeControllerBubble() { placeBubble('controller'); }
  function placeBubble(role) {
    if (!markers[role]) return;
    const host = markers[role].el, b = bubble(role);
    if (!host || !b) return;
    const c = host.getBoundingClientRect(), W = 260, H = 64;
    const frame = (host.closest('.map-stage') || document.body).getBoundingClientRect();
    const others = Object.entries(markers).filter(([r, m]) => r !== role && m.added && m.el.isConnected)
      .map(([, m]) => m.el.getBoundingClientRect());
    // Other text on the map that the bubble must not cover.
    for (const sel of ['.stall-label', '.stall-ring', '#map-note', '#theatre-legend', '.map-credit']) {
      const e = document.querySelector(sel);
      if (e && !e.hidden && e.offsetWidth) others.push(e.getBoundingClientRect());
    }
    const overlap = (l, t) => others.reduce((sum, o) =>
      sum + Math.max(0, Math.min(l + W, o.right) - Math.max(l, o.left)) * Math.max(0, Math.min(t + H, o.bottom) - Math.max(t, o.top)), 0);
    const inside = (l, t) => l >= frame.left + 4 && l + W <= frame.right - 4 && t >= frame.top + 4 && t + H <= frame.bottom - 4;
    // Candidates, nearest first: each side of the controller at growing distances, then the map's corners and edges.
    const cand = [];
    for (const gap of [8, 56, 112, 168, 240]) {
      cand.push([c.left + c.width/2 - W/2, c.top - gap - H], [c.right + gap, c.top + c.height/2 - H/2],
                [c.left + c.width/2 - W/2, c.bottom + gap], [c.left - gap - W, c.top + c.height/2 - H/2]);
    }
    const fx = [frame.left + 12, frame.left + frame.width/2 - W/2, frame.right - 12 - W];
    const fy = [frame.top + 12, frame.top + frame.height/2 - H/2, frame.bottom - 12 - H];
    for (const y of fy) for (const x of fx) cand.push([x, y]);
    let best = null;
    for (const [l, t] of cand) {
      if (!inside(l, t)) continue;
      const cost = overlap(l, t);
      if (!best || cost < best.cost) best = {l, t, cost};
      if (cost === 0) break;
    }
    if (!best) { // map smaller than any candidate: pin to the top-right corner rather than leave it off-screen
      best = {l: Math.max(frame.left + 4, frame.right - 4 - W), t: frame.top + 4};
    }
    host.dataset.bubbleSide = 'free';
    Object.assign(b.style, {left: (best.l - c.left) + 'px', top: (best.t - c.top) + 'px', right: 'auto', bottom: 'auto', transform: 'none'});
  }


  function clearTimers() { theatreTimers.forEach(clearTimeout); theatreTimers = []; } // the framing is reset only by reset()
  function later(fn, ms) { theatreTimers.push(setTimeout(fn, ms)); }

  // Fit all five people on screen. Padding is the room each marker needs: markers hang ABOVE their point
  // (ring, name, voice bars, up to ~135 px for the lifted driver), are 140 px wide, and must clear the
  // map note at the top and the legend at the bottom. The zoom therefore grows with the map, and so does
  // the spacing between people, instead of a fixed zoom that crowds them on a small screen.
  function frame(duration) {
    const note = document.getElementById('map-note');
    const top = (note && note.offsetWidth ? note.offsetTop + note.offsetHeight : 0) + 140;
    const pts = Object.values(LOCS);
    const lons = pts.map(p => p[0]), lats = pts.map(p => p[1]);
    map.fitBounds([[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]],
      {padding: {top, bottom: 64, left: 90, right: 90}, maxZoom: 13, duration,
       easing: t => t < 0.5 ? 2*t*t : -1+(4-2*t)*t});
  }
  function panToIncident() {
    if (panDone) return;
    panDone = true;
    frame(reduced.matches ? 0 : 1200);
    setFocus(() => frame(0)); // a resize re-frames the people instead of resetting to the whole network
  }

  // Show four staff in calling state, then stagger their talking.
  // Called at 'unacknowledged' so reports fly into ONE BRIEFING BEFORE the decision.
  //
  // Two later() calls per role, both scheduled here (same depth as the lifecycle tick
  // that calls us). This means both fire within a single Playwright fake-clock
  // fast_forward — word timeouts inside streamWords can't cascade through the fake
  // clock, so the state transition must NOT live inside the streamWords callback.
  function startStaffCalls() {
    panToIncident();
    follow();
    for (const role of ['driver','depot','station','planning']) show(role);
    for (const role of ['driver','depot','station','planning']) {
      const delay = TALK_DELAY_MS[role];
      // Talking: show voice-wave and start visual word stream.
      later(() => {
        if (markers[role].el.dataset.state === 'calling') {
          setState(role, 'talking');
          streamWords(bubble(role), DRILL_WORDS[role], reduced);
        }
      }, delay + 200);
      // Reported: fires after the last word would have finished streaming.
      // Scheduled at the same depth as the talking timer so it fires within
      // one fast_forward call in tests (depth-1 within-range timer).
      const wordMs = DRILL_WORDS[role].split(' ').length * 180;
      later(() => {
        if (markers[role].el.dataset.state === 'talking') {
          setState(role, 'reported');
          const row = document.querySelector(`#calls span[data-role="${role}"][data-status="waiting"]`);
          if (row) { row.dataset.reported = '1'; row.textContent = 'Reported'; }
          if (onRoleTalked) onRoleTalked(role);
          resolveMarkerLabelCollisions(markers);
        }
      }, delay + 200 + wordMs + 50);
    }
  }

  function onState(state) {
    const phase = state.phase;

    // unacknowledged: staff appear in calling state; staggered talking starts.
    // All reports land in ONE BRIEFING BEFORE the duty controller is called.
    if (phase === 'unacknowledged' && lastPhase !== 'unacknowledged') {
      clearTimers();
      startStaffCalls();
    }

    // decided: cancel any pending talking timers (quick-decide path), then show controller.
    if (phase === 'decided' && lastPhase !== 'decided') {
      clearTimers();
      if (!markers.controller.added) { markers.controller.mk.addTo(map); markers.controller.added = true; }
      setState('controller', 'decided');
      clearControllerSpot();
      streamWords(bubble('controller'), DRILL_WORDS.controller, reduced);
      placeControllerBubble();
      // Marker screen positions change whenever the map moves (the fit may still be running), so re-place each time.
      panToIncident(); follow();
    }

    // Relay sweep: lifecycle role statuses drive reported/calling → sent → received.
    for (const role of ['driver','depot','station','planning']) {
      const rec = state.roles[role];
      const prev = lastRoles[role]?.status;
      if (rec.status === 'sent' && prev !== 'sent' && prev !== 'received') {
        later(() => {
          if (markers[role].el.dataset.state !== 'received') setState(role, 'sent');
        }, 200);
      }
      if (rec.status === 'received' && prev !== 'received') {
        later(() => setState(role, 'received'), 150);
      }
    }

    lastPhase = phase;
    lastRoles = structuredClone(state.roles);
  }

  function reset() {
    clearTimers();
    if (followMap) { map.off('move', followMap); map.off('moveend', settleMap); followMap = settleMap = null; }
    setFocus(null); panDone = false;
    if (speaking && markers[speaking]) delete markers[speaking].el.dataset.speaking;
    speaking = null;
    for (const role of Object.keys(markers)) {
      const m = markers[role];
      if (m.added) { m.mk.remove(); m.added = false; }
      m.el.dataset.state = 'hidden';
      bubble(role).textContent = '';
    }
    lastPhase = null; lastRoles = {};
  }

  return {onState, reset};
}
