/* Two Points store: a small cart that is saved on the visitor's device, ready for a Shopify checkout.

   TO CONNECT A REAL SHOPIFY STORE (when the store opens)
   1. In Shopify admin, add the Headless sales channel and copy its public Storefront API access token.
   2. Fill in `domain` and `storefrontToken` below.
   3. For each product, paste its Shopify variant ID into `variants`, keyed by the card's data-id.
   4. Add prices to the product cards (data-price) if you want a running total in the cart.
   Until then the cart works, is remembered between visits, and the checkout button says when it opens. */
window.TP_SHOP = window.TP_SHOP || {
  domain: '',            // e.g. 'two-points.myshopify.com'
  storefrontToken: '',   // public Storefront API access token
  apiVersion: '2026-07',
  variants: {
    // 'tee': 'gid://shopify/ProductVariant/1234567890'
  }
};

(function () {
  var CFG = window.TP_SHOP;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return [].slice.call((c || document).querySelectorAll(s)); };
  var KEY = 'tp-cart-v2';
  var drawer = $('#cart');
  if (!drawer) return;

  var cart = [];
  try { cart = JSON.parse(localStorage.getItem(KEY) || '[]') || []; } catch (e) { cart = []; }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(cart)); } catch (e) {} }

  var list = $('#cart-list'), note = $('#cart-note'), countLine = $('#cart-count');
  var countEls = $$('[data-cart-count]'), checkoutBtn = $('#cart-checkout'), emailLink = $('#cart-email');
  var emptyEl = $('#cart-empty'), footEl = $('#cart-foot');
  var lastFocus = null;

  function count() { return cart.reduce(function (n, l) { return n + l.qty; }, 0); }
  function connected() { return !!(CFG.domain && CFG.storefrontToken); }

  function render() {
    var n = count();
    countEls.forEach(function (el) { el.textContent = n; el.hidden = n === 0; });
    list.innerHTML = '';
    cart.forEach(function (l, i) {
      var li = document.createElement('li');
      li.className = 'cart-line';
      li.innerHTML =
        '<img src="" alt="" width="64" height="64">' +
        '<div class="cart-info"><b></b><span>Coming soon</span></div>' +
        '<button class="cart-remove" type="button">Remove</button>' +
        '<div class="qty"><button type="button">−</button><output></output><button type="button">+</button></div>';
      $('img', li).src = l.img;
      $('b', li).textContent = l.name;
      $('output', li).textContent = l.qty;
      var q = $$('.qty button', li);
      q[0].setAttribute('aria-label', 'One fewer ' + l.name);
      q[1].setAttribute('aria-label', 'One more ' + l.name);
      $('.cart-remove', li).setAttribute('aria-label', 'Remove ' + l.name);
      q[0].addEventListener('click', function () { l.qty -= 1; if (l.qty < 1) cart.splice(i, 1); save(); render(); });
      q[1].addEventListener('click', function () { l.qty += 1; save(); render(); });
      $('.cart-remove', li).addEventListener('click', function () { cart.splice(i, 1); save(); render(); });
      list.appendChild(li);
    });
    emptyEl.hidden = n > 0;
    footEl.hidden = n === 0;
    countLine.textContent = n === 1 ? '1 item' : n + ' items';
    note.classList.remove('flag');
    note.textContent = connected() ? 'Shipping and GST are worked out at checkout.' : 'Checkout opens when the store launches. Your cart is saved on this device, so it will be here when you come back.';
    var body = 'Hi Joe, I am interested in these from the Two Points store:\n\n' +
      cart.map(function (l) { return l.qty + ' x ' + l.name; }).join('\n') + '\n\nThanks';
    emailLink.href = 'mailto:Joe@twopoints.co.nz?subject=' + encodeURIComponent('Two Points store') + '&body=' + encodeURIComponent(body);
  }

  function open() {
    lastFocus = document.activeElement;
    drawer.hidden = false;
    requestAnimationFrame(function () { drawer.classList.add('open'); });
    document.body.style.overflow = 'hidden';
    $('.cart-close', drawer).focus();
  }
  function close() {
    drawer.classList.remove('open');
    document.body.style.overflow = '';
    setTimeout(function () { drawer.hidden = true; }, 320);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  $$('[data-cart-open]').forEach(function (b) { b.addEventListener('click', function (e) { e.preventDefault(); open(); }); });
  $$('[data-cart-close]').forEach(function (b) { b.addEventListener('click', close); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !drawer.hidden) close(); });

  /* Product cards: add to the cart, and say so on the button for a moment */
  $$('.product[data-id] .add').forEach(function (btn) {
    var card = btn.closest('.product');
    btn.addEventListener('click', function () {
      var id = card.dataset.id;
      var line = cart.filter(function (l) { return l.id === id; })[0];
      if (line) line.qty += 1;
      else cart.push({ id: id, name: card.dataset.name, img: $('.pshot img', card).getAttribute('src'), qty: 1 });
      save(); render(); open();
      btn.textContent = 'Added';
      setTimeout(function () { btn.textContent = 'Add to cart'; }, 1600);
    });
  });

  /* Checkout: once Shopify is connected, build a Shopify cart and go to Shopify's own checkout */
  checkoutBtn.addEventListener('click', function () {
    if (!connected()) {
      note.textContent = 'Not open yet. Checkout opens when the store launches, and your cart will still be here. Want any of these sooner? Email us the list.';
      note.classList.add('flag');
      return;
    }
    var missing = cart.filter(function (l) { return !CFG.variants[l.id]; });
    if (missing.length) { note.textContent = 'Sorry, ' + missing[0].name + ' cannot be bought online yet. Please email us the list.'; note.classList.add('flag'); return; }
    checkoutBtn.disabled = true; checkoutBtn.textContent = 'Opening checkout…';
    var query = 'mutation($lines:[CartLineInput!]!){cartCreate(input:{lines:$lines}){cart{checkoutUrl} userErrors{message}}}';
    var lines = cart.map(function (l) { return { merchandiseId: CFG.variants[l.id], quantity: l.qty }; });
    fetch('https://' + CFG.domain + '/api/' + CFG.apiVersion + '/graphql.json', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Shopify-Storefront-Access-Token': CFG.storefrontToken },
      body: JSON.stringify({ query: query, variables: { lines: lines } })
    }).then(function (r) { return r.json(); }).then(function (d) {
      var out = d && d.data && d.data.cartCreate;
      if (out && out.cart && out.cart.checkoutUrl) { window.location.href = out.cart.checkoutUrl; return; }
      throw new Error('No checkout address came back');
    }).catch(function () {
      checkoutBtn.disabled = false; checkoutBtn.textContent = 'Checkout';
      note.textContent = 'Sorry, the checkout could not be opened. Please try again, or email us the list.'; note.classList.add('flag');
    });
  });

  render();
})();

/* zoom */
/* Store: tap a product picture to see it large, with arrows / swipe to move between products */
(function () {
  var shots = [].slice.call(document.querySelectorAll('.product .pshot'));
  if (!shots.length) return;
  var X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  var L = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
  var R = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';
  var box = document.createElement('div');
  box.className = 'zoom'; box.hidden = true;
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'zoom-h');
  box.innerHTML = '<div class="zoom-back"></div><figure class="zoom-panel">' +
    '<button class="zoom-close" type="button" aria-label="Close">' + X + '</button>' +
    '<div class="zoom-img"><img alt=""><span class="zoom-count"></span></div>' +
    '<button class="zoom-nav zoom-prev" type="button" aria-label="Previous item">' + L + '</button>' +
    '<button class="zoom-nav zoom-next" type="button" aria-label="Next item">' + R + '</button>' +
    '<figcaption class="zoom-cap"><div><h3 id="zoom-h"></h3><p></p></div><span class="soon">Coming soon</span></figcaption></figure>';
  document.body.appendChild(box);
  var img = box.querySelector('.zoom-img img'), h = box.querySelector('#zoom-h'), p = box.querySelector('.zoom-cap p');
  var count = box.querySelector('.zoom-count'), closeBtn = box.querySelector('.zoom-close');
  var at = 0, from = null, timer = null;

  function show(i) {
    at = (i + shots.length) % shots.length;
    var card = shots[at].closest('.product'), src = shots[at].querySelector('img');
    img.classList.add('swap');
    var go = function () { img.src = src.currentSrc || src.src; img.alt = src.alt; img.classList.remove('swap'); };
    if (box.hidden) go(); else setTimeout(go, 120);
    h.textContent = card.getAttribute('data-name') || (card.querySelector('h3') || {}).textContent || '';
    var d = card.querySelector('p'); p.textContent = d ? d.textContent : '';
    var vis = shots.filter(on);
    count.textContent = (vis.indexOf(shots[at]) + 1) + ' / ' + vis.length;
  }
  /* arrows and swipes skip products the search has hidden */
  function on(s) { return !s.closest('.product').classList.contains('is-off'); }
  function step(d) { var i = at, n = shots.length; do { i = (i + d + n) % n; } while (!on(shots[i]) && i !== at); show(i); }
  function open(i) {
    from = document.activeElement; show(i);
    clearTimeout(timer); box.hidden = false; document.body.style.overflow = 'hidden';
    requestAnimationFrame(function () { requestAnimationFrame(function () { box.classList.add('open'); }); });
    closeBtn.focus();
  }
  function close() {
    box.classList.remove('open'); document.body.style.overflow = '';
    timer = setTimeout(function () { box.hidden = true; }, 300);
    if (from && from.focus) from.focus();
  }
  shots.forEach(function (s, i) {
    var name = (s.closest('.product').getAttribute('data-name')) || 'item';
    s.setAttribute('role', 'button'); s.setAttribute('tabindex', '0'); s.setAttribute('aria-label', 'View larger: ' + name);
    s.addEventListener('click', function () { open(i); });
    s.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(i); } });
  });
  closeBtn.addEventListener('click', close);
  box.querySelector('.zoom-back').addEventListener('click', close);
  box.querySelector('.zoom-prev').addEventListener('click', function () { step(-1); });
  box.querySelector('.zoom-next').addEventListener('click', function () { step(1); });
  document.addEventListener('keydown', function (e) {
    if (box.hidden) return;
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowLeft') step(-1);
    else if (e.key === 'ArrowRight') step(1);
    else if (e.key === 'Tab') {
      var f = [].slice.call(box.querySelectorAll('button')), first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  var sx = null, sy = 0;
  var area = box.querySelector('.zoom-img');
  area.addEventListener('touchstart', function (e) { if (e.touches.length === 1) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; } else sx = null; }, { passive: true });
  area.addEventListener('touchend', function (e) {
    if (sx === null) return;
    var dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; sx = null;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.4) step(dx < 0 ? 1 : -1);
  }, { passive: true });
})();
/* /zoom */

/* tidy addresses: /products/nlg opens the store page at that section */
(function () {
  var m = /^\/products\/([a-z]+)\/?$/.exec(location.pathname);
  var el = m && document.getElementById(m[1]);
  if (!el) return;
  var go = function () { var h = document.querySelector('header.top'); window.scrollTo(0, el.getBoundingClientRect().top + window.pageYOffset - (h ? h.offsetHeight : 0) + 40); };
  go(); window.addEventListener('load', go);
})();

/* find */
/* Store: a search box and refine buttons. Both narrow the same list of products; sections and group
   headings with nothing left in them are hidden, and so is the suppliers block while a search is on. */
(function () {
  var bar = document.getElementById('find');
  if (!bar) return;
  var cards = [].slice.call(document.querySelectorAll('.products .product'));
  if (!cards.length) return;
  var q = document.getElementById('find-q'), x = bar.querySelector('.find-x');
  var chips = [].slice.call(bar.querySelectorAll('.find-chips button'));
  var note = bar.querySelector('.find-note'), noteText = note.querySelector('span'), none = bar.querySelector('.find-none');
  var suppliers = document.getElementById('suppliers');
  var norm = function (s) { return (s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); };
  var items = cards.map(function (c) {
    var grid = c.closest('.products');
    return { el: c, cat: grid.getAttribute('data-cat') || '', text: ' ' + norm(c.textContent + ' ' + (c.getAttribute('data-name') || '') + ' ' + (grid.getAttribute('data-keys') || '')) };
  });
  var cat = '';
  function apply() {
    var words = norm(q.value).split(' ').filter(Boolean), shown = 0, active = !!(cat || words.length);
    items.forEach(function (it) {
      /* every word typed must start a word in the product's text ("lany" finds lanyards, "5 kg" finds 5 kg) */
      var ok = (!cat || it.cat === cat) && words.every(function (w) { return it.text.indexOf(' ' + w) > -1; });
      it.el.classList.toggle('is-off', !ok); if (ok) shown += 1;
    });
    [].forEach.call(document.querySelectorAll('.products'), function (g) {
      var empty = !g.querySelector('.product:not(.is-off)');
      g.classList.toggle('is-off', empty);
      var h = g.previousElementSibling; if (h && h.classList.contains('pgroup')) h.classList.toggle('is-off', empty);
    });
    [].forEach.call(document.querySelectorAll('main section'), function (s) {
      if (s.querySelector('.products')) s.classList.toggle('is-off', !s.querySelector('.products:not(.is-off)'));
    });
    if (suppliers) suppliers.classList.toggle('is-off', active);
    document.documentElement.classList.toggle('finding', active);
    x.hidden = !q.value;
    note.hidden = !active || !shown; none.hidden = !!shown;
    noteText.textContent = shown + (shown === 1 ? ' item' : ' items') + ' of ' + items.length;
  }
  function pick(f) { cat = f; chips.forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-f') === f ? 'true' : 'false'); }); apply(); }
  chips.forEach(function (b) { b.addEventListener('click', function () { pick(b.getAttribute('data-f')); }); });
  q.addEventListener('input', apply);
  q.addEventListener('keydown', function (e) { if (e.key === 'Escape' && q.value) { q.value = ''; apply(); } });
  bar.querySelector('form').addEventListener('submit', function (e) { e.preventDefault(); q.blur(); });
  x.addEventListener('click', function () { q.value = ''; apply(); q.focus(); });
  bar.querySelector('.find-clear').addEventListener('click', function () { q.value = ''; pick(''); });
  bar.hidden = false;
  /* The portals at the ends of the refine row (phones, where the row slides sideways). How far open each one is
     follows the row: shut with nothing left to slide to on its side, fully open once there is 90px or more. */
  var rail = bar.querySelector('.find-rail'), row = bar.querySelector('.find-chips');
  if (rail) {
    var mq = window.matchMedia, calm = !!(mq && mq('(prefers-reduced-motion: reduce)').matches);
    var open = function (left) { var t = Math.max(0, Math.min(1, left / 90)); return Math.sin(t * Math.PI / 2); };
    /* What is drawn (now) glides after what the row asks for (goal), a frame at a time, closing a fixed share of the
       gap each frame. That takes the snap out of a quick flick, and the portal's size is set once per frame however
       unevenly the phone reports the slide. (A stylesheet transition restarted on every report did the same job
       before, but on iPhones it juddered.) */
    var now = { l: 0, r: 0 }, goal = { l: 0, r: 0 }, tick = 0, then = 0;
    var draw = function () { rail.style.setProperty('--ol', now.l.toFixed(3)); rail.style.setProperty('--or', now.r.toFixed(3)); };
    var glide = function (t) {
      var k = 1 - Math.exp(-Math.max(1, Math.min(64, t - then)) / 115), going = false;
      then = t;
      ['l', 'r'].forEach(function (c) {
        var d = goal[c] - now[c];
        if (Math.abs(d) < .004) now[c] = goal[c]; else { now[c] += d * k; going = true; }
      });
      draw();
      tick = going ? requestAnimationFrame(glide) : 0;
    };
    /* snap: set them straight to where they belong (first showing, a turned phone, the arrival, reduced motion) */
    var gates = function (snap) {
      var max = row.scrollWidth - row.clientWidth, x = row.scrollLeft;
      goal.l = open(x); goal.r = open(max - x);
      if (snap || calm || !window.requestAnimationFrame || !window.performance) { now.l = goal.l; now.r = goal.r; draw(); return; }
      if (!tick) { then = performance.now(); tick = requestAnimationFrame(glide); }
    };
    /* which button is across the line at x, and how tall half of it is there (its ends are round) */
    var through = function (x) {
      for (var i = 0; i < chips.length; i++) {
        var r = chips[i].getBoundingClientRect(), d = Math.min(x - r.left, r.right - x), R = r.height / 2;
        if (r.width && d > 2) return { i: i, half: Math.max(0, (d >= R ? R : Math.sqrt(R * R - (R - d) * (R - d))) - 3) };
      }
      return null;
    };
    /* The warp. While the row is moving and a button is part-way into a portal, the portal sinks into a throat, like the
       funnel of a wormhole: deeper while more of the button's height is in it, so it deepens as a rounded end goes in and
       eases off as one comes out. It sinks quickly and springs back more slowly, a frame at a time, and goes flat once
       the row stops. Measurements are in the drawing's units (the portal is 100 across before it is squashed); "out" (+x)
       is away from the row for both portals, as the left one is drawn mirrored. */
    /* the tunnel's rings, from the mouth inward: how wide each is, and how far away from the row it sits at full depth */
    var RINGS = [29, 23, 18, 14, 10.5, 7.5, 5], AWAY = [0, 7, 13, 18, 22, 25.5, 28];
    var dented = function (c) {
      var g = rail.querySelector('.find-gate.' + c), t = g.querySelector('.t-body');
      return { bend: g.querySelector('.g-bend'), map: document.querySelector('#gate-pinch-' + c + ' feDisplacementMap'), id: 'url(#gate-pinch-' + c + ')',
        body: t, rings: t ? [].slice.call(t.querySelectorAll('circle')) : [], hole: g.querySelector('.g-hollow'), now: 0, goal: 0, on: false };
    };
    var dents = { l: dented('l'), r: dented('r') }, dtick = 0, dthen = 0, still = 0;
    /* fetch the pinch's map now, so the first warp of a visit is not left waiting for it */
    if (!calm && dents.r.map) new Image().src = 'assets/img/gate-pinch.png?v=1';
    var BEND = 16; /* the pinch of the swirl at full depth */
    var warp = function (e) {
      var k = e.now;
      /* the rings open out from the middle: at the start they sit together there, a third of their size */
      e.rings.forEach(function (ring, i) {
        ring.setAttribute('cx', (AWAY[i] * k).toFixed(2));
        ring.setAttribute('r', (RINGS[i] * (.35 + .65 * k)).toFixed(2));
      });
      if (e.body) e.body.setAttribute('opacity', Math.min(1, k * 1.8).toFixed(3));
      if (e.hole) e.hole.setAttribute('opacity', (k * .7).toFixed(3));
      if (e.map) e.map.setAttribute('scale', (BEND * k).toFixed(2));
    };
    var press = function (t) {
      var dt = Math.max(1, Math.min(64, t - dthen)), going = false;
      dthen = t;
      ['l', 'r'].forEach(function (c) {
        var e = dents[c], d = e.goal - e.now;
        if (Math.abs(d) < .004) e.now = e.goal; else { e.now += d * (1 - Math.exp(-dt / (d > 0 ? 70 : 190))); going = true; }
        var on = e.now > .004;
        if (!e.bend || !e.body) return;
        if (on !== e.on) {
          e.on = on;
          if (on && e.map) e.bend.setAttribute('filter', e.id); else e.bend.removeAttribute('filter');
          if (!on) { e.now = 0; warp(e); }
        }
        if (on) warp(e);
      });
      dtick = going ? requestAnimationFrame(press) : 0;
    };
    var push = function (c, hit) {
      dents[c].goal = hit ? Math.min(1, hit.half / 15) : 0;
      if (!dtick && window.requestAnimationFrame && window.performance) { dthen = performance.now(); dtick = requestAnimationFrame(press); }
    };
    var sense = function () {
      var box = row.getBoundingClientRect(), max = row.scrollWidth - row.clientWidth, x = row.scrollLeft;
      /* only at a portal that is open nearly all the way: none while one is opening or closing */
      var hl = x > 60 ? through(box.left) : null, hr = max - x > 60 ? through(box.right) : null;
      push('l', hl); push('r', hr);
      clearTimeout(still);
      still = setTimeout(function () { push('l', null); push('r', null); }, 160);
    };
    row.addEventListener('scroll', function () { gates(); if (!calm) sense(); }, { passive: true });
    /* The buttons are drawn into the portals too. Where one is part-way into a portal it tapers towards the portal, as if
       it is being pulled down the tunnel: it is tilted away in 3D, pivoting on its far end, so the end at the portal
       shrinks, and slid along so that end still meets the portal's edge exactly. The deeper in, the thinner it gets.
       The browser runs this off the row's own scrolling (a view timeline), so it keeps up with the finger; the tilt for
       each step is worked out here from the button's width. Where the browser cannot do that, the buttons stay flat. */
    var SQUEEZE = .45, NEAR = 90; /* how thin the end at the portal gets, at most; and how near the eye is, in px */
    var tilt = function (w, p) {
      var a = (1 - p) * w, s = 1 - SQUEEZE * Math.sin(p * Math.PI / 2);
      if (a < .5) return [0, 0];
      var sn = Math.min(.85, NEAR * (1 / s - 1) / a), th = Math.asin(sn), sa = NEAR / (NEAR + a * sn);
      return [a * (1 - Math.cos(th) * sa), th * 180 / Math.PI];
    };
    /* none at all when it is flat, so a button sitting right at an edge is not left with an empty 3D setting */
    var bent = function (dx, th) { return dx || th ? 'translateX(' + dx.toFixed(2) + 'px) perspective(' + NEAR + 'px) rotateY(' + th.toFixed(2) + 'deg)' : 'none'; };
    var drawn = [];
    var pull = function () {
      drawn.forEach(function (an) { an.cancel(); });
      drawn = [];
      if (calm || !(mq && mq('(max-width: 699px)').matches) || !window.ViewTimeline || !(window.CSS && CSS.supports && CSS.supports('animation-range', 'entry 0% entry 100%'))) return;
      chips.forEach(function (b) {
        var w = b.offsetWidth, tl, ins = [], outs = [], i, q, t;
        if (!w) return;
        try { tl = new ViewTimeline({ subject: b, axis: 'inline' }); } catch (err) { return; }
        for (i = 0; i <= 16; i++) {
          q = i / 16;
          t = tilt(w, 1 - q); /* coming out of (or going into) the right-hand portal: q is how much of it is out */
          ins.push({ offset: q, transformOrigin: '0 50%', transform: bent(t[0], t[1]) });
          t = tilt(w, q); /* going into the left-hand portal: q is how much of it is in */
          outs.push({ offset: q, transformOrigin: '100% 50%', transform: bent(-t[0], -t[1]) });
        }
        try {
          drawn.push(b.animate(ins, { timeline: tl, rangeStart: 'entry 0%', rangeEnd: 'entry 100%', fill: 'none' }));
          drawn.push(b.animate(outs, { timeline: tl, rangeStart: 'exit 0%', rangeEnd: 'exit 100%', fill: 'none' }));
        } catch (err) { drawn.forEach(function (an) { an.cancel(); }); drawn = []; }
      });
    };
    pull();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(pull);
    var sized = row.clientWidth;
    window.addEventListener('resize', function () { if (row.clientWidth !== sized) { sized = row.clientWidth; pull(); } });
    /* On phones the row starts empty. Once it is on screen the right-hand portal opens,
       and the buttons come sliding out of it into their places. */
    var waiting = !!(mq && 'IntersectionObserver' in window && mq('(max-width: 699px)').matches && !calm);
    window.addEventListener('resize', function () { if (!waiting) gates(true); });
    if (waiting) {
      rail.classList.add('pre');
      var seen = new IntersectionObserver(function (es) {
        if (!es[0].isIntersecting) return;
        seen.disconnect();
        setTimeout(function () {
          waiting = false; gates(true);
          setTimeout(function () {
            rail.classList.add('in');
            var t0 = Date.now(), watch = function () { if (Date.now() - t0 < 1350) { sense(); requestAnimationFrame(watch); } };
            requestAnimationFrame(watch);
            setTimeout(function () { rail.classList.remove('pre', 'in'); gates(true); }, 1600);
          }, 700);
        }, 350);
      }, { threshold: .9 });
      seen.observe(rail);
    } else gates(true);
  }
})();
/* /find */
