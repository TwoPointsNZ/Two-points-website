/* Private contract-signing page (twopoints.co.nz/agreement/#t=…).
 * Everything about the agreement (people, price, contract, signatures) comes from Simple's
 * signing service; nothing private lives in this public repo. The key after the # is never
 * sent to this web server. While the agreement is switched off, the page only says so.
 * Signing is always the signer's own act: the boxes start unticked and the pad starts blank. */
(() => {
  'use strict';
  const API = document.querySelector('meta[name="agreement-api"]').content;
  const token = (new URLSearchParams(location.hash.slice(1)).get('t') || '').toLowerCase();
  const $app = document.getElementById('app');
  const $steps = document.getElementById('steps');
  let data = null, values = {}, step = 1;

  // Tiny DOM helper (text only: never sets HTML from data)
  const h = (tag, attrs, ...kids) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
    return el;
  };
  const show = (...nodes) => { $app.replaceChildren(...nodes); };
  const nz = (iso) => new Date(iso).toLocaleString('en-NZ', { timeZone: 'Pacific/Auckland', day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
  const setHero = (title, sub) => { document.getElementById('title').textContent = title; document.getElementById('sub').textContent = sub || ''; };

  async function call(action, body) {
    const res = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, token, ...body }), cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
    let out = {};
    try { out = await res.json(); } catch { /* empty */ }
    if (!res.ok) { const e = new Error(out.error || 'Something went wrong. Please try again.'); e.code = out.code; throw e; }
    return out;
  }

  function closed(msg) {
    $steps.hidden = true;
    setHero('Not open yet', '');
    show(h('div', { class: 'panel' }, h('h2', null, 'This agreement isn’t open yet.'), h('p', { class: 'lead' }, msg || 'Joe will send you the link when it’s ready.')));
  }

  /* ---------- Contract rendering ---------- */
  const FILL = /\{\{(\w+)\}\}/g;
  const BLANK = { insurer: 'to follow before work starts', policy_no: 'to follow before work starts', tech1: 'to follow before work starts', tech2: 'to follow before work starts', start_date: 'to be agreed in writing', accounts_email: 'same as above', signed_date: 'the date you sign', pl_cover: 'NZ$2,000,000 minimum' };
  function filled(text) {
    const out = []; let last = 0;
    text.replace(FILL, (m, key, i) => {
      out.push(text.slice(last, i)); last = i + m.length;
      const v = String(values[key] ?? '').trim();
      out.push(v ? h('span', { class: 'fill' }, v) : h('span', { class: 'blank' }, BLANK[key] || 'to fill in'));
      return m;
    });
    out.push(text.slice(last));
    return out;
  }
  // A schedule value can hold several lines; "Label: value" lines show as a small labelled list, not one long sentence.
  function schedValue(v) {
    const parts = String(v).split('\n').map(t => t.trim()).filter(Boolean);
    if (parts.length < 2) return filled(v);
    return h('dl', { class: 'sub' }, parts.map(t => {
      const m = /^([^:]{2,24}): (.+)$/.exec(t);
      return h('div', { class: 'sub-row' }, h('dt', null, m ? m[1] : ''), h('dd', null, filled(m ? m[2] : t)));
    }));
  }
  function renderContract(c, signers) {
    const body = h('div', { class: 'doc-body' });
    const head = h('header', { class: 'doc-head' },
      h('p', { class: 'eyebrow' }, 'The agreement'),
      h('h2', { class: 'd-title' }, c.title), h('p', { class: 'd-sub' }, c.sub),
      h('div', { class: 'chips' }, h('span', { class: 'chip' }, `${c.sections.length} sections + schedule`), h('span', { class: 'chip' }, 'New Zealand law'), h('span', { class: 'chip' }, `Version ${c.version}`)));
    const secHead = (num, title) => h('h3', { class: 'sec-h' }, num ? h('span', { class: 'num' }, String(num).padStart(2, '0')) : null, h('span', null, title));
    for (const s of c.sections) {
      const sec = h('section', { class: 'sec' }, secHead(s.n, s.h));
      for (const b of s.blocks) {
        if (b.t === 'p') sec.append(h('p', null, filled(b.text)));
        else if (b.t === 'h3') sec.append(h('h4', null, filled(b.text)));
        else if (b.t === 'ul') sec.append(h('ul', null, b.items.map(i => {
          // "Term — meaning" lists: the term in bold
          const m = /^([^—]{2,40}) — (.*)$/.exec(i);
          return h('li', null, m && s.h === 'Definitions' ? [h('strong', null, m[1]), ' — ', filled(m[2])] : filled(i));
        })));
        else if (b.t === 'kv') sec.append(h('div', { class: 'party' + (/contractor/i.test(b.label || '') ? ' contractor' : '') },
          b.label ? h('p', { class: 'p-label' }, b.label) : null,
          h('dl', null, b.rows.map(([k, v]) => h('div', { class: 'row' }, h('dt', null, k), h('dd', null, filled(v)))))));
        else if (b.t === 'fee') sec.append(h('div', { class: 'fee' },
          b.rows.map(([k, v]) => h('div', { class: 'row' }, h('span', null, k), h('b', null, v))),
          h('div', { class: 'row total' }, h('span', null, b.total[0]), h('span', { class: 'amt' }, b.total[1]))));
      }
      body.append(sec);
    }
    body.append(h('section', { class: 'sec' }, secHead(null, 'Schedule — job details'),
      h('table', { class: 'sched' },
        h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Item'), h('th', { scope: 'col' }, 'Details'))),
        h('tbody', null, c.schedule.map(([k, v]) => {
          const m = /^(\d+)\.\s*(.*)$/.exec(k);
          return h('tr', null, h('td', { class: 'k' }, m ? [h('span', { class: 'i' }, m[1]), m[2]] : k), h('td', { class: 'v' }, schedValue(v)));
        })))));
    const sb = (who, name, s) => h('div', { class: 'sb' }, h('p', { class: 'who' }, who),
      h('div', { class: 'sig-space' }, s && s.signature ? h('img', { src: s.signature, alt: `${s.name}’s signature` }) : null),
      h('p', { class: 'nm' }, filled(name)), h('p', { class: 'dt' }, s ? `Signed ${nz(s.at)}` : 'Date and time added when signed'));
    body.append(h('section', { class: 'sec' }, secHead(null, 'Signed by the parties'),
      h('div', { class: 'signed-by' },
        sb('Two Points Limited', c.signNames.owner, signers && signers.owner),
        sb('Contractor', c.signNames.contractor, signers && signers.contractor))));
    body.append(h('p', { class: 'end', id: 'contract-end' }, `End of agreement · ${c.version}`));
    return h('article', { class: 'doc', 'aria-label': 'The contract' }, head, body);
  }

  /* ---------- Signature pad (draw or type). Starts blank every time. ---------- */
  function signaturePad(nameInput) {
    let mode = 'draw', drawn = false, typed = '';
    const canvas = h('canvas', { 'aria-label': 'Signature area' });
    const hint = h('span', { class: 'hintx' }, 'Sign here');
    const clear = h('button', { type: 'button', class: 'clear', onclick: () => reset() }, 'Clear');
    const pad = h('div', { class: 'pad' }, canvas, h('span', { class: 'line' }), hint, clear);
    const ctx = canvas.getContext('2d');
    const tabs = h('div', { class: 'sign-tabs', role: 'group', 'aria-label': 'How to sign' },
      h('button', { type: 'button', 'aria-pressed': 'true', onclick: () => setMode('draw') }, 'Draw'),
      h('button', { type: 'button', 'aria-pressed': 'false', onclick: () => setMode('type') }, 'Type'));
    let onChange = () => {};
    const size = () => {
      const r = canvas.getBoundingClientRect(), dpr = Math.max(1, window.devicePixelRatio || 1);
      canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#15171a'; ctx.lineWidth = 2.4;
    };
    function reset() { drawn = false; ctx.clearRect(0, 0, canvas.width, canvas.height); hint.hidden = false; if (mode === 'type') drawTyped(); onChange(); }
    function setMode(m) {
      mode = m; pad.classList.toggle('typed', m === 'type');
      tabs.children[0].setAttribute('aria-pressed', String(m === 'draw')); tabs.children[1].setAttribute('aria-pressed', String(m === 'type'));
      clear.hidden = m === 'type'; drawn = false; ctx.clearRect(0, 0, canvas.width, canvas.height); hint.hidden = false;
      if (m === 'type') drawTyped();
      onChange();
    }
    function drawTyped() {
      typed = (nameInput.value || '').trim();
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (!typed) { hint.hidden = false; return; }
      hint.hidden = true;
      const w = canvas.getBoundingClientRect().width;
      let fs = 46;
      ctx.font = `italic ${fs}px "Snell Roundhand", "Segoe Script", "Brush Script MT", "Apple Chancery", cursive`;
      while (ctx.measureText(typed).width > w - 50 && fs > 18) { fs -= 2; ctx.font = ctx.font.replace(/\d+px/, fs + 'px'); }
      ctx.fillStyle = '#15171a'; ctx.fillText(typed, 24, 190 - 54);
    }
    nameInput.addEventListener('input', () => { if (mode === 'type') { drawTyped(); onChange(); } });
    let last = null;
    const pos = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    canvas.addEventListener('pointerdown', (e) => { if (mode !== 'draw') return; canvas.setPointerCapture(e.pointerId); last = pos(e); ctx.beginPath(); ctx.arc(last.x, last.y, 1.2, 0, Math.PI * 2); ctx.fill(); });
    canvas.addEventListener('pointermove', (e) => {
      if (!last || mode !== 'draw') return;
      const p = pos(e); ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke(); last = p;
      if (!drawn) { drawn = true; hint.hidden = true; onChange(); }
    });
    const end = () => { last = null; };
    canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end); canvas.addEventListener('pointerleave', end);
    requestAnimationFrame(size);
    window.addEventListener('resize', () => { if (!drawn) { size(); if (mode === 'type') drawTyped(); } });
    return {
      el: h('div', null, tabs, pad),
      has: () => mode === 'draw' ? drawn : !!typed,
      png: () => {
        // White background, trimmed to a sensible size: what the PDF shows.
        const out = document.createElement('canvas'); out.width = 900; out.height = 300;
        const o = out.getContext('2d'); o.fillStyle = '#fff'; o.fillRect(0, 0, 900, 300);
        o.drawImage(canvas, 0, 0, 900, 300); return out.toDataURL('image/png');
      },
      onChange: (fn) => { onChange = fn; },
    };
  }

  /* ---------- Contractor ---------- */
  function setStep(n) {
    step = n; $steps.hidden = false;
    [...$steps.children].forEach(li => { const s = +li.dataset.step; li.className = s === n ? 'on' : s < n ? 'done' : ''; });
    window.scrollTo(0, 0);
    if (n === 1) stepDetails(); else if (n === 2) stepRead(); else stepSign();
  }

  function stepDetails() {
    const inputs = {};
    const gstNone = h('input', { type: 'checkbox' });
    const grid = h('div', { class: 'fields' }, data.fields.map(f => {
      const type = /email/.test(f.key) ? 'email' : f.key === 'phone' ? 'tel' : 'text';
      const inp = h('input', { type, id: 'f-' + f.key, name: f.key, autocomplete: { name: 'name', email: 'email', phone: 'tel', address: 'street-address', company: 'organization' }[f.key] || 'off', value: values[f.key] || '' });
      inp.addEventListener('input', () => { values[f.key] = inp.value; inp.classList.remove('bad'); });
      inputs[f.key] = inp;
      const wide = ['address', 'company', 'insurer'].includes(f.key);
      const extra = f.key === 'gst' ? h('label', { class: 'check small' }, gstNone, 'Not GST registered') : null;
      return h('div', { class: 'field' + (wide ? ' wide' : '') },
        h('label', { for: 'f-' + f.key }, f.label, f.required ? h('span', { class: 'req' }, ' *') : null), inp, extra,
        f.hint && f.key !== 'gst' ? h('span', { class: 'hint' }, f.hint) : null);
    }));
    gstNone.checked = /not registered/i.test(values.gst || '');
    gstNone.addEventListener('change', () => { inputs.gst.value = gstNone.checked ? 'Not registered' : ''; inputs.gst.disabled = gstNone.checked; values.gst = inputs.gst.value; });
    if (gstNone.checked) inputs.gst.disabled = true;
    const err = h('p', { class: 'note err', hidden: true });
    show(h('div', { class: 'panel' },
      h('h2', null, 'Check your details. ', h('span', { class: 'quiet' }, 'They go into the contract.')),
      h('p', { class: 'lead' }, 'Joe has filled in what he has. Fix anything that’s wrong and add what’s missing. * means it’s needed to sign.'),
      grid, err,
      h('div', { class: 'actions' }, h('button', { class: 'btn', type: 'button', onclick: () => {
        const missing = data.fields.filter(f => f.required && !String(values[f.key] || '').trim());
        missing.forEach(f => inputs[f.key].classList.add('bad'));
        if (missing.length) { err.hidden = false; err.textContent = 'Please fill in: ' + missing.map(f => f.label).join(', '); inputs[missing[0].key].focus(); return; }
        setStep(2);
      } }, 'Next: read the contract'))));
  }

  function stepRead() {
    const next = h('button', { class: 'btn', type: 'button', disabled: true, onclick: () => setStep(3) }, 'Scroll to the end to continue');
    show(h('div', { class: 'panel' },
      h('h2', null, 'Read the contract. ', h('span', { class: 'quiet' }, 'Your details are highlighted.')),
      h('p', { class: 'lead' }, 'This is the whole agreement. Take your time. If anything needs changing, talk to Joe before you sign.'),
      renderContract(data.contract),
      h('div', { class: 'actions sticky' }, h('button', { class: 'btn ghost', type: 'button', onclick: () => setStep(1) }, 'Back'), next)));
    const endEl = document.getElementById('contract-end');
    const io = new IntersectionObserver((es) => { if (es.some(e => e.isIntersecting)) { next.disabled = false; next.textContent = 'I’ve read it. Next: sign'; io.disconnect(); } });
    io.observe(endEl);
  }

  function signPanel({ who, agreeText, button, onSign }) {
    const name = h('input', { type: 'text', id: 'sig-name', autocomplete: 'name', value: '' });
    const pad = signaturePad(name);
    const agree = h('input', { type: 'checkbox', id: 'agree' }); // never pre-ticked
    const go = h('button', { class: 'btn', type: 'button', disabled: true }, button);
    const err = h('p', { class: 'note err', hidden: true });
    const update = () => { go.disabled = !(name.value.trim().length >= 3 && pad.has() && agree.checked); };
    name.addEventListener('input', update); agree.addEventListener('change', update); pad.onChange(update);
    go.addEventListener('click', async () => {
      go.disabled = true; err.hidden = true; const label = go.textContent; go.textContent = 'Signing…';
      try { await onSign({ signed_name: name.value.trim(), signature: pad.png(), agreed: agree.checked === true }); }
      catch (e) { err.hidden = false; err.textContent = e.message; go.textContent = label; update(); }
    });
    return h('div', null,
      h('div', { class: 'fields' }, h('div', { class: 'field wide' }, h('label', { for: 'sig-name' }, `${who} full name`), name)),
      pad.el,
      h('div', { class: 'agree' }, h('label', { class: 'check', for: 'agree' }, agree, agreeText)),
      err, h('div', { class: 'actions' }, go));
  }

  function stepSign() {
    show(h('div', { class: 'panel' },
      h('h2', null, 'Sign. ', h('span', { class: 'quiet' }, 'Draw with your finger, or type it.')),
      h('p', { class: 'lead' }, 'The date and time are added when you press Sign.'),
      signPanel({
        who: 'Your', button: 'Sign the agreement',
        agreeText: 'I have read and agree to this Subcontractor Agreement, and this electronic signature is mine.',
        onSign: async (s) => {
          const out = await call('contractor_sign', { ...s, values });
          $steps.hidden = true;
          setHero('Signed. Thank you.', data.job || data.contract.sub);
          show(h('div', { class: 'center' }, h('div', { class: 'big-tick', 'aria-hidden': 'true' }, '✓'),
            h('h2', null, 'You’ve signed the agreement.'),
            h('p', { class: 'lead' }, `Signed ${out.at_nz || nz(out.at)}.`),
            h('p', { class: 'note' }, 'Joe will countersign next, then you’ll get the signed copy by email.')));
        },
      }),
      h('div', { class: 'actions' }, h('button', { class: 'btn ghost', type: 'button', onclick: () => setStep(2) }, 'Back to the contract'))));
  }

  /* ---------- Signed summary (both roles) ---------- */
  function sigCard(label, s) {
    return h('div', { class: 'sig-card' },
      h('div', { class: 'top-row' }, h('p', { class: 'who' }, label), h('span', { class: 'tag ' + (s ? 'ok' : 'wait') }, s ? 'Signed' : 'Waiting')),
      h('div', { class: 'img' + (s && s.signature ? '' : ' empty') }, s && s.signature ? h('img', { src: s.signature, alt: `${s.name}’s signature` }) : null),
      h('p', { class: 'nm' }, s ? s.name : 'Not signed yet'),
      s ? h('p', { class: 'when' }, nz(s.at)) : null);
  }
  const sigs = (...cards) => h('div', { class: 'sigs' }, ...cards);
  const both = () => ({ contractor: data.contractor, owner: data.owner });

  function contractorSigned() {
    $steps.hidden = true;
    setHero(data.owner ? 'Fully signed.' : 'You’ve signed.', data.job || data.contract.sub);
    show(h('div', { class: 'panel' },
      h('h2', null, data.owner ? 'Both sides have signed.' : 'Waiting for Joe to countersign.'),
      sigs(sigCard('Contractor', data.contractor), sigCard('Two Points Limited', data.owner)),
      data.pdf_url ? h('div', { class: 'actions' }, h('a', { class: 'btn link', href: data.pdf_url, target: '_blank', rel: 'noopener noreferrer' }, 'Download the signed PDF')) : null),
      h('div', { class: 'panel' }, h('h2', null, 'What you signed'), renderContract(data.contract, both())));
  }

  /* ---------- Owner (Joe) ---------- */
  function owner() {
    $steps.hidden = true;
    const draft = !data.price_confirmed ? h('p', { class: 'note warn' }, h('b', null, 'Draft price. '), 'Ben’s link stays closed until the price is confirmed in Simple.') : null;
    const keep = h('p', { class: 'note' }, h('b', null, 'Your countersign link. '), 'Keep it to yourself: it can sign for Two Points and send the signed copy.');
    if (!data.contractor) {
      setHero('Waiting for the contractor', data.job || data.contract.sub);
      show(h('div', { class: 'panel' }, h('h2', null, 'Not signed yet.'), keep, draft,
        sigs(sigCard('Contractor', null), sigCard('Two Points Limited', null)),
        h('p', { class: 'lead' }, 'Here’s the contract as the contractor sees it, with the details you pre-filled.')),
        h('div', { class: 'panel' }, renderContract(data.contract)));
      return;
    }
    if (!data.owner) {
      setHero('Ready to countersign', data.job || data.contract.sub);
      show(h('div', { class: 'panel' }, h('h2', null, `${data.contractor.name} has signed. `, h('span', { class: 'quiet' }, 'Your turn.')), keep,
        sigs(sigCard('Contractor', data.contractor), sigCard('Two Points Limited', null))),
        h('div', { class: 'panel' }, h('h2', null, 'What they signed'), renderContract(data.contract, both())),
        h('div', { class: 'panel' }, h('h2', null, 'Countersign for Two Points.'),
          signPanel({
            who: 'Your', button: 'Countersign',
            agreeText: 'I agree to this Subcontractor Agreement on behalf of Two Points Limited, and this electronic signature is mine.',
            onSign: async (s) => { await call('owner_sign', s); await load(); },
          })));
      return;
    }
    setHero('Fully signed', data.job || data.contract.sub);
    show(h('div', { class: 'panel' }, h('h2', null, 'Both sides have signed.'), keep,
      sigs(sigCard('Contractor', data.contractor), sigCard('Two Points Limited', data.owner)),
      data.pdf_url ? h('div', { class: 'actions' }, h('a', { class: 'btn ghost link', href: data.pdf_url, target: '_blank', rel: 'noopener noreferrer' }, 'Open the signed PDF')) : null),
      emailPanel());
  }

  function emailPanel() {
    const e = data.email || { to: [], cc: [] };
    const list = (title, items) => {
      const box = h('div', { class: 'list' });
      const add = (v = '') => {
        const inp = h('input', { type: 'email', value: v, 'aria-label': title + ' address', autocomplete: 'off' });
        inp.addEventListener('input', () => { tick.checked = false; refresh(); });
        const row = h('div', { class: 'item' }, inp, h('button', { type: 'button', 'aria-label': 'Remove', onclick: () => { row.remove(); tick.checked = false; refresh(); } }, '✕'));
        box.append(row);
      };
      items.forEach(v => add(v));
      if (!items.length) add('');
      return { el: h('div', { class: 'addr' }, h('h3', null, title), box, h('button', { type: 'button', class: 'add', onclick: () => { add(''); tick.checked = false; refresh(); } }, '+ Add an address')),
        get: () => [...box.querySelectorAll('input')].map(i => i.value.trim()).filter(Boolean) };
    };
    const tick = h('input', { type: 'checkbox', id: 'checked' }); // Joe ticks this himself
    const to = list('To', e.to || []), cc = list('cc', e.cc || []);
    const go = h('button', { class: 'btn', type: 'button', disabled: true }, e.sent_at ? 'Send it again' : 'Email the signed copy');
    const msg = h('p', { class: 'note', hidden: true });
    function refresh() { go.disabled = !(tick.checked && to.get().length); }
    tick.addEventListener('change', refresh);
    go.addEventListener('click', async () => {
      go.disabled = true; msg.hidden = true; const label = go.textContent; go.textContent = 'Sending…';
      try {
        const out = await call('email', { to: to.get(), cc: cc.get(), confirmed: tick.checked === true, again: !!e.sent_at });
        msg.className = 'note ok'; msg.hidden = false;
        msg.textContent = `Sent ${nz(out.sent_at)} to ${out.to.join(', ')}${out.cc.length ? ', cc ' + out.cc.join(', ') : ''}.`;
        e.sent_at = out.sent_at; go.textContent = 'Send it again'; tick.checked = false; refresh();
      } catch (err) { msg.className = 'note err'; msg.hidden = false; msg.textContent = err.message; go.textContent = label; refresh(); }
    });
    return h('div', { class: 'panel' },
      h('h2', null, 'Email the signed copy. ', h('span', { class: 'quiet' }, 'Check the addresses first.')),
      h('p', { class: 'lead' }, 'It goes from your Gmail, with the signed PDF attached.'),
      e.sent_at ? h('p', { class: 'note ok' }, `Already sent ${nz(e.sent_at)}.`) : null,
      to.el, cc.el,
      h('div', { class: 'actions' }, h('label', { class: 'check', for: 'checked' }, tick, 'I’ve checked these addresses.')),
      msg, h('div', { class: 'actions' }, go));
  }

  /* ---------- Start ---------- */
  async function load() {
    try { data = await call('view'); }
    catch (e) { return closed(e.code === 'off' ? '' : e.message); }
    values = { ...(data.values || {}) };
    const when = data.contractor ? new Date(data.contractor.at) : new Date();
    document.getElementById('meta-date').textContent = when.toLocaleDateString('en-NZ', { timeZone: 'Pacific/Auckland', month: 'long', year: 'numeric' });
    if (data.role === 'owner') return owner();
    if (data.contractor) return contractorSigned();
    setHero(data.job || data.contract.title, '');   // the job is the headline; no repeated line under it
    setStep(step);
  }

  if (!/^[a-f0-9]{48}$/.test(token)) closed('');
  else { show(h('div', { class: 'spinner', role: 'status', 'aria-label': 'Loading' })); load(); }
})();
