/* Desktop Setup hub mock (RockyRoad-mie). Static: agrees layout and content, not focus or keyboard behaviour.
   Each frame is an iframe sized like the chosen viewport, so desktop.css media queries apply for real. */
(function () {
  var P = '../../../../public/';
  var VPS = {
    wide: { w: 1280, h: 800, z: 0.5, name: 'Wide 1280x800 (shown at 50%)' },
    portrait: { w: 360, h: 640, z: 1, name: 'Phone portrait 360x640' },
    landscape: { w: 568, h: 320, z: 1, name: 'Phone landscape 568x320' }
  };
  var S = { vp: 'wide', short: 'on', act: 'bottom', song: 'today', icon: 'setup-icon' };

  function img(n, c) { return '<img class="' + (c || '') + '" src="' + P + n + '.svg" alt="" width="16" height="16">'; }
  function mk(kind) {
    var c = kind === 'todo' ? '#8b8b8b' : '#fff';
    return '<svg class="mk" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="none" stroke="' + c + '" stroke-width="1.5"/>' +
      (kind === 'done' ? '<path d="M4.8 8.3l2.2 2.2 4.2-4.4" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>' : '') + '</svg>';
  }
  var LOCK = '<img class="su-lock" src="settings-switch.svg" alt="site settings icon">';

  function dd(label, items, sel, cls) {
    var menu = items ? '<div class="dropdown-menu">' + items.map(function (x) {
      return '<button class="dropdown-option' + (x === sel ? ' selected' : '') + '" type="button">' + x + '</button>';
    }).join('') + '</div>' : '<div class="dropdown-menu"></div>';
    return '<div class="dropdown ' + (cls || 'dropdown-fill') + (items ? ' open' : '') + '"><button class="dropdown-trigger" type="button"><span class="dropdown-label">' + label +
      '</span><img class="dropdown-chevron" src="' + P + 'chevron-down.svg" alt=""></button>' + menu + '</div>';
  }
  function back(label) { return '<button class="btn btn-dark pre-back" type="button">' + BACK_SVG + '<span>' + label + '</span></button>'; }

  function songHeader() {
    return '<div class="pre-header"><div class="pre-art"><div class="pre-art-placeholder"></div></div>' +
      '<div class="pre-header-text"><div class="pre-song-name">tkm</div><div class="pre-artist-name">boy pablo</div></div></div>';
  }

  // ── Song page ──
  function songPage(part) {
    return '<div class="pre-screen">' + back('Library') + '<div class="pre-content">' + songHeader() +
      '<div class="dropdown-row"><div class="dropdown-row-item">' + dd(part) + '</div><div class="dropdown-row-item">' + dd('Normal') + '</div></div>' +
      '<div class="pre-action-row"><button class="btn btn-dark btn-lg pre-tune-btn">' + (S.icon !== 'setup-icon' ? '<img src="' + S.icon + '.svg" alt="" width="16" height="16">' : '<img src="setup-icon-old.svg" alt="" width="16" height="16">') + '<span>Setup</span></button>' +
      '<button class="btn btn-light btn-lg pre-play-btn">&#9654; Play</button></div></div></div>';
  }

  // ── Setup cards ──
  function warn(title, lines, btn) {
    return '<div class="su-card"><span class="su-title">' + title + '</span>' + lines.map(function (l) { return '<span class="su-line">' + l + '</span>'; }).join('') +
      (btn ? '<button class="btn btn-light" type="button">' + btn + '</button>' : '') + '</div>';
  }
  function blocked(what) {
    return warn(what + ' blocked for this site', ['Click the site settings icon ' + LOCK + ' in the address bar,', 'set ' + what + ' to Allow.', 'This page updates on its own.']);
  }
  function micCard(o) {
    var tune = o.part === 'guitar' ? '<div class="su-microw"><button class="btn btn-dark su-tune" type="button">' + img('tune-icon') + '<span>Tune</span></button></div>' : '';
    return '<div class="su-card"><div class="su-microw"><span class="su-lbl">Mic</span><select class="tuner-select"><option>Default mic</option></select>' +
      '<div class="tuner-meter"><div class="tuner-meter-fill" style="height:55%;background:#44CC44"></div></div></div>' +
      '<div class="su-microw"><span class="su-lbl">Gain</span><input type="range" class="tuner-gain-slider" min="1" max="24" value="6" style="--slider-percent:21.7%"><span id="tuner-gain-val">6\u00d7</span></div>' + tune + '</div>';
  }
  function checklist(state) {
    var req = state === 'connect' ? '<span class="su-line">Needs a MIDI keyboard and USB-C cable.</span>' : '';
    var a = state === 'connect' ? 'cur' : 'done';
    var b = state === 'connect' ? 'todo' : state === 'press' ? 'cur' : 'done';
    function step(kind, t, sub) { return '<div class="su-step ' + (kind === 'todo' ? 'todo' : '') + '">' + mk(kind) + '<span class="tx">' + t + (sub ? '<span class="sb">' + sub + '</span>' : '') + '</span></div>'; }
    return '<div class="su-card">' + req + step(a, 'Connect keyboard', state === 'connect' ? 'Plug it in with the cable.' : '') +
      step(b, 'Press any key', state === 'press' ? 'Checking it sends notes.' : '') + '</div>';
  }
  function modal(name) {
    return '<div class="su-scrim"><div class="su-modal"><span class="su-title">' + name + ' isn\u2019t ready</span><span class="su-line">Skip scoring?</span>' +
      '<div class="bar"><button class="btn btn-dark" type="button">Fix</button><button class="btn btn-light" type="button">Skip</button></div></div></div>';
  }

  function setup(o) {
    var items = o.part === 'keys' ? ['None', 'Mic', 'MIDI'] : ['None', 'Mic'];
    var cur = { none: 'None', mic: 'Mic', midi: 'MIDI' }[o.input];
    var card = '';
    if (o.input === 'none') card = '<div class="su-card"><span class="su-title">Scoring is disabled</span></div>';
    else if (o.input === 'mic') {
      card = o.state === 'prompt' ? warn('Mic permission needed', ['Your browser asks when you continue.'], 'Request mic')
        : o.state === 'blocked' ? blocked('Mic') : micCard(o);
    } else {
      card = o.state === 'unsupported' ? warn('MIDI not supported', ['Use Chrome or Edge.'])
        : o.state === 'prompt' ? warn('MIDI permission needed', ['Your browser asks when you continue.'], 'Request MIDI')
        : o.state === 'blocked' ? blocked('MIDI') : checklist(o.state);
    }
    return '<div class="pre-screen su-screen">' + back('Song') + '<div class="pre-content"><div class="su-row"><span class="su-lbl">Input</span><div class="su-in">' +
      dd(cur, o.menu ? items : null, cur) + '</div></div>' + card +
      '<div class="pre-action-row"><button class="btn btn-light btn-lg pre-play-btn">&#9654; Play</button></div></div></div>' +
      (o.modal ? modal(o.modal) : '');
  }

  // ── Tuner screen (the real markup, static) ──
  function tuner() {
    var names = ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'], cols = ['#ff0000', '#ffff00', '#0099ff', '#ffa500', '#1acc00', '#cc00cc'];
    var chk = '<svg width="16" height="16" viewBox="0 0 32 32" aria-hidden="true"><path d="' + CHECK_PATH + '" fill="currentColor"/></svg>';
    return '<div class="tuner-screen"><div class="tuner-nav-bar">' + '<button class="btn btn-dark" type="button">' + BACK_SVG + '<span>Setup</span></button></div>' +
      '<div class="tuner-body"><div class="tuner-main" data-layout="large">' +
      '<div class="tuner-controls-row"><label class="tuner-ctrl-inline"><span class="tuner-ctrl-label-inline">Mic</span><select class="tuner-select"><option>Default mic</option></select>' +
      '<div class="tuner-meter"><div class="tuner-meter-fill" style="height:55%;background:#44CC44"></div></div></label>' +
      '<label class="tuner-ctrl-inline"><span class="tuner-ctrl-label-inline">Gain</span><input type="range" class="tuner-gain-slider" min="1" max="24" value="6" style="--slider-percent:21.7%"><span id="tuner-gain-val">6\u00d7</span></label></div>' +
      '<div class="tuner-canvas-wrap"><canvas id="tuner-canvas" width="960" height="540"></canvas><div class="tuner-boxes">' +
      '<div class="tuner-box tuner-box1" style="--string-color:#ff0000"><div class="tuner-box1-border"></div><div class="tuner-box1-wipe"></div><div class="tuner-box1-label">E2</div>' +
      '<div class="tuner-box1-lane"><div class="tuner-box1-track"><div class="tuner-box1-tick"></div></div></div></div>' +
      '<div class="tuner-box tuner-box2">' + names.map(function (n, i) {
        return '<div class="tuner-box2-col' + (i === 0 ? ' current' : '') + '" style="color:' + cols[i] + '"><svg class="tuner-check" viewBox="0 0 32 32"><path d="' + CHECK_PATH + '"/></svg><span class="tuner-box2-name">' + n + '</span><div class="tuner-box2-line"></div></div>';
      }).join('') + '</div></div></div>' +
      '<div class="tuner-actions-row"><button class="btn btn-dark btn-lg tuner-action-btn" type="button">' + REPLAY_SVG + '<span>Retune</span></button>' +
      '<button class="btn btn-light btn-lg tuner-action-btn" id="tuner-back" type="button">' + chk + '<span>Done</span></button></div></div></div></div>';
  }

  // Mirrors TunerScreen.applyLayout, plus a simplified canvas for the Large layout.
  var TUNER_JS = '(' + function (shortTier) {
    var body = document.querySelector('.tuner-body'); if (!body) return;
    var main = document.querySelector('.tuner-main');
    function apply() {
      var w = body.clientWidth - 32, h = body.clientHeight - 32, sh = shortTier && h < 380;
      var next = w >= 960 && h >= 760 ? 'large' : (w >= 560 || (sh && w >= 416)) ? 'medium' : 'narrow';
      main.setAttribute('data-layout', next); if (sh) main.setAttribute('data-short', ''); else main.removeAttribute('data-short');
    }
    apply(); window.addEventListener('resize', apply);
    var c = document.getElementById('tuner-canvas'), g = c.getContext('2d'), cols = ['#ff0000', '#ffff00', '#0099ff', '#ffa500', '#1acc00', '#cc00cc'];
    c.style.width = '960px'; c.style.height = '540px';
    g.fillStyle = '#1a1a1a'; g.fillRect(0, 0, 960, 540);
    cols.forEach(function (col, i) {
      var y = 90 + i * 70; g.fillStyle = col; g.globalAlpha = i === 0 ? 1 : 0.45; g.fillRect(120, y - 4, 660, 8);
      g.font = '600 20px sans-serif'; g.fillText(['E2', 'A2', 'D3', 'G3', 'B3', 'E4'][i], 820, y + 7);
    });
    g.globalAlpha = 1; g.fillStyle = '#fff'; g.fillRect(450, 70, 4, 44);
  } + ')';

  // Card-height gap variant: gap above the action row equals the None card's height, else one 16px padding.
  var ACT_JS = '(' + function () {
    var scr = document.querySelector('.pre-screen'), row = document.querySelector('.pre-action-row'); if (!scr || !row) return;
    var probe = document.createElement('div'); probe.className = 'su-card'; probe.style.cssText = 'position:absolute;visibility:hidden;width:300px';
    probe.innerHTML = '<span class="su-title">Scoring is disabled</span>'; document.getElementById('screen-container').appendChild(probe);
    var h = probe.offsetHeight; probe.remove();
    var g = parseFloat(getComputedStyle(row.parentNode).rowGap) || 0;
    row.style.marginTop = (h - g) + 'px';
    if (scr.scrollHeight > scr.clientHeight) row.style.marginTop = (16 - g) + 'px';
  } + ')()';

  function srcdoc(inner, isTuner) {
    return '<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="desktop.css"><link rel="stylesheet" href="setup.css"></head><body class="av-' + S.act + (S.song === 'compact' ? ' sc-compact' : '') + '">' +
      '<div id="screen-container">' + inner + '</div>' + (isTuner ? '<script>' + TUNER_JS + '(' + (S.short === 'on') + ')<\/script>' : '') +
      (S.act === 'cardgap' && !isTuner ? '<script>' + ACT_JS + '<\/script>' : '') + '</body></html>';
  }

  // id, group, title, note, builder, isTuner
  var F = [
    ['song-keys', 'Song page', 'Song page, Keys', 'Setup takes the Tune slot. Play never opens the modal from here. With an unready input it plays unscored.', function () { return songPage('Keys'); }],
    ['song-guitar', 'Song page', 'Song page, guitar', 'Same bar. Tune moves into Setup, so auto-tune on Play is dropped (decision).', function () { return songPage('Lead Guitar'); }],

    ['keys-none', 'Setup for Keys', 'Input None', 'One card, no permission. No Reposition on desktop, so the bar holds only Play, centered.', function () { return setup({ part: 'keys', input: 'none' }); }],
    ['keys-menu', 'Setup for Keys', 'Input menu open', 'Keys offers None, Mic and MIDI.', function () { return setup({ part: 'keys', input: 'mic', state: 'ready', menu: true }); }],
    ['keys-mic', 'Setup for Keys', 'Mic ready', 'Device, level and Gain, the tuner controls reused. Desktop has no requirements or headset cards.', function () { return setup({ part: 'keys', input: 'mic', state: 'ready' }); }],
    ['keys-mic-prompt', 'Setup for Keys', 'Mic: prompt', 'Request mic makes the call and nothing ends. Inline browser prompt.', function () { return setup({ part: 'keys', input: 'mic', state: 'prompt' }); }],
    ['keys-mic-blocked', 'Setup for Keys', 'Mic: blocked', 'Site settings icon steps. The card polls once a second and moves on when granted.', function () { return setup({ part: 'keys', input: 'mic', state: 'blocked' }); }],
    ['keys-midi-unsupported', 'Setup for Keys', 'MIDI: unsupported', 'No Web MIDI (Firefox). No button, nothing to request.', function () { return setup({ part: 'keys', input: 'midi', state: 'unsupported' }); }],
    ['keys-midi-prompt', 'Setup for Keys', 'MIDI: prompt', 'Request MIDI instead of Exit VR.', function () { return setup({ part: 'keys', input: 'midi', state: 'prompt' }); }],
    ['keys-midi-blocked', 'Setup for Keys', 'MIDI: blocked', 'Same wording pattern as the mic.', function () { return setup({ part: 'keys', input: 'midi', state: 'blocked' }); }],
    ['keys-midi-connect', 'Setup for Keys', 'MIDI: connect', 'Requirements line shows until a keyboard connects.', function () { return setup({ part: 'keys', input: 'midi', state: 'connect' }); }],
    ['keys-midi-press', 'Setup for Keys', 'MIDI: press a key', 'Opens here when a keyboard is already attached.', function () { return setup({ part: 'keys', input: 'midi', state: 'press' }); }],
    ['keys-midi-done', 'Setup for Keys', 'MIDI: done', 'Stays until Play so the success is visible.', function () { return setup({ part: 'keys', input: 'midi', state: 'done' }); }],
    ['keys-modal', 'Setup for Keys', 'Play with MIDI not ready', 'Only from Setup\u2019s Play. Fix stays, Skip plays unscored and keeps the saved Input.', function () { return setup({ part: 'keys', input: 'midi', state: 'press', modal: 'MIDI' }); }],

    ['guitar-none', 'Setup for guitar', 'Input None', 'Guitar offers None and Mic.', function () { return setup({ part: 'guitar', input: 'none' }); }],
    ['guitar-mic', 'Setup for guitar', 'Mic ready, with Tune', 'Tune is a normal button in the card. It opens the tuner screen.', function () { return setup({ part: 'guitar', input: 'mic', state: 'ready' }); }],
    ['guitar-mic-prompt', 'Setup for guitar', 'Mic: prompt', 'Same card as Keys.', function () { return setup({ part: 'guitar', input: 'mic', state: 'prompt' }); }],
    ['guitar-modal', 'Setup for guitar', 'Play with Mic not ready', 'Same modal, named for the input.', function () { return setup({ part: 'guitar', input: 'mic', state: 'prompt', modal: 'Mic' }); }],
    ['guitar-tuner', 'Setup for guitar', 'Tuner screen', 'The real tuner screen, kept as its own screen. Back reads Setup, the controls label reads Mic, Play becomes Done and returns to Setup. Canvas in Large is simplified.', function () { return tuner(); }, true]
  ];

  var stage = document.getElementById('stage'), strip = document.getElementById('strip');

  function render() {
    var vp = VPS[S.vp], hash = (location.hash || '#all').slice(1);
    var list = hash === 'all' ? F : F.filter(function (f) { return f[0] === hash; });
    if (!list.length) list = F;
    stage.className = hash === 'all' ? '' : 'single';
    var groups = [], seen = {};
    list.forEach(function (f) { if (!seen[f[1]]) { seen[f[1]] = []; groups.push([f[1], seen[f[1]]]); } seen[f[1]].push(f); });
    stage.innerHTML = '<p class="mk-note">Viewport: ' + vp.name + '. Frames are iframes of the real desktop CSS (snapshot in desktop.css), so media queries apply. Product styling for the Setup screen itself is proposed in setup.css.</p>' +
      groups.map(function (g) {
        return '<section class="mk-sect"><h2>' + g[0] + '</h2><div class="mk-grid">' + g[1].map(function (f) {
          return '<div class="fr" id="' + f[0] + '"><div class="vp" style="width:' + vp.w * vp.z + 'px;height:' + vp.h * vp.z + 'px"><iframe data-id="' + f[0] + '" style="width:' + vp.w + 'px;height:' + vp.h + 'px;transform:scale(' + vp.z + ')"></iframe></div>' +
            '<div class="cap" style="width:' + Math.max(vp.w * vp.z, 300) + 'px"><b>' + f[2] + '</b><br>' + f[3] + '<span class="fit"></span></div></div>';
        }).join('') + '</div></section>';
      }).join('');
    [].forEach.call(stage.querySelectorAll('iframe'), function (ifr) {
      var f = F.filter(function (x) { return x[0] === ifr.dataset.id; })[0];
      ifr.onload = function () { measure(ifr, f, vp); };
      ifr.srcdoc = srcdoc(f[4](), f[5]);
    });
    [].forEach.call(strip.querySelectorAll('a'), function (a) { a.classList.toggle('on', a.getAttribute('href') === '#' + hash); });
  }

  function measure(ifr, f, vp) {
    try {
      var d = ifr.contentDocument, scr = d.querySelector('.pre-screen') || d.querySelector('.tuner-body');
      var btn = d.querySelector('.pre-play-btn') || d.getElementById('tuner-back');
      var over = scr.scrollHeight - scr.clientHeight, bottom = Math.round(btn.getBoundingClientRect().bottom);
      var extra = f[5] ? ' layout ' + d.querySelector('.tuner-main').getAttribute('data-layout') + (d.querySelector('.tuner-main').hasAttribute('data-short') ? ' + short' : '') + ',' : '';
      var cap = ifr.closest('.fr');
      cap.querySelector('.fit').textContent = (f[5] ? 'Done' : 'Play') + ' bottom ' + bottom + ' of ' + vp.h + ' px,' + extra + (over > 0 ? ' scrolls ' + over + ' px' : ' no scroll');
      cap.classList.toggle('over', over > 0 || bottom > vp.h);
    } catch (e) { /* file:// access refused, fit line stays blank */ }
  }

  // Strip: frame links, then the decisions that apply to every frame.
  var gl = {};
  F.forEach(function (f) { (gl[f[1]] = gl[f[1]] || []).push(f); });
  strip.innerHTML = '<div class="mk-group"><b>Frames</b><a href="#all">all</a></div>' + Object.keys(gl).map(function (g) {
    return '<div class="mk-group"><b>' + g + '</b>' + gl[g].map(function (f) { return '<a href="#' + f[0] + '">' + f[2] + '</a>'; }).join('') + '</div>';
  }).join('') +
    '<div class="mk-group mk-decisions"><b>Decisions (every frame)</b>' +
    '<label>Viewport <select data-k="vp"><option value="wide">Wide 1280x800</option><option value="portrait">Phone portrait 360x640</option><option value="landscape">Phone landscape 568x320</option></select></label>' +
    '<label>Setup button icon <select data-k="icon"><option value="setup-icon">A: Upright wrench (original)</option><option value="wrench-diagonal">B: Wrench diagonal</option><option value="wrench-rotated">C: Current wrench rotated</option><option value="wrench-double">D: Double-sided wrench</option><option value="wrench-double-wide">E: Double-sided, smaller heads, straight handle</option><option value="wrench-double-wider">F: Same, even wider heads and handle</option><option value="wrench-screwdriver">G: Wrench and screwdriver diagonal</option><option value="wrench-screwdriver-2">H: Wrench and screwdriver diagonal 2</option><option value="wrench-screwdriver-3">I: Wrench and screwdriver diagonal 3</option><option value="wrench-screwdriver-4">J: Wrench and screwdriver diagonal 4</option><option value="wrench-screwdriver-5">K: Wrench and screwdriver diagonal 5</option></select></label>' +
    '<span class="decided">Decided: Song card today (hero art, compact only when short). Action row pinned bottom, 16px like Back. Short-landscape tuner on.</span></div>';
  [].forEach.call(strip.querySelectorAll('select'), function (s) { s.onchange = function () { S[s.dataset.k] = s.value; render(); }; });
  window.addEventListener('hashchange', render);
  render();
})();
