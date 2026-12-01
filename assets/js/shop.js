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
