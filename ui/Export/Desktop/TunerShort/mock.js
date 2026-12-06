/* Short-landscape tuner mock (RockyRoad-3da). Static markup of the real tuner DOM in Medium, with a live needle. */
(function () {
  var VPS = [
    { id: 'mobile', w: 800, h: 240, name: 'Android landscape, mobile site (~800x240 CSS px)' },
    { id: 'desktop-site', w: 980, h: 290, name: 'Android landscape, desktop site (~980x290 CSS px)' },
    { id: 'old', w: 568, h: 320, name: 'Phone landscape 568x320 (the size the short tier was built for)' }
  ];
  var names = ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'], cols = ['#ff0000', '#ffff00', '#0099ff', '#ffa500', '#1acc00', '#cc00cc'];

  function tuner() {
    var cols2 = names.map(function (n, i) {
      return '<div class="tuner-box2-col' + (i === 0 ? ' current' : '') + '" style="color:' + cols[i] + '" data-check="' + (i === 0 ? '' : '') + '">' + CHECK_SVG + '<span class="tuner-box2-name">' + n + '</span><div class="tuner-box2-line"></div></div>';
    }).join('');
    return '<div class="tuner-screen"><div class="tuner-nav-bar"><button class="btn btn-dark" type="button">' + BACK_SVG + '<span>Setup</span></button></div>' +
      '<div class="tuner-body"><div class="tuner-main" data-layout="medium">' +
      '<div class="tuner-controls-row"><label class="tuner-ctrl-inline"><span class="tuner-ctrl-label-inline">Mic</span><select class="tuner-select"><option>Default mic</option></select>' +
      '<div class="tuner-meter"><div class="tuner-meter-fill" style="height:55%;background:#44CC44"></div></div></label>' +
      '<label class="tuner-ctrl-inline"><span class="tuner-ctrl-label-inline">Gain</span><input type="range" class="tuner-gain-slider" min="1" max="24" value="6" style="--slider-percent:21.7%"><span id="tuner-gain-val">6\u00d7</span></label></div>' +
      '<div class="tuner-canvas-wrap"><div class="tuner-boxes">' +
      '<div class="tuner-box tuner-box1" style="--string-color:#ff0000"><div class="tuner-box1-border"></div><div class="tuner-box1-wipe"></div><div class="tuner-box1-label">E2</div>' +
      '<div class="tuner-box1-lane"><div class="tuner-box1-track"><div class="tuner-box1-tick"></div></div><div class="tuner-box1-bar" style="left:62%"></div><div class="tuner-box1-cents" style="left:62%;transform:translateX(-62%)">+6</div></div></div>' +
      '<div class="tuner-box tuner-box2">' + cols2 + '</div></div></div>' +
      '<div class="tuner-actions-row"><button class="btn btn-dark btn-lg tuner-action-btn" type="button">' + REPLAY_SVG + '<span>Retune</span></button>' +
      '<button class="btn btn-light btn-lg tuner-action-btn" type="button">' + DONE_SVG + '<span>Done</span></button></div></div></div></div>';
  }

  // Mirrors TunerScreen.applyLayout. B measures the screen, since display:contents leaves the body with no box.
  var JS = '(' + function (mode) {
    var scr = document.querySelector('.tuner-screen'), body = document.querySelector('.tuner-body'), main = document.querySelector('.tuner-main');
    function apply() {
      var w, h;
      if (mode === 'b') { w = scr.clientWidth - 32; h = scr.clientHeight - 77 - 32; }
      else { w = body.clientWidth - 32; h = body.clientHeight - 32; }
      var sh = h < 380;
      main.setAttribute('data-layout', w >= 560 || (sh && w >= 416) ? 'medium' : 'narrow');
      if (sh) main.setAttribute('data-short', ''); else main.removeAttribute('data-short');
    }
    apply();
  } + ')';

  function srcdoc(mode) {
    return '<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="desktop.css">' + (mode === 'b' ? '<link rel="stylesheet" href="b.css">' : '') +
      '</head><body><div id="screen-container">' + tuner() + '</div><script>' + JS + "('" + mode + "')<\/script></body></html>";
  }

  function measure(ifr, cap, mode) {
    try {
      var d = ifr.contentDocument, wrap = d.querySelector('.tuner-canvas-wrap'), scr = d.querySelector('.tuner-screen');
      var sc = mode === 'b' ? scr : d.querySelector('.tuner-body');
      var wrapH = Math.round(wrap.getBoundingClientRect().height), want = Math.round(wrap.scrollHeight);
      var over = sc.scrollHeight - sc.clientHeight;
      cap.querySelector('.fit').textContent = 'tuner boxes ' + wrapH + ' of ' + want + ' px visible, ' + (over > 0 ? 'scrolls ' + over + ' px' : 'no scroll');
      cap.parentNode.classList.toggle('over', wrapH < want - 1);
    } catch (e) { cap.querySelector('.fit').textContent = 'measure failed: ' + e.message; }
  }

  var stage = document.getElementById('stage');
  stage.innerHTML = VPS.map(function (v) {
    return '<section class="mk-sect"><h2>' + v.name + '</h2><div class="mk-grid">' + [['live', 'Today (bug)'], ['b', 'Option B']].map(function (m) {
      return '<div class="fr"><div class="vp" style="width:' + v.w + 'px;height:' + v.h + 'px"><iframe data-m="' + m[0] + '" style="width:' + v.w + 'px;height:' + v.h + 'px"></iframe></div>' +
        '<div class="cap"><b>' + m[1] + '</b><span class="fit"></span></div></div>';
    }).join('') + '</div></section>';
  }).join('');
  [].forEach.call(stage.querySelectorAll('iframe'), function (ifr) {
    var mode = ifr.getAttribute('data-m');
    ifr.onload = function () { setTimeout(function () { measure(ifr, ifr.parentNode.nextSibling, mode); }, 50); };
    ifr.srcdoc = srcdoc(mode);
  });
})();
