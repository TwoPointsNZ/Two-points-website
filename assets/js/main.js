/* Two Points — a little motion, nothing that holds the page. No dependencies. */
(function () {
  var root = document.documentElement;
  var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return [].slice.call((c || document).querySelectorAll(s)); };
  var clamp = function (v) { return Math.min(1, Math.max(0, v)); };

  /* Photos: each stays under a soft cover until it scrolls into view, then is drawn in. If it has not arrived yet,
     the sheen plays until it does. Tied to being seen, not to loading, because phones fetch photos early. */
  if (!calm && 'IntersectionObserver' in window) {
    var phs = $$('.ph');
    phs.forEach(function (box) { box.classList.add('wait'); });
    var seen = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        seen.unobserve(en.target);
        var box = en.target, img = $('img', box), fired = false;
        var go = function () { if (fired) return; fired = true; setTimeout(function () { box.classList.add('loaded'); }, 180); };
        if (img.complete && img.naturalWidth) go();
        else { img.addEventListener('load', go); img.addEventListener('error', go); }
      });
    }, { threshold: 0.3 });
    phs.forEach(function (box) { seen.observe(box); });
  }

  /* SiteWise certificate: opens in a pop-up on the page (a PDF will not open inside every app's browser) */
  var cert = $('#cert'), certFrom = null;
  if (cert) {
    var certClose = function () {
      cert.classList.remove('open'); document.body.style.overflow = '';
      setTimeout(function () { cert.hidden = true; }, 300);
      if (certFrom) certFrom.focus();
    };
    $$('[data-cert-open]').forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault(); certFrom = a;
        cert.hidden = false; document.body.style.overflow = 'hidden';
        requestAnimationFrame(function () { requestAnimationFrame(function () { cert.classList.add('open'); }); });
        $('.cert-close', cert).focus();
      });
    });
    $$('[data-cert-close]', cert).forEach(function (b) { b.addEventListener('click', certClose); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !cert.hidden) certClose(); });
  }

  /* Hero film: plays only while it is on screen */
  var video = $('.film video');
  if (video && !calm && 'IntersectionObserver' in window) {
    new IntersectionObserver(function (e) {
      if (e[0].isIntersecting) { var p = video.play(); if (p && p.catch) p.catch(function () {}); } else video.pause();
    }, { threshold: 0.1 }).observe(video);
  }

  /* The abseiler's sprite sheet (assets/img/abseiler/atlas.webp): 8 walk frames (0-7), standing (8), crouching (9) and
     three hanging poses (10 hands on the line, 11 drill up, 12 drilling). For each frame: [x, y, width, height] of its
     cell, then where his anchor sits in it (between his boots on the ground for frames 0-9, his harness ring for 10-12).
     He is drawn by putting the sheet inside a small nested svg, a window: manFrame() moves the window onto one frame,
     with his anchor at the window's own 0,0. The sheet is only fetched when it is about to be needed (manLoad). */
  var MAN = [[0.8, 0.8, 75.2, 124.8, 36.4, 124.2], [76, 0.8, 62.4, 123.2, 28.3, 122.2], [138.4, 0.8, 61.6, 124.8, 28.1, 124.2], [200, 0.8, 63.2, 126.4, 29.3, 125.6], [263.2, 0.8, 73.6, 124.8, 35.3, 123.8], [336.8, 0.8, 63.2, 122.4, 28.9, 121.7], [400, 0.8, 65.6, 124.8, 32, 124], [465.6, 0.8, 65.6, 127.2, 31.9, 126.3], [0.8, 128, 60, 132.8, 23.8, 131.8], [60.8, 128, 68.8, 116, 27.1, 115.1], [129.6, 128, 100.8, 168.8, 50.9, 74.2], [230.4, 128, 100.8, 168.8, 50.7, 74.2], [331.2, 128, 112.8, 169.6, 62.9, 75]];
  var manFrame = function (cell, f) {
    var c = MAN[f];
    cell.setAttribute('x', -c[4]); cell.setAttribute('y', -c[5]); cell.setAttribute('width', c[2]); cell.setAttribute('height', c[3]);
    cell.setAttribute('viewBox', c[0] + ' ' + c[1] + ' ' + c[2] + ' ' + c[3]);
  };
  var manLoad = function (root) {
    $$('image[data-href]', root).forEach(function (im) { if (!im.getAttribute('href')) im.setAttribute('href', im.getAttribute('data-href')); });
  };

  /* The drawing: two technicians (the same drawn abseiler as on the hero badge) stand on the roof, crouch and drop
     their two lines each (stopper knots near the ends), then come down them, stopping to drill as they go. At the bottom
     the ropes and their anchors come off, the doors slide open, they walk in and take the lift back to the roof. Then it starts again. */
  var NS = 'http://www.w3.org/2000/svg';
  var tower = $('#tower'), wins = [];
  var scene = null;
  if (tower) {
    var winGroup = $('#tower-windows');
    [66, 112, 212, 258].forEach(function (x, c) {
      for (var r = 0; r < 8; r++) {
        var y = 120 + r * 48;
        var rect = document.createElementNS(NS, 'rect');
        rect.setAttribute('x', x); rect.setAttribute('y', y); rect.setAttribute('width', 36); rect.setAttribute('height', 34); rect.setAttribute('rx', 5);
        rect.setAttribute('class', 'win');
        var shine = document.createElementNS(NS, 'path');
        shine.setAttribute('d', 'M' + (x + 8) + ' ' + (y + 24) + 'L' + (x + 20) + ' ' + (y + 10)); shine.setAttribute('class', 'shine');
        winGroup.appendChild(rect); winGroup.appendChild(shine);
        wins.push({ rect: rect, mid: y + 17, who: c < 2 ? 0 : 1 });
      }
    });
    var seg = function (t, a, b) { return clamp((t - a) / (b - a)); };
    var ease = function (x) { return x < .5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2; };
    var lerp = function (a, b, t) { return a + (b - a) * t; };
    /* ROOF and GROUND are where his boots stand; TOP is where the lines are anchored, END where they stop above the ground.
       SIZE is how big he is drawn here against the sprite sheet. */
    var LOOP = 15.4, ROOF = 52, GROUND = 564, TOP = 46, END = 556, SIZE = .36;
    /* the way down: [time, height of his harness ring]. Where two in a row share a height, he has stopped to drill. */
    var DOWN = [[1.5, 36.5], [2.9, 161], [3.6, 161], [4.9, 305], [5.6, 305], [6.9, 449], [7.6, 449], [8.2, 536]];
    /* face: -1 looks right, 1 looks left (the sheet's hanging and standing poses look left, its walk goes right) */
    var crew = [
      { el: $('#ab-a'), rope: $('#rope-a'), anchor: $('#anchor-a'), cx: 107, door: 172, lag: 0, face: -1 },
      { el: $('#ab-b'), rope: $('#rope-b'), anchor: $('#anchor-b'), cx: 253, door: 188, lag: .4, face: 1 }
    ];
    crew.forEach(function (m) { m.cell = $('.bm-cell', m.el); m.buzz = $('.bm-buzz', m.el); m.f = -1; });
    var ropes = $('#ropes'), doorL = $('#door-l'), doorR = $('#door-r');
    var lift = $('#lift'), liftOn = $('#lift-on'), ping = $('#lift-ping');
    scene = function (t) {
      var ys = [];
      crew.forEach(function (m) {
        var tt = t - m.lag, f = 8, x = m.cx, y = ROOF, sx = m.face, sy = 1, drill = false, done = 0, i, a, b, k;
        if (tt < .5) f = 8;                          // standing on the roof
        else if (tt < 1.5) f = 9;                    // crouching, letting the lines go
        else if (tt < 8.2) {                         // on the lines: down, stop and drill, down again
          for (i = 0; DOWN[i + 1][0] < tt; i++);
          a = DOWN[i]; b = DOWN[i + 1]; y = lerp(a[1], b[1], ease(seg(tt, a[0], b[0]))); f = 10; done = y;
          if (a[1] === b[1]) { k = tt - a[0]; f = k > .12 && k < .58 ? 12 : 11; drill = f === 12; }
        } else { y = GROUND; done = GROUND; sy = 1 - .08 * (1 - seg(tt, 8.2, 8.4)); }      // boots down, standing
        ys.push(done);
        // the lines fall (faster as they go), jerk and wobble as they come tight; on them, he swings a little
        var sway = f > 9 ? Math.sin(tt * 2.3) * .45 * seg(tt, 1.9, 2.6) * (1 - seg(tt, 7.6, 8.2)) : 0;
        k = tt - 1.3;
        var end = k < 0 ? lerp(TOP, END, Math.pow(seg(tt, .6, 1.3), 2)) : END - 3 * Math.exp(-6 * k) * Math.sin(18 * k);
        var wob = k > 0 ? .25 * Math.exp(-3.5 * k) * Math.sin(11 * k) : 0;
        m.rope.setAttribute('transform', 'rotate(' + (sway + wob).toFixed(2) + ' ' + m.cx + ' ' + TOP + ') translate(' + m.cx + ' ' + end.toFixed(1) + ') scale(' + m.face * SIZE + ' ' + SIZE + ')');
        // ropes off, walk to the doors, and in
        var walk = ease(seg(t, 9.4, 10.9)), inside = seg(t, 10.35, 10.9), s = SIZE * (1 - .14 * inside);
        if (walk > 0 && walk < 1) { x = lerp(m.cx, m.door, walk); f = Math.floor(Math.abs(x - m.cx) / (77.5 * SIZE) * 8) % 8; sx = -m.face; }
        else if (walk === 1) x = m.door;
        if (drill) x += Math.floor(t * 34) % 2 ? .2 : -.2;
        if (f !== m.f) { manFrame(m.cell, f); m.f = f; }
        m.buzz.setAttribute('visibility', drill && Math.floor(t * 14) % 2 ? 'visible' : 'hidden');
        m.el.setAttribute('transform', 'rotate(' + sway.toFixed(2) + ' ' + m.cx + ' ' + TOP + ') translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ') scale(' + (sx * s).toFixed(3) + ' ' + (sy * s).toFixed(3) + ')');
        m.el.setAttribute('opacity', (seg(tt, 0, .5) * (1 - inside)).toFixed(3));
        // his two anchors are set as he arrives on the roof, and go when the ropes come off
        m.anchor.setAttribute('opacity', (seg(tt, .15, .55) * (1 - seg(t, 8.7, 9.3))).toFixed(3));
      });
      ropes.setAttribute('opacity', (1 - seg(t, 8.7, 9.3)).toFixed(3));
      var open = ease(seg(t, 8.9, 9.5)) - ease(seg(t, 10.9, 11.5));
      doorL.setAttribute('transform', 'translate(' + (-27 * open).toFixed(1) + ' 0)');
      doorR.setAttribute('transform', 'translate(' + (27 * open).toFixed(1) + ' 0)');
      // the lift follows them down empty, then carries them back up
      var ly = t < 2 ? 122 : t < 8.6 ? lerp(122, 472, ease(seg(t, 2, 8.6))) : t < 11.5 ? 472 : lerp(472, 122, ease(seg(t, 11.5, 14)));
      lift.setAttribute('transform', 'translate(0 ' + ly.toFixed(1) + ')');
      liftOn.setAttribute('opacity', (seg(t, 11.2, 11.5) * (1 - seg(t, 14.5, 14.9))).toFixed(3));
      var pg = seg(t, 14, 14.9);
      ping.setAttribute('r', (14 + 12 * pg).toFixed(1)); ping.setAttribute('opacity', (pg > 0 && pg < 1 ? .8 * (1 - pg) : 0).toFixed(3));
      var fresh = t > 1.9 && t < 14.6;
      wins.forEach(function (w) { w.rect.classList.toggle('done', fresh && w.mid < ys[w.who] + 6); });
      return LOOP;
    };
    /* fetch his sprite sheet shortly before the drawing scrolls into view */
    if (calm || !('IntersectionObserver' in window)) manLoad(tower);
    else new IntersectionObserver(function (e, o) { if (e[0].isIntersecting) { o.disconnect(); manLoad(tower); } }, { rootMargin: '700px' }).observe(tower);
  }
  /* It runs while it is on screen and waits while it is not. */
  function runScene() {
    var at = 0, last = null, visible = true;
    new IntersectionObserver(function (e) { visible = e[0].isIntersecting; if (!visible) last = null; }).observe(tower);
    function tick(now) {
      if (visible) {
        if (last !== null) at += Math.min(.1, (now - last) / 1000);
        last = now;
        var loop = scene(at);
        if (at >= loop) at -= loop;
      }
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  /* How a job runs: measure where the rings sit, so the line and its light work across or down the page */
  var steps = $('#steps');
  var stepItems = steps ? $$('li:not(.rail)', steps) : [];
  var stops = [];
  function layoutSteps() {
    if (!steps) return;
    // offsets, not on-screen boxes, so a part that is still gliding into place is measured where it will rest
    var pts = stepItems.map(function (li) { var g = $('.ring', li); return { x: li.offsetLeft + g.offsetLeft + g.offsetWidth / 2, y: li.offsetTop + g.offsetTop + g.offsetHeight / 2 }; });
    var first = pts[0], last = pts[pts.length - 1];
    var vertical = Math.abs(last.y - first.y) > Math.abs(last.x - first.x);
    var len = vertical ? last.y - first.y : last.x - first.x;
    steps.classList.toggle('v', vertical);
    steps.style.setProperty('--x', (vertical ? first.x - 1 : first.x) + 'px');
    steps.style.setProperty('--y', (vertical ? first.y : first.y - 1) + 'px');
    steps.style.setProperty('--len', len + 'px');
    steps.style.setProperty('--px', len + 'px');
    stops = pts.map(function (p) { return len ? ((vertical ? p.y - first.y : p.x - first.x) / len) : 0; });
  }
  function finishSteps() {
    steps.style.setProperty('--p', 1); steps.style.setProperty('--ro', 0);
    stepItems.forEach(function (li) { li.classList.add('on'); });
    stepItems[stepItems.length - 1].classList.add('done');
  }
  function runSteps() {
    var TRAVEL = 3600, HOLD = 1900, FADE = 950, REST = 450, t0 = null;
    var last = stepItems[stepItems.length - 1];
    function tick(now) {
      if (t0 === null) t0 = now;
      var t = now - t0;
      if (t < TRAVEL) {
        var x = t / TRAVEL, p = x < .5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
        steps.style.setProperty('--p', p.toFixed(4)); steps.style.setProperty('--ro', 1);
        stepItems.forEach(function (li, k) { if (p >= stops[k] - 0.01 && k < stepItems.length - 1) li.classList.add('on'); });
      } else if (t < TRAVEL + HOLD) {
        if (!last.classList.contains('done')) finishSteps();
      } else if (t < TRAVEL + HOLD + FADE) {
        // everything lit fades back to grey together
        steps.classList.add('fading');
      } else if (t < TRAVEL + HOLD + FADE + REST) {
        // already faded out, so clearing it here cannot be seen
        if (last.classList.contains('done')) {
          stepItems.forEach(function (li) { li.classList.remove('on', 'done'); });
          steps.style.setProperty('--p', 0);
          steps.classList.remove('fading');
        }
      } else { t0 = now; }
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }
  if (steps) {
    layoutSteps();
    window.addEventListener('resize', layoutSteps);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(layoutSteps);
  }

  /* Reveal each part once as it scrolls into view. Parts arriving together come in one after another. */
  if (!calm && 'IntersectionObserver' in window) {
    root.classList.add('anim');
    var parts = $$('section .head, .card, .point, .tower-card, .simple, .simple-list > div, .product, .steps li:not(.rail), .fact, .kit, .rescue-step, .badge, .strip .ph, .teaser-tiles a, .story > *, .contact');
    parts.forEach(function (el) { el.classList.add('rv'); });
    var io = new IntersectionObserver(function (entries) {
      entries.filter(function (e) { return e.isIntersecting; })
        .sort(function (a, b) { return a.boundingClientRect.top - b.boundingClientRect.top || a.boundingClientRect.left - b.boundingClientRect.left; })
        .forEach(function (e, k) {
          io.unobserve(e.target);
          e.target.style.setProperty('--d', Math.min(k, 5) * 90 + 'ms'); e.target.classList.add('in');
        });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
    parts.forEach(function (el) { io.observe(el); });

    var once = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        once.unobserve(e.target);
        setTimeout(runScene, 300);
      });
    }, { threshold: 0.45 });
    if (scene) { scene(0); once.observe(tower); }
    // highlighter on the trust row: waits for the hero to finish dropping in, then sweeps once it is in view
    // it plays when most of the row is on screen, and resets once the row has left the screen so it plays again next time
    var trust = $('.trust'), hlTimer = 0;
    if (trust) new IntersectionObserver(function (entries) {
      var e = entries[0];
      if (!e.isIntersecting) { clearTimeout(hlTimer); trust.classList.remove('hl-on'); return; }
      var enough = e.intersectionRatio >= 0.7 || (e.rootBounds && e.intersectionRect.height >= e.rootBounds.height * 0.5);
      if (!enough || trust.classList.contains('hl-on')) return;
      clearTimeout(hlTimer);
      hlTimer = setTimeout(function () { trust.classList.add('hl-on'); }, Math.max(0, 1500 - performance.now()) + 200);
    }, { rootMargin: '0px 0px -10% 0px', threshold: [0, 0.25, 0.5, 0.7, 1] }).observe(trust);
    // the steps can be taller than a phone screen, so start them as soon as the first rows are in view
    if (steps) new IntersectionObserver(function (entries, o) {
      if (!entries[0].isIntersecting) return;
      o.disconnect(); layoutSteps(); setTimeout(runSteps, 500);
    }, { rootMargin: '0px 0px -25% 0px' }).observe(steps);
  } else {
    if (scene) scene(5.6);
    if (steps) finishSteps();
  }

  /* Which part of the page you are in, shown in the top band */
  var links = $$('.bar nav a[href^="#"]');
  var targets = links.map(function (a) { return $(a.getAttribute('href')); });
  var ticking = false;
  function mark() {
    ticking = false;
    var at = -1;
    targets.forEach(function (t, i) { if (t && t.getBoundingClientRect().top <= window.innerHeight * 0.4) at = i; });
    links.forEach(function (a, i) { a.classList.toggle('here', i === at); });
  }
  window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(mark); } }, { passive: true });
  mark();

  /* Phone menu */
  var menuBtn = $('.menu-btn');
  function setMenu(open) {
    root.classList.toggle('menu-open', open);
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    document.body.style.overflow = open ? 'hidden' : '';
  }
  menuBtn.addEventListener('click', function () { setMenu(!root.classList.contains('menu-open')); });
  $$('.bar nav a').forEach(function (a) { a.addEventListener('click', function () { setMenu(false); }); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setMenu(false); });

  /* Enquiry form: opens the visitor's email app, addressed to Joe */
  var form = $('#quote-form'), note = $('#form-note');
  if (form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var ok = true;
      ['name', 'email', 'message'].forEach(function (n) {
        var f = form.elements[n], v = f.value.trim();
        var bad = !v || (f.type === 'email' && !/^\S+@\S+\.\S+$/.test(v));
        f.classList.toggle('bad', bad);
        if (bad && ok) { f.focus(); ok = false; }
      });
      if (!ok) { note.textContent = 'Please add your name, email and a few words about the job.'; return; }
      var val = function (n) { return form.elements[n].value.trim(); };
      var subject = 'Rope access enquiry from ' + val('name');
      var body = val('message') + '\n\nName: ' + val('name') + '\nEmail: ' + val('email') + (val('phone') ? '\nPhone: ' + val('phone') : '');
      window.location.href = 'mailto:Joe@twopoints.co.nz?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
      note.textContent = 'Your email app should open with the enquiry ready to send. If it does not, call 021 0898 7180.';
    });
  }

  /* Back to top: appears when the visitor scrolls back up from well down the page, hides on the way down and near the top */
  var toTop = $('.to-top');
  if (toTop) {
    var lastY = window.scrollY, shown = false;
    var setTop = function (on) {
      if (on === shown) return;
      shown = on;
      toTop.classList.toggle('show', on);
      toTop.tabIndex = on ? 0 : -1;
    };
    window.addEventListener('scroll', function () {
      var y = window.scrollY, dy = y - lastY;
      if (y < 500) setTop(false);
      else if (dy < -4 && y > 900) setTop(true);
      else if (dy > 4) setTop(false);
      lastY = y;
    }, { passive: true });
    toTop.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' });
      setTop(false);
      var skip = $('.logo');
      if (skip) skip.focus({ preventScroll: true });
    });
  }

  var year = $('#year');
  if (year) year.textContent = new Date().getFullYear();

  /* Hero badge: a tap makes it bulge and glow, then the abseiler walks out, checks his gear, crouches, drops his two
     lines, lowers himself down them behind the banner, comes out underneath and gets the drill out. Another tap sends him back
     up and home; the glow fades and the badge bulges. A tap part-way just turns him round.
     He is one sprite sheet shown through a small window (see "The abseiler's sprite sheet" above);
     this moves the window and him along a timeline, frame by frame, so he can ease, bounce, swing and run in reverse.
     Walking he is drawn in front of the badge; on the lines he is drawn behind it, with the lines.
     The lines stay where they hang: he slides down them, and on the way home he pulls them back up. */
  var hb = $('.hero-badge'), fig = hb && $('.bm-fig', hb);
  if (fig) (function () {
    var hang = $('.bm-hang', hb), rope = $('.bm-rope', hb), buzz = $('.bm-buzz', hb), cells = [$('.bm-cell', fig), $('.bm-cell', hang)];
    var LEAD = .9, END = 7.6, STRIDE = 77.5;      /* seconds before he appears; seconds to the bottom; ground covered by one walk cycle */
    var t = -LEAD, on = false, last = 0, raf = 0, idle = 0, ph = 0, amp = 0, cur = -1, cut = 0, seen = true;
    var ease = function (p) { p = clamp(p); return p * p * (3 - 2 * p); };
    var set = function (el, k, v) { if (el.getAttribute(k) !== v) el.setAttribute(k, v); };
    var pop = function () { hb.classList.remove('pop'); void hb.offsetWidth; hb.classList.add('pop'); };
    var load = function () { manLoad(hb); };

    /* where he is and which frame, at time t: [frame, x, y, mirror] */
    var pose = function (t, u) {
      var p, k, s, v;
      if (t < 2.51) {                               /* walking along the top of the banner, then spinning round to face the mountain (going home he already faces that way: no spin) */
        p = Math.min(1, t / 2.25); p = p < .75 ? p * 1.143 : 1 - 2.286 * (1 - p) * (1 - p);   /* steady, then slowing to a stop */
        s = 218 * p; k = (t - 2.25) / .26;
        if (k > .5) return [8, 663, 337.3, on ? 2 * k - 1 : 1];
        return [Math.floor((on ? s : 218 - s) / STRIDE * 8 + (on ? 0 : 6)) % 8, 445 + s, 306 + s * .1435, on ? (k > 0 ? Math.max(.03, 1 - 2 * k) : 1) : -1];
      }
      if (t < 3.15) return [8, 663, 337.3, 1];     /* standing, checking his devices */
      if (t < 4.2) return [9, 663, 337.3, 1];      /* crouching on the edge, dropping his lines */
      /* one smooth run: he sits back into the harness, sinks behind the banner and comes out below it */
      if (t < 7.1) return [10, 645 + 5 * ease((t - 4.2) / .5), 294 + 446 * ease((t - 4.2) / 2.9), 1];
      k = Math.min(1, (t - 7.1) / .5);              /* the lines take up: a small bounce */
      s = 740 + 6 * Math.exp(-5 * k) * Math.sin(12.57 * k) + (u ? .8 * Math.sin(u * 2.2) : 0);
      if (u < .3) return [10, 650, s, 1];
      v = (u - .3) % 3.6;                            /* at work: drill up, a look, lean in and drill, back */
      return [v > 1 && v < 2.7 ? 12 : 11, 650, s, 1, v > 1.15 && v < 2.6];
    };

    var draw = function (now, dt) {
      if (t < 0) { set(fig, 'visibility', 'hidden'); set(hang, 'visibility', 'hidden'); set(rope, 'visibility', 'hidden'); return; }
      var p = pose(t, idle), f = p[0], x = p[1], y = p[2], sx = p[3], sy = 1, back = f > 9, cell = cells[+back], free = back && y > 520, k, r, q, a;
      if (f !== cur) {                              /* new frame: move the window over the sheet */
        if (f > 7 && cur > 7) cut = now;
        manFrame(cell, f);
        cur = f;
      }
      k = Math.max(0, 1 - (now - cut) / .16); sx *= 1 + .07 * k; sy -= .07 * k;       /* a little squash on each change of pose */
      if (f === 8 && t > 2.51) sy *= 1 + .02 * Math.sin((t - 2.51) * 19.6);           /* looking down at his gear */
      if (f === 9 && t > 3.2 && t < 3.6) sy *= 1 - .06 * Math.sin((t - 3.2) * 7.85);      /* a dip as he lets the lines go */
      if (p[4]) x += Math.floor(now * 34) % 2 ? .5 : -.5;                             /* the drill running */
      set(buzz, 'visibility', p[4] && Math.floor(now * 14) % 2 ? 'visible' : 'hidden');
      /* hanging free he swings on his lines: wider on the way down, settling at work */
      amp += ((free ? (idle ? 1.3 : 3.2) : 0) - amp) * Math.min(1, dt * (free ? 3 : 9)); ph += dt * 3.1;
      a = amp * Math.sin(ph); r = ' 643 480) translate(';
      set(back ? hang : fig, 'transform', 'rotate(' + a.toFixed(2) + r + x.toFixed(1) + ' ' + y.toFixed(1) + ') scale(' + sx.toFixed(3) + ' ' + sy.toFixed(3) + ')');
      set(fig, 'visibility', back ? 'hidden' : 'visible'); set(hang, 'visibility', back ? 'visible' : 'hidden');
      /* the lines: they fall out from behind the banner (faster as they go), jerk and wobble as they come tight, then hang */
      q = t - 3.9;
      if (q < 0) { y = 400 + 485 * Math.pow(Math.max(0, t - 3.2) / .7, 2); }
      else { y = 885 - 9 * Math.exp(-6 * q) * Math.sin(18 * q); a += 1.6 * Math.exp(-3.5 * q) * Math.sin(11 * q); }
      set(rope, 'transform', 'rotate(' + a.toFixed(2) + r + '0 ' + y.toFixed(1) + ')'); set(rope, 'visibility', t > 3.2 ? 'visible' : 'hidden');
    };

    var tick = function (ms) {
      var now = ms / 1000, dt = Math.min(.05, now - last); last = now; raf = 0;
      if (on) { t += dt; if (t >= END) { t = END; idle += dt; } }
      else {
        idle = 0; t -= dt * 1.25;
        if (t < -.15) { t = -LEAD; hb.classList.remove('on'); pop(); draw(now, dt); return; }   /* home: glow off, bulge */
      }
      draw(now, dt);
      if (seen) raf = requestAnimationFrame(tick);
    };
    var run = function () { if (!raf) { last = performance.now() / 1000; raf = requestAnimationFrame(tick); } };

    hb.addEventListener('click', function () {
      on = !on; load();
      hb.setAttribute('aria-pressed', String(on));
      hb.setAttribute('aria-label', on ? 'Bring the abseiler back up' : 'Send the abseiler down');
      if (calm) {                                   /* reduced motion: no journey, he is simply there or not */
        hb.classList.toggle('on', on); t = on ? END : -LEAD; idle = on ? .5 : 0; draw(99, 0);
        return;
      }
      if (on) { hb.classList.add('on'); pop(); }
      run();
    });
    /* fetch the sheet once the page has settled, so the first tap has it; rest while the badge is off screen */
    if (document.readyState === 'complete') setTimeout(load, 1500);
    else window.addEventListener('load', function () { setTimeout(load, 1500); });
    if ('IntersectionObserver' in window) new IntersectionObserver(function (en) {
      seen = en[en.length - 1].isIntersecting;
      if (seen && (on || t > -LEAD)) run();
    }, { rootMargin: '400px' }).observe(hb);
  })();
})();
