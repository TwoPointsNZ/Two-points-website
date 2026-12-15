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
  function save() { try { localStorage.setItem(KEY, JSON.stringify(cart)); } catch (e) {} try { document.dispatchEvent(new CustomEvent('tp-cart-change')); } catch (e) {} }
  /* For a signed-in customer, account.js keeps this cart saved to their account */
  window.TP_CART = {
    get: function () { return cart.map(function (l) { return { id: l.id, name: l.name, img: l.img, qty: l.qty }; }); },
    set: function (items) { cart = items || []; try { localStorage.setItem(KEY, JSON.stringify(cart)); } catch (e) {} render(); }
  };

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
    var signedIn = !!document.querySelector('.acct-ico.in');
    note.textContent = connected() ? 'Shipping and GST are worked out at checkout.' : 'Checkout opens when the store launches. Your cart is saved ' + (signedIn ? 'to your account' : 'on this device') + ', so it will be here when you come back.';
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
    var query = 'mutation($input:CartInput!){cartCreate(input:$input){cart{checkoutUrl} userErrors{message}}}';
    var input = { lines: cart.map(function (l) { return { merchandiseId: CFG.variants[l.id], quantity: l.qty }; }) };
    /* A signed-in customer (account.js) goes to checkout as themselves, so their trade discount applies */
    var who = window.TP_ACCT_TOKEN ? window.TP_ACCT_TOKEN() : Promise.resolve(null);
    who.then(function (token) {
      if (token) input.buyerIdentity = { customerAccessToken: token };
      return fetch('https://' + CFG.domain + '/api/' + CFG.apiVersion + '/graphql.json', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Shopify-Storefront-Access-Token': CFG.storefrontToken },
        body: JSON.stringify({ query: query, variables: { input: input } })
      });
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
  /* The portals at the ends of the refine row (phones, where the row slides sideways). Each one is open while there is
     anything left to slide to on its side, and shut at that end of the row. */
  var rail = bar.querySelector('.find-rail'), row = bar.querySelector('.find-chips');
  if (rail) {
    var mq = window.matchMedia, calm = !!(mq && mq('(prefers-reduced-motion: reduce)').matches);
    /* A portal is either wanted open or wanted shut (goal, 1 or 0): open as soon as a few pixels of the row are hidden
       on its side, shut once the row is right at that end. Two different marks, so it cannot flicker at the edge.
       What is drawn (now) is sprung after that a frame at a time. Opening, the spring is loose: the portal pops out
       from a point, swells a little past its size and settles. Shutting, it is stiff and dead-beat: the portal
       snaps down to nothing with no bounce. The stylesheet turns the one number into size, spin and a flash. */
    var now = { l: 0, r: 0 }, goal = { l: 0, r: 0 }, pace = { l: 0, r: 0 }, tick = 0, then = 0;
    var draw = function () { rail.style.setProperty('--ol', now.l.toFixed(3)); rail.style.setProperty('--or', now.r.toFixed(3)); };
    var spring = function (t) {
      var left = Math.max(1, Math.min(48, t - then)) / 1000, going = false, h;
      then = t;
      /* in steps of 4ms at most, so a slow frame cannot throw the spring */
      while (left > 0) {
        h = Math.min(.004, left); left -= h;
        ['l', 'r'].forEach(function (c) {
          var up = goal[c] > .5, k = up ? 250 : 520, damp = up ? 18 : 46;
          pace[c] += (k * (goal[c] - now[c]) - damp * pace[c]) * h;
          now[c] += pace[c] * h;
          if (now[c] < 0) { now[c] = 0; pace[c] = 0; }
        });
      }
      ['l', 'r'].forEach(function (c) {
        if (Math.abs(goal[c] - now[c]) < .002 && Math.abs(pace[c]) < .03) { now[c] = goal[c]; pace[c] = 0; } else going = true;
      });
      draw();
      tick = going ? requestAnimationFrame(spring) : 0;
      /* a portal that has just finished opening or shutting: look again at what is in its mouth */
      if (!going && !calm) sense();
    };
    var want = function (was, room) { return room > 6 ? 1 : room < 2 ? 0 : was; };
    /* snap: set them straight to where they belong (a turned phone, reduced motion) */
    var gates = function (snap) {
      var max = row.scrollWidth - row.clientWidth, x = row.scrollLeft;
      goal.l = want(goal.l, x); goal.r = want(goal.r, max - x);
      if (snap || calm || !window.requestAnimationFrame || !window.performance) { now.l = goal.l; now.r = goal.r; pace.l = pace.r = 0; draw(); return; }
      if (!tick && (now.l !== goal.l || now.r !== goal.r)) { then = performance.now(); tick = requestAnimationFrame(spring); }
    };
    /* which button is across the line at x, and how tall half of it is there (its ends are round) */
    var through = function (x) {
      for (var i = 0; i < chips.length; i++) {
        var r = chips[i].getBoundingClientRect(), d = Math.min(x - r.left, r.right - x), R = r.height / 2;
        if (r.width && d > 2) return { i: i, half: Math.max(0, (d >= R ? R : Math.sqrt(R * R - (R - d) * (R - d))) - 3) };
      }
      return null;
    };
    /* The warp. While a button is part-way into a portal, a tunnel is open in the portal's mouth, like the funnel of a
       wormhole: deeper while more of the button's height is in it, so it deepens as a rounded end goes in and eases off
       as one comes out. It opens quickly and closes more slowly, a frame at a time. It stays open for as long as the
       button is there, whether the row is moving or has been left with a button half-way in; it only closes over the
       gap between two buttons, or when its portal shuts. The tunnel is drawn once, at full depth; each frame only fades and grows it as a whole, which
       phones do without redrawing it (redrawing the rings and bending the swirl every frame made the slide judder on
       iPhones). Measurements are in the drawing's units (the portal is 100 across before it is squashed); "out" (+x) is
       away from the row for both portals, as the left one is drawn mirrored. */
    /* the tunnel's rings, from the mouth inward: how wide each is, and how far away from the row it sits */
    var RINGS = [29, 23, 18, 14, 10.5, 7.5, 5], AWAY = [0, 7, 13, 18, 22, 25.5, 28];
    var dented = function (c) {
      var tun = rail.querySelector('.find-gate.' + c + ' .g-tunnel');
      if (tun) [].slice.call(tun.querySelectorAll('.t-body circle')).forEach(function (ring, i) {
        ring.setAttribute('cx', AWAY[i]); ring.setAttribute('r', RINGS[i]);
      });
      return { tun: tun, now: 0, goal: 0 };
    };
    var dents = { l: dented('l'), r: dented('r') }, dtick = 0, dthen = 0;
    /* at the start the tunnel sits small in the middle, a third of its size, and opens out as it deepens */
    var warp = function (e) {
      if (!e.tun) return;
      var k = e.now;
      e.tun.style.setProperty('opacity', Math.min(1, k * 1.8).toFixed(3));
      e.tun.style.setProperty('transform', k ? 'scale(' + (.35 + .65 * k).toFixed(3) + ')' : 'none');
    };
    var press = function (t) {
      var dt = Math.max(1, Math.min(64, t - dthen)), going = false;
      dthen = t;
      ['l', 'r'].forEach(function (c) {
        var e = dents[c], d = e.goal - e.now;
        if (Math.abs(d) < .004) e.now = e.goal; else { e.now += d * (1 - Math.exp(-dt / (d > 0 ? 70 : 190))); going = true; }
        warp(e);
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
      var hl = now.l > .9 ? through(box.left) : null, hr = now.r > .9 ? through(box.right) : null;
      push('l', hl); push('r', hr);
    };
    row.addEventListener('scroll', function () { gates(); if (!calm) sense(); }, { passive: true });
    /* The buttons really go into the portals. Past the middle of an open portal (its mouth) the row carries on down a
       throat: a second, see-only copy of the buttons that starts exactly at the mouth and is hinged there, swung
       steeply away from the eye in 3D, so a button passing the mouth bends at it and tapers off down the tunnel to a
       point, as if it is being pulled in. The copy is slid by the browser off the row's own scrolling (a scroll
       timeline), so it keeps up with the finger with nothing done here while the row moves. Where the browser cannot
       do that, or less motion is asked for, there is no throat and the stylesheet fades the buttons out at the portal
       instead. */
    var deep = [], phone = function () { return !!(mq && mq('(max-width: 699px)').matches); };
    var throat = function () {
      deep.forEach(function (an) { an.cancel(); });
      deep = [];
      [].slice.call(rail.querySelectorAll('.find-throat')).forEach(function (n) { rail.removeChild(n); });
      rail.classList.remove('deep');
      if (calm || !phone() || !window.ScrollTimeline || !chips.length) return;
      var first = chips[0].offsetLeft, last = chips[chips.length - 1], wide = row.clientWidth;
      var max = last.offsetLeft + last.offsetWidth - first - wide, tl;
      if (max < 1) return;
      try { tl = new ScrollTimeline({ source: row, axis: 'inline' }); } catch (err) { return; }
      ['l', 'r'].forEach(function (c) {
        var box = document.createElement('div'), bend = document.createElement('div'), strip = document.createElement('div'), inn = document.createElement('div');
        box.className = 'find-throat ' + c; box.setAttribute('aria-hidden', 'true');
        bend.className = 'ft-bend'; strip.className = 'ft-strip'; inn.className = 'ft-in';
        chips.forEach(function (b) {
          var g = document.createElement('span');
          g.className = 'ft-pill' + (b.getAttribute('aria-pressed') === 'true' ? ' on' : '');
          g.textContent = b.textContent;
          /* measured from the mouth: the left-hand one is where the row starts, the right-hand one where it ends */
          g.style.setProperty('left', (b.offsetLeft - first - (c === 'r' ? wide : 0)) + 'px');
          g.style.setProperty('top', b.offsetTop + 'px');
          g.style.setProperty('width', b.offsetWidth + 'px');
          g.style.setProperty('height', b.offsetHeight + 'px');
          inn.appendChild(g);
        });
        strip.appendChild(inn); bend.appendChild(strip); box.appendChild(bend); rail.appendChild(box);
        try {
          deep.push(strip.animate([{ transform: 'translateX(0px)' }, { transform: 'translateX(' + (-max) + 'px)' }], { timeline: tl, fill: 'both' }));
        } catch (err) { deep.forEach(function (an) { an.cancel(); }); deep = []; }
      });
      if (deep.length === 2) rail.classList.add('deep');
      else [].slice.call(rail.querySelectorAll('.find-throat')).forEach(function (n) { rail.removeChild(n); });
    };
    throat();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { throat(); if (!calm) sense(); });
    var sized = row.clientWidth;
    window.addEventListener('resize', function () { if (row.clientWidth !== sized) { sized = row.clientWidth; throat(); if (!calm) sense(); } });
    /* the copies wear the chosen button's black too */
    if (window.MutationObserver) new MutationObserver(function () {
      chips.forEach(function (b, i) {
        [].slice.call(rail.querySelectorAll('.ft-in')).forEach(function (inn) {
          if (inn.children[i]) inn.children[i].className = 'ft-pill' + (b.getAttribute('aria-pressed') === 'true' ? ' on' : '');
        });
      });
    }).observe(row, { attributes: true, subtree: true, attributeFilter: ['aria-pressed'] });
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
          waiting = false; gates();
          setTimeout(function () {
            rail.classList.add('in');
            var t0 = Date.now(), watch = function () { if (Date.now() - t0 < 1350) { sense(); requestAnimationFrame(watch); } };
            requestAnimationFrame(watch);
            setTimeout(function () { rail.classList.remove('pre', 'in'); gates(); }, 1600);
          }, 700);
        }, 350);
      }, { threshold: .9 });
      seen.observe(rail);
    } else gates(true);
  }
})();
/* /find */
