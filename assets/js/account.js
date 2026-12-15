/* Two Points store accounts: sign in with Shopify, a cart that follows the customer, and trade applications.
   Runs on the store page (icon, saved cart, trade note) and on account.html (everything else).
   No server of our own: the browser talks straight to Shopify's Customer Account API.
   - Sign-in: Shopify's own page emails the customer a code (OAuth with PKCE, public client).
   - Saved cart and trade application: customer metafields (namespace "custom") that the customer may write.
   - Trade approval: the customer tag "trade", which only the shop owner can set in Shopify admin.
   Settings: account-config.js. */
(function () {
  var CFG = window.TP_ACCOUNT || {};
  var ON = !!(CFG.shop && CFG.clientId);
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return [].slice.call((c || document).querySelectorAll(s)); };
  var page = $('#acct');
  var SESSION_KEY = 'tp-acct', SYNC_KEY = 'tp-cart-sync', FLOW_KEY = 'tp-acct-flow', EP_KEY = 'tp-acct-ep';
  var session = null, me = null, ep = null;

  function show(id) {
    if (!page) return;
    $$('[data-view]', page).forEach(function (v) { v.hidden = v.getAttribute('data-view') !== id; });
  }
  if (!ON) { show('off'); return; }

  $$('[data-acct]').forEach(function (el) { el.hidden = false; });

  function read(key) { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { return null; } }
  function write(key, v) { try { if (v) localStorage.setItem(key, JSON.stringify(v)); else localStorage.removeItem(key); } catch (e) {} }

  session = read(SESSION_KEY);
  var params = new URLSearchParams(location.search);
  var returning = !!page && (params.has('code') || params.has('error'));
  if (!page && !session) return;          // store page, nobody signed in: nothing more to do

  var msg = $('#acct-msg');
  function say(text, bad) {
    if (!msg) return;
    msg.textContent = text || '';
    msg.hidden = !text;
    msg.classList.toggle('bad', !!bad);
    if (text && msg.scrollIntoView && msg.getBoundingClientRect().top < 70) msg.scrollIntoView({ block: 'center' });
  }
  function busy(form, on, label) {
    var b = $('button[type=submit]', form);
    if (!b) return;
    if (on) { b._was = [].slice.call(b.childNodes); b.textContent = label || 'One moment…'; b.disabled = true; }
    else { if (b._was) { b.textContent = ''; b._was.forEach(function (n) { b.appendChild(n); }); b._was = null; } b.disabled = false; }
  }
  function val(form, name) { var f = form.elements[name]; return f ? String(f.value || '').trim() : ''; }
  var OFFLINE = 'Could not reach the store. Check your connection and try again.';

  /* ── Talking to Shopify ── */
  function json(r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); }
  /* Where Shopify's sign-in and account addresses are. Asked once per visit, from the shop's own address. */
  function endpoints() {
    if (ep) return Promise.resolve(ep);
    try { ep = JSON.parse(sessionStorage.getItem(EP_KEY) || 'null'); } catch (e) { ep = null; }
    if (ep && ep.shop === CFG.shop) return Promise.resolve(ep);
    var base = 'https://' + CFG.shop + '/.well-known/';
    return Promise.all([fetch(base + 'openid-configuration').then(json), fetch(base + 'customer-account-api').then(json)]).then(function (d) {
      ep = { shop: CFG.shop, auth: d[0].authorization_endpoint, token: d[0].token_endpoint, out: d[0].end_session_endpoint, api: d[1].graphql_api };
      if (!ep.auth || !ep.token || !ep.api) { ep = null; throw new Error('sign-in addresses missing'); }
      try { sessionStorage.setItem(EP_KEY, JSON.stringify(ep)); } catch (e) {}
      return ep;
    });
  }
  function b64(bytes) {
    var s = ''; for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function random(n) { var a = new Uint8Array(n); crypto.getRandomValues(a); return b64(a); }
  function tokenCall(fields) {
    return endpoints().then(function (e) {
      fields.client_id = CFG.clientId;
      return fetch(e.token, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(fields).toString() });
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (!r.ok || !d.access_token) { var err = new Error(d.error || 'token'); err.refused = r.status >= 400 && r.status < 500; throw err; }
        session = { access: d.access_token, refresh: d.refresh_token || (session && session.refresh) || '', id: d.id_token || (session && session.id) || '', exp: Date.now() + (Number(d.expires_in) || 3600) * 1000 };
        write(SESSION_KEY, session);
        return session.access;
      });
    });
  }
  function forget() { session = null; me = null; write(SESSION_KEY, null); }
  var refreshing = null;
  /* A token that is good for at least another minute, or null when nobody is signed in */
  function token(force) {
    if (!session) return Promise.resolve(null);
    if (!force && session.exp - Date.now() > 60000) return Promise.resolve(session.access);
    if (!session.refresh) { forget(); return Promise.resolve(null); }
    if (!refreshing) refreshing = tokenCall({ grant_type: 'refresh_token', refresh_token: session.refresh }).then(
      function (t) { refreshing = null; return t; },
      function (err) { refreshing = null; if (err.refused) { forget(); return null; } throw err; });
    return refreshing;
  }
  /* The checkout (shop.js) asks for this, so a signed-in customer stays signed in at Shopify's checkout */
  window.TP_ACCT_TOKEN = function () { return token().catch(function () { return null; }); };

  function gql(query, variables, again) {
    return Promise.all([endpoints(), token()]).then(function (a) {
      if (!a[1]) { var gone = new Error('signed out'); gone.signedOut = true; throw gone; }
      return fetch(a[0].api, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': a[1] }, body: JSON.stringify({ query: query, variables: variables || {} }) });
    }).then(function (r) {
      if (r.status === 401 && !again) return token(true).then(function () { return gql(query, variables, true); });
      if (r.status === 401) { forget(); var gone = new Error('signed out'); gone.signedOut = true; throw gone; }
      return json(r);
    }).then(function (d) {
      if (d && d.data !== undefined && !(d.errors && d.errors.length)) return d.data;
      if (d && d.data !== undefined) return d.data;
      throw new Error((d && d.errors && d.errors[0] && d.errors[0].message) || 'no data');
    });
  }

  function signIn() {
    var verifier = random(48), state = random(16);
    return Promise.all([endpoints(), crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))]).then(function (a) {
      write(FLOW_KEY, { verifier: verifier, state: state, at: Date.now() });
      var u = new URL(a[0].auth);
      u.searchParams.set('scope', 'openid email customer-account-api:full');
      u.searchParams.set('client_id', CFG.clientId);
      u.searchParams.set('response_type', 'code');
      u.searchParams.set('redirect_uri', location.origin + '/account.html');
      u.searchParams.set('state', state);
      u.searchParams.set('nonce', random(16));
      u.searchParams.set('code_challenge', b64(new Uint8Array(a[1])));
      u.searchParams.set('code_challenge_method', 'S256');
      location.href = u.toString();
    });
  }
  /* Back from Shopify's sign-in page with a one-time code: swap it for the customer's session */
  function finishSignIn() {
    var flow = read(FLOW_KEY); write(FLOW_KEY, null);
    var code = params.get('code'), state = params.get('state'), problem = params.get('error');
    history.replaceState(null, '', location.pathname);
    if (problem) return Promise.reject(new Error(problem === 'access_denied' ? 'cancelled' : 'refused'));
    if (!flow || !code || flow.state !== state) return Promise.reject(new Error('stale'));
    return tokenCall({ grant_type: 'authorization_code', redirect_uri: location.origin + '/account.html', code: code, code_verifier: flow.verifier });
  }

  /* ── The customer ── */
  var FIELDS = { business: 'trade_business', nzbn: 'trade_nzbn', phone: 'trade_phone', note: 'trade_note', applied: 'trade_applied_on', cart: 'saved_cart' };
  var TYPES = { trade_business: 'single_line_text_field', trade_nzbn: 'single_line_text_field', trade_phone: 'single_line_text_field', trade_note: 'multi_line_text_field', trade_applied_on: 'date', saved_cart: 'json' };
  function loadMe() {
    var q = 'query{customer{id firstName lastName emailAddress{emailAddress}' +
      Object.keys(FIELDS).map(function (k) { return ' ' + k + ':metafield(namespace:"custom",key:"' + FIELDS[k] + '"){value}'; }).join('') + '}}';
    return gql(q).then(function (d) {
      var c = d && d.customer;
      if (!c) throw new Error('no customer');
      var v = function (k) { return (c[k] && c[k].value) || ''; };
      me = { id: c.id, first: c.firstName || '', last: c.lastName || '', email: (c.emailAddress && c.emailAddress.emailAddress) || '',
        business: v('business'), nzbn: v('nzbn'), phone: v('phone'), note: v('note'), applied: v('applied'), cartRaw: v('cart'), tags: [] };
      /* Tags are set by the shop owner only. Asked for on their own, so a hiccup here never blocks sign-in. */
      return gql('query{customer{tags}}').then(function (t) {
        me.tags = ((t && t.customer && t.customer.tags) || []).map(function (s) { return String(s).toLowerCase().trim(); });
      }, function () {});
    }).then(function () { return me; });
  }
  function tradeStatus() {
    if (!me) return 'none';
    if (me.tags.indexOf('trade') > -1) return 'approved';
    if (me.tags.indexOf('trade-declined') > -1) return 'declined';
    return me.applied ? 'pending' : 'none';
  }
  function setFields(values) {
    var set = [], del = [];
    Object.keys(values).forEach(function (key) {
      var item = { ownerId: me.id, namespace: 'custom', key: key };
      if (values[key] === '') del.push(item); else { item.type = TYPES[key]; item.value = values[key]; set.push(item); }
    });
    var run = set.length ? gql('mutation($m:[MetafieldsSetInput!]!){metafieldsSet(metafields:$m){userErrors{field message}}}', { m: set }).then(function (d) {
      var errs = d && d.metafieldsSet && d.metafieldsSet.userErrors;
      if (!d || !d.metafieldsSet || (errs && errs.length)) throw new Error((errs && errs[0] && errs[0].message) || 'not saved');
    }) : Promise.resolve();
    /* an emptied optional answer is removed; if that fails the old answer simply stays */
    return run.then(function () {
      if (!del.length) return;
      return gql('mutation($m:[MetafieldIdentifierInput!]!){metafieldsDelete(metafields:$m){userErrors{field message}}}', { m: del }).catch(function () {});
    });
  }

  function mark() {
    var inn = !!session;
    $$('.acct-ico').forEach(function (a) {
      a.classList.toggle('in', inn);
      a.setAttribute('aria-label', inn ? 'Your account (signed in)' : 'Sign in or create an account');
    });
    $$('[data-acct-out]').forEach(function (el) { el.hidden = inn; });
    $$('[data-acct-in]').forEach(function (el) { el.hidden = !inn; });
    $$('[data-acct-trade]').forEach(function (el) { el.hidden = tradeStatus() !== 'approved'; });
  }

  /* ── The saved cart ──
     Kept in the customer's Shopify record as { at, items }.
     First sign-in on a device: the device's cart and the account's cart are joined.
     After that the newest one wins, so something removed on the phone stays removed on the laptop. */
  var pushTimer = null;
  function clean(items) {
    if (!Array.isArray(items)) return [];
    return items.filter(function (l) {
      return l && typeof l.id === 'string' && typeof l.name === 'string' && typeof l.img === 'string' && l.img.indexOf('/assets/') === 0;
    }).slice(0, 60).map(function (l) {
      return { id: l.id.slice(0, 80), name: l.name.slice(0, 160), img: l.img.slice(0, 300), qty: Math.max(1, Math.min(99, parseInt(l.qty, 10) || 1)) };
    });
  }
  function join(a, b) {
    var out = a.map(function (l) { return { id: l.id, name: l.name, img: l.img, qty: l.qty }; });
    b.forEach(function (l) {
      var hit = out.filter(function (o) { return o.id === l.id; })[0];
      if (hit) hit.qty = Math.max(hit.qty, l.qty); else out.push(l);
    });
    return out;
  }
  function pushCart() {
    if (!me || !window.TP_CART) return Promise.resolve();
    var uid = me.id, at = new Date().toISOString();
    return setFields({ saved_cart: JSON.stringify({ at: at, items: clean(window.TP_CART.get()) }) }).then(function () {
      write(SYNC_KEY, { uid: uid, at: at, dirty: false });
      cartLine();
    }, function () {});
  }
  function syncCart() {
    cartLine();
    if (!me || !window.TP_CART) return;
    var remote = null;
    try { remote = JSON.parse(me.cartRaw || 'null'); } catch (e) { remote = null; }
    if (remote && (typeof remote.at !== 'string' || isNaN(Date.parse(remote.at)))) remote = null;
    var s = read(SYNC_KEY), local = clean(window.TP_CART.get()), theirs = remote ? clean(remote.items) : [];
    if (!s || s.uid !== me.id) { window.TP_CART.set(join(theirs, local)); return pushCart(); }
    if (!remote) return pushCart();
    if (Date.parse(remote.at) > Date.parse(s.at)) {
      if (s.dirty) { window.TP_CART.set(join(local, theirs)); return pushCart(); }
      window.TP_CART.set(theirs);
      write(SYNC_KEY, { uid: me.id, at: remote.at, dirty: false });
      cartLine();
      return;
    }
    if (s.dirty) return pushCart();
  }
  document.addEventListener('tp-cart-change', function () {
    cartLine();
    if (!me) return;
    var s = read(SYNC_KEY);
    if (s && s.uid === me.id) { s.dirty = true; write(SYNC_KEY, s); }
    clearTimeout(pushTimer);
    pushTimer = setTimeout(pushCart, 700);
  });
  function cartLine() {
    var el = $('#acct-cart-line');
    if (!el || !window.TP_CART) return;
    var n = window.TP_CART.get().reduce(function (t, l) { return t + l.qty; }, 0);
    el.textContent = n === 0 ? 'Your cart is empty. Anything you add is saved to your account.'
      : (n === 1 ? '1 item' : n + ' items') + ' saved in your cart. They will be there on any device you sign in on.';
  }

  /* ── The account page ── */
  function fill() {
    $('#acct-hello').textContent = me.first ? 'Hi ' + me.first + '.' : 'Your account.';
    $('#acct-email').textContent = me.email;
    var d = $('#acct-details');
    d.elements.first.value = me.first; d.elements.last.value = me.last;
    var st = tradeStatus();
    $$('[data-trade]', page).forEach(function (el) { el.hidden = el.getAttribute('data-trade').split(' ').indexOf(st) < 0; });
    var t = $('#acct-trade');
    t.elements.business.value = me.business; t.elements.nzbn.value = me.nzbn;
    t.elements.phone.value = me.phone; t.elements.note.value = me.note;
    $$('[data-biz]', page).forEach(function (el) { el.textContent = me.business || 'your business'; });
    var more = $('#acct-shopify');
    if (more && ep && ep.api) more.href = ep.api.split('/customer/api/')[0];
    cartLine();
  }

  function wire() {
    $('#acct-go').addEventListener('click', function () {
      var b = this; say(''); b.disabled = true;
      signIn().catch(function () { b.disabled = false; say(OFFLINE, true); });
    });

    $('#acct-details').addEventListener('submit', function (e) {
      e.preventDefault(); var f = e.target; say(''); busy(f, true, 'Saving…');
      var next = { firstName: val(f, 'first').slice(0, 60), lastName: val(f, 'last').slice(0, 60) };
      gql('mutation($i:CustomerUpdateInput!){customerUpdate(input:$i){userErrors{field message}}}', { i: next }).then(function (d) {
        var errs = d && d.customerUpdate && d.customerUpdate.userErrors;
        if (!d || !d.customerUpdate || (errs && errs.length)) throw new Error('not saved');
        me.first = next.firstName; me.last = next.lastName;
        fill(); say('Saved.');
      }).catch(function (err) { if (!lost(err)) say('Sorry, that did not save. Please try again.', true); }).then(function () { busy(f, false); });
    });

    $('#acct-trade').addEventListener('submit', function (e) {
      e.preventDefault(); var f = e.target; say('');
      var next = { business: val(f, 'business').slice(0, 160), nzbn: val(f, 'nzbn').slice(0, 20), phone: val(f, 'phone').slice(0, 40), note: val(f, 'note').slice(0, 600) };
      if (next.business.length < 2) { say('Please add your business name.', true); return; }
      busy(f, true, 'Sending…');
      var today = new Date().toISOString().slice(0, 10);
      setFields({ trade_business: next.business, trade_nzbn: next.nzbn, trade_phone: next.phone, trade_note: next.note, trade_applied_on: today }).then(function () {
        me.business = next.business; me.nzbn = next.nzbn; me.phone = next.phone; me.note = next.note; me.applied = today;
        fill(); say('Thanks. Your trade application is in. We will email you once it is checked.');
      }).catch(function (err) { if (!lost(err)) say('Sorry, that did not send. Please try again, or email Joe@twopoints.co.nz.', true); }).then(function () { busy(f, false); });
    });

    $('#acct-signout').addEventListener('click', function () {
      say('');
      clearTimeout(pushTimer);
      pushCart().then(function () {
        var id = session && session.id, out = ep && ep.out;
        // The cart is safe in the account, so clear this device for whoever uses it next.
        forget(); write(SYNC_KEY, null);
        if (window.TP_CART) window.TP_CART.set([]);
        mark();
        if (out && id) { location.href = out + '?id_token_hint=' + encodeURIComponent(id) + '&post_logout_redirect_uri=' + encodeURIComponent(location.origin + '/account.html'); return; }
        show('out'); say('You are signed out. Your cart is saved to your account.');
      });
    });
  }
  /* The sign-in ran out while the page was open */
  function lost(err) {
    if (!err || !err.signedOut) return false;
    mark();
    if (page) { show('out'); say('You have been signed out. Please sign in again.', true); }
    return true;
  }

  function start() {
    mark();
    if (!session) { if (page) show('out'); return; }
    loadMe().then(function () {
      mark();
      if (page) { fill(); show('in'); }
      syncCart();
    }).catch(function (err) {
      if (lost(err)) return;
      if (page) { show('out'); say(OFFLINE, true); }
    });
  }

  if (page) wire();
  if (returning) {
    finishSignIn().then(start, function (err) {
      var m = String(err && err.message);
      if (session && m === 'stale') { start(); return; }
      show('out');
      say(m === 'cancelled' ? 'Sign-in was cancelled. Nothing has changed.' : m === 'stale' ? 'That sign-in link is out of date. Please try again.' : 'Sorry, we could not sign you in. Please try again.', true);
    });
  } else start();
})();
