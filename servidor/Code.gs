/**
 * BEX Visitas v3 — Registro de visitantes para edificios
 * Backend en Google Apps Script:
 *  - Panel del administrador (doGet) — también disponible dentro de la app instalable (doPost action "rpc")
 *  - API para la app del oficial (doPost)
 * Datos en el Google del propietario: Google Sheet + carpeta de Drive + Gmail.
 */

const APP_NAME = 'BEX Visitas';
const TZ = Session.getScriptTimeZone() || 'America/Guatemala';
const PWA_URL = 'https://registro.bexrentals.com/';
// Directorio de BEX: traduce el código de 6 letras de un oficial a la dirección de este servidor
const DIRECTORIO_URL = 'https://script.google.com/macros/s/AKfycbyvThN8quCBY1LqOGqGuwsqoyzjjMP6NgrzmUC3LnooRFoq_6sFgBvYxGK0-PRX38gh/exec';
// Modelos de IA en orden de preferencia: si Google retira uno, se usa el siguiente automáticamente
const GEMINI_MODELOS = ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-flash-lite-latest', 'gemini-flash-latest'];
const MOTIVOS_DEFAULT = ['Reunión', 'Entrega / paquetería', 'Proveedor', 'Mantenimiento / técnico', 'Entrevista', 'Visita personal', 'Cliente'];   // App instalable (oficial y panel) publicada por BEX. Se puede cambiar en Ajustes.

const SCHEMA = {
  Edificios: ['id', 'nombre', 'direccion', 'creado'],
  Niveles:   ['id', 'edificioId', 'nombre', 'orden'],
  Oficinas:  ['id', 'nivelId', 'edificioId', 'nombre', 'responsable', 'telefono', 'email', 'notificar', 'notificarSalida'],
  Oficiales: ['id', 'nombre', 'telefono', 'email', 'edificioId', 'turno', 'token', 'activo', 'creado', 'codigo', 'permiso'],
  Visitas:   ['id', 'fechaHora', 'fecha', 'hora', 'oficialId', 'oficial', 'turno', 'edificioId', 'edificio',
              'nivel', 'oficina', 'responsable', 'tipoDocumento', 'numeroDocumento', 'nombres', 'apellidos',
              'fechaNacimiento', 'sexo', 'nacionalidad', 'vencimiento', 'motivo', 'fotoFrente', 'fotoReverso',
              'salida', 'motorLectura', 'registroOffline', 'sincronizado', 'estado', 'alerta', 'modificado'],
  Usuarios:  ['id', 'nombre', 'email', 'telefono', 'usuario', 'rol', 'salt', 'hash', 'activo', 'creado', 'ultimoAcceso',
              'invitacion', 'invitacionVence', 'tours'],
  NoGratos:  ['id', 'tipoDocumento', 'numeroDocumento', 'nombres', 'apellidos', 'motivo', 'accion', 'activo', 'creadoPor', 'creado', 'visitaId'],
  Auditoria: ['id', 'fechaHora', 'actorTipo', 'actorId', 'actor', 'accion', 'entidad', 'entidadId', 'detalle', 'origen']
};

// Lo que cada permiso de oficial puede hacer
const PERMISOS = { crear: ['crear', 'ver'], editar: ['crear', 'ver', 'editar'], eliminar: ['crear', 'ver', 'editar', 'eliminar'] };
// Roles de usuarios del panel
const ROLES = { Propietario: 3, Administrador: 2, Supervisor: 1 };

/* ============================ ENTRADA WEB ============================ */

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.o) return officerRedirect_(p.o);
  const t = HtmlService.createTemplateFromFile('Admin');
  t.invite = p.invite || '';
  return t.evaluate()
    .setTitle(APP_NAME)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function officerRedirect_(tok) {
  const url = pwaUrl_();
  const link = url ? url + '?o=' + encodeURIComponent(tok) + '&api=' + encodeURIComponent(apiUrl_()) : '';
  const html = link
    ? '<meta name="viewport" content="width=device-width,initial-scale=1"><div style="font-family:sans-serif;text-align:center;padding:40px">' +
      '<h2>Registro de visitantes</h2><p><a target="_top" href="' + link + '" style="background:#D6B764;color:#111;padding:14px 22px;border-radius:10px;text-decoration:none;font-weight:bold">Abrir la app</a></p></div>' +
      '<script>try{window.top.location.href=' + JSON.stringify(link) + '}catch(e){}</script>'
    : '<p style="font-family:sans-serif;padding:30px">El administrador aún no configuró la URL de la app (Ajustes).</p>';
  return HtmlService.createHtmlOutput(html).setTitle(APP_NAME).setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/** Funciones del panel que se pueden llamar desde la app instalable (setup solo desde Google) */
const RPC = { getBootstrap: getBootstrap, login: login, logout: logout, solicitarReset: solicitarReset, confirmarReset: confirmarReset, aceptarInvitacion: aceptarInvitacion, api: api };

function doPost(e) {
  let out;
  try {
    const b = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    let data;
    switch (b.action) {
      case 'rpc':
        if (!Object.prototype.hasOwnProperty.call(RPC, b.fn)) throw new Error('Función no permitida desde la app.');
        data = RPC[b.fn].apply(null, b.args || []); break;
      case 'ping':      data = { ok: true, time: now_() }; break;
      case 'activar':   data = activar_(b.codigo); break;
      case 'init':      data = officerInit_(b.token); break;
      case 'procesar':  data = procesarDocumento_(b.token, b.frente, b.reverso); break;
      case 'guardar':   data = guardarVisita_(b.token, b.visita || {}); break;
      case 'salida':    data = registrarSalida_(b.token, b.id, b.ts); break;
      case 'editar':    data = editarVisitaOficial_(b.token, b.id, b.cambios || {}); break;
      case 'eliminar':  data = eliminarVisitaOficial_(b.token, b.id, b.razon); break;
      case 'buscar':    data = buscarVisitante_(b.token, b.q); break;
      default: throw new Error('Acción no válida');
    }
    out = { ok: true, data: data };
  } catch (err) {
    out = { ok: false, error: String(err && err.message || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function include(name) { return HtmlService.createHtmlOutputFromFile(name).getContent(); }

/* ============================ CONFIGURACIÓN ============================ */

function cfg_() { const raw = PropertiesService.getScriptProperties().getProperty('CFG'); return raw ? JSON.parse(raw) : {}; }
function saveCfg_(c) { PropertiesService.getScriptProperties().setProperty('CFG', JSON.stringify(c)); }
function pwaUrl_() { const u = cfg_().pwaUrl || PWA_URL; return u ? u.replace(/\/?$/, '/') : ''; }
function apiUrl_() { return ScriptApp.getService().getUrl() || PropertiesService.getScriptProperties().getProperty('DEPLOY_URL') || ''; }
function panelUrl_() { const p = pwaUrl_(); return p ? p + 'admin.html?api=' + encodeURIComponent(apiUrl_()) : apiUrl_(); }
function now_(fmt) { return Utilities.formatDate(new Date(), TZ, fmt || 'yyyy-MM-dd HH:mm:ss'); }
function fmt_(d, f) { return Utilities.formatDate(d, TZ, f); }
function uid_() { return Utilities.getUuid().replace(/-/g, '').slice(0, 10); }
function token_() { return Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '').slice(0, 8); }
function code_() { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 6; i++) s += a[Math.floor(Math.random() * a.length)]; return s; }
function hash_(pw, salt) { return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + '|' + pw, Utilities.Charset.UTF_8)); }
function yes_(v) { return String(v).toUpperCase() === 'SI'; }
function norm_(s) { return String(s || '').toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Z0-9]/g, ''); }
function orgName_() { return cfg_().org || APP_NAME; }

function getBootstrap() {
  const c = cfg_();
  return { configured: !!c.sheetId, org: c.org || '', ownerEmail: Session.getEffectiveUser().getEmail(), logo: getLogo_(), logoFondo: !!c.logoFondo };
}

/* ============================ LOGO ============================ */
// Se guarda como imagen pequeña (data URL) en partes, para mostrarla sin internet en la app y en los correos.
function getLogo_() {
  const p = PropertiesService.getScriptProperties(), n = Number(p.getProperty('LOGO_N') || 0);
  let s = ''; for (let i = 0; i < n; i++) s += p.getProperty('LOGO_' + i) || '';
  return s;
}
function setLogo_(dataUrl) {
  dataUrl = String(dataUrl || '');
  if (dataUrl && !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+\/=]+$/.test(dataUrl)) throw new Error('El logo debe ser una imagen PNG, JPG o WEBP.');
  if (dataUrl.length > 150000) throw new Error('El logo es muy pesado. Usa una imagen más simple.');
  const p = PropertiesService.getScriptProperties(), old = Number(p.getProperty('LOGO_N') || 0);
  for (let i = 0; i < old; i++) p.deleteProperty('LOGO_' + i);
  const parts = dataUrl.match(/.{1,8000}/g) || [];
  parts.forEach((x, i) => p.setProperty('LOGO_' + i, x));
  p.setProperty('LOGO_N', String(parts.length));
}
function logoBlob_() {
  const l = getLogo_(); if (!l) return null;
  const m = l.match(/^data:(image\/[a-z]+);base64,(.*)$/);
  return m ? Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], 'logo') : null;
}

function setup(d) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const c = cfg_();
    if (c.sheetId) throw new Error('La aplicación ya fue configurada.');
    if (!d || !d.usuario || !d.password || d.password.length < 6) throw new Error('Usuario y contraseña (mínimo 6 caracteres) son obligatorios.');
    const root = DriveApp.createFolder(APP_NAME + (d.org ? ' - ' + d.org : ''));
    const fotos = root.createFolder('Fotos de documentos');
    // Instalado desde la plantilla: la misma hoja copiada es la base de datos
    const pre = PropertiesService.getScriptProperties().getProperty('CONTAINER_ID');
    const ss = pre ? SpreadsheetApp.openById(pre) : SpreadsheetApp.create(APP_NAME + ' - Base de datos');
    try { DriveApp.getFileById(ss.getId()).moveTo(root); } catch (e) { console.warn(e); }
    if (pre) ss.rename(APP_NAME + (d.org ? ' - ' + d.org : '') + ' - Base de datos');
    const first = ss.getSheets()[0];
    Object.keys(SCHEMA).forEach(function (name, i) {
      const sh = ss.getSheetByName(name) || (i === 0 ? first.setName(name) : ss.insertSheet(name));
      sh.getRange(1, 1, 1, SCHEMA[name].length).setValues([SCHEMA[name]]).setFontWeight('bold').setBackground('#111111').setFontColor('#D6B764');
      sh.setFrozenRows(1);
    });
    saveCfg_({
      org: d.org || '', sheetId: ss.getId(), folderId: root.getId(), fotosFolderId: fotos.getId(),
      geminiKey: d.geminiKey || '', geminiModel: GEMINI_MODELOS[0], pwaUrl: d.pwaUrl || PWA_URL,
      notif: { activo: true, ingreso: true, salida: false, copiaAdmin: false, alertaNoGrato: true },
      permisoDefault: 'crear', creado: now_()
    });
    const salt = uid_();
    const u = insert_('Usuarios', {
      id: uid_(), nombre: d.nombre || '', email: d.email || Session.getEffectiveUser().getEmail(), telefono: d.telefono || '',
      usuario: String(d.usuario).trim(), rol: 'Propietario', salt: salt, hash: hash_(d.password, salt), activo: 'SI', creado: now_(), tours: '{}'
    });
    if (d.edificio) insert_('Edificios', { id: uid_(), nombre: d.edificio, direccion: d.direccion || '', creado: now_() });
    if (d.logo) { try { setLogo_(d.logo); } catch (e) { console.warn(e); } }
    audit_({ tipo: 'usuario', id: u.id, nombre: u.nombre || u.usuario }, 'instalar', 'Sistema', '', 'Configuración inicial', 'panel');
    return login(d.usuario, d.password);
  } finally { lock.releaseLock(); }
}

function notifCfg_(c) {
  const n = c.notif || {};
  return {
    activo: n.activo !== undefined ? !!n.activo : (c.notificarResponsable !== undefined ? !!c.notificarResponsable : true),
    ingreso: n.ingreso !== undefined ? !!n.ingreso : true, salida: !!n.salida, copiaAdmin: !!n.copiaAdmin,
    alertaNoGrato: n.alertaNoGrato !== undefined ? !!n.alertaNoGrato : true
  };
}

/** Migra el administrador único de la v1/v2 a la tabla Usuarios */
function migrateUsers_() {
  const c = cfg_();
  if (!c.admin || c.usersMigrated) return;
  if (!readAll_('Usuarios').length) {
    insert_('Usuarios', { id: uid_(), nombre: c.admin.nombre, email: c.admin.email, telefono: c.admin.telefono, usuario: c.admin.usuario,
      rol: 'Propietario', salt: c.admin.salt, hash: c.admin.hash, activo: 'SI', creado: c.creado || now_(), tours: '{}' });
  }
  c.usersMigrated = true; saveCfg_(c);
}

/* ============================ SESIÓN / USUARIOS DEL PANEL ============================ */

function findUser_(usuarioOEmail) {
  const k = String(usuarioOEmail || '').trim().toLowerCase();
  if (!k) return null;
  return readAll_('Usuarios').find(u => u.usuario.toLowerCase() === k || String(u.email).toLowerCase() === k) || null;
}
function publicUser_(u) { return { id: u.id, nombre: u.nombre, email: u.email, telefono: u.telefono, usuario: u.usuario, rol: u.rol, activo: u.activo, ultimoAcceso: u.ultimoAcceso, creado: u.creado, pendiente: !u.hash }; }

function login(usuario, password) {
  migrateUsers_();
  const cache = CacheService.getScriptCache();
  const fk = 'FAILS_' + norm_(usuario);
  const fails = Number(cache.get(fk) || 0);
  if (fails >= 8) throw new Error('Demasiados intentos. Espera 10 minutos.');
  const u = findUser_(usuario);
  if (!u || !yes_(u.activo) || !u.hash || hash_(password || '', u.salt) !== u.hash) {
    cache.put(fk, String(fails + 1), 600);
    throw new Error(u && !u.hash ? 'Aún no creas tu contraseña: usa el enlace del correo de invitación o "¿Olvidaste tu contraseña?".' : 'Usuario o contraseña incorrectos.');
  }
  cache.remove(fk);
  const tok = token_();
  cache.put('S_' + tok, u.id, 21600);
  update_('Usuarios', u.id, { ultimoAcceso: now_() });
  return { token: tok, nombre: u.nombre, org: cfg_().org, rol: u.rol };
}

function logout(tok) { CacheService.getScriptCache().remove('S_' + tok); return true; }

/** Devuelve el usuario de la sesión; minRol: 'Supervisor' | 'Administrador' | 'Propietario' */
function auth_(tok, minRol) {
  const cache = CacheService.getScriptCache();
  const uidv = tok && cache.get('S_' + tok);
  if (!uidv) throw new Error('SESION_EXPIRADA');
  const u = readAll_('Usuarios').find(x => x.id === uidv);
  if (!u || !yes_(u.activo)) throw new Error('SESION_EXPIRADA');
  cache.put('S_' + tok, uidv, 21600);
  if (minRol && (ROLES[u.rol] || 0) < ROLES[minRol]) throw new Error('Tu rol (' + u.rol + ') no tiene permiso para esta acción.');
  return u;
}

function solicitarReset(usuarioOEmail) {
  migrateUsers_();
  const u = findUser_(usuarioOEmail);
  if (!u || !u.email || !yes_(u.activo)) return 'Si el usuario existe, enviamos un código a su correo.';
  const code = String(Math.floor(100000 + Math.random() * 900000));
  CacheService.getScriptCache().put('RESET_' + u.id, code, 900);
  mail_(u.email, 'Código para restablecer tu contraseña',
    '<p>Hola ' + (u.nombre || u.usuario) + ',</p><p>Tu código para restablecer la contraseña de <b>' + orgName_() + '</b> es:</p>' +
    '<h2 style="letter-spacing:6px">' + code + '</h2><p>Vence en 15 minutos. Si no lo pediste, ignora este correo.</p>');
  const p = u.email.split('@');
  return 'Enviamos un código a ' + p[0].slice(0, 2) + '•••@' + p[1];
}

function confirmarReset(usuarioOEmail, code, nueva) {
  const u = findUser_(usuarioOEmail);
  const cache = CacheService.getScriptCache();
  if (!u || !code || cache.get('RESET_' + u.id) !== String(code).trim()) throw new Error('Código inválido o vencido.');
  if (!nueva || nueva.length < 6) throw new Error('La contraseña debe tener al menos 6 caracteres.');
  const salt = uid_(); update_('Usuarios', u.id, { salt: salt, hash: hash_(nueva, salt), invitacion: '', invitacionVence: '' });
  cache.remove('RESET_' + u.id);
  audit_({ tipo: 'usuario', id: u.id, nombre: u.nombre || u.usuario }, 'restablecer contraseña', 'Usuario', u.id, '', 'panel');
  return true;
}

/** El usuario invitado crea su contraseña con el enlace del correo */
function aceptarInvitacion(token, nueva) {
  if (!nueva || nueva.length < 6) throw new Error('La contraseña debe tener al menos 6 caracteres.');
  const u = readAll_('Usuarios').find(x => x.invitacion && x.invitacion === token);
  if (!u) throw new Error('El enlace no es válido o ya fue usado. Pide que te reenvíen el acceso.');
  if (u.invitacionVence && u.invitacionVence < now_()) throw new Error('El enlace venció. Pide que te reenvíen el acceso.');
  const salt = uid_(); update_('Usuarios', u.id, { salt: salt, hash: hash_(nueva, salt), invitacion: '', invitacionVence: '' });
  audit_({ tipo: 'usuario', id: u.id, nombre: u.nombre || u.usuario }, 'activar cuenta', 'Usuario', u.id, '', 'panel');
  return login(u.usuario, nueva);
}

function sendInvite_(u, actor) {
  const inv = token_(), vence = fmt_(new Date(Date.now() + 72 * 3600 * 1000), 'yyyy-MM-dd HH:mm:ss');
  update_('Usuarios', u.id, { invitacion: inv, invitacionVence: vence });
  const panel = panelUrl_(), link = panel + (panel.indexOf('?') >= 0 ? '&' : '?') + 'invite=' + inv;
  mail_(u.email, 'Tu acceso a ' + orgName_() + ' — Registro de visitantes',
    '<h2>Hola ' + (u.nombre || u.usuario) + ',</h2>' +
    '<p>' + (actor ? '<b>' + actor + '</b> te dio' : 'Tienes') + ' acceso al panel de registro de visitantes como <b>' + u.rol + '</b>.</p>' +
    '<p>Tu usuario: <b>' + u.usuario + '</b></p>' +
    '<p><a href="' + link + '" style="background:#D6B764;color:#111;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold">Crear mi contraseña y entrar</a></p>' +
    '<p style="color:#666;font-size:13px">El enlace vence en 72 horas. Después puedes entrar siempre en:<br>' + panel + '<br>' +
    'Funciona en computadora, tablet y celular (puedes instalarlo en la pantalla de inicio).<br>' +
    'Si olvidas tu contraseña, en la pantalla de ingreso toca "¿Olvidaste tu contraseña?" y te llegará un código a este correo.</p>');
}

function mail_(to, subject, html, cc) {
  const logo = logoBlob_();
  const head = logo ? '<div style="margin-bottom:16px"><img src="cid:logo" alt="' + orgName_() + '" style="max-height:56px;max-width:220px"></div>' : '';
  const o = { to: to, cc: cc || '', subject: subject, name: orgName_(),
    htmlBody: '<div style="font-family:Arial,sans-serif;max-width:520px;color:#222">' + head + html + '</div>' };
  if (logo) o.inlineImages = { logo: logo };
  MailApp.sendEmail(o);
}

/* ============================ AUDITORÍA ============================ */

function audit_(actor, accion, entidad, entidadId, detalle, origen) {
  try {
    insert_('Auditoria', {
      id: uid_(), fechaHora: now_(), actorTipo: actor.tipo, actorId: actor.id, actor: actor.nombre,
      accion: accion, entidad: entidad, entidadId: entidadId || '',
      detalle: typeof detalle === 'string' ? detalle : JSON.stringify(detalle).slice(0, 45000), origen: origen || ''
    });
  } catch (e) { console.error('Auditoría: ' + e); }
}
function actorU_(u) { return { tipo: 'usuario', id: u.id, nombre: (u.nombre || u.usuario) + ' (' + u.rol + ')' }; }
function actorO_(o) { return { tipo: 'oficial', id: o.id, nombre: o.nombre }; }
function diff_(before, after, keys) {
  const d = {};
  keys.forEach(k => { if (after[k] !== undefined && String(after[k]) !== String(before[k] || '')) d[k] = { antes: before[k] || '', despues: after[k] }; });
  return d;
}

/* ============================ API PANEL ============================ */

const VISITA_EDITABLE = ['tipoDocumento', 'numeroDocumento', 'nombres', 'apellidos', 'fechaNacimiento', 'sexo', 'nacionalidad', 'vencimiento', 'motivo', 'salida', 'oficinaId'];

function api(tok, action, p) {
  migrateUsers_();
  p = p || {};
  const lectura = { getAll: 1, getVisitas: 1, getAudit: 1, setTour: 1, saveProfile: 1, changePassword: 1 };
  const u = auth_(tok, lectura[action] ? 'Supervisor' : 'Administrador');
  const A = actorU_(u);
  const c = cfg_();
  switch (action) {
    case 'getAll': {
      const admin = ROLES[u.rol] >= ROLES.Administrador;
      const oficiales = admin ? readAll_('Oficiales').map(o => Object.assign(o, { link: officerLink_(o), permiso: o.permiso || c.permisoDefault || 'crear' })) : [];
      return {
        yo: Object.assign(publicUser_(u), { tours: safeJson_(u.tours) }),
        edificios: readAll_('Edificios'), niveles: readAll_('Niveles'), oficinas: readAll_('Oficinas'), oficiales: oficiales,
        usuarios: admin ? readAll_('Usuarios').map(publicUser_) : [],
        noGratos: admin ? readAll_('NoGratos').filter(n => yes_(n.activo)) : [],
        org: c.org || '', logo: getLogo_(), logoFondo: !!c.logoFondo,
        ajustes: admin ? { geminiKey: c.geminiKey ? '••••' + c.geminiKey.slice(-4) : '', geminiModel: c.geminiModel, pwaUrl: pwaUrl_(), notif: notifCfg_(c), permisoDefault: c.permisoDefault || 'crear', motivos: motivos_(c) } : null,
        flags: c.flags || {},
        links: { sheet: 'https://docs.google.com/spreadsheets/d/' + c.sheetId, drive: 'https://drive.google.com/drive/folders/' + c.folderId, panel: panelUrl_(), app: pwaUrl_() },
        apiUrl: apiUrl_()
      };
    }
    case 'setTour': {
      const t = safeJson_(u.tours); t[p.key] = p.value === undefined ? true : p.value;
      update_('Usuarios', u.id, { tours: JSON.stringify(t) }); return t;
    }

    case 'saveEdificio': { const r = upsert_('Edificios', p, { creado: now_() }); audit_(A, p.id ? 'editar' : 'crear', 'Edificio', r.id, p.nombre, 'panel'); return r; }
    case 'deleteEdificio':
      readAll_('Oficinas').filter(o => o.edificioId === p.id).forEach(o => remove_('Oficinas', o.id));
      readAll_('Niveles').filter(n => n.edificioId === p.id).forEach(n => remove_('Niveles', n.id));
      audit_(A, 'eliminar', 'Edificio', p.id, '', 'panel'); return remove_('Edificios', p.id);
    case 'saveNivel': { const r = upsert_('Niveles', p, {}); audit_(A, p.id ? 'editar' : 'crear', 'Nivel', r.id, p.nombre, 'panel'); return r; }
    case 'deleteNivel':
      readAll_('Oficinas').filter(o => o.nivelId === p.id).forEach(o => remove_('Oficinas', o.id));
      audit_(A, 'eliminar', 'Nivel', p.id, '', 'panel'); return remove_('Niveles', p.id);
    case 'saveOficina': { const r = upsert_('Oficinas', p, { notificar: 'SI', notificarSalida: 'NO' }); audit_(A, p.id ? 'editar' : 'crear', 'Oficina', r.id, p.nombre, 'panel'); return r; }
    case 'deleteOficina': audit_(A, 'eliminar', 'Oficina', p.id, '', 'panel'); return remove_('Oficinas', p.id);

    case 'saveOficial': {
      const enviar = p.enviarCorreo; delete p.enviarCorreo;
      const before = p.id ? readAll_('Oficiales').find(x => x.id === p.id) || {} : {};
      const r = upsert_('Oficiales', p, { token: token_(), codigo: code_(), activo: 'SI', creado: now_(), permiso: c.permisoDefault || 'crear' });
      audit_(A, p.id ? 'editar' : 'crear', 'Oficial', r.id, p.id ? diff_(before, p, ['nombre', 'telefono', 'email', 'edificioId', 'turno', 'activo', 'permiso']) : p.nombre, 'panel');
      if (!p.id) registrarCodigo_(readAll_('Oficiales').find(x => x.id === r.id));
      if (enviar && r.email) { emailOficial_(r.id); flag_('accesoEnviado'); }
      return r;
    }
    case 'deleteOficial': {
      const o = readAll_('Oficiales').find(x => x.id === p.id); if (o) quitarCodigo_(o.codigo);
      audit_(A, 'eliminar', 'Oficial', p.id, '', 'panel'); return remove_('Oficiales', p.id);
    }
    case 'regenToken': {
      const o = readAll_('Oficiales').find(x => x.id === p.id); if (o) quitarCodigo_(o.codigo);
      update_('Oficiales', p.id, { token: token_(), codigo: code_() });
      registrarCodigo_(readAll_('Oficiales').find(x => x.id === p.id));
      audit_(A, 'nuevo enlace', 'Oficial', p.id, '', 'panel'); return true;
    }
    case 'emailOficial': emailOficial_(p.id); flag_('accesoEnviado'); audit_(A, 'enviar acceso', 'Oficial', p.id, 'correo', 'panel'); return true;
    case 'flag': flag_(p.key); return true;
    case 'syncDir': sincronizarDirectorio_(); return true;

    case 'getVisitas': {
      const desde = p.desde || '0000-00-00', hasta = p.hasta || '9999-99-99';
      return readAll_('Visitas').filter(v => v.fecha >= desde && v.fecha <= hasta && (p.incluirEliminadas || v.estado !== 'ELIMINADO'));
    }
    case 'editVisita': return editarVisita_(A, p.id, p.cambios || {}, 'panel');
    case 'deleteVisita': return eliminarVisita_(A, p.id, p.razon, 'panel');

    case 'saveNoGrato': {
      if (!p.numeroDocumento && !(p.nombres && p.apellidos)) throw new Error('Indica el número de documento o nombres y apellidos.');
      const r = upsert_('NoGratos', p, { activo: 'SI', creadoPor: A.nombre, creado: now_(), accion: 'DENEGAR' });
      audit_(A, p.id ? 'editar' : 'crear', 'No grato', r.id, { doc: p.numeroDocumento, nombre: (p.nombres || '') + ' ' + (p.apellidos || ''), motivo: p.motivo, accion: p.accion }, 'panel');
      return r;
    }
    case 'deleteNoGrato': update_('NoGratos', p.id, { activo: 'NO' }); audit_(A, 'quitar de lista', 'No grato', p.id, p.razon || '', 'panel'); return true;

    case 'getAudit': {
      if (ROLES[u.rol] < ROLES.Administrador) throw new Error('Solo administradores ven la auditoría.');
      const desde = p.desde || '0000', hasta = (p.hasta || '9999') + ' 99';
      return readAll_('Auditoria').filter(a => a.fechaHora >= desde && a.fechaHora <= hasta).reverse().slice(0, 1000);
    }

    case 'saveUser': {
      const isNew = !p.id;
      if (!p.usuario || !p.email) throw new Error('Usuario y correo son obligatorios.');
      if (!ROLES[p.rol] || p.rol === 'Propietario') p.rol = p.rol === 'Supervisor' ? 'Supervisor' : 'Administrador';
      const dup = readAll_('Usuarios').find(x => x.id !== p.id && (x.usuario.toLowerCase() === p.usuario.toLowerCase().trim() || String(x.email).toLowerCase() === p.email.toLowerCase().trim()));
      if (dup) throw new Error('Ya existe un usuario con ese nombre de usuario o correo.');
      if (!isNew) {
        const cur = readAll_('Usuarios').find(x => x.id === p.id);
        if (cur && cur.rol === 'Propietario') { p.rol = 'Propietario'; p.activo = 'SI'; }
      }
      const data = { id: p.id, nombre: p.nombre, email: p.email.trim(), telefono: p.telefono, usuario: p.usuario.trim(), rol: p.rol, activo: p.activo || 'SI' };
      const r = upsert_('Usuarios', data, { creado: now_(), tours: '{}', salt: '', hash: '' });
      audit_(A, isNew ? 'crear' : 'editar', 'Usuario', r.id, { usuario: data.usuario, rol: data.rol, activo: data.activo }, 'panel');
      if (isNew) sendInvite_(Object.assign({}, data, { id: r.id }), u.nombre || u.usuario);
      return publicUser_(readAll_('Usuarios').find(x => x.id === r.id));
    }
    case 'resendUser': {
      const t = readAll_('Usuarios').find(x => x.id === p.id);
      if (!t) throw new Error('Usuario no encontrado.');
      sendInvite_(t, u.nombre || u.usuario); audit_(A, 'reenviar acceso', 'Usuario', t.id, t.email, 'panel'); return true;
    }
    case 'deleteUser': {
      const t = readAll_('Usuarios').find(x => x.id === p.id);
      if (!t) return true;
      if (t.rol === 'Propietario') throw new Error('El propietario no se puede eliminar.');
      if (t.id === u.id) throw new Error('No puedes eliminar tu propio usuario.');
      audit_(A, 'eliminar', 'Usuario', t.id, t.usuario, 'panel'); return remove_('Usuarios', t.id);
    }

    case 'saveProfile': {
      if (p.usuario) {
        const dup = readAll_('Usuarios').find(x => x.id !== u.id && x.usuario.toLowerCase() === p.usuario.toLowerCase().trim());
        if (dup) throw new Error('Ese nombre de usuario ya existe.');
      }
      update_('Usuarios', u.id, { nombre: p.nombre || '', email: p.email || u.email, telefono: p.telefono || '', usuario: (p.usuario || u.usuario).trim() });
      if (p.org !== undefined && ROLES[u.rol] >= ROLES.Administrador) { c.org = p.org; saveCfg_(c); }
      audit_(A, 'editar perfil', 'Usuario', u.id, '', 'panel'); return true;
    }
    case 'changePassword':
      if (hash_(p.actual || '', u.salt) !== u.hash) throw new Error('La contraseña actual no es correcta.');
      if (!p.nueva || p.nueva.length < 6) throw new Error('La nueva contraseña debe tener al menos 6 caracteres.');
      { const salt = uid_(); update_('Usuarios', u.id, { salt: salt, hash: hash_(p.nueva, salt) }); }
      audit_(A, 'cambiar contraseña', 'Usuario', u.id, '', 'panel'); return true;

    case 'saveSettings':
      if (p.geminiKey !== undefined && String(p.geminiKey).indexOf('••••') !== 0) c.geminiKey = String(p.geminiKey).trim();
      if (p.geminiModel) c.geminiModel = String(p.geminiModel).trim();
      if (p.pwaUrl !== undefined) c.pwaUrl = String(p.pwaUrl).trim();
      if (p.permisoDefault && PERMISOS[p.permisoDefault]) c.permisoDefault = p.permisoDefault;
      if (Array.isArray(p.motivos)) c.motivos = p.motivos.map(x => String(x).trim()).filter(Boolean).slice(0, 40);
      if (p.notif) c.notif = { activo: !!p.notif.activo, ingreso: !!p.notif.ingreso, salida: !!p.notif.salida, copiaAdmin: !!p.notif.copiaAdmin, alertaNoGrato: !!p.notif.alertaNoGrato };
      saveCfg_(c); audit_(A, 'editar ajustes', 'Ajustes', '', '', 'panel'); return true;
    case 'saveLogo':
      setLogo_(p.logo || '');
      if (p.logoFondo !== undefined) { c.logoFondo = !!p.logoFondo; saveCfg_(c); }
      audit_(A, p.logo ? 'cambiar logo' : 'quitar logo', 'Ajustes', '', '', 'panel'); return true;
    case 'testGemini':
      if (!c.geminiKey) throw new Error('No hay API key de Gemini guardada.');
      return callGemini_([{ text: 'Responde solo con el JSON {"ok":true}' }], c).ok === true;
  }
  throw new Error('Acción no válida: ' + action);
}

function safeJson_(s) { try { return JSON.parse(s || '{}') || {}; } catch (e) { return {}; } }
function flag_(k) { const c = cfg_(); c.flags = c.flags || {}; c.flags[k] = true; saveCfg_(c); }

function officerLink_(o) {
  const pwa = pwaUrl_();
  return pwa ? pwa + '?o=' + o.token + '&api=' + encodeURIComponent(apiUrl_()) : apiUrl_() + '?o=' + o.token;
}

function emailOficial_(id) {
  const o = readAll_('Oficiales').find(x => x.id === id);
  if (!o) throw new Error('Oficial no encontrado.');
  if (!o.email) throw new Error('Este oficial no tiene correo registrado.');
  const ed = readAll_('Edificios').find(e => e.id === o.edificioId) || {};
  mail_(o.email, 'Tu acceso al registro de visitantes — ' + (ed.nombre || orgName_()),
    '<h2>Hola ' + o.nombre + ',</h2>' +
    '<p>Esta es tu app para registrar visitantes en <b>' + (ed.nombre || '') + '</b>' + (o.turno ? ' (turno ' + o.turno + ')' : '') + '.</p>' +
    '<p><a href="' + officerLink_(o) + '" style="background:#D6B764;color:#111;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold">Abrir e instalar la app</a></p>' +
    '<p>Al abrirla toca <b>Instalar</b> para tenerla en tu pantalla de inicio. Funciona aunque no haya internet. La primera vez te guía paso a paso.</p>' +
    '<p>Si te pide código de activación: <b style="font-size:20px;letter-spacing:3px">' + o.codigo + '</b></p>' +
    '<p style="color:#666;font-size:12px">Es personal: todo lo que registres queda a tu nombre.</p>');
  return true;
}

/* ============================ VISITAS: edición / eliminación con auditoría ============================ */

function editarVisita_(actor, id, cambios, origen) {
  const v = readAll_('Visitas').find(x => x.id === id);
  if (!v) throw new Error('Registro no encontrado.');
  if (v.estado === 'ELIMINADO') throw new Error('El registro está eliminado.');
  const patch = {};
  VISITA_EDITABLE.forEach(k => { if (cambios[k] !== undefined && k !== 'oficinaId') patch[k] = String(cambios[k]); });
  if (cambios.oficinaId) {
    const ofi = readAll_('Oficinas').find(f => f.id === cambios.oficinaId);
    if (ofi) { const niv = readAll_('Niveles').find(n => n.id === ofi.nivelId); patch.oficina = ofi.nombre; patch.nivel = niv ? niv.nombre : ''; patch.responsable = ofi.responsable; }
  }
  const d = diff_(v, patch, Object.keys(patch));
  if (!Object.keys(d).length) return { id: id, sinCambios: true };
  patch.modificado = now_() + ' · ' + actor.nombre;
  update_('Visitas', id, patch);
  audit_(actor, 'editar', 'Visita', id, d, origen);
  return { id: id, cambios: d };
}

function eliminarVisita_(actor, id, razon, origen) {
  const v = readAll_('Visitas').find(x => x.id === id);
  if (!v) throw new Error('Registro no encontrado.');
  if (v.estado === 'ELIMINADO') return { id: id };
  update_('Visitas', id, { estado: 'ELIMINADO', modificado: now_() + ' · ' + actor.nombre });   // eliminación lógica: nada se pierde
  audit_(actor, 'eliminar', 'Visita', id, { razon: razon || '', registro: v }, origen);
  return { id: id };
}

/* ============================ LISTA DE NO GRATOS ============================ */

function noGratos_() { return readAll_('NoGratos').filter(n => yes_(n.activo)); }

/** Coincidencia por número de documento (sin espacios) o por nombre completo */
function matchNoGrato_(d, lista) {
  const num = norm_(d.numeroDocumento), full = norm_((d.nombres || '') + (d.apellidos || ''));
  return (lista || noGratos_()).find(n =>
    (num && num.length >= 5 && norm_(n.numeroDocumento) === num) ||
    (full && full.length >= 6 && norm_((n.nombres || '') + (n.apellidos || '')) === full)) || null;
}

function alertaNoGrato_(c, v, ng, o) {
  const n = notifCfg_(c);
  if (!n.alertaNoGrato) return;
  const to = readAll_('Usuarios').filter(u => yes_(u.activo) && u.email && ROLES[u.rol] >= ROLES.Administrador).map(u => u.email).join(',');
  if (!to) return;
  try {
    mail_(to, '⛔ Intento de ingreso de persona no grata — ' + v.edificio,
      '<p><b>' + ((v.nombres + ' ' + v.apellidos).trim() || v.numeroDocumento) + '</b> (' + v.tipoDocumento + ' ' + v.numeroDocumento + ') intentó ingresar a <b>' + v.edificio + '</b> a las ' + v.hora + '.</p>' +
      '<p>Motivo registrado: ' + (ng.motivo || '—') + '<br>Acción: ' + (ng.accion === 'ALERTAR' ? 'Solo alertar (se permitió el ingreso)' : 'Acceso denegado') + '<br>Oficial: ' + o.nombre + '</p>');
  } catch (e) { console.warn(e); }
}

/* ============================ API OFICIAL ============================ */

function officer_(tok) {
  const o = tok ? readAll_('Oficiales').find(x => x.token === tok) : null;
  if (!o || !yes_(o.activo)) throw new Error('ENLACE_INVALIDO');
  o.permiso = PERMISOS[o.permiso] ? o.permiso : (cfg_().permisoDefault || 'crear');
  return o;
}
function puede_(o, accion) { return PERMISOS[o.permiso].indexOf(accion) >= 0; }

function activar_(codigo) {
  const k = String(codigo || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const cache = CacheService.getScriptCache(), fails = Number(cache.get('AFAILS') || 0);
  if (fails > 20) throw new Error('Demasiados intentos. Espera unos minutos.');
  const o = k.length === 6 ? readAll_('Oficiales').find(x => x.codigo === k && yes_(x.activo)) : null;
  if (!o) { cache.put('AFAILS', String(fails + 1), 600); throw new Error('Código no válido.'); }
  audit_(actorO_(o), 'activar dispositivo', 'Oficial', o.id, '', 'app');
  return { token: o.token };
}

function officerInit_(tok) {
  const o = officer_(tok);
  const ed = readAll_('Edificios').find(e => e.id === o.edificioId) || { nombre: 'Sin edificio asignado' };
  const niveles = readAll_('Niveles').filter(n => n.edificioId === o.edificioId).sort((a, b) => Number(a.orden || 0) - Number(b.orden || 0));
  const oficinas = readAll_('Oficinas').filter(f => f.edificioId === o.edificioId);
  const hoy = now_('yyyy-MM-dd');
  return {
    oficial: { id: o.id, nombre: o.nombre, turno: o.turno, permiso: o.permiso, puede: PERMISOS[o.permiso] },
    edificio: { id: ed.id, nombre: ed.nombre },
    org: cfg_().org, logo: getLogo_(), logoFondo: !!cfg_().logoFondo, motivos: motivos_(cfg_()),
    destinos: niveles.map(n => ({ nivel: n.nombre, oficinas: oficinas.filter(f => f.nivelId === n.id).map(f => ({ id: f.id, nombre: f.nombre, responsable: f.responsable })) })),
    hoy: readAll_('Visitas').filter(v => v.edificioId === o.edificioId && v.fecha === hoy && v.estado !== 'ELIMINADO').reverse().slice(0, 150),
    // Lista para detectar no gratos también sin internet
    noGratos: noGratos_().map(n => ({ id: n.id, doc: norm_(n.numeroDocumento), nom: norm_((n.nombres || '') + (n.apellidos || '')),
      nombre: ((n.nombres || '') + ' ' + (n.apellidos || '')).trim(), numero: n.numeroDocumento, motivo: n.motivo, accion: n.accion || 'DENEGAR' })),
    serverTime: now_()
  };
}

function procesarDocumento_(tok, frente, reverso) {
  const o = officer_(tok);
  const c = cfg_();
  let datos = {};
  // Solo lee: las fotos se guardan en Drive al registrar el ingreso (así no se duplican si el oficial avanza sin esperar)
  try { datos = extraer_(frente, reverso, c); } catch (err) { console.error(err); datos = { motorLectura: 'manual' }; }
  const ng = matchNoGrato_(datos);
  if (ng) datos.noGrato = { motivo: ng.motivo, accion: ng.accion || 'DENEGAR', nombre: (ng.nombres + ' ' + ng.apellidos).trim() };
  return datos;
}

function savePhotos_(c, frente, reverso, num, quien) {
  const out = { frente: '', reverso: '' };
  if (!frente && !reverso) return out;
  const folder = monthFolder_(c);
  const base = now_('yyyyMMdd-HHmmss') + '_' + String(num || 'sin-numero').replace(/\s+/g, '');
  if (frente) { const f = folder.createFile(Utilities.newBlob(Utilities.base64Decode(frente), 'image/jpeg', base + '_frente.jpg')); f.setDescription('Registrado por ' + quien); out.frente = f.getUrl(); }
  if (reverso) out.reverso = folder.createFile(Utilities.newBlob(Utilities.base64Decode(reverso), 'image/jpeg', base + '_reverso.jpg')).getUrl();
  return out;
}

function monthFolder_(c) {
  const parent = DriveApp.getFolderById(c.fotosFolderId);
  const it = parent.getFoldersByName(now_('yyyy-MM'));
  return it.hasNext() ? it.next() : parent.createFolder(now_('yyyy-MM'));
}

function when_(ts) {
  const n = Number(ts), now = Date.now();
  return (n && n < now + 5 * 60000 && n > now - 15 * 864e5) ? new Date(n) : new Date();
}

/**
 * Guarda una visita (idempotente por id). Lee el documento si llegó sin leer (registro offline o manual sin datos).
 * Si la persona está en la lista de no gratos con acción DENEGAR, queda como DENEGADO (no ingresa) y se alerta.
 */
function guardarVisita_(tok, d) {
  const o = officer_(tok);
  const c = cfg_();
  const id = String(d.id || uid_()).slice(0, 40);
  if (d.id && rowOf_(sheet_('Visitas'), id) > 0) return { id: id, duplicado: true };

  if (d.frente) {
    let leidos = {};
    if (!d.nombres && !d.numeroDocumento) {
      try { leidos = extraer_(d.frente, d.reverso, c); } catch (e) { console.warn(e); leidos = { motorLectura: 'manual' }; }
      Object.keys(leidos).forEach(k => { if (!d[k] && leidos[k]) d[k] = leidos[k]; });
    }
    const f = savePhotos_(c, d.frente, d.reverso, d.numeroDocumento, o.nombre);
    d.fotoFrente = f.frente; d.fotoReverso = f.reverso;
    d.motorLectura = d.motorLectura || leidos.motorLectura || 'manual';
  }

  const ng = matchNoGrato_(d);
  const denegado = (ng && (ng.accion || 'DENEGAR') === 'DENEGAR') || d.denegado;
  const ed = readAll_('Edificios').find(e => e.id === o.edificioId) || {};
  const ofi = d.oficinaId ? readAll_('Oficinas').find(f => f.id === d.oficinaId) : null;
  const niv = ofi ? readAll_('Niveles').find(n => n.id === ofi.nivelId) : null;
  const w = when_(d.ts);
  const v = {
    id: id, fechaHora: fmt_(w, 'yyyy-MM-dd HH:mm:ss'), fecha: fmt_(w, 'yyyy-MM-dd'), hora: fmt_(w, 'HH:mm'),
    oficialId: o.id, oficial: o.nombre, turno: o.turno, edificioId: ed.id || '', edificio: ed.nombre || '',
    nivel: niv ? niv.nombre : '', oficina: ofi ? ofi.nombre : '', responsable: ofi ? ofi.responsable : '',
    tipoDocumento: d.tipoDocumento || '', numeroDocumento: d.numeroDocumento || '', nombres: d.nombres || '', apellidos: d.apellidos || '',
    fechaNacimiento: d.fechaNacimiento || '', sexo: d.sexo || '', nacionalidad: d.nacionalidad || '', vencimiento: d.vencimiento || '',
    motivo: d.motivo || '', fotoFrente: d.fotoFrente || '', fotoReverso: d.fotoReverso || '',
    salida: d.salidaTs ? fmt_(when_(d.salidaTs), 'HH:mm') : (denegado ? fmt_(w, 'HH:mm') : ''),
    motorLectura: d.motorLectura || (d.manual ? 'manual' : ''), registroOffline: d.offline ? 'SI' : 'NO', sincronizado: now_(),
    estado: denegado ? 'DENEGADO' : 'ACTIVO', alerta: ng ? 'NO GRATO: ' + (ng.motivo || '') : '', modificado: ''
  };

  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    if (d.id && rowOf_(sheet_('Visitas'), id) > 0) return { id: id, duplicado: true };
    insert_('Visitas', v);
  } finally { lock.releaseLock(); }

  audit_(actorO_(o), denegado ? 'acceso denegado' : 'crear', 'Visita', id, { nombre: (v.nombres + ' ' + v.apellidos).trim(), doc: v.numeroDocumento, oficina: v.oficina, manual: !!d.manual, offline: !!d.offline }, 'app');
  if (ng) alertaNoGrato_(c, v, ng, o);
  if (ofi && !denegado) notificar_(c, ofi, v, 'ingreso');
  return { id: v.id, hora: v.hora, estado: v.estado, nombres: v.nombres, apellidos: v.apellidos, tipoDocumento: v.tipoDocumento, numeroDocumento: v.numeroDocumento,
           noGrato: ng ? { motivo: ng.motivo, accion: ng.accion || 'DENEGAR' } : null };
}

function registrarSalida_(tok, id, ts) {
  const o = officer_(tok);
  const h = fmt_(when_(ts), 'HH:mm');
  update_('Visitas', id, { salida: h });
  audit_(actorO_(o), 'salida', 'Visita', id, h, 'app');
  const v = readAll_('Visitas').find(x => x.id === id);
  if (v) { const ofi = readAll_('Oficinas').find(f => f.nombre === v.oficina && f.edificioId === v.edificioId); if (ofi) notificar_(cfg_(), ofi, v, 'salida'); }
  return h;
}

function editarVisitaOficial_(tok, id, cambios) {
  const o = officer_(tok);
  if (!puede_(o, 'editar')) throw new Error('No tienes permiso para editar registros.');
  const v = readAll_('Visitas').find(x => x.id === id);
  if (v && v.edificioId !== o.edificioId) throw new Error('El registro es de otro edificio.');
  return editarVisita_(actorO_(o), id, cambios, 'app');
}

function eliminarVisitaOficial_(tok, id, razon) {
  const o = officer_(tok);
  if (!puede_(o, 'eliminar')) throw new Error('No tienes permiso para eliminar registros.');
  const v = readAll_('Visitas').find(x => x.id === id);
  if (v && v.edificioId !== o.edificioId) throw new Error('El registro es de otro edificio.');
  return eliminarVisita_(actorO_(o), id, razon, 'app');
}

function buscarVisitante_(tok, q) {
  const o = officer_(tok);
  q = String(q || '').toLowerCase().replace(/\s+/g, ' ').trim();
  const qNum = q.replace(/\s/g, ''), hoy = now_('yyyy-MM-dd');
  return readAll_('Visitas').filter(v => v.edificioId === o.edificioId && v.estado !== 'ELIMINADO').filter(v => {
    if (!q) return v.fecha === hoy;
    return (v.nombres + ' ' + v.apellidos).toLowerCase().indexOf(q) >= 0 ||
      (qNum && String(v.numeroDocumento).replace(/\s/g, '').indexOf(qNum) >= 0) ||
      String(v.oficina).toLowerCase().indexOf(q) >= 0;
  }).reverse().slice(0, 60);
}

function notificar_(c, ofi, v, tipo) {
  const n = notifCfg_(c);
  if (!n.activo || !ofi.email) return;
  if (tipo === 'ingreso' && (!n.ingreso || String(ofi.notificar).toUpperCase() === 'NO')) return;
  if (tipo === 'salida' && (!n.salida || !yes_(ofi.notificarSalida))) return;
  const quien = (v.nombres + ' ' + v.apellidos).trim() || 'Visitante (' + (v.numeroDocumento || 'sin nombre') + ')';
  const cc = n.copiaAdmin ? readAll_('Usuarios').filter(u => yes_(u.activo) && u.email && ROLES[u.rol] >= ROLES.Administrador).map(u => u.email).join(',') : '';
  try {
    mail_(ofi.email, (tipo === 'ingreso' ? 'Visita en recepción: ' : 'Salida de visita: ') + quien,
      tipo === 'ingreso'
        ? '<p><b>' + quien + '</b> ingresó a <b>' + v.edificio + '</b> con destino a <b>' + v.oficina + '</b> (' + v.nivel + ').</p><p>Hora: ' + v.hora + (v.motivo ? '<br>Motivo: ' + v.motivo : '') + '<br>Registró: ' + v.oficial + '</p>'
        : '<p><b>' + quien + '</b> salió de <b>' + v.edificio + '</b> a las ' + (v.salida || now_('HH:mm')) + '.</p>', cc);
  } catch (e) { console.warn('No se pudo notificar: ' + e); }
}

/* ============================ LECTURA DE DOCUMENTOS ============================ */

function extraer_(frente, reverso, c) {
  if (c.geminiKey) {
    try { const r = callGemini_(docParts_(frente, reverso), c); r.motorLectura = 'IA'; return r; }
    catch (e) { console.error('Gemini falló, uso OCR de Drive: ' + e); }
  }
  const d = extraerOCR_(frente, reverso); d.motorLectura = 'OCR'; return d;
}

const PROMPT_DOC =
  'Eres un lector de documentos de identidad (principalmente de Guatemala y Centroamérica). ' +
  'Recibes la foto del frente y, si existe, del reverso. Identifica el tipo de documento: ' +
  '"DPI", "Pasaporte", "Licencia de conducir", "Carné de residencia", "Cédula extranjera" u "Otro". ' +
  'Extrae los datos. En el DPI el número es el CUI de 13 dígitos (formato 0000 00000 0000). ' +
  'Si el reverso tiene zona MRZ úsala para confirmar nombres, fechas y sexo. ' +
  'Devuelve SOLO un JSON con estas claves (texto vacío si no aparece): ' +
  '{"tipoDocumento":"","numeroDocumento":"","nombres":"","apellidos":"","fechaNacimiento":"YYYY-MM-DD",' +
  '"sexo":"M|F","nacionalidad":"","vencimiento":"YYYY-MM-DD"}. Nombres y apellidos con mayúscula inicial. No inventes datos.';

function docParts_(frente, reverso) {
  const parts = [{ text: PROMPT_DOC }, { inline_data: { mime_type: 'image/jpeg', data: frente } }];
  if (reverso) parts.push({ inline_data: { mime_type: 'image/jpeg', data: reverso } });
  return parts;
}

function callGemini_(parts, c) {
  const pref = c.geminiModel ? [c.geminiModel] : [];
  const modelos = pref.concat(GEMINI_MODELOS.filter(m => pref.indexOf(m) < 0));
  let ultimo = '';
  for (const modelo of modelos) {
    const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + modelo + ':generateContent';
    const res = UrlFetchApp.fetch(url, {
      method: 'post', contentType: 'application/json', muteHttpExceptions: true, headers: { 'x-goog-api-key': c.geminiKey },
      payload: JSON.stringify({ contents: [{ role: 'user', parts: parts }], generationConfig: { temperature: 0, responseMimeType: 'application/json' } })
    });
    const code = res.getResponseCode();
    if (code === 404 || (code === 400 && /model/i.test(res.getContentText()))) { ultimo = modelo + ': no disponible'; continue; }   // modelo retirado: probar el siguiente
    if (code !== 200) throw new Error('Gemini ' + code + ': ' + res.getContentText().slice(0, 300));
    if (modelo !== c.geminiModel) { const cc = cfg_(); cc.geminiModel = modelo; saveCfg_(cc); }   // recordar el que funcionó
    const j = JSON.parse(res.getContentText());
    return JSON.parse(j.candidates[0].content.parts.map(p => p.text || '').join('').replace(/```json|```/g, '').trim());
  }
  throw new Error('Ningún modelo de Gemini disponible (' + ultimo + ')');
}

function extraerOCR_(frente, reverso) {
  let texto = ocr_(Utilities.newBlob(Utilities.base64Decode(frente), 'image/jpeg', 'f.jpg'));
  if (reverso) texto += '\n' + ocr_(Utilities.newBlob(Utilities.base64Decode(reverso), 'image/jpeg', 'r.jpg'));
  return parseTexto_(texto);
}

function ocr_(blob) {
  const f = Drive.Files.create({ name: 'ocr_tmp_' + uid_(), mimeType: 'application/vnd.google-apps.document' }, blob, { ocrLanguage: 'es' });
  try { return DocumentApp.openById(f.id).getBody().getText(); } finally { DriveApp.getFileById(f.id).setTrashed(true); }
}

function parseTexto_(t) {
  const up = String(t || '').toUpperCase();
  const d = { tipoDocumento: 'Otro', numeroDocumento: '', nombres: '', apellidos: '', fechaNacimiento: '', sexo: '', nacionalidad: '', vencimiento: '' };
  if (/PASAPORTE|PASSPORT|\nP<[A-Z]{3}/.test(up)) d.tipoDocumento = 'Pasaporte';
  else if (/LICENCIA|CONDUCIR|DRIVER/.test(up)) d.tipoDocumento = 'Licencia de conducir';
  else if (/DOCUMENTO PERSONAL|RENAP|\bCUI\b|IDGTM/.test(up)) { d.tipoDocumento = 'DPI'; d.nacionalidad = 'Guatemalteca'; }
  else if (/RESIDENCIA|RESIDENTE/.test(up)) d.tipoDocumento = 'Carné de residencia';
  const mrz = parseMRZ_(up);
  Object.keys(mrz).forEach(k => { if (mrz[k]) d[k] = mrz[k]; });
  if (d.tipoDocumento === 'DPI' || !d.numeroDocumento) {
    const m = up.replace(/[OQ](?=\d)/g, '0').match(/\b(\d{4})\s?(\d{5})\s?(\d{4})\b/);
    if (m) d.numeroDocumento = m[1] + ' ' + m[2] + ' ' + m[3];
  }
  if (!d.sexo) { if (/\bMASCULINO\b/.test(up)) d.sexo = 'M'; else if (/\bFEMENINO\b/.test(up)) d.sexo = 'F'; }
  return d;
}

function parseMRZ_(up) {
  const lines = up.split(/\n/).map(l => l.replace(/\s/g, '').replace(/«/g, '<')).filter(l => l.indexOf('<') >= 0 && l.length >= 25);
  const out = {}, yy = Number(now_('yy'));
  const date = (s, future) => { if (!/^\d{6}$/.test(s)) return ''; const y = Number(s.slice(0, 2)), full = future ? 2000 + y : (y > yy ? 1900 + y : 2000 + y); return full + '-' + s.slice(2, 4) + '-' + s.slice(4, 6); };
  const title = s => s.toLowerCase().replace(/\b\w/g, ch => ch.toUpperCase());
  lines.forEach(function (l) {
    let m;
    if (l.length >= 40 && (m = l.match(/^P[<A-Z]([A-Z]{3})([A-Z<]+)$/))) {
      const n = m[2].split('<<'); out.apellidos = title(n[0].replace(/</g, ' ').trim()); out.nombres = title((n[1] || '').replace(/</g, ' ').trim()); out.tipoDocumento = 'Pasaporte';
    } else if ((m = l.match(/^([A-Z0-9<]{9})\d([A-Z]{3})(\d{6})\d([MF<])(\d{6})/))) {
      out.numeroDocumento = m[1].replace(/</g, ''); out.nacionalidad = m[2]; out.fechaNacimiento = date(m[3]); out.sexo = m[4] === '<' ? '' : m[4]; out.vencimiento = date(m[5], true);
    } else if ((m = l.match(/^(\d{6})\d([MF<])(\d{6})\d([A-Z]{3})/))) {
      out.fechaNacimiento = date(m[1]); out.sexo = m[2] === '<' ? '' : m[2]; out.vencimiento = date(m[3], true); out.nacionalidad = m[4] === 'GTM' ? 'Guatemalteca' : m[4];
    } else if (/^[A-Z<]+<<[A-Z<]+$/.test(l) && !/^I[DO<]/.test(l)) {
      const n = l.split('<<'); out.apellidos = title(n[0].replace(/</g, ' ').trim()); out.nombres = title(n.slice(1).join(' ').replace(/</g, ' ').trim());
    }
  });
  return out;
}

/* ============================ HOJA DE CÁLCULO ============================ */

const _checked = {};
function sheet_(name) {
  const c = cfg_();
  if (!c.sheetId) throw new Error('La aplicación no está configurada.');
  const ss = SpreadsheetApp.openById(c.sheetId);
  let sh = ss.getSheetByName(name);
  if (!sh) {   // tablas nuevas de versiones posteriores
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, SCHEMA[name].length).setValues([SCHEMA[name]]).setFontWeight('bold').setBackground('#111111').setFontColor('#D6B764');
    sh.setFrozenRows(1);
  }
  if (!_checked[name]) { ensureColumns_(sh, name); _checked[name] = true; }
  return sh;
}

function ensureColumns_(sh, name) {
  const want = SCHEMA[name], have = sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0];
  if (have.length >= want.length && want.every((k, i) => have[i] === k)) return;
  if (want.slice(0, have.length).every((k, i) => have[i] === k) || have.join('') === '') {
    sh.getRange(1, 1, 1, want.length).setValues([want]).setFontWeight('bold').setBackground('#111111').setFontColor('#D6B764');
    if (name === 'Oficiales') {
      const last = sh.getLastRow(), col = want.indexOf('codigo') + 1;
      for (let r = 2; r <= last; r++) if (!sh.getRange(r, col).getValue()) sh.getRange(r, col).setValue(code_());
    }
  }
}

function readAll_(name) {
  const v = sheet_(name).getDataRange().getValues();
  const h = v.shift() || [];
  return v.filter(r => r[0] !== '' && r[0] !== null).map(function (r) {
    const o = {};
    h.forEach(function (k, i) {
      if (!k) return;
      let val = r[i];
      if (val instanceof Date) val = fmt_(val, k === 'hora' || k === 'salida' ? 'HH:mm' : (/fechaHora|creado|sincronizado|ultimoAcceso|Vence/.test(k) ? 'yyyy-MM-dd HH:mm:ss' : 'yyyy-MM-dd'));
      o[k] = val === null || val === undefined ? '' : (typeof val === 'number' ? val : String(val));
    });
    return o;
  });
}

function cell_(v) {
  if (v === undefined || v === null) return '';
  if (typeof v === 'string' && /^[\d\s+\-:\/.]+$/.test(v) && v.trim() !== '') return "'" + v;
  if (typeof v === 'string' && /^[=+\-@]/.test(v)) return "'" + v;   // evita fórmulas inyectadas desde los formularios
  return v;
}

function insert_(name, obj) { sheet_(name).appendRow(SCHEMA[name].map(k => cell_(obj[k]))); return obj; }

function rowOf_(sh, id) {
  const last = sh.getLastRow(); if (last < 2) return -1;
  const ids = sh.getRange(2, 1, last - 1, 1).getValues();
  for (let i = ids.length - 1; i >= 0; i--) if (String(ids[i][0]) === String(id)) return i + 2;
  return -1;
}

function update_(name, id, patch) {
  const lock = LockService.getScriptLock(); lock.waitLock(15000);
  try {
    const sh = sheet_(name), row = rowOf_(sh, id);
    if (row < 0) throw new Error('Registro no encontrado.');
    const h = SCHEMA[name], cur = sh.getRange(row, 1, 1, h.length).getValues()[0];
    h.forEach((k, i) => { if (patch[k] !== undefined && k !== 'id') cur[i] = cell_(patch[k]); });
    sh.getRange(row, 1, 1, h.length).setValues([cur]);
    return true;
  } finally { lock.releaseLock(); }
}

function upsert_(name, p, defaultsNew) {
  delete p.link;
  if (p.id) { update_(name, p.id, p); return Object.assign({}, p); }
  const obj = Object.assign({}, defaultsNew, p, { id: uid_() });
  insert_(name, obj);
  return obj;
}

function remove_(name, id) {
  const lock = LockService.getScriptLock(); lock.waitLock(15000);
  try { const sh = sheet_(name), row = rowOf_(sh, id); if (row > 0) sh.deleteRow(row); return true; } finally { lock.releaseLock(); }
}

function autorizar() {
  DriveApp.getRootFolder(); MailApp.getRemainingDailyQuota();
  DocumentApp.getActiveDocument; SpreadsheetApp.getActive; UrlFetchApp.getRequest('https://www.google.com');
  Logger.log('Permisos listos.');
}


/* ============================ INSTALACIÓN DESDE LA PLANTILLA ============================ */
// El cliente copia la plantilla (Hacer una copia), abre el menú BEX Visitas → Instalar y sigue el asistente.

function onOpen() {
  SpreadsheetApp.getUi().createMenu('BEX Visitas')
    .addItem('🚀 Instalar / abrir panel', 'abrirInstalador')
    .addToUi();
}

function abrirInstalador() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  PropertiesService.getScriptProperties().setProperty('CONTAINER_ID', ss.getId());
  const t = HtmlService.createTemplateFromFile('Instalador');
  SpreadsheetApp.getUi().showSidebar(t.evaluate().setTitle('BEX Visitas'));
}

/** Estado para el asistente lateral */
function estadoInstalacion() {
  const p = PropertiesService.getScriptProperties();
  const c = cfg_();
  return {
    email: Session.getEffectiveUser().getEmail(),
    deployUrl: p.getProperty('DEPLOY_URL') || '',
    configurado: !!c.sheetId,
    panel: c.sheetId ? panelUrl_() : ''
  };
}

/** Publica el proyecto como aplicación web (Apps Script API). Si la API está apagada, devuelve cómo activarla. */
function publicarApp() {
  const p = PropertiesService.getScriptProperties();
  const existing = p.getProperty('DEPLOY_ID');
  const id = ScriptApp.getScriptId();
  const base = 'https://script.googleapis.com/v1/projects/' + id;
  const h = { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() };
  const call = (method, path, body) => {
    const r = UrlFetchApp.fetch(base + path, { method: method, headers: h, contentType: 'application/json', muteHttpExceptions: true, payload: body ? JSON.stringify(body) : undefined });
    const j = JSON.parse(r.getContentText() || '{}');
    if (r.getResponseCode() >= 300) {
      const msg = (j.error && j.error.message) || r.getContentText();
      if (/has not been used|is disabled|User has not enabled/i.test(msg)) return { apiApagada: true };
      throw new Error(msg);
    }
    return j;
  };
  const ver = call('post', '/versions', { description: 'BEX Visitas ' + now_() });
  if (ver.apiApagada) return { apiApagada: true, link: 'https://script.google.com/home/usersettings' };
  const cfgDep = { deploymentConfig: { versionNumber: ver.versionNumber, manifestFileName: 'appsscript', description: 'BEX Visitas' } };
  const dep = existing ? call('put', '/deployments/' + existing, cfgDep) : call('post', '/deployments', cfgDep.deploymentConfig);
  if (dep.apiApagada) return { apiApagada: true, link: 'https://script.google.com/home/usersettings' };
  const depId = dep.deploymentId || existing;
  const ep = (dep.entryPoints || []).find(e => e.entryPointType === 'WEB_APP');
  const url = ep ? ep.webApp.url : 'https://script.google.com/macros/s/' + depId + '/exec';
  p.setProperty('DEPLOY_ID', depId); p.setProperty('DEPLOY_URL', url);
  return { url: url };
}

/** Si se publicó a mano: el cliente pega la URL /exec */
function guardarUrlManual(url) {
  url = String(url || '').trim();
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url)) throw new Error('Pega la URL que termina en /exec.');
  PropertiesService.getScriptProperties().setProperty('DEPLOY_URL', url);
  return { url: url };
}


/* ============================ MOTIVOS Y DIRECTORIO DE CÓDIGOS ============================ */

function motivos_(c) { return (c.motivos && c.motivos.length) ? c.motivos : MOTIVOS_DEFAULT; }

function dir_(body) {
  if (!DIRECTORIO_URL) return { ok: false };
  try {
    const r = UrlFetchApp.fetch(DIRECTORIO_URL, { method: 'post', contentType: 'text/plain', payload: JSON.stringify(body), muteHttpExceptions: true, followRedirects: true });
    return JSON.parse(r.getContentText());
  } catch (e) { console.warn('Directorio: ' + e); return { ok: false, error: String(e) }; }
}

/** Registra el código del oficial en el directorio; si otro cliente ya lo usa, genera uno nuevo */
function registrarCodigo_(o) {
  const api = apiUrl_();
  if (!o || !o.codigo || !api) return false;
  let codigo = o.codigo;
  for (let i = 0; i < 4; i++) {
    const r = dir_({ action: 'register', codigo: codigo, api: api });
    if (r.ok) {
      if (codigo !== o.codigo) update_('Oficiales', o.id, { codigo: codigo });
      const c = cfg_(); c.dir = c.dir || {}; c.dir[codigo] = api; saveCfg_(c);
      return true;
    }
    if (r.error !== 'OCUPADO') return false;
    codigo = code_();
  }
  return false;
}

function quitarCodigo_(codigo) {
  const api = apiUrl_(); if (!codigo || !api) return;
  dir_({ action: 'unregister', codigo: codigo, api: api });
  const c = cfg_(); if (c.dir) { delete c.dir[codigo]; saveCfg_(c); }
}

/** Registra los códigos que aún no estén en el directorio (oficiales creados antes de esta versión) */
function sincronizarDirectorio_() {
  const api = apiUrl_(); if (!api || !DIRECTORIO_URL) return;
  const c = cfg_(), dir = c.dir || {};
  readAll_('Oficiales').filter(o => yes_(o.activo) && o.codigo && dir[o.codigo] !== api).slice(0, 15).forEach(registrarCodigo_);
}
