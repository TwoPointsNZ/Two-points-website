/* Two Points store accounts: sign in, trade pricing and a cart that follows the customer.
   Runs on the store page (icon, saved cart, trade prices) and on account.html (everything else).
   Database rules: store-backend/schema.sql. Settings: account-config.js. */
(function () {
  var CFG = window.TP_ACCOUNT || {};
  var ON = !!(CFG.url && CFG.key);
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return [].slice.call((c || document).querySelectorAll(s)); };
  var page = $('#acct');
  var SESSION_KEY = 'tp-acct', SYNC_KEY = 'tp-cart-sync';
  var sb = null, user = null, profile = null;

  function show(id) {
    if (!page) return;
    $$('[data-view]', page).forEach(function (v) { v.hidden = v.getAttribute('data-view') !== id; });
  }
  if (!ON) { show('off'); return; }

  $$('[data-acct]').forEach(function (el) { el.hidden = false; });

  var hasSession = false;
  try { hasSession = !!localStorage.getItem(SESSION_KEY); } catch (e) {}
  var returning = /[?#&](code|access_token|error_description|type)=/.test(location.href);
  if (!page && !hasSession) return;          // store page, nobody signed in: nothing more to load

  function plain(err) {
    var m = String((err && (err.message || err.error_description)) || err || '');
    if (/invalid login|invalid credentials/i.test(m)) return 'That email and password do not match.';
    if (/already registered|already exists/i.test(m)) return 'There is already an account for that email. Try signing in.';
    if (/not confirmed/i.test(m)) return 'Please confirm your email first. Check your inbox for our link.';
    if (/rate limit|too many|security purposes/i.test(m)) return 'Too many tries. Wait a minute and try again.';
    if (/password/i.test(m) && /least|short|weak/i.test(m)) return 'Please pick a longer password (at least 8 characters).';
    if (/expired|invalid.*(link|token)/i.test(m)) return 'That link has expired. Please ask for a new one.';
    if (/fetch|network|load failed/i.test(m)) return 'Could not reach the store. Check your connection and try again.';
    if (/business name|sign in first|not allowed|no trade application/i.test(m)) return m + '.';
    return 'Sorry, that did not work. Please try again.';
  }

  var lib = document.createElement('script');
  lib.src = '/assets/js/vendor/supabase.js?v=2';
  lib.onload = start;
  lib.onerror = function () { say('Could not load the sign-in. Check your connection and refresh the page.', true); show('out'); };
  document.head.appendChild(lib);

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
    if (on) { b.dataset.label = b.textContent; b.textContent = label || 'One moment…'; b.disabled = true; }
    else { b.textContent = b.dataset.label || b.textContent; b.disabled = false; }
  }
  function val(form, name) { var f = form.elements[name]; return f ? String(f.value || '').trim() : ''; }

  function start() {
    sb = window.supabase.createClient(CFG.url, CFG.key, { auth: { storageKey: SESSION_KEY, flowType: 'pkce' } });
    var recovering = false;
    sb.auth.onAuthStateChange(function (event, session) {
      // Never call the database from inside this callback: hand over to the next tick.
      setTimeout(function () {
        if (event === 'PASSWORD_RECOVERY') { recovering = true; user = session && session.user; markIcon(); show('newpass'); return; }
        if (event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') return;
        var was = user && user.id;
        user = session ? session.user : null;
        markIcon();
        if (!user) { profile = null; clearTrade(); if (page && !recovering) show('out'); return; }
        if (was === user.id && profile) return;
        loadProfile().then(function () {
          if (page && !recovering) { fill(); show('in'); loadAdmin(); }
          syncCart();
          tradePrices();
        });
      }, 0);
    });
    if (page) wire();
    if (page && returning) history.replaceState(null, '', location.pathname);
  }

  function markIcon() {
    $$('.acct-ico').forEach(function (a) {
      a.classList.toggle('in', !!user);
      a.setAttribute('aria-label', user ? 'Your account (signed in)' : 'Sign in or create an account');
    });
    $$('[data-acct-out]').forEach(function (el) { el.hidden = !!user; });
    $$('[data-acct-in]').forEach(function (el) { el.hidden = !user; });
  }

  function loadProfile() {
    return sb.from('profiles').select('*').eq('id', user.id).maybeSingle().then(function (r) {
      profile = r.data || { id: user.id, email: user.email, full_name: '', phone: '', trade_status: 'none' };
    }, function () { profile = { id: user.id, email: user.email, full_name: '', phone: '', trade_status: 'none' }; });
  }

  /* ── The saved cart ──
     First sign-in on a device: the device's cart and the account's cart are joined.
     After that the newest one wins, so something removed on the phone stays removed on the laptop. */
  var pushTimer = null;
  function syncState() { try { return JSON.parse(localStorage.getItem(SYNC_KEY) || 'null'); } catch (e) { return null; } }
  function setSync(s) { try { if (s) localStorage.setItem(SYNC_KEY, JSON.stringify(s)); else localStorage.removeItem(SYNC_KEY); } catch (e) {} }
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
    if (!user || !window.TP_CART) return Promise.resolve();
    var uid = user.id;
    return sb.from('carts').upsert({ user_id: uid, items: clean(window.TP_CART.get()) }).select('updated_at').single().then(function (r) {
      if (r.error || !r.data) return;
      setSync({ uid: uid, at: r.data.updated_at, dirty: false });
      cartLine();
    }, function () {});
  }
  function syncCart() {
    cartLine();
    if (!user || !window.TP_CART) return;
    var uid = user.id;
    sb.from('carts').select('items, updated_at').eq('user_id', uid).maybeSingle().then(function (r) {
      if (r.error) return;
      var s = syncState(), local = clean(window.TP_CART.get()), remote = r.data;
      var theirs = remote ? clean(remote.items) : [];
      if (!s || s.uid !== uid) { window.TP_CART.set(join(theirs, local)); return pushCart(); }
      if (!remote) return pushCart();
      if (Date.parse(remote.updated_at) > Date.parse(s.at)) {
        if (s.dirty) { window.TP_CART.set(join(local, theirs)); return pushCart(); }
        window.TP_CART.set(theirs);
        setSync({ uid: uid, at: remote.updated_at, dirty: false });
        cartLine();
        return;
      }
      if (s.dirty) return pushCart();
    }, function () {});
  }
  document.addEventListener('tp-cart-change', function () {
    cartLine();
    if (!user) return;
    var s = syncState();
    if (s && s.uid === user.id) { s.dirty = true; setSync(s); }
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

  /* ── Trade prices: only fetched for approved trade customers, never in the page's own files ── */
  function clearTrade() { $$('.ptrade').forEach(function (p) { p.remove(); }); }
  function tradePrices() {
    clearTrade();
    if (!profile || profile.trade_status !== 'approved' || !$('.product')) return;
    sb.from('trade_prices').select('product, price_nzd').then(function (r) {
      if (r.error || !r.data) return;
      var by = {};
      r.data.forEach(function (p) { by[String(p.product).toLowerCase()] = Number(p.price_nzd); });
      $$('.product[data-name]').forEach(function (card) {
        var price = by[card.dataset.name.toLowerCase()];
        if (!(price >= 0)) return;
        var p = document.createElement('p');
        p.className = 'ptrade';
        p.textContent = 'Your trade price: $' + price.toFixed(2).replace(/\.00$/, '') + ' incl GST';
        var foot = $('.pact', card) || card.lastElementChild;
        card.insertBefore(p, foot);
      });
    }, function () {});
  }

  /* ── The account page ── */
  function fill() {
    $('#acct-hello').textContent = profile.full_name ? 'Hi ' + profile.full_name.split(' ')[0] + '.' : 'Your account.';
    $('#acct-email').textContent = user.email || '';
    var d = $('#acct-details');
    d.elements.full_name.value = profile.full_name || '';
    d.elements.phone.value = profile.phone || '';
    var st = profile.trade_status || 'none';
    $$('[data-trade]', page).forEach(function (el) { el.hidden = el.getAttribute('data-trade').split(' ').indexOf(st) < 0; });
    var t = $('#acct-trade');
    if (st === 'declined' || st === 'none') {
      t.elements.business.value = profile.business_name || '';
      t.elements.nzbn.value = profile.nzbn || '';
      t.elements.note.value = profile.trade_note || '';
    }
    $$('[data-biz]', page).forEach(function (el) { el.textContent = profile.business_name || 'your business'; });
    cartLine();
  }

  function loadAdmin() {
    var box = $('#acct-admin'), list = $('#acct-admin-list');
    box.hidden = true;
    sb.rpc('is_admin').then(function (r) {
      if (r.error || r.data !== true) return;
      return sb.rpc('trade_applications').then(function (a) {
        if (a.error) return;
        box.hidden = false;
        list.innerHTML = '';
        var rows = a.data || [];
        $('#acct-admin-none').hidden = rows.length > 0;
        var waiting = rows.filter(function (p) { return p.trade_status === 'pending'; }).length;
        $('#acct-admin-count').textContent = waiting ? waiting + ' waiting' : 'None waiting';
        $('#acct-admin-count').classList.toggle('hot', waiting > 0);
        rows.forEach(function (p) {
          var li = document.createElement('li');
          li.className = 'acct-app';
          li.innerHTML = '<div><b></b><span class="who"></span><span class="note"></span></div>' +
            '<div class="acct-app-do"><i class="acct-tag"></i><button class="btn small ink" type="button">Approve</button><button class="btn small paper" type="button">Decline</button></div>';
          $('b', li).textContent = p.business_name || '(no business name)';
          $('.who', li).textContent = [p.full_name, p.email, p.phone, p.nzbn ? 'NZBN ' + p.nzbn : ''].filter(Boolean).join(' · ');
          $('.note', li).textContent = p.trade_note || '';
          var tag = $('.acct-tag', li);
          tag.textContent = p.trade_status === 'pending' ? 'Waiting' : p.trade_status === 'approved' ? 'Trade' : 'Declined';
          tag.classList.add(p.trade_status);
          var btns = $$('button', li);
          btns[0].hidden = p.trade_status === 'approved';
          btns[1].hidden = p.trade_status === 'declined';
          btns[1].textContent = p.trade_status === 'approved' ? 'Remove trade' : 'Decline';
          btns.forEach(function (b, i) {
            b.addEventListener('click', function () {
              btns.forEach(function (x) { x.disabled = true; });
              sb.rpc('decide_trade', { p_user: p.id, p_approve: i === 0 }).then(function (d) {
                if (d.error) { say(plain(d.error), true); btns.forEach(function (x) { x.disabled = false; }); return; }
                say((p.business_name || p.email) + (i === 0 ? ' now has trade pricing.' : ' does not have trade pricing.'));
                loadAdmin();
              });
            });
          });
          list.appendChild(li);
        });
      });
    });
  }

  function wire() {
    $$('[data-go]', page).forEach(function (b) {
      b.addEventListener('click', function () { say(''); show(b.getAttribute('data-go')); });
    });

    $('#acct-signin').addEventListener('submit', function (e) {
      e.preventDefault(); var f = e.target; say(''); busy(f, true, 'Signing in…');
      sb.auth.signInWithPassword({ email: val(f, 'email'), password: f.elements.password.value }).then(function (r) {
        busy(f, false);
        if (r.error) say(plain(r.error), true); else f.reset();
      });
    });

    $('#acct-create').addEventListener('submit', function (e) {
      e.preventDefault(); var f = e.target; say('');
      if (f.elements.password.value.length < 8) { say('Please pick a password of at least 8 characters.', true); return; }
      busy(f, true, 'Creating your account…');
      sb.auth.signUp({
        email: val(f, 'email'), password: f.elements.password.value,
        options: { data: { full_name: val(f, 'full_name') }, emailRedirectTo: location.origin + '/account.html' }
      }).then(function (r) {
        busy(f, false);
        if (r.error) { say(plain(r.error), true); return; }
        f.reset();
        if (!r.data || !r.data.session) { show('out'); say('Nearly there. We have emailed you a link. Tap it to confirm your address, then sign in.'); }
      });
    });

    $('#acct-forgot').addEventListener('submit', function (e) {
      e.preventDefault(); var f = e.target; say(''); busy(f, true, 'Sending…');
      sb.auth.resetPasswordForEmail(val(f, 'email'), { redirectTo: location.origin + '/account.html' }).then(function (r) {
        busy(f, false);
        if (r.error) { say(plain(r.error), true); return; }
        f.reset(); show('out');
        say('If there is an account for that email, a link to set a new password is on its way.');
      });
    });

    $('#acct-newpass').addEventListener('submit', function (e) {
      e.preventDefault(); var f = e.target; say('');
      if (f.elements.password.value.length < 8) { say('Please pick a password of at least 8 characters.', true); return; }
      busy(f, true, 'Saving…');
      sb.auth.updateUser({ password: f.elements.password.value }).then(function (r) {
        busy(f, false);
        if (r.error) { say(plain(r.error), true); return; }
        f.reset();
        loadProfile().then(function () { fill(); show('in'); loadAdmin(); say('Your new password is saved.'); });
      });
    });

    $('#acct-details').addEventListener('submit', function (e) {
      e.preventDefault(); var f = e.target; say(''); busy(f, true, 'Saving…');
      var next = { full_name: val(f, 'full_name').slice(0, 120), phone: val(f, 'phone').slice(0, 40) };
      sb.from('profiles').update(next).eq('id', user.id).then(function (r) {
        busy(f, false);
        if (r.error) { say(plain(r.error), true); return; }
        profile.full_name = next.full_name; profile.phone = next.phone;
        fill(); say('Saved.');
      });
    });

    $('#acct-trade').addEventListener('submit', function (e) {
      e.preventDefault(); var f = e.target; say('');
      if (val(f, 'business').length < 2) { say('Please add your business name.', true); return; }
      busy(f, true, 'Sending…');
      sb.rpc('apply_for_trade', { p_business: val(f, 'business'), p_nzbn: val(f, 'nzbn'), p_note: val(f, 'note') }).then(function (r) {
        busy(f, false);
        if (r.error) { say(plain(r.error), true); return; }
        loadProfile().then(function () { fill(); say('Thanks. Your trade application is in. We will email you once it is checked.'); });
      });
    });

    $('#acct-signout').addEventListener('click', function () {
      say('');
      clearTimeout(pushTimer);
      pushCart().then(function () { return sb.auth.signOut(); }).then(function () {
        // The cart is safe in the account, so clear this device for whoever uses it next.
        setSync(null);
        if (window.TP_CART) window.TP_CART.set([]);
        say('You are signed out. Your cart is saved to your account.');
      });
    });

    var del = $('#acct-delete'), sure = $('#acct-delete-sure');
    del.addEventListener('click', function () { sure.hidden = false; del.hidden = true; $('button', sure).focus(); });
    $('#acct-delete-no').addEventListener('click', function () { sure.hidden = true; del.hidden = false; });
    $('#acct-delete-yes').addEventListener('click', function () {
      sb.rpc('delete_my_account').then(function (r) {
        if (r.error) { say(plain(r.error), true); return; }
        sure.hidden = true; del.hidden = false;
        setSync(null);
        sb.auth.signOut({ scope: 'local' }).then(function () { say('Your account and everything saved with it has been deleted.'); });
      });
    });
  }
})();
