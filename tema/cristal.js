/* BEX Visitas · Tema "Cristal líquido": fondo vivo, iconos del menú y colores de gráficas.
   Solo piel. Si algo falla aquí, la app sigue funcionando igual (todo va en try/catch). */
(function () {
  'use strict';
  var quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Fondo "Malla de color" (WebGL2, una sola instancia) ---------- */
  function montarFondo() {
    var cv = document.createElement('canvas'); cv.className = 'fondo-cristal'; cv.setAttribute('aria-hidden', 'true');
    document.body.prepend(cv);
    var gl = cv.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' });
    if (!gl) { cv.remove(); return null; }                       // sin WebGL2 queda el color de fondo
    var FRAG = '#version 300 es\nprecision highp float;precision highp int;uniform vec2 R_;uniform float T;uniform vec3 A,B,C,K;out vec4 o_;\n' +
      'float hash(vec2 p){uvec2 v=uvec2(ivec2(floor(p*8.+.5)));v=v*1664525u+1013904223u;v.x+=v.y*1664525u;v.y+=v.x*1664525u;v^=v>>16u;v.x+=v.y*1664525u;v^=v>>16u;return float(v.x>>8u)/16777216.;}\n' +
      'float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}\n' +
      'mat2 rot(float a){return mat2(cos(a),-sin(a),sin(a),cos(a));}\n' +
      'float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*noise(p);p=rot(.6)*p*2.03+11.7;a*=.5;}return s;}\n' +
      'void main(){vec2 u=gl_FragCoord.xy/R_,a=vec2(R_.x/R_.y,1.);vec2 p=(u-.5)*a;vec2 q=p*1.1;\n' +
      'float x=fbm(q+T*.07),y=fbm(q*1.4+x*2.+vec2(3.,-T*.06));vec3 c=mix(A,B,smoothstep(.36,.66,x));c=mix(c,C,smoothstep(.46,.72,y));c=mix(c,K,smoothstep(.5,.74,fbm(q*.9-y*1.5+7.)));\n' +
      'o_=vec4(clamp(c,0.,1.),1.);}';
    function sh(t, s) { var x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; }
    var p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, '#version 300 es\nlayout(location=0) in vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { cv.remove(); return null; }
    gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    function U(n) { return gl.getUniformLocation(p, n); }
    function hex(v) { var h = getComputedStyle(document.documentElement).getPropertyValue(v).trim(); if (!/^#[0-9a-f]{6}$/i.test(h)) h = '#888888'; return [1, 3, 5].map(function (i) { return parseInt(h.slice(i, i + 2), 16) / 255; }); }
    function colores() {
      var dark = document.documentElement.getAttribute('data-theme') !== 'light';
      // En la malla el fondo domina; los otros colores se mezclan suave para que el texto siempre se lea
      var A = hex('--background'), mezcla = function (c, k) { return c.map(function (x, i) { return A[i] + (x - A[i]) * k; }); };
      gl.uniform3f.apply(gl, [U('A')].concat(A));
      gl.uniform3f.apply(gl, [U('B')].concat(mezcla(hex('--primary'), dark ? .55 : .5)));
      gl.uniform3f.apply(gl, [U('C')].concat(mezcla(hex('--accent'), dark ? .35 : .55)));
      gl.uniform3f.apply(gl, [U('K')].concat(mezcla(hex('--chart-3'), dark ? .3 : .55)));
    }
    colores();
    var ultimo = 0;
    function pinta(t) {
      // Media resolución y ~30 cuadros por segundo: la malla es difusa y así casi no gasta
      if (!quieto && t - ultimo < 33) { requestAnimationFrame(pinta); return; }
      ultimo = t;
      var w = Math.max(1, cv.clientWidth * .5 | 0), h = Math.max(1, cv.clientHeight * .5 | 0);
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      gl.viewport(0, 0, w, h); gl.uniform2f(U('R_'), w, h); gl.uniform1f(U('T'), quieto ? 8 : 8 + t / 1000);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!quieto) requestAnimationFrame(pinta);
    }
    requestAnimationFrame(pinta);
    addEventListener('resize', function () { if (quieto) requestAnimationFrame(pinta); });
    return { colores: function () { colores(); if (quieto) requestAnimationFrame(pinta); } };
  }

  /* ---------- Iconos Solar (línea) en el menú del panel, en lugar de emojis ---------- */
  var ICONOS = { dash: 'chart-square', edif: 'buildings-2', ofic: 'shield-user', nogr: 'forbidden-circle', aler: 'bell',
    usua: 'users-group-rounded', audi: 'document-text', ajus: 'settings', perf: 'user-circle' };
  function iconosMenu() {
    document.querySelectorAll('.bnav [data-v] > i').forEach(function (i) {
      if (i.classList.contains('ico-s')) return;
      var v = i.parentNode.dataset.v; i.textContent = ''; i.className = 'ico-s'; i.setAttribute('aria-hidden', 'true');
      i.style.setProperty('--ico', 'url("https://api.iconify.design/solar/' + (ICONOS[v] || (v === 'more' ? 'hamburger-menu' : 'widget')) + '-linear.svg")');
    });
    document.querySelectorAll('.side .nav[data-v]').forEach(function (n) {
      if (n.querySelector('.ico-s')) return;
      var tx = Array.prototype.find.call(n.childNodes, function (c) { return c.nodeType === 3 && c.textContent.trim(); });
      if (tx) tx.textContent = tx.textContent.replace(/^[^\p{L}\p{N}]+/u, '');
      var nombre = ICONOS[n.dataset.v] || 'widget';
      var i = document.createElement('i'); i.className = 'ico-s'; i.setAttribute('aria-hidden', 'true');
      i.style.setProperty('--ico', 'url("https://api.iconify.design/solar/' + nombre + '-linear.svg")');
      n.prepend(i);
    });
  }

  /* ---------- Gráficas con la paleta del tema ---------- */
  var PAL = ['#41687f', '#c1a68d', '#b4c79c', '#7b988e', '#5487a4', '#85ced1', '#9a9699', '#ebd1bb'];
  // Relleno de la gráfica de línea con el azul del tema (el sistema lo trae dorado)
  function rellenoLinea() {
    try { var c = typeof S !== 'undefined' && S.charts && S.charts.c_dia; if (!c) return; var ds = c.data.datasets[0]; var col = getComputedStyle(document.documentElement).getPropertyValue('--primary').trim() || '#41687f';
      var r = parseInt(col.slice(1, 3), 16), g = parseInt(col.slice(3, 5), 16), b = parseInt(col.slice(5, 7), 16); ds.backgroundColor = 'rgba(' + r + ',' + g + ',' + b + ',.14)'; c.update('none'); } catch (e) {}
  }
  function envolverGraficas() {
    try { if (typeof renderCharts !== 'function' || renderCharts._cr) return; var o = renderCharts; window.renderCharts = function () { var r = o.apply(this, arguments); rellenoLinea(); return r; }; window.renderCharts._cr = true; } catch (e) {}
  }
  function graficas() {
    envolverGraficas();
    try {
      if (typeof PALETTE !== 'undefined' && Array.isArray(PALETTE)) PALETTE.splice.apply(PALETTE, [0, PALETTE.length].concat(PAL));
      if (typeof chartTheme === 'function') chartTheme();
      if (window.Chart) Chart.defaults.font.family = '"Hanken Grotesk", system-ui, sans-serif';
      if (typeof renderCharts === 'function' && typeof S !== 'undefined' && S.visitas && S.visitas.length) renderCharts();
      rellenoLinea();
    } catch (e) {}
  }

  function iniciar() {
    var fondo = null;
    try { fondo = montarFondo(); } catch (e) {}
    try { iconosMenu(); } catch (e) {}
    graficas();
    var previo = window.onThemeChange;
    window.onThemeChange = function (t) { try { if (previo) previo(t); } catch (e) {} try { if (fondo) fondo.colores(); } catch (e) {} graficas(); };
    try { var meta = document.querySelector('meta[name=theme-color]'); if (meta) meta.content = getComputedStyle(document.documentElement).getPropertyValue('--background').trim(); } catch (e) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
