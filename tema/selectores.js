/* BEX Visitas · Selectores y filtros reutilizables (panel y residentes).
   Cada componente se monta encima del selector original, que queda oculto y sigue
   siendo la fuente de verdad: el sistema lee y escribe los mismos valores y recibe
   los mismos eventos. No cambia consultas, permisos ni formatos. */
(function () {
  'use strict';
  if (window.BXSel) return;
  var $ = function (i) { return document.getElementById(i); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var P = { cal: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', bld: 'M5 21V4h9v17M14 9h5v12M3 21h18M8 8h3M8 12h3M8 16h3', usr: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6',
    adj: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4', ch: 'M6 9l6 6 6-6', up: 'M6 15l6-6 6 6', x: 'M6 6l12 12M18 6L6 18', ok: 'M5 12.5l4.5 4.5L19 7.5',
    lay: 'M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5', doc: 'M4 6h16v12H4zM8 10h4M8 14h8', clock: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 2', list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
    cam: 'M4 8h3l2-3h6l2 3h3v11H4zM12 17a4 4 0 100-8 4 4 0 000 8z', tag: 'M3 12l9-9h8v8l-9 9-8-8zM15.5 8.5h.01' };
  var ic = function (n, c) { return '<svg class="bx-i ' + (c || '') + '" viewBox="0 0 24 24" aria-hidden="true"><path d="' + (P[n] || P.list) + '"/></svg>'; };
  var HUE = ['#4a6780', '#8a6a43', '#5f7a3f', '#8a4f5c', '#5a5a8c', '#3f7a78', '#7a5a3f'];
  var MES = 'ene feb mar abr may jun jul ago sep oct nov dic'.split(' ');
  var fd = function (s) { return s ? (+s.slice(8)) + ' ' + MES[s.slice(5, 7) - 1] : ''; };
  var hoyGT = function () { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guatemala', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); };
  var addD = function (s, n) { var t = new Date(s + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  var PRE = [['Hoy', 0, 0], ['Ayer', -1, -1], ['Últimos 7 días', -6, 0], ['Últimos 30 días', -29, 0]];
  var mobile = matchMedia('(max-width:640px)');
  var hayS = function () { try { return typeof S !== 'undefined' && !!S; } catch (e) { return false; } };   // el estado del panel es global (const S)
  var norm = function (s) { return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); };

  /* ---------- El original sigue siendo la fuente de verdad ---------- */
  var DS = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value'), DSI = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'selectedIndex');
  var DI = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value'), DC = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'checked');
  function fire(el) { el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }
  function setVal(el, v) { (el.tagName === 'SELECT' ? DS : DI).set.call(el, v); fire(el); }
  function watch(el, cb) {
    var d = el.tagName === 'SELECT' ? DS : DI;
    try {
      Object.defineProperty(el, 'value', { configurable: true, get: function () { return d.get.call(this); }, set: function (v) { d.set.call(this, v); cb(); } });
      if (el.tagName === 'SELECT') Object.defineProperty(el, 'selectedIndex', { configurable: true, get: function () { return DSI.get.call(this); }, set: function (v) { DSI.set.call(this, v); cb(); } });
      if (el.type === 'checkbox') Object.defineProperty(el, 'checked', { configurable: true, get: function () { return DC.get.call(this); }, set: function (v) { DC.set.call(this, v); cb(); } });
    } catch (e) {}
    new MutationObserver(cb).observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled', 'selected'] });
    el.addEventListener('change', cb);
  }
  function hide(el) { el.classList.add('bx-nat'); el.setAttribute('tabindex', '-1'); el.setAttribute('aria-hidden', 'true'); }
  function labelOf(el) {
    var w = el.closest('div,label'); var l = w && (w.tagName === 'LABEL' ? w.querySelector('span') : w.querySelector(':scope > label'));
    if (!l && el.previousElementSibling && el.previousElementSibling.tagName === 'LABEL') l = el.previousElementSibling;
    return l ? l.textContent.trim() : '';
  }
  function iconFor(el, lab) {
    var k = norm(lab + ' ' + (el.id || '') + ' ' + (el.dataset.k || ''));
    if (/condomin|proyecto|edif|empresa/.test(k)) return 'bld';
    if (/oficial|usuario|relacion|rol|quien|qui/.test(k)) return 'usr';
    if (/nivel|torre|destino|calle|modulo|unidad|oficina/.test(k)) return 'lay';
    if (/document/.test(k)) return 'doc';
    if (/turno|hora/.test(k)) return 'clock';
    if (/camara/.test(k)) return 'cam';
    if (/tipo|motivo|estado|accion|contacto|permiso/.test(k)) return 'tag';
    return 'list';
  }
  function crece(el, lab) {
    return /^(f_edif|f_ofic|i_cond|invCond)$/.test(el.id) || /^(edificioId|nivelId|oficinaId|condominio)$/.test(el.dataset.k || '') ||
      (!!el.closest('.pfiltros') && !/contacto/i.test(lab)) || /destino|condominio|proyecto|nivel|calle|modulo/i.test(lab);
  }

  /* ---------- Menú desplegable (con buscador cuando la lista es larga) ---------- */
  var abierto = null;
  function cerrar(foco) { if (!abierto) return; var a = abierto; abierto = null; if (a.alCerrar) try { a.alCerrar(); } catch (e) {} a.pop.remove(); a.btn.setAttribute('aria-expanded', 'false'); if (foco) a.btn.focus(); removeEventListener('scroll', reubicar, true); removeEventListener('resize', reubicar); }
  function reubicar() {
    if (!abierto) return; var r = abierto.btn.getBoundingClientRect(), p = abierto.pop, w = Math.max(r.width, abierto.ancho || 270);
    if (!abierto.btn.isConnected || r.width === 0) return cerrar();
    p.style.width = Math.min(w, innerWidth - 24) + 'px'; p.style.left = Math.max(12, Math.min(r.left, innerWidth - Math.min(w, innerWidth - 24) - 12)) + 'px';
    var h = p.offsetHeight, abajo = innerHeight - r.bottom - 10;
    p.style.top = (abajo >= h || abajo > r.top ? r.bottom + 10 : Math.max(10, r.top - h - 10)) + 'px';
  }
  document.addEventListener('pointerdown', function (e) { if (abierto && !abierto.pop.contains(e.target) && !abierto.btn.contains(e.target)) cerrar(); }, true);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && abierto) { e.stopPropagation(); cerrar(true); } }, true);
  function abrir(btn, armar, ancho, alCerrar) {
    cerrar(); var pop = document.createElement('div'); pop.className = 'bx-popm'; document.body.append(pop);
    abierto = { btn: btn, pop: pop, ancho: ancho, alCerrar: alCerrar }; btn.setAttribute('aria-expanded', 'true');
    armar(pop); reubicar(); addEventListener('scroll', reubicar, true); addEventListener('resize', reubicar);
    pop.addEventListener('keydown', function (x) {
      if (x.target.type === 'date' || !/^Arrow(Up|Down)$/.test(x.key)) return; x.preventDefault();
      var b = Array.prototype.slice.call(pop.querySelectorAll('.bx-opts button')), i = b.indexOf(document.activeElement);
      var n = b[(i + (x.key === 'ArrowDown' ? 1 : i < 0 ? 0 : -1) + b.length) % b.length]; if (n) n.focus();
    });
    return pop;
  }

  function menu(sel, lab) {
    var icon = iconFor(sel, lab), w = document.createElement('div'); w.className = 'bx-menu';
    var b = document.createElement('button'); b.type = 'button'; b.className = 'bx-ctl'; b.setAttribute('aria-haspopup', 'listbox'); b.setAttribute('aria-expanded', 'false');
    if (lab) b.setAttribute('aria-label', lab);
    w.append(b); sel.after(w);
    var ultimo = null;
    function color() { var i = sel.selectedIndex; return sel.value ? HUE[(i - 1 + HUE.length) % HUE.length] : ''; }
    function paint() {
      var o = sel.options[sel.selectedIndex], t = o ? o.text : '';
      if (t !== ultimo) { ultimo = t; b.innerHTML = ic(icon) + '<span class="v"><span>' + esc(t || 'Seleccionar') + '</span></span>' + ic('ch', 'ch'); }
      b.style.setProperty('--c', color() || 'var(--bx-mut)'); b.disabled = sel.disabled;
    }
    b.onclick = function () {
      if (abierto && abierto.btn === b) return cerrar();
      abrir(b, function (p) {
        var opts = Array.prototype.slice.call(sel.options), largo = opts.length > 7;
        p.innerHTML = (largo ? '<input class="bx-find" placeholder="Buscar ' + esc(lab.toLowerCase()) + '" aria-label="Buscar ' + esc(lab.toLowerCase()) + '" autocomplete="off">' : '') + '<div class="bx-opts" role="listbox" aria-label="' + esc(lab) + '"></div>';
        var q = p.querySelector('.bx-find'), L = p.querySelector('.bx-opts');
        function draw() {
          var f = q ? norm(q.value) : '';
          L.innerHTML = opts.map(function (o, i) { return { o: o, i: i }; }).filter(function (x) { return !f || norm(x.o.text).indexOf(f) >= 0; }).map(function (x) {
            var s = x.o.value === sel.value && x.i === sel.selectedIndex;
            return '<button type="button" role="option" aria-selected="' + s + '" data-i="' + x.i + '"' + (x.o.disabled ? ' disabled' : '') + ' style="' + (x.o.value ? '--c:' + HUE[(x.i - 1 + HUE.length) % HUE.length] : '') + '">' + ic(icon) + '<span>' + esc(x.o.text) + '</span>' + (s ? ic('ok', 'ok') : '') + '</button>';
          }).join('') || '<p class="bx-hint">Sin coincidencias</p>';
          Array.prototype.forEach.call(L.querySelectorAll('button'), function (x) { x.onclick = function () { var o = opts[+x.dataset.i]; cerrar(true); if (o.value !== sel.value || +x.dataset.i !== sel.selectedIndex) { DSI.set.call(sel, +x.dataset.i); fire(sel); } paint(); }; });
        }
        if (q) q.oninput = function () { draw(); reubicar(); };
        draw();
        if (q && !mobile.matches) q.focus(); else { var s = L.querySelector('[aria-selected=true]') || L.querySelector('button'); if (s) s.focus(); }
      });
    };
    paint();
    return { el: w, paint: paint };
  }

  /* ---------- Segmentado con pieza que se desliza ---------- */
  function seg(sel, lab) {
    var w = document.createElement('div'); w.className = 'bx-seg'; w.setAttribute('role', 'radiogroup'); if (lab) w.setAttribute('aria-label', lab);
    sel.after(w);
    var firma = '';
    function build() {
      firma = Array.prototype.map.call(sel.options, function (o) { return o.value + '|' + o.text; }).join('§');
      w.innerHTML = '<i></i>' + Array.prototype.map.call(sel.options, function (o, i) { return '<button type="button" role="radio" data-i="' + i + '">' + esc(o.text) + '</button>'; }).join('');
      Array.prototype.forEach.call(w.querySelectorAll('button'), function (x) { x.onclick = function () { if (+x.dataset.i !== sel.selectedIndex) { DSI.set.call(sel, +x.dataset.i); fire(sel); } paint(); }; });
    }
    function slide() {
      var on = w.querySelector('[aria-checked=true]'), t = w.querySelector('i'); if (!on || !t) return;
      if (!on.offsetWidth) return; t.style.width = on.offsetWidth + 'px'; t.style.transform = 'translate(' + on.offsetLeft + 'px,' + (on.offsetTop - 4) + 'px)';
    }
    function paint() {
      var f = Array.prototype.map.call(sel.options, function (o) { return o.value + '|' + o.text; }).join('§'); if (f !== firma) build();
      Array.prototype.forEach.call(w.querySelectorAll('button'), function (x) { var s = +x.dataset.i === sel.selectedIndex; x.setAttribute('aria-checked', s); x.tabIndex = s ? 0 : -1; x.disabled = sel.disabled; });
      requestAnimationFrame(slide);
    }
    w.addEventListener('keydown', function (e) {
      var d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault();
      var n = sel.options.length, i = (sel.selectedIndex + d + n) % n; DSI.set.call(sel, i); fire(sel); paint(); var b = w.querySelector('[data-i="' + i + '"]'); if (b) b.focus();
    });
    build(); paint();
    var api = { el: w, paint: paint, cabe: function () { return !w.clientWidth || w.scrollWidth <= w.clientWidth + 2; }, alDesbordar: null };
    // Si no cabe en una fila (por ejemplo en el teléfono), pasa a menú
    new ResizeObserver(function () { slide(); if (!api.cabe() && api.alDesbordar) api.alDesbordar(); }).observe(w);
    return api;
  }

  /* ---------- Interruptor (selects Sí / No) ---------- */
  function sw(sel, lab) {
    var opts = Array.prototype.slice.call(sel.options), si = opts.find(function (o) { return o.value.toUpperCase() === 'SI'; }), no = opts.find(function (o) { return o.value.toUpperCase() === 'NO'; });
    var w = document.createElement('div'); w.className = 'bx-sww';
    w.innerHTML = '<button type="button" class="bx-sw" role="switch"' + (lab ? ' aria-label="' + esc(lab) + '"' : '') + '></button><b></b>';
    sel.after(w); var b = w.querySelector('button'), t = w.querySelector('b');
    function paint() { var on = sel.value === si.value; b.setAttribute('aria-checked', on); t.textContent = on ? si.text : no.text; b.disabled = sel.disabled; }
    b.onclick = function () { setVal(sel, sel.value === si.value ? no.value : si.value); paint(); };
    paint();
    return { el: w, paint: paint };
  }

  function tipoDe(sel, lab) {
    if (sel.dataset.bxForce) return sel.dataset.bxForce;
    var o = Array.prototype.slice.call(sel.options), v = o.map(function (x) { return x.value.toUpperCase(); });
    if (o.length === 2 && v.indexOf('SI') >= 0 && v.indexOf('NO') >= 0) return 'sw';
    if (!crece(sel, lab) && o.length >= 2 && o.length <= 5 && o.every(function (x) { return x.text.length <= 24; })) return 'seg';
    return 'menu';
  }
  function select(sel) {
    if (sel.dataset.bx) return; sel.dataset.bx = '1';
    var lab = labelOf(sel), comp = null, tipo = '';
    function montar() {
      var t = tipoDe(sel, lab); if (t === tipo && comp) return comp.paint();
      if (comp) comp.el.remove(); tipo = t;
      comp = t === 'sw' ? sw(sel, lab) : t === 'seg' ? seg(sel, lab) : menu(sel, lab);
      if (t === 'seg') { var aMenu = function () { if (tipo === 'seg') { sel.dataset.bxForce = 'menu'; montar(); } }; comp.alDesbordar = aMenu; requestAnimationFrame(function () { if (comp && comp.cabe && !comp.cabe()) aMenu(); }); }
    }
    hide(sel); montar();
    var pend = false; watch(sel, function () { if (pend) return; pend = true; requestAnimationFrame(function () { pend = false; if (sel.isConnected) montar(); }); });
  }

  /* ---------- Selección múltiple (lista de casillas) ---------- */
  function multi(box) {
    if (box.dataset.bx) return; box.dataset.bx = '1';
    var lab = (box.previousElementSibling && box.previousElementSibling.tagName === 'LABEL') ? box.previousElementSibling.textContent.trim() : 'Opciones';
    var items = function () { return Array.prototype.map.call(box.querySelectorAll('input[type=checkbox]'), function (c) { return { c: c, t: (c.closest('label') || c.parentNode).textContent.trim() }; }); };
    if (!items().length) return;
    var w = document.createElement('div'); w.className = 'bx-menu';
    var b = document.createElement('button'); b.type = 'button'; b.className = 'bx-ctl'; b.setAttribute('aria-haspopup', 'listbox'); b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-label', lab);
    w.append(b); box.after(w); box.classList.add('bx-hidebox');
    function paint() {
      var L = items(), on = L.filter(function (x) { return x.c.checked; });
      b.innerHTML = ic(iconFor(box, lab)) + '<span class="v"><span>' + esc(on.length === 0 ? 'Ninguno' : on.length === 1 ? on[0].t : on.length === L.length ? 'Todos' : on.length + ' seleccionados') + '</span></span>' + (on.length ? '<span class="bx-n">' + on.length + '</span>' : '') + ic('ch', 'ch');
      b.style.setProperty('--c', on.length ? HUE[0] : 'var(--bx-mut)');
    }
    b.onclick = function () {
      if (abierto && abierto.btn === b) return cerrar();
      abrir(b, function (p) {
        var L = items(), largo = L.length > 7;
        p.innerHTML = (largo ? '<input class="bx-find" placeholder="Buscar" aria-label="Buscar ' + esc(lab.toLowerCase()) + '" autocomplete="off">' : '') + '<div class="bx-opts" role="listbox" aria-multiselectable="true" aria-label="' + esc(lab) + '"></div>';
        var q = p.querySelector('.bx-find'), O = p.querySelector('.bx-opts');
        function draw() {
          var f = q ? norm(q.value) : '';
          O.innerHTML = L.map(function (x, i) { return { x: x, i: i }; }).filter(function (z) { return !f || norm(z.x.t).indexOf(f) >= 0; }).map(function (z) {
            return '<button type="button" role="option" aria-selected="' + z.x.c.checked + '" data-i="' + z.i + '"><span class="bx-box">' + (z.x.c.checked ? ic('ok') : '') + '</span><span>' + esc(z.x.t) + '</span></button>';
          }).join('') || '<p class="bx-hint">Sin coincidencias</p>';
          Array.prototype.forEach.call(O.querySelectorAll('button'), function (x) { x.onclick = function () { var c = L[+x.dataset.i].c; DC.set.call(c, !c.checked); fire(c); draw(); paint(); O.querySelector('[data-i="' + x.dataset.i + '"]').focus(); }; });
        }
        if (q) q.oninput = draw; draw(); if (q && !mobile.matches) q.focus();
      });
    };
    paint();
    items().forEach(function (x) { watch(x.c, paint); });
  }

  /* ---------- Hora: reloj que gira, flechas y escritura ---------- */
  function mins(t) { return +t.slice(0, 2) * 60 + +t.slice(3, 5); }
  function hhmm(m) { m = (m + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }
  function hora(inp, pasos, etiqueta) {
    if (inp.dataset.bx) return; inp.dataset.bx = '1';
    var w = document.createElement('div'); w.className = 'bx-tm';
    var id = 'bxt' + Math.random().toString(36).slice(2, 8);
    w.innerHTML = '<svg class="clk" viewBox="0 0 32 32" aria-hidden="true"><line class="h" x1="16" y1="16" x2="16" y2="10"/><line class="m" x1="16" y1="16" x2="16" y2="6.5"/></svg>' + (etiqueta ? '<small>' + esc(etiqueta) + '</small>' : '') +
      '<input class="bx-tmi" id="' + id + '" inputmode="numeric" maxlength="5" placeholder="--:--" autocomplete="off" aria-label="' + esc('Hora ' + (etiqueta || labelOf(inp)).toLowerCase()) + '"><span class="st"><button type="button" data-n="' + pasos + '" aria-label="' + pasos + ' minutos más">' + ic('up') + '</button><button type="button" data-n="-' + pasos + '" aria-label="' + pasos + ' minutos menos">' + ic('ch') + '</button></span>';
    inp.after(w); hide(inp);
    var t = w.querySelector('input'), H = w.querySelector('.h'), M = w.querySelector('.m');
    function paint() { var v = inp.value; if (document.activeElement !== t) t.value = v; var m = v ? mins(v) : 0; H.style.transform = 'rotate(' + m / 2 + 'deg)'; M.style.transform = 'rotate(' + m * 6 + 'deg)'; t.disabled = inp.disabled; }
    function poner(v) { if (v !== inp.value) setVal(inp, v); paint(); }
    function paso(n) { var base = inp.value ? mins(inp.value) + n : (/h|hasta|fin/i.test(etiqueta || inp.id) ? 1080 : 360); poner(hhmm(base)); t.classList.remove('bx-roll'); void t.offsetWidth; t.classList.add('bx-roll'); }
    Array.prototype.forEach.call(w.querySelectorAll('[data-n]'), function (b) { b.onclick = function () { paso(+b.dataset.n); }; });
    t.onkeydown = function (e) { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); paso(e.key === 'ArrowUp' ? pasos : -pasos); } if (e.key === 'Enter') { e.preventDefault(); t.blur(); } };
    t.onchange = function () { var s = t.value.trim(), m = s.match(/^(\d{1,2})(?::?(\d{2}))?$/); if (!s) poner(''); else if (m && +m[1] < 24 && +(m[2] || 0) < 60) poner(m[1].padStart(2, '0') + ':' + (m[2] || '00')); else paint(); };
    t.onblur = paint;
    watch(inp, paint); paint();
    return w;
  }

  /* ---------- Periodo (rango de fechas con atajos) ---------- */
  function periodo(a, b, onAplicar) {
    if (a.dataset.bx) return null; a.dataset.bx = b.dataset.bx = '1';
    var w = document.createElement('div'); w.className = 'bx-per';
    var btn = document.createElement('button'); btn.type = 'button'; btn.className = 'bx-ctl'; btn.setAttribute('aria-haspopup', 'dialog'); btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-label', 'Periodo');
    w.append(btn);
    function texto(f, t) { var h = hoyGT(), p = PRE.find(function (q) { return addD(h, q[1]) === f && addD(h, q[2]) === t; }); return p ? p[0] : f === t ? fd(f) : fd(f) + ' – ' + fd(t); }
    var def = { f: '', t: '' };
    function esDefecto() { return a.value === def.f && b.value === def.t; }
    function paint() { var s = texto(a.value, b.value); btn.innerHTML = ic('cal') + '<span class="v"><span>' + esc(s) + '</span></span>' + ic('ch', 'ch'); btn.style.setProperty('--c', esDefecto() ? 'var(--bx-mut)' : 'var(--bx-blue)'); }
    btn.onclick = function () {
      if (abierto && abierto.btn === btn) return cerrar();
      abrir(btn, function (p) {
        var h = hoyGT();
        p.innerHTML = '<div class="bx-opts" role="listbox" aria-label="Periodo">' + PRE.map(function (q, i) { var s = addD(h, q[1]) === a.value && addD(h, q[2]) === b.value; return '<button type="button" role="option" aria-selected="' + s + '" data-i="' + i + '">' + q[0] + (s ? ic('ok', 'ok') : '') + '</button>'; }).join('') + '</div>' +
          '<div class="bx-dates"><label>Desde<input type="date" class="bx-d1" value="' + esc(a.value) + '"></label><label>Hasta<input type="date" class="bx-d2" value="' + esc(b.value) + '"></label></div>';
        Array.prototype.forEach.call(p.querySelectorAll('[data-i]'), function (x) { x.onclick = function () { var q = PRE[+x.dataset.i]; setVal(a, addD(h, q[1])); setVal(b, addD(h, q[2])); cerrar(true); paint(); }; });
        var d1 = p.querySelector('.bx-d1'), d2 = p.querySelector('.bx-d2');
        d1.onchange = function () { if (!d1.value) return; setVal(a, d1.value); if (a.value > b.value) { setVal(b, a.value); d2.value = b.value; } paint(); };
        d2.onchange = function () { if (!d2.value) return; setVal(b, d2.value); if (b.value < a.value) { setVal(a, b.value); d1.value = a.value; } paint(); };
        var s = p.querySelector('[aria-selected=true]'); if (s) s.focus();
      }, 330);
    };
    watch(a, paint); watch(b, paint);
    return { el: w, paint: paint, fijarDefecto: function () { def = { f: a.value, t: b.value }; paint(); }, texto: function () { return texto(a.value, b.value); }, esDefecto: esDefecto, def: function () { return def; } };
  }

  /* ---------- Botón Aplicar con estados reales ---------- */
  function aplicar(btn, cargar, sucio, alListo) {
    btn.removeAttribute('onclick'); btn.classList.add('bx-go'); btn.type = 'button';
    var estado = '', t = null, errEl = null;
    function paint() {
      var s = estado === 'busy' ? 'Aplicando…' : sucio() ? 'Aplicar' : estado === 'done' ? ic('ok') + 'Aplicado' : estado === 'err' ? 'Reintentar' : 'Aplicar';
      if (btn.dataset.s !== s) { btn.dataset.s = s; btn.innerHTML = '<span>' + s + '</span>'; }
      btn.classList.toggle('on', estado === 'busy' || sucio() || estado === 'err'); btn.classList.toggle('done', estado === 'done' && !sucio()); btn.classList.toggle('err', false);
      btn.setAttribute('aria-disabled', !(estado === 'err' || sucio()) || estado === 'busy');
    }
    btn.onclick = async function () {
      if (estado === 'busy' || !(sucio() || estado === 'err')) return;
      cerrar(); estado = 'busy'; paint(); if (errEl) { errEl.remove(); errEl = null; }
      var ok = false; try { ok = await cargar(); } catch (e) { ok = false; }
      if (ok) { estado = 'done'; if (alListo) alListo(); clearTimeout(t); t = setTimeout(function () { estado = ''; paint(); }, 1500); }
      else { estado = 'err'; errEl = document.createElement('p'); errEl.className = 'bx-err'; errEl.setAttribute('role', 'alert'); errEl.textContent = 'No se pudieron cargar los datos. Tu selección se conservó: toca Reintentar.'; (btn.closest('.bx-filters') || btn.parentNode).append(errEl); }
      paint();
    };
    paint();
    return { paint: paint };
  }
  function toastDeshacer(msg, deshacer) {
    var v = document.querySelector('.bx-toast'); if (v) v.remove();
    var t = document.createElement('div'); t.className = 'bx-toast'; t.setAttribute('role', 'status'); t.innerHTML = '<span>' + esc(msg) + '</span><button type="button">Deshacer</button>';
    document.body.append(t); var tm = setTimeout(function () { t.remove(); }, 5000);
    t.querySelector('button').onclick = function () { clearTimeout(tm); t.remove(); deshacer(); };
  }
  function envolver(div, cls) { div.classList.add('bx-f'); if (cls) div.classList.add(cls); return div; }

  /* ---------- Barra del dashboard ---------- */
  function barraDashboard() {
    var card = $('t_filters'); if (!card || card.dataset.bx) return; card.dataset.bx = '1';
    var A = $('f_desde'), B = $('f_hasta'); if (!A || !B) return;
    var goBtn = card.querySelector('button.btn');
    var div = function (id) { return $(id).closest('#t_filters > div'); };
    var per = periodo(A, B);
    var dPer = document.createElement('div'); dPer.innerHTML = '<span class="bx-lab">Periodo</span>'; dPer.append(per.el); envolver(dPer);
    var dCond = envolver(div('f_edif')), dOfi = envolver(div('f_ofic')), dTurno = envolver(div('f_turno')), dDoc = envolver(div('f_doc'), 'ancho'), dEst = envolver(div('f_est'));
    var dH1 = div('f_h1'), dH2 = div('f_h2');
    var dHora = document.createElement('div'); envolver(dHora, 'ancho'); dHora.innerHTML = '<span class="bx-lab">Horario</span><div class="bx-hrs"></div><p class="bx-hint" hidden>Este horario cruza la medianoche.</p>';
    var hrs = dHora.querySelector('.bx-hrs'), cruce = dHora.querySelector('.bx-hint');
    var iH1 = $('f_h1'), iH2 = $('f_h2');
    hrs.append(iH1, iH2);
    hora(iH1, 15, 'Desde'); hora(iH2, 15, 'Hasta');
    var todo = document.createElement('button'); todo.type = 'button'; todo.className = 'bx-allday'; todo.textContent = 'Todo el día'; hrs.append(todo);
    todo.onclick = function () { if (iH1.value) setVal(iH1, ''); if (iH2.value) setVal(iH2, ''); pintar(); };
    dH1.classList.add('bx-hidebox'); dH2.classList.add('bx-hidebox');
    // Horario compacto para la fila principal: abre los dos relojes en un menú
    var dHoraC = document.createElement('div'); envolver(dHoraC); dHoraC.innerHTML = '<span class="bx-lab">Horario</span>';
    var hBtn = document.createElement('button'); hBtn.type = 'button'; hBtn.className = 'bx-ctl'; hBtn.setAttribute('aria-haspopup', 'dialog'); hBtn.setAttribute('aria-expanded', 'false'); hBtn.setAttribute('aria-label', 'Horario');
    dHoraC.append(hBtn);
    function pintaHora() { var a = iH1.value, b = iH2.value, t = a && b ? a + ' – ' + b : a ? 'Desde ' + a : b ? 'Hasta ' + b : 'Todo el día';
      hBtn.innerHTML = ic('clock') + '<span class="v"><span>' + esc(t) + '</span></span>' + ic('ch', 'ch'); hBtn.style.setProperty('--c', a || b ? 'var(--bx-blue)' : 'var(--bx-mut)'); }
    hBtn.onclick = function () {
      if (abierto && abierto.btn === hBtn) return cerrar();
      abrir(hBtn, function (p) { p.classList.add('bx-pophora'); p.append(hrs, cruce); var t = hrs.querySelector('input'); if (t && !mobile.matches) t.focus(); }, 440, function () { dHora.append(hrs, cruce); });
    };
    var more = document.createElement('button'); more.type = 'button'; more.className = 'bx-ctl bx-more'; more.setAttribute('aria-controls', 'bxAdv');
    var bar = document.createElement('div'); bar.className = 'bx-bar';
    var adv = document.createElement('div'); adv.className = 'bx-adv'; adv.id = 'bxAdv';
    adv.innerHTML = '<div class="bx-shead"><span>Filtros</span><button type="button" aria-label="Cerrar filtros">' + ic('x') + '</button></div>';
    var chips = document.createElement('div'); chips.className = 'bx-chips'; chips.setAttribute('aria-label', 'Filtros aplicados');
    card.classList.add('bx-filters');
    bar.append(dPer, dCond, dHoraC, more, goBtn); adv.append(dOfi, dTurno, dDoc, dEst, dHora);
    card.prepend(bar); bar.after(adv); adv.after(chips);
    Array.prototype.forEach.call(card.children, function (c) { if (c !== bar && c !== adv && c !== chips && !c.classList.contains('bx-err')) c.classList.add('bx-hidebox'); });

    var aplicado = null;                                       // periodo que de verdad cargó el servidor
    var sucio = function () { return !!aplicado && (A.value !== aplicado.f || B.value !== aplicado.t); };
    var orig = window.loadVisitas;
    if (typeof orig === 'function' && !orig._bx) {
      window.loadVisitas = async function () { var f = { f: A.value, t: B.value }, antes = hayS() && S.visitas; var r = await orig.apply(this, arguments); if (hayS() && S.visitas !== antes) { aplicado = f; pintar(); } return r; };
      window.loadVisitas._bx = true;
    }
    var go = aplicar(goBtn, async function () { var antes = S.visitas; await window.loadVisitas(true); return S.visitas !== antes; }, sucio, function () { if (mobile.matches && !adv.hidden && !sucio()) toggle(false); });

    function toggle(v) { cerrar(); adv.hidden = !v; more.setAttribute('aria-expanded', v); ubicar(); pintar(); if (mobile.matches) (v ? adv.querySelector('.bx-shead button') : more).focus(); }
    // En teléfono el panel inferior se monta en <body>: el cristal de la tarjeta no lo encierra y queda sobre el menú inferior
    function portal() { if (mobile.matches && !adv.hidden) { if (adv.parentNode !== document.body) document.body.append(adv); } else if (adv.parentNode !== card) bar.after(adv); }
    more.onclick = function () { toggle(adv.hidden); }; adv.querySelector('.bx-shead button').onclick = function () { toggle(false); };
    function ubicar() {
      var m = mobile.matches;
      if (m) { adv.querySelector('.bx-shead').after(dCond, dOfi); dHoraC.classList.add('bx-hidebox'); dHora.classList.remove('bx-hidebox'); }
      else { dPer.after(dCond, dHoraC); adv.querySelector('.bx-shead').after(dOfi); dHoraC.classList.remove('bx-hidebox'); dHora.classList.add('bx-hidebox'); }
      (m && !adv.hidden ? adv : bar).append(goBtn);
      portal();
    }
    mobile.addEventListener('change', function () { cerrar(); adv.hidden = true; more.setAttribute('aria-expanded', 'false'); ubicar(); pintar(); });

    var DEF = { f_edif: '', f_ofic: '', f_turno: '', f_doc: '', f_est: '', f_h1: '', f_h2: '' };
    function txt(id) { var s = $(id); return s.options[s.selectedIndex] ? s.options[s.selectedIndex].text : s.value; }
    function quitar(ids) {
      ids.forEach(function (id) { if (id === 'per') { var d = per.def(); setVal(A, d.f); setVal(B, d.t); } else if ($(id).value !== DEF[id]) setVal($(id), DEF[id]); });
      if (ids.indexOf('per') >= 0 && sucio()) goBtn.onclick(); pintar();
      var c = chips.querySelector('button'); (c || per.el.querySelector('button')).focus();
    }
    function limpiar() {
      var antes = { A: A.value, B: B.value }; Object.keys(DEF).forEach(function (k) { antes[k] = $(k).value; });
      quitar(['per'].concat(Object.keys(DEF)));
      toastDeshacer('Filtros limpiados', function () { Object.keys(DEF).forEach(function (k) { if ($(k).value !== antes[k]) setVal($(k), antes[k]); }); if (A.value !== antes.A || B.value !== antes.B) { setVal(A, antes.A); setVal(B, antes.B); goBtn.onclick(); } pintar(); });
    }
    var firma = '';
    function pintar() {
      var nAdv = ['f_ofic', 'f_turno', 'f_doc', 'f_est'].concat(mobile.matches ? ['f_edif'] : []).filter(function (k) { return $(k).value; }).length + (mobile.matches && ($('f_h1').value || $('f_h2').value) ? 1 : 0);
      pintaHora();
      more.innerHTML = ic('adj') + '<span>' + (mobile.matches ? 'Filtros' : 'Más filtros') + '</span>' + (nAdv ? '<span class="bx-n">' + nAdv + '</span>' : '') + ic('ch', 'ch');
      if (!adv.hidden) more.setAttribute('aria-expanded', 'true');
      var h1 = $('f_h1').value, h2 = $('f_h2').value;
      todo.setAttribute('aria-pressed', !h1 && !h2); cruce.hidden = !(h1 && h2 && h1 > h2);
      var C = [];
      if (aplicado && (aplicado.f !== per.def().f || aplicado.t !== per.def().t)) { var h = hoyGT(), p = PRE.find(function (q) { return addD(h, q[1]) === aplicado.f && addD(h, q[2]) === aplicado.t; }); C.push([p ? p[0] : (aplicado.f === aplicado.t ? fd(aplicado.f) : fd(aplicado.f) + ' – ' + fd(aplicado.t)), 'per']); }
      ['f_edif', 'f_ofic', 'f_turno', 'f_doc', 'f_est'].forEach(function (k) { if ($(k).value) C.push([(k === 'f_turno' ? 'Turno ' : '') + txt(k), k]); });
      if (h1 || h2) C.push([h1 && h2 ? h1 + ' – ' + h2 : h1 ? 'Desde ' + h1 : 'Hasta ' + h2, 'f_h1,f_h2']);
      var sig = JSON.stringify(C);
      if (sig !== firma) {
        firma = sig;
        chips.innerHTML = C.length ? C.map(function (c) { return '<button type="button" data-k="' + c[1] + '" aria-label="Quitar filtro ' + esc(c[0]) + '">' + esc(c[0]) + ic('x') + '</button>'; }).join('') + '<button type="button" class="clr">Limpiar</button>' : '';
        Array.prototype.forEach.call(chips.querySelectorAll('[data-k]'), function (b) { b.onclick = function () { quitar(b.dataset.k.split(',')); }; });
        var cl = chips.querySelector('.clr'); if (cl) cl.onclick = limpiar;
      }
      go.paint();
    }
    ['f_edif', 'f_ofic', 'f_turno', 'f_doc', 'f_est', 'f_h1', 'f_h2'].forEach(function (k) { $(k).addEventListener('change', pintar); watch($(k), pintar); });
    watch(A, pintar); watch(B, pintar);
    // El periodo por defecto es el que el sistema pone al abrir (últimos 30 días)
    var fijar = function () { if (A.value && B.value) { per.fijarDefecto(); if (!aplicado) aplicado = { f: A.value, t: B.value }; pintar(); } else setTimeout(fijar, 300); };
    fijar();
    adv.hidden = true; more.setAttribute('aria-expanded', 'false'); ubicar(); pintar();
  }

  /* ---------- Barra de auditoría ---------- */
  function barraAuditoria() {
    var card = $('t_auFilters'); if (!card || card.dataset.bx) return; card.dataset.bx = '1';
    var A = $('au_desde'), B = $('au_hasta'), goBtn = card.querySelector('button.btn'); if (!A || !B || !goBtn) return;
    var per = periodo(A, B), dA = A.closest('#t_auFilters > div'), dB = B.closest('#t_auFilters > div');
    var dPer = document.createElement('div'); dPer.innerHTML = '<label>Periodo</label>'; dPer.append(per.el);
    card.insertBefore(dPer, dA); dA.classList.add('bx-hidebox'); dB.classList.add('bx-hidebox');
    var aplicado = null, sucio = function () { return !!aplicado && (A.value !== aplicado.f || B.value !== aplicado.t); };
    var orig = window.loadAudit;
    if (typeof orig === 'function' && !orig._bx) { window.loadAudit = async function () { var f = { f: A.value, t: B.value }, antes = hayS() && S.audit; var r = await orig.apply(this, arguments); if (hayS() && S.audit !== antes) { aplicado = f; go.paint(); } return r; }; window.loadAudit._bx = true; }
    var go = aplicar(goBtn, async function () { var antes = S.audit; await window.loadAudit(); return S.audit !== antes; }, sucio);
    var fijar = function () { if (A.value && B.value) { per.fijarDefecto(); if (!aplicado) aplicado = { f: A.value, t: B.value }; go.paint(); } else setTimeout(fijar, 400); };
    fijar(); watch(A, go.paint); watch(B, go.paint);
  }

  /* ---------- Escaneo: todo lo que existe y lo que se cree después ---------- */
  function excluido(el) { return !!el.closest('.bx-popm, .bx-tm, .bx-per, [data-bx-skip]'); }
  function escanear(raiz) {
    try { barraDashboard(); } catch (e) { console.warn('bx dashboard', e); }
    try { barraAuditoria(); } catch (e) { console.warn('bx auditoría', e); }
    Array.prototype.forEach.call((raiz || document).querySelectorAll('select:not([data-bx])'), function (s) { if (!excluido(s)) try { select(s); } catch (e) { console.warn('bx select', e); } });
    Array.prototype.forEach.call((raiz || document).querySelectorAll('input[type=time]:not([data-bx])'), function (t) { if (!excluido(t)) try { hora(t, t.closest('.filters, .bx-filters, .pfiltros') ? 15 : 5); } catch (e) { console.warn('bx hora', e); } });
    Array.prototype.forEach.call((raiz || document).querySelectorAll('.checks:not([data-bx])'), function (b) { try { multi(b); } catch (e) { console.warn('bx múltiple', e); } });
  }
  var cola = false;
  function programar() { if (cola) return; cola = true; requestAnimationFrame(function () { cola = false; escanear(); }); }
  function iniciar() { escanear(); new MutationObserver(function (m) { for (var i = 0; i < m.length; i++) if (m[i].addedNodes.length) { programar(); break; } }).observe(document.body, { childList: true, subtree: true }); }
  window.BXSel = { escanear: escanear };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
