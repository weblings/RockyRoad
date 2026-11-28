/* Desktop Setup hub mock (RockyRoad-mie). Static: agrees layout and content, not focus or keyboard behaviour. */
(function () {
  var P = '../../../../public/';
  var S = { win: '1280x800', card: '360', slot: 'fixed', zoom: 'auto' };

  function img(n) { return '<img src="' + P + n + '.svg" alt="">'; }
  function btn(cls, label, icon) { return '<button class="btn ' + cls + '" type="button">' + (icon ? img(icon) : '') + '<span>' + label + '</span></button>'; }
  function back(label) { return '<button class="btn btn-dark back" type="button">' + img('back-arrow') + '<span>' + label + '</span></button>'; }

  function dd(label, items, cur) {
    var menu = items ? '<div class="menu">' + items.map(function (x) { return '<div class="' + (x === cur ? 'sel' : '') + '">' + x + '</div>'; }).join('') + '</div>' : '';
    return '<div class="dd' + (items ? ' open' : '') + '"><div class="trig"><span>' + label + '</span>' + img(items ? 'chevron-up' : 'chevron-down') + '</div>' + menu + '</div>';
  }

  function card(title, line, button) {
    return '<div class="card">' + (title ? '<div class="t">' + title + '</div>' : '') +
      (line ? '<div class="l">' + line + '</div>' : '') + (button ? btn('btn-light', button) : '') + '</div>';
  }

  function mark(kind) {
    var c = kind === 'todo' ? '#8b8b8b' : '#fff';
    return '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="none" stroke="' + c + '" stroke-width="1.5"/>' +
      (kind === 'done' ? '<path d="M4.8 8.3l2.2 2.2 4.2-4.4" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>' : '') + '</svg>';
  }
  function step(kind, text) { return '<div class="step ' + kind + '">' + mark(kind) + '<span>' + text + '</span></div>'; }

  function checklist(state) {
    var c = state === 'connect';
    return '<div class="card list">' + (c ? '<div class="req">Needs a MIDI keyboard and USB cable.</div>' : '') +
      '<div class="steps">' + step(c ? 'cur' : 'done', 'Connect keyboard') + (c ? '<div class="sub">Plug it in with the cable.</div>' : '') +
      step(c ? 'todo' : state === 'press' ? 'cur' : 'done', 'Press any key') +
      (state === 'press' ? '<div class="sub">Checking it sends notes.</div>' : '') + '</div></div>';
  }

  function micCard(menu) {
    var devs = ['MacBook Pro Microphone', 'USB Audio Device'];
    return '<div class="card mic"><div class="mic-row"><span class="lbl">Mic</span>' +
      dd('USB Audio Device', menu ? devs : null, 'USB Audio Device') + '<div class="meter"><i></i></div></div>' +
      '<div class="mic-row"><span class="lbl">Gain</span><div class="slider"><div class="tr"></div><div class="th"></div></div><span class="gain-val">6×</span></div></div>';
  }

  // Shared by both Play buttons. Only the question and the first button differ.
  function notReady(name, question, first) {
    return '<div class="scrim"><div class="card modal"><div class="t">' + name + ' isn’t ready</div><div class="l">' + question + '</div>' +
      '<div class="bar">' + first + btn('btn-light', 'Play', 'play-icon') + '</div></div></div>';
  }

  function size() { var a = S.win.split('x'); return { w: +a[0], h: +a[1] }; }
  function win(inner) {
    var s = size(), cls = s.h <= 700 ? ' short' : '';
    if (s.h <= 480) cls += ' tiny';
    return '<div class="win' + cls + '" style="width:' + s.w + 'px;height:' + s.h + 'px;--card:' + S.card + 'px">' + inner + '</div>';
  }

  function song(name) {
    var modal = name ? notReady(name, 'Set up, or play unscored?', btn('btn-dark', 'Setup', 'setup-icon')) : '';
    return win('<div class="screen">' + back('Library') + '<div class="column"><div class="song-head"><div class="art"></div><div><div class="song-name">tkm</div>' +
      '<div class="artist">boy pablo</div></div></div><div class="actions">' + btn('btn-dark btn-lg', 'Setup', 'setup-icon') + btn('btn-light btn-lg', 'Play', 'play-icon') + '</div></div></div>' + modal);
  }

  function setup(input, body, o) {
    o = o || {};
    var modal = o.modal ? notReady(o.modal, 'Play without scoring?', btn('btn-dark', 'Fix')) : '';
    return win('<div class="screen' + (S.slot === 'fixed' ? ' fixed' : '') + '">' + back('Song') + '<div class="column">' +
      '<div class="in-row"><span class="lbl">Input</span>' + dd(input, o.menu ? ['None', 'Mic', 'MIDI'] : null, input) + '</div>' +
      '<div class="mid">' + body + '</div><div class="actions">' + btn('btn-light btn-lg', 'Play', 'play-icon') + '</div></div></div>' + modal);
  }

  var NONE = card('', 'Scoring is disabled');
  function asking(n) { return card('Waiting for ' + n + ' access', 'Tap Allow if the browser asks.'); }
  function needed(n) { return card(n + ' permission needed', '', 'Allow ' + n); }
  function blocked(n, what) { return card(n + ' blocked for this site', 'Click the icon by the address and allow ' + what + '.'); }
  function f(input, body, o) { return function () { return setup(input, body(), o); }; }
  function k(html) { return function () { return html; }; }

  // id, group, title, note, html builder
  var F = [
    ['song', 'Song page and Setup', 'Song page, Keys', 'Setup takes the secondary slot. Play never prompts.', function () { return song(); }],
    ['none', 'Song page and Setup', 'Input None', 'Default. No permission request.', f('None', k(NONE))],
    ['input-menu', 'Song page and Setup', 'Input menu open', 'Picking Mic or MIDI prompts right away if permission is needed.', f('None', k(NONE), { menu: true })],

    ['midi-asking', 'MIDI permission', 'Asking', 'Shown while the browser prompt is open. Play stays usable.', f('MIDI', k(asking('MIDI')))],
    ['midi-needed', 'MIDI permission', 'Not allowed yet', 'Dismissed or expired. The button makes the request.', f('MIDI', k(needed('MIDI')))],
    ['midi-blocked', 'MIDI permission', 'Blocked', 'Wording per browser is not written yet.', f('MIDI', k(blocked('MIDI', 'MIDI')))],
    ['midi-unsupported', 'MIDI permission', 'Unsupported', 'Only when the browser has no Web MIDI.', f('MIDI', k(card('MIDI isn’t available', 'Try Chrome or Edge.')))],

    ['midi-connect', 'MIDI checklist', 'Connect', 'No keyboard attached.', f('MIDI', function () { return checklist('connect'); })],
    ['midi-press', 'MIDI checklist', 'Press a key', 'Opens here when a keyboard is already attached.', f('MIDI', function () { return checklist('press'); })],
    ['midi-done', 'MIDI checklist', 'Done', 'Stays until Play.', f('MIDI', function () { return checklist('done'); })],

    ['mic-asking', 'Mic permission', 'Asking', 'Same shape as MIDI.', f('Mic', k(asking('mic')))],
    ['mic-needed', 'Mic permission', 'Not allowed yet', 'Same shape as MIDI.', f('Mic', k(card('Mic permission needed', '', 'Allow Mic')))],
    ['mic-blocked', 'Mic permission', 'Blocked', 'Same shape as MIDI.', f('Mic', k(blocked('Mic', 'the mic')))],

    ['mic-ready', 'Mic ready and problems', 'Ready', 'Ready once the mic opens. The meter shows it hears you.', f('Mic', function () { return micCard(false); })],
    ['mic-devices', 'Mic ready and problems', 'Device menu open', 'Lists the inputs and marks the active one.', f('Mic', function () { return micCard(true); })],
    ['mic-os', 'Mic ready and problems', 'Blocked by the computer', 'Detection is untested.', f('Mic', k(card('Mic is off for your browser', 'Turn it on in system settings.')))],
    ['mic-none', 'Mic ready and problems', 'No mic', 'Updates when one is plugged in.', f('Mic', k(card('No mic found', 'Plug one in.')))],
    ['mic-busy', 'Mic ready and problems', 'Busy', 'Retry reopens the mic.', f('Mic', k(card('Mic couldn’t start', 'Close other apps using it.', 'Retry')))],

    ['song-modal-midi', 'Play while not ready', 'Song page, MIDI', 'Saved input isn’t ready. Setup opens Setup, Play runs unscored. Never shown for None.', function () { return song('MIDI'); }],
    ['song-modal-mic', 'Play while not ready', 'Song page, mic', 'Same modal with the name swapped.', function () { return song('Mic'); }],
    ['modal-midi', 'Play while not ready', 'Setup, MIDI', 'From Setup’s Play. Fix stays, Play runs unscored and keeps the Input.', f('MIDI', function () { return checklist('press'); }, { modal: 'MIDI' })],
    ['modal-mic', 'Play while not ready', 'Setup, mic', 'Same modal with the name swapped.', f('Mic', k(blocked('Mic', 'the mic')), { modal: 'Mic' })]
  ];

  var SW = [
    ['win', 'Window', [['1920x1080', '1920 x 1080'], ['1280x800', '1280 x 800'], ['1024x640', '1024 x 640'], ['844x390', '844 x 390'], ['390x740', '390 x 740']]],
    ['card', 'Card width', [['312', '312 (Song column)'], ['360', '360'], ['480', '480'], ['640', '640']]],
    ['slot', 'Card area', [['fixed', 'Fixed height, Play stays put'], ['hug', 'Hugs the card']]],
    ['zoom', 'Zoom', [['auto', 'Fit'], ['0.5', '50%'], ['1', '100%']]]
  ];

  var strip = document.getElementById('strip'), stage = document.getElementById('stage');
  function groups() {
    var g = [];
    F.forEach(function (x) { var y = g.filter(function (z) { return z[0] === x[1]; })[0]; if (!y) g.push(y = [x[1], []]); y[1].push(x); });
    return g;
  }
  function drawStrip(cur) {
    var h = '<div class="mk-group"><b>Frames</b><a href="#all"' + (cur === 'all' ? ' class="on"' : '') + '>All</a></div>';
    groups().forEach(function (g) {
      h += '<div class="mk-group"><b>' + g[0] + '</b>' + g[1].map(function (x) { return '<a href="#' + x[0] + '"' + (x[0] === cur ? ' class="on"' : '') + '>' + x[2] + '</a>'; }).join('') + '</div>';
    });
    h += '<div class="mk-group mk-decisions"><b>View</b>' + SW.map(function (s) {
      return '<label>' + s[1] + '<select data-k="' + s[0] + '">' + s[2].map(function (o) { return '<option value="' + o[0] + '"' + (S[s[0]] === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label>';
    }).join('') + '</div>';
    strip.innerHTML = h;
  }
  function fr(x) {
    return '<section class="fr" id="f-' + x[0] + '">' + x[4]() + '<div class="cap"><b>' + x[2] + '</b>. ' + x[3] + '<span class="fit"></span></div></section>';
  }
  // Fit scales one frame to the viewport, or two to a row in the All view.
  function scale(single) {
    if (S.zoom !== 'auto') return +S.zoom;
    var s = size(), w = stage.clientWidth - 32;
    if (single) return Math.min(1, w / s.w, (window.innerHeight - strip.offsetHeight - 80) / s.h);
    return Math.min(1, (w - 24) / 2 / s.w);
  }
  function render() {
    var cur = (location.hash || '#all').slice(1);
    var one = F.filter(function (x) { return x[0] === cur; })[0];
    drawStrip(one ? cur : 'all');
    stage.className = one ? 'single' : '';
    stage.innerHTML = one ? fr(one) :
      '<p class="mk-note">Static mock of the desktop Keys Setup screens. Layout and content only, no focus or keyboard behaviour. Copy is not locked.</p>' +
      groups().map(function (g) { return '<div class="mk-sect"><h2>' + g[0] + '</h2><div class="mk-grid">' + g[1].map(fr).join('') + '</div></div>'; }).join('');
    var z = scale(!!one);
    stage.querySelectorAll('.fr').forEach(function (s) {
      var sc = s.querySelector('.screen'), over = sc.scrollHeight - sc.clientHeight;
      if (over > 0) s.querySelector('.fit').textContent = 'Scrolls by ' + over + ' px at this window size';
      s.querySelector('.win').style.setProperty('--z', z);
      s.querySelector('.cap').style.width = Math.max(240, size().w * z) + 'px';
    });
    window.scrollTo(0, 0);
  }
  strip.addEventListener('change', function (e) {
    var key = e.target.getAttribute('data-k'); if (!key) return;
    S[key] = e.target.value; render();
  });
  window.addEventListener('hashchange', render);
  // ?win=390x740&card=480 presets the switches.
  new URLSearchParams(location.search).forEach(function (v, key) { if (key in S) S[key] = v; });
  render();
})();
