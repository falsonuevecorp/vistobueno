/* VistoBueno · app (cliente, técnico y panel). Sin dependencias: rutas por #hash. */
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const srv = id => (SERVICIOS.find(s => s.id === id) || { nombre: id }).nombre;
const fecha = iso => iso ? new Date(iso).toLocaleString('es-VE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
const dinero = n => (n == null ? '' : (+n).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' $');
/* Seguridad: solo se muestran fotos de nuestra carpeta en Supabase (o vistas previas locales), nunca enlaces de afuera. */
const FOTOS_OK = /^https:\/\/iewmijudunqvettjjnfr\.supabase\.co\/storage\/v1\/object\/public\/fotos\/[\w\-\/]+\.jpg$/;
const safeUrl = u => (typeof u === 'string' && (FOTOS_OK.test(u) || /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(u))) ? u : '';
const fotos = (arr, cls = '') => (arr || []).length ? `<div class="fotos ${cls}">${arr.map(u => safeUrl(u) ? `<img src="${esc(safeUrl(u))}" alt="" loading="lazy">` : '').join('')}</div>` : '';
const estrellas = n => '★★★★★'.slice(0, Math.round(n)) + '☆☆☆☆☆'.slice(0, 5 - Math.round(n));

const telWa = t => { let d = String(t || '').replace(/\D/g, ''); if (d.startsWith('0')) d = '58' + d.slice(1); else if (d.length === 10 && d.startsWith('4')) d = '58' + d; return d; };
const waLink = (tel, msg) => { const n = telWa(tel); return n ? `https://wa.me/${n}?text=${encodeURIComponent(msg)}` : ''; };
const waBtn = (tel, msg, texto) => { const u = waLink(tel, msg); return u ? `<a class="btn sm wa" href="${esc(u)}" target="_blank" rel="noopener">${esc(texto)}</a>` : ''; };
const BASE = () => location.href.split('#')[0];

const CONTROLES = [['identidad', 'Identidad verificada'], ['telefono', 'Teléfono y RIF confirmados'], ['residencia', 'Residencia verificada'], ['referencias', 'Referencias llamadas'], ['entrevista', 'Entrevista y prueba de oficio'], ['antecedentes', 'Sin antecedentes penales']];
const insignias = c => { const ok = CONTROLES.filter(([k]) => c && c[k]); return ok.length ? `<ul class="insignias">${ok.map(([, l]) => `<li>${esc(l)}</li>`).join('')}</ul>` : ''; };

let store;
const ultimo = { get: () => { try { return localStorage.getItem('vb-ultimo'); } catch (e) { return null; } }, set: v => { try { localStorage.setItem('vb-ultimo', v); } catch (e) {} } };

async function iniciar() {
  const cfg = window.VB_CONFIG || {};
  if (cfg.supabaseUrl && cfg.supabaseKey && window.supabase) store = new SupabaseStore(cfg.supabaseUrl, cfg.supabaseKey);
  else store = new LocalStore();
  window.addEventListener('hashchange', render);
  render();
}

function aviso(msg, tipo = 'error') {
  const el = $('#aviso'); el.textContent = msg; el.className = 'aviso ' + tipo; el.hidden = false;
  clearTimeout(aviso.t); aviso.t = setTimeout(() => (el.hidden = true), 4500);
}
async function hacer(accion, args, ok) {
  try { const r = await store.vb(accion, args); if (ok) ok(r); return r; }
  catch (e) { aviso(e.message || 'Algo salió mal.'); return null; }
}
async function leerFotos(input) {
  const files = Array.from(input.files || []).slice(0, 4);
  const out = [];
  for (const f of files) { try { out.push(await store.subirFoto(f)); } catch (e) { aviso(e.message); } }
  return out;
}

function barraDemo() {
  if (store.modo !== 'demo') return '';
  const u = ultimo.get();
  return `<div class="demo">
    <b>Modo demo</b> · todo se guarda en este navegador ·
    <a href="#/">Inicio</a> · ${u ? `<a href="#/p/${esc(u)}">Mi pedido</a> · ` : ''}<a href="#/t/tecnico-demo">Vista técnico</a> · <a href="#/admin">Panel</a> ·
    <button type="button" id="reiniciar" class="link">Reiniciar</button>
  </div>`;
}
const cabecera = (extra = '') => `${barraDemo()}<header class="top"><a class="mark" href="#/"><i>✓✓</i>vistobueno</a>${extra}</header>`;

const invitacion = () => { try { return localStorage.getItem('vb-invita') || ''; } catch (e) { return ''; } };
const MUNICIPIOS = [['Libertador', 'Libertador (El Paraíso, Catia, La Candelaria, Montalbán…)'], ['Chacao', 'Chacao (Altamira, Los Palos Grandes, El Rosal…)'], ['Baruta', 'Baruta (Las Mercedes, Santa Fe, Prados del Este…)'], ['Sucre', 'Sucre (Petare, Los Dos Caminos, La Urbina…)'], ['El Hatillo', 'El Hatillo (La Lagunita, Alto Hatillo…)']];
function formEspera(tipo, ciudad = '') {
  return `<form class="form fesp" data-tipo="${tipo}" novalidate>
      <label>Tu nombre y apellido<input name="nombre" autocomplete="name" maxlength="80" placeholder="Ej. José Pérez"></label>
      ${ciudad ? `<input type="hidden" name="ciudad" value="${esc(ciudad)}">` : '<label>Tu ciudad<input name="ciudad" autocomplete="address-level2" maxlength="60" placeholder="Ej. Valencia"></label>'}
      <label>Tu correo<input name="correo" type="email" inputmode="email" autocomplete="email" maxlength="120" placeholder="tucorreo@gmail.com"></label>
      <label>Tu teléfono (WhatsApp)<input name="telefono" inputmode="tel" autocomplete="tel" maxlength="25" placeholder="0414 123 4567"></label>
      <button class="btn grande" type="submit">Anotarme en la lista</button>
    </form>`;
}
function enlazarEspera() {
  document.querySelectorAll('form.fesp').forEach(f => {
    f.onsubmit = async e => {
      e.preventDefault();
      const v = n => (f.elements[n].value || '').trim();
      const datos = { tipo: f.dataset.tipo, nombre: v('nombre'), ciudad: v('ciudad'), correo: v('correo'), telefono: v('telefono') };
      if (!datos.nombre.includes(' ')) return aviso('Escribe tu nombre y apellido.');
      if (datos.ciudad.length < 3) return aviso('Escribe tu ciudad.');
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(datos.correo)) return aviso('Escribe un correo válido.');
      if (datos.telefono.replace(/\D/g, '').length < 10) return aviso('Escribe tu teléfono completo, por ejemplo 0414 123 4567.');
      const b = f.querySelector('button'); b.disabled = true; b.textContent = 'Anotando…';
      const r = await hacer('lista_espera', datos);
      if (!r) { b.disabled = false; b.textContent = 'Anotarme en la lista'; return; }
      const cliente = datos.tipo === 'cliente';
      f.outerHTML = `<div class="bienvenida"><span class="ok-grande">✓</span><h2>¡Listo, ya estás en la lista!</h2>
        <p class="muted">${cliente ? 'Apenas tengamos un cupo para ti te escribimos a tu correo y a tu WhatsApp.' : 'Cuando abramos las postulaciones te escribimos a tu correo y a tu WhatsApp.'} No tienes que hacer nada más.</p>
        <a class="btn" href="../">Volver al inicio</a></div>`;
    };
  });
}
function vistaListaEspera() {
  return cabecera() + `<main class="wrap narrow">
    <h2>Pronto abrimos la entrada para profesionales</h2>
    <p class="muted">Ahora mismo VistoBueno solo está recibiendo clientes. Déjanos tus datos y te escribimos apenas abramos las postulaciones, para que seas de los primeros en recibir trabajos.</p>
    ${formEspera('profesional')}
    <p class="muted" style="margin-top:18px">¿Necesitas un arreglo en tu casa? <a href="#/pedir">Pide uno aquí</a>.</p>
  </main>`;
}
function enlazarListaEspera() { enlazarEspera(); }
function vistaCupoLleno() {
  return cabecera() + `<main class="wrap narrow">
    <span class="pill-ok">Prueba de lanzamiento en Caracas</span>
    <h2>Se llenaron los 25 cupos de esta prueba</h2>
    <p class="muted">Estamos empezando con pocos clientes para atender a cada uno como se merece. Déjanos tus datos y te escribimos apenas se abra un cupo para ti.</p>
    ${formEspera('cliente', 'Caracas')}
  </main>`;
}

async function render() {
  const [, ruta, param] = (location.hash || '#/').split('/');
  const app = $('#app');
  window.scrollTo(0, 0);
  try {
    /* v9: postulaciones de profesionales cerradas; solo entra quien trae su enlace de invitación (#/registro/<código>) */
    if (ruta === 'registro' && param && /^[A-Za-z0-9]{6,40}$/.test(param)) { try { localStorage.setItem('vb-invita', param); } catch (e) {} }
    if (ruta === 'registro' && !invitacion()) { app.innerHTML = vistaListaEspera(); enlazarListaEspera(); return; }
    /* v6: pedir, registrarse como técnico, ver un pedido o ver trabajos exige cuenta (correo con código + Face ID o huella) */
    if (['pedir', 'registro', 'p', 't', 'mis'].includes(ruta)) {
      const c = await store.cuenta();
      if (!c) { app.innerHTML = await vistaEntrar(ruta); enlazarEntrar(); return; }
      CUENTA = c;
      if (!c.nombre) { app.innerHTML = vistaBienvenida(ruta); enlazarBienvenida(); return; }
      if (!c.llave && !llaveOmitida() && await store.soporteLlave()) { app.innerHTML = vistaLlave(); enlazarLlave(); return; }
    }
    if (ruta === 'pedir') {
      let cupo = null; try { cupo = await store.vb('cupo_clientes', {}); } catch (e) {}
      app.innerHTML = cupo && !cupo.dentro && cupo.quedan <= 0 ? vistaCupoLleno() : vistaPedir(cupo);
    }
    else if (ruta === 'mis') app.innerHTML = await vistaMis();
    else if (ruta === 'registro') app.innerHTML = vistaRegistro();
    else if (ruta === 'condiciones-tecnicos') app.innerHTML = vistaCondicionesTecnicos();
    else if (ruta === 'ref' && param) app.innerHTML = await vistaReferencia(param);
    else if (ruta === 'condiciones') app.innerHTML = vistaCondiciones();
    else if (ruta === 'p' && param) app.innerHTML = await vistaPedido(param);
    else if (ruta === 't' && param) app.innerHTML = await vistaTecnico(param);
    else if (ruta === 'perfil' && param) app.innerHTML = await vistaPerfil(param);
    else if (ruta === 'admin') app.innerHTML = await vistaAdmin();
    else app.innerHTML = vistaInicio();
  } catch (e) {
    app.innerHTML = cabecera() + `<main class="wrap"><div class="card"><h2>No pudimos abrir esto</h2><p class="muted">${esc(e.message)}</p><a class="btn" href="#/">Ir al inicio</a></div></main>`;
  }
  const r = $('#reiniciar'); if (r) r.onclick = () => { store.reiniciar(); try { localStorage.removeItem('vb-ultimo'); } catch (e) {} location.hash = '#/'; render(); };
  enlazar(ruta, param);
}

/* ---------------- Cuenta: entrar con código al correo y Face ID o huella ---------------- */
const nombreLlave = () => /iPhone|iPad/.test(navigator.userAgent) ? 'Face ID' : /Android/.test(navigator.userAgent) ? 'tu huella' : 'Face ID o huella';
const llaveOmitida = () => { try { return Date.now() - (+localStorage.getItem('vb-llave-no') || 0) < 7 * 864e5; } catch (e) { return false; } };
const ENTRAR = { email: '', paso: 'correo' };
const TEXTOS_ENTRAR = {
  pedir: ['Antes de pedir, entra con tu correo', 'Así solo tú ves tu pedido y tu pago queda a tu nombre.'],
  registro: ['Crea tu cuenta de técnico', 'Así solo tú ves tus trabajos y tus cobros.'],
  p: ['Entra para ver tu pedido', 'Usa el mismo correo con el que pediste.'],
  t: ['Entra para ver tus trabajos', 'Usa el mismo correo con el que te registraste.'],
  mis: ['Entra a tu cuenta', 'Tus pedidos y tus trabajos en un solo lugar.']
};
async function vistaEntrar(ruta) {
  const [titulo, sub] = TEXTOS_ENTRAR[ruta] || TEXTOS_ENTRAR.mis;
  const llave = await store.soporteLlave();
  const cuerpo = ENTRAR.paso === 'codigo'
    ? `<form id="fcod" class="form"><p>Te mandamos un código a <b>${esc(ENTRAR.email)}</b>. Si no lo ves, revisa la carpeta de spam.</p>
        <label>Código del correo<input id="ecod" inputmode="numeric" autocomplete="one-time-code" maxlength="8" required></label>
        <button class="btn big" type="submit">Entrar</button>
        <p class="fine"><button type="button" class="link" id="eotro">Usar otro correo</button> · <button type="button" class="link" id="ereenv">Mandar otro código</button></p></form>`
    : `${llave ? `<button type="button" class="btn big ghost" id="ellave">Entrar con ${esc(nombreLlave())}</button><p class="fine" style="text-align:center">¿Primera vez? Entra con tu correo:</p>` : ''}
       <form id="fcorreo" class="form"><label>Tu correo<input id="ecorreo" type="email" autocomplete="email webauthn" required value="${esc(ENTRAR.email)}" placeholder="tucorreo@gmail.com"></label>
       <button class="btn big" type="submit">Mandarme el código</button>
       <p class="fine">Sin claves que recordar: te llega un código de un solo uso.</p></form>`;
  return cabecera() + `<main class="wrap narrow"><h2>${esc(titulo)}</h2><p class="muted">${esc(sub)}</p>${cuerpo}</main>`;
}
function enlazarEntrar() {
  const fc = $('#fcorreo');
  if (fc) fc.onsubmit = async e => { e.preventDefault(); const b = fc.querySelector('button'); b.disabled = true; try { ENTRAR.email = await store.mandarCodigo($('#ecorreo').value); ENTRAR.paso = 'codigo'; render(); } catch (er) { aviso(er.message); b.disabled = false; } };
  const fk = $('#fcod');
  if (fk) { setTimeout(() => $('#ecod') && $('#ecod').focus(), 50); fk.onsubmit = async e => { e.preventDefault(); const b = fk.querySelector('button'); b.disabled = true; try { await store.verificarCodigo(ENTRAR.email, $('#ecod').value); ENTRAR.paso = 'correo'; render(); } catch (er) { aviso(er.message); b.disabled = false; } }; }
  const ot = $('#eotro'); if (ot) ot.onclick = () => { ENTRAR.paso = 'correo'; render(); };
  const re = $('#ereenv'); if (re) re.onclick = async () => { try { await store.mandarCodigo(ENTRAR.email); aviso('Te mandamos otro código ✓', 'ok'); } catch (er) { aviso(er.message); } };
  const ll = $('#ellave'); if (ll) ll.onclick = async () => { ll.disabled = true; try { await store.entrarConLlave(); render(); } catch (er) { aviso(er.message); ll.disabled = false; } };
}
function vistaLlave() {
  const n = nombreLlave();
  return cabecera() + `<main class="wrap narrow"><div class="card destacado">
    <h2>Protege tu cuenta con ${esc(n)}</h2>
    <p class="muted">La próxima vez entras con ${esc(n)}, sin esperar códigos. Y nadie más puede entrar a tu cuenta, aunque sepa tu correo.</p>
    <button type="button" class="btn big" id="lact">Activar ${esc(n)}</button>
    <p class="fine" style="text-align:center"><button type="button" class="link" id="lno">Ahora no</button></p></div></main>`;
}
function enlazarLlave() {
  $('#lact').onclick = async e => { e.target.disabled = true; try { await store.activarLlave(); aviso('Listo: ya entras con ' + nombreLlave() + ' ✓', 'ok'); render(); } catch (er) { aviso(er.message); e.target.disabled = false; } };
  $('#lno').onclick = () => { try { localStorage.setItem('vb-llave-no', String(Date.now())); } catch (er) {} render(); };
}
/* ---------------- Bienvenida: nombre y para qué viene (05/12/2026) ---------------- */
let CUENTA = null;
const primerNombre = () => (CUENTA && CUENTA.nombre ? CUENTA.nombre.split(' ')[0] : '');
function vistaBienvenida(ruta) {
  const pre = ['registro', 't'].includes(ruta) ? 'pro' : ['pedir', 'p'].includes(ruta) ? 'cliente' : '';
  return cabecera() + `<main class="wrap narrow"><div class="bienvenida"><span class="ok-grande">✓</span>
    <h2>¡Listo, ya tienes tu cuenta!</h2><p class="muted">Dos preguntas y te llevamos a lo tuyo.</p></div>
    <form id="fbien" class="form">
      <label>¿Cómo te llamas?<input id="bnom" autocomplete="given-name" maxlength="40" placeholder="Tu nombre" required></label>
      <p class="lbl">¿Qué vienes a hacer?</p>
      <div class="opciones">
        <label class="opcion"><input type="radio" name="rol" value="cliente" ${pre === 'cliente' ? 'checked' : ''}><span><b>🏠 Arreglar algo en mi casa</b><small>Recibes propuestas de profesionales verificados y tu dinero queda apartado hasta que ves el trabajo listo.</small></span></label>
        <label class="opcion"><input type="radio" name="rol" value="pro" ${pre === 'pro' ? 'checked' : ''}><span><b>🧰 Conseguir trabajos</b><small>Soy profesional: el cliente paga antes de que yo salga de mi casa y cobro cuando termino.</small></span></label>
      </div>
      <button class="btn big" type="submit">Seguir</button></form></main>`;
}
function enlazarBienvenida() {
  setTimeout(() => $('#bnom') && $('#bnom').focus(), 50);
  $('#fbien').onsubmit = async e => {
    e.preventDefault();
    const r = $('#fbien input[name=rol]:checked'); if (!r) return aviso('Toca lo que vienes a hacer.');
    const b = e.target.querySelector('button[type=submit]'); b.disabled = true;
    try { await store.perfil({ nombre: $('#bnom').value, rol: r.value }); render(); } catch (er) { aviso(er.message); b.disabled = false; }
  };
}

/* ---------------- Mi cuenta: tablero de cliente y de profesional ---------------- */
const DINERO_APARTADO = ['apartado', 'en_trabajo', 'terminado', 'reclamo'];
const CERRADOS = ['finalizado', 'pagado', 'cancelado', 'devuelto'];
const totalP = p => (+p.precio || 0) + (+p.materiales || 0) + (+p.extra_monto || 0);
const extraAbierto = p => !!(p.extra && ['pendiente', 'pago_reportado'].includes(p.extra.estado));
/* v14: trabajo extra visto por el cliente. El precio nunca sube sin su visto bueno. */
/* v16: pago en línea con Pagolink (Pago Móvil, C2P o débito). Se enciende cuando las llaves están puestas en Supabase. */
const PAGO_EN_LINEA = false;
const botonPagar = (tipo, monto) => PAGO_EN_LINEA ? `<button class="btn big" data-pl="${tipo}">Pagar ${dinero(monto)} ahora</button><p class="fine">Con Pago Móvil, C2P o débito inmediato, en bolívares a la tasa del BCV. Queda apartado al instante.</p>` : '';
const manualPagar = (html) => PAGO_EN_LINEA ? `<details class="reclamo"><summary>¿Ya pagaste por Pago Móvil por tu cuenta?</summary>${html}</details>` : html;
function tarjetaExtra(p) {
  const x = p.extra;
  if (!x || !['apartado', 'en_trabajo'].includes(p.estado)) return '';
  if (x.estado === 'pendiente') return `<div class="card destacado"><h3>El técnico encontró algo más</h3>
      <p class="nota">“${esc(x.motivo)}”</p>${fotos(x.fotos)}
      <dl class="dl"><dt>Trabajo extra</dt><dd>${dinero(x.monto)}</dd><dt>Ya apartado</dt><dd>${dinero(totalP(p))}</dd><dt>Nuevo total</dt><dd><b>${dinero(totalP(p) + (+x.monto))}</b></dd></dl>
      ${PAGO_EN_LINEA ? `<p>Si estás de acuerdo, paga solo la diferencia. Queda apartada igual que lo demás.</p>${botonPagar('extra', x.monto)}` : ''}
      ${manualPagar(`<p>Si estás de acuerdo, paga solo la diferencia, <b>${dinero(x.monto)}</b>, por Pago Móvil (te mandamos los datos por WhatsApp) y escribe aquí la referencia. Queda apartada igual que lo demás.</p>
      <form id="fextra" class="form row" data-monto="${esc(x.monto)}"><input id="xref" required placeholder="Referencia del Pago Móvil" inputmode="numeric"><button class="btn" type="submit">Acepto y ya pagué</button></form>`)}
      <button class="btn ghost" data-a="cliente_extra_rechaza">No, solo lo acordado</button>
      <p class="fine">Si dices que no, el técnico hace lo acordado al precio acordado. El precio nunca sube sin tu visto bueno.</p></div>`;
  if (x.estado === 'pago_reportado') return `<div class="card"><h3>Confirmando el pago del trabajo extra</h3><p class="muted">Referencia ${esc(x.ref || '')}. En cuanto lo veamos, queda apartado y el técnico sigue con el trabajo.</p></div>`;
  return '';
}
const suma = (arr, f) => arr.reduce((s, x) => s + f(x), 0);
const tile = (valor, titulo, sub = '') => `<div class="tile"><b>${valor}</b><span>${esc(titulo)}</span>${sub ? `<small>${esc(sub)}</small>` : ''}</div>`;
const claseEstado = e => ['finalizado', 'pagado'].includes(e) ? 'ok' : ['propuesta', 'aceptado', 'terminado'].includes(e) ? 'accion' : ['cancelado', 'devuelto'].includes(e) ? 'apagado' : '';
const filaPedido = p => `<a class="fila" href="#/p/${esc(p.token)}"><span><b>${esc(srv(p.servicio))}</b><small>${fecha(p.creado)}${p.tecnico ? ' · ' + esc(p.tecnico) : ''}</small></span><em class="chip ${claseEstado(p.estado)}">${esc(ESTADOS[p.estado] || p.estado)}</em></a>`;
const proximo = (href, titulo, texto, boton) => `<a class="card destacado siguiente" href="${esc(href)}"><p class="eyebrow">Lo próximo</p><h3>${esc(titulo)}</h3><p class="muted">${esc(texto)}</p><span class="btn">${esc(boton)} →</span></a>`;


/* ---------------- Panel del cliente (diseño v2) ---------------- */
const IC = {
  chat: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4h0A1.5 1.5 0 0 1 4 14.5v-9z"/><path d="M8.5 8.5h7M8.5 11.5h4.5"/>',
  enviar: '<path d="M4 12 20 4l-5 16-3.5-6.5L4 12z"/>',
  cerrar: '<path d="M6 6l12 12M18 6 6 18"/>',
  electricidad: '<path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12L13 2z"/>',
  tomacorrientes: '<path d="M8 3v5M16 3v5M5.5 8h13v3.5a6.5 6.5 0 0 1-13 0V8zM12 18v3.5"/>',
  lavadoras: '<rect x="4" y="2.5" width="16" height="19" rx="3"/><circle cx="12" cy="13.5" r="4.2"/><path d="M7.5 6h.01M10.5 6h.01"/>',
  aires: '<path d="M12 2.5v19M4 7.2l16 9.6M4 16.8l16-9.6M9.5 4l2.5 2.5L14.5 4M9.5 20l2.5-2.5 2.5 2.5"/>',
  plomeria: '<path d="M12 3s6.2 6.6 6.2 11.2a6.2 6.2 0 0 1-12.4 0C5.8 9.6 12 3 12 3z"/><path d="M9.5 14.5a2.5 2.5 0 0 0 2.5 2.5"/>',
  limpieza: '<path d="M12 3l1.6 4.2L18 9l-4.4 1.8L12 15l-1.6-4.2L6 9l4.4-1.8L12 3zM18.5 14l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8.8-2zM5.5 15l.6 1.5 1.5.6-1.5.6-.6 1.5-.6-1.5L3.4 17l1.5-.6.6-1.5z"/>',
  mecanica: '<path d="M14.7 6.3a4 4 0 0 0-5.2 5.2L3.5 17.5a1.8 1.8 0 0 0 2.5 2.5l6-6a4 4 0 0 0 5.2-5.2l-2.4 2.4-2.3-.5-.5-2.3 2.7-2.1z"/>',
  ninera: '<circle cx="12" cy="7.5" r="3.5"/><path d="M5.5 21v-1.5A6.5 6.5 0 0 1 12 13a6.5 6.5 0 0 1 6.5 6.5V21"/><path d="M10.5 7.5h.01M13.5 7.5h.01"/>',
  cuidadora: '<path d="M12 20.5s-7.5-4.6-7.5-10.1A4.2 4.2 0 0 1 12 8a4.2 4.2 0 0 1 7.5 2.4c0 5.5-7.5 10.1-7.5 10.1z"/><path d="M9 12.5h6M12 9.8v5.4"/>',
  pintura: '<rect x="3.5" y="3.5" width="13" height="5.5" rx="1.5"/><path d="M16.5 6.2h3v5.3H11v3.2"/><rect x="9.6" y="14.7" width="2.8" height="6.8" rx="1"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8.5 10.5V7.8a3.5 3.5 0 0 1 7 0v2.7"/>',
  escudo: '<path d="M12 3 4.8 6v5.6c0 4.5 3 8 7.2 9.4 4.2-1.4 7.2-4.9 7.2-9.4V6L12 3z"/><path d="m8.8 12 2.3 2.3 4.2-4.6"/>',
  vuelve: '<path d="M20 11a8 8 0 0 0-14.3-4.9L4 8M4 3.5V8h4.5M4 13a8 8 0 0 0 14.3 4.9L20 16M20 20.5V16h-4.5"/>',
  casa: '<path d="M3.5 11 12 4l8.5 7"/><path d="M6 9.5V20h12V9.5"/>',
  mas: '<path d="M12 5v14M5 12h14"/>',
  yo: '<circle cx="12" cy="8.5" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>',
  flecha: '<path d="m9 5.5 6.5 6.5L9 18.5"/>',
  atras: '<path d="M15 5.5 8.5 12l6.5 6.5"/>',
  puerta: '<rect x="5.5" y="3" width="13" height="18" rx="1.5"/><path d="M15 12h.01"/>'
};
const ico = (k, c = '') => `<svg class="ico ${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[k] || IC.casa}</svg>`;
const CUIDADO = ['ninera', 'cuidadora'];
const NOMBRE_CORTO = { tomacorrientes: 'Tomacorrientes', aires: 'Aire acondicionado', limpieza: 'Limpieza', mecanica: 'Mecánica', cuidadora: 'Adultos mayores' };
const PASO_DE = { pedido: 0, propuesta: 1, aceptado: 2, pago_reportado: 2, apartado: 3, en_trabajo: 3, terminado: 4, reclamo: 4, finalizado: 5, pagado: 5 };
const PASOS_NOMBRE = ['Pedido enviado', 'Propuesta recibida', 'Visto bueno para empezar', 'Pago apartado', 'Trabajo terminado', 'Visto bueno final'];
const hace = iso => { if (!iso) return ''; const m = Math.max(0, (Date.now() - new Date(iso)) / 6e4); return m < 1 ? 'ahora' : m < 60 ? `hace ${Math.round(m)} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : m < 2880 ? 'ayer' : `hace ${Math.round(m / 1440)} días`; };
const segs = estado => { const i = PASO_DE[estado]; if (i == null) return ''; return `<div class="cx-segs" role="img" aria-label="Paso ${i + 1} de 6">${PASOS_NOMBRE.map((_, k) => `<i class="${k < i || (k === i && i === 5) ? 'ok' : k === i ? 'ya' : ''}"></i>`).join('')}</div>`; };
const iniciales = n => esc((n || '').split(' ').filter(Boolean).map(x => x[0]).join('').slice(0, 2).toUpperCase());
const cxServicios = () => `<div class="cx-serv">${SERVICIOS.map(x => `<a href="#/pedir/${x.id}"><span>${ico(x.id)}</span><b>${esc(NOMBRE_CORTO[x.id] || x.nombre)}</b></a>`).join('')}</div>`;
const cxProteccion = () => `<div class="cx-prot">
  <div>${ico('lock')}<b>Tu pago queda apartado</b><small>No le llega al profesional hasta que tú das el visto bueno.</small></div>
  <div>${ico('escudo')}<b>Profesionales revisados</b><small>Cédula, dirección, antecedentes penales y referencias.</small></div>
  <div>${ico('vuelve')}<b>Si queda mal, vuelve</b><small>Lo arregla sin cobrarte más, o te devolvemos tu dinero.</small></div></div>`;
const cxNav = activo => `<nav class="cx-nav" aria-label="Menú">
  <a href="#/mis" class="${activo === 'mis' ? 'on' : ''}">${ico('casa')}<span>Inicio</span></a>
  <a href="#/pedir" class="cx-nav-pedir">${ico('mas')}<span>Pedir</span></a>
  <button type="button" data-chat>${ico('chat')}<span>Ayuda</span></button>
  <a href="#/mis" data-ir="cx-cuenta" class="${activo === 'cuenta' ? 'on' : ''}">${ico('yo')}<span>Mi cuenta</span></a></nav>`;

/* Asistente con IA: solo para personas con cuenta (el panel ya exige entrar). La conversación vive en esta pestaña. */
const CHAT_KEY = 'vb-chat';
const chatLeer = () => { try { return JSON.parse(sessionStorage.getItem(CHAT_KEY)) || []; } catch (e) { return []; } };
const chatGuardar = m => { try { sessionStorage.setItem(CHAT_KEY, JSON.stringify(m.slice(-30))); } catch (e) {} };
const chatTexto = t => esc(t).replace(/soporte@tuvistobueno\.com/g, '<a href="mailto:soporte@tuvistobueno.com">soporte@tuvistobueno.com</a>').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>');
const CHAT_SUGERENCIAS = ['¿Cómo va mi pedido?', '¿Cuándo se le paga al profesional?', '¿Y si el trabajo queda mal?', '¿Cómo pago?'];
function abrirChat() {
  let caja = document.getElementById('cxchat');
  if (!caja) {
    caja = document.createElement('div');
    caja.id = 'cxchat';
    caja.innerHTML = `<div class="cxc-fondo" data-cerrar></div>
      <section class="cxc" role="dialog" aria-modal="true" aria-label="Asistente de VistoBueno">
        <header class="cxc-top"><span class="cxc-av">${ico('chat')}</span><div><b>Asistente VistoBueno</b><small>Te responde al momento, con los datos de tus pedidos</small></div><button type="button" class="cxc-x" data-cerrar aria-label="Cerrar">${ico('cerrar')}</button></header>
        <div class="cxc-msgs" id="cxc-msgs" aria-live="polite"></div>
        <div class="cxc-sug" id="cxc-sug"></div>
        <form class="cxc-form" id="cxc-form"><input id="cxc-in" maxlength="800" autocomplete="off" placeholder="Escribe tu pregunta…" aria-label="Tu pregunta"><button type="submit" aria-label="Enviar">${ico('enviar')}</button></form>
      </section>`;
    document.body.appendChild(caja);
    caja.querySelectorAll('[data-cerrar]').forEach(b => b.onclick = cerrarChat);
    caja.addEventListener('keydown', e => { if (e.key === 'Escape') cerrarChat(); });
    $('#cxc-form').onsubmit = e => { e.preventDefault(); chatEnviar($('#cxc-in').value); };
  }
  chatPintar();
  caja.classList.add('on');
  document.documentElement.classList.add('cxc-abierto');
  setTimeout(() => { const i = $('#cxc-in'); if (i && matchMedia('(min-width:720px)').matches) i.focus(); }, 250);
}
function cerrarChat() { const c = document.getElementById('cxchat'); if (c) c.classList.remove('on'); document.documentElement.classList.remove('cxc-abierto'); }
function chatPintar(pensando) {
  const m = chatLeer(), box = $('#cxc-msgs'); if (!box) return;
  const hola = `Hola${primerNombre() ? ', ' + esc(primerNombre()) : ''}. Soy el asistente de VistoBueno: pregúntame por tus pedidos, pagos, la garantía o cómo funciona.`;
  box.innerHTML = `<p class="cxc-b ia">${hola}</p>` + m.map(x => `<p class="cxc-b ${x.rol === 'cliente' ? 'yo' : 'ia'}">${chatTexto(x.texto)}</p>`).join('') + (pensando ? '<p class="cxc-b ia cxc-pens"><i></i><i></i><i></i></p>' : '');
  $('#cxc-sug').innerHTML = m.length ? '' : CHAT_SUGERENCIAS.map(t => `<button type="button">${esc(t)}</button>`).join('');
  $('#cxc-sug').querySelectorAll('button').forEach(b => b.onclick = () => chatEnviar(b.textContent));
  box.scrollTop = box.scrollHeight;
}
let chatOcupado = false;
async function chatEnviar(texto) {
  texto = String(texto || '').trim().slice(0, 800);
  if (!texto || chatOcupado) return;
  chatOcupado = true;
  const m = chatLeer(); m.push({ rol: 'cliente', texto }); chatGuardar(m);
  $('#cxc-in').value = ''; chatPintar(true);
  let r;
  try { r = await store.asistente(m.slice(-12)); } catch (e) { r = e.message || 'No pude responder ahora. Escríbenos a soporte@tuvistobueno.com.'; }
  m.push({ rol: 'asistente', texto: r }); chatGuardar(m);
  chatOcupado = false; chatPintar();
}
const cxFila = p => {
  const tot = totalP(p);
  return `<a class="cx-ped" href="#/p/${esc(p.token)}">
    <span class="cx-ped-ic">${ico(p.servicio)}</span>
    <span class="cx-ped-txt"><b>${esc(NOMBRE_CORTO[p.servicio] || srv(p.servicio))}</b><small>${p.tecnico ? esc(p.tecnico) + ' · ' : ''}${hace(p.creado)}</small><em class="chip ${claseEstado(p.estado)}">${esc(ESTADOS[p.estado] || p.estado)}</em>${CERRADOS.includes(p.estado) ? '' : segs(p.estado)}</span>
    <span class="cx-ped-der">${tot ? `<b>${dinero(tot)}</b>` : ''}${ico('flecha', 'cx-chev')}</span></a>`;
};

function siguienteCliente(ps) {
  const px = ps.find(x => x.extra && x.extra.estado === 'pendiente' && ['apartado', 'en_trabajo'].includes(x.estado));
  const p = px || ['terminado', 'propuesta', 'aceptado', 'apartado', 'en_trabajo', 'reclamo', 'pago_reportado', 'pedido'].map(e => ps.find(x => x.estado === e)).find(Boolean);
  if (!p) return '';
  const quien = p.tecnico || 'el profesional';
  const T = {
    terminado: ['Tu arreglo está listo', `Mira las fotos del trabajo terminado y da tu visto bueno: recién ahí le pagamos a ${quien}.`, 'Ver fotos y dar mi visto bueno'],
    propuesta: ['Tienes una propuesta', `${p.tecnico || 'Un profesional verificado'} te mandó su precio y su día para ${srv(p.servicio).toLowerCase()}.`, 'Ver la propuesta'],
    aceptado: ['Falta apartar tu pago', `Paga ${dinero(totalP(p))} por Pago Móvil: el dinero queda guardado y sigue siendo tuyo hasta tu visto bueno.`, 'Ver cómo pagar'],
    apartado: ['Ya tienes día y hora', `${quien[0].toUpperCase() + quien.slice(1)} va ${p.dia ? 'el ' + p.dia : 'el día acordado'}. Tu dinero sigue apartado hasta que veas el trabajo listo.`, 'Ver mi código de puerta'],
    en_trabajo: ['Están trabajando en tu casa', 'Cuando termine verás las fotos de antes y de después.', 'Ver las fotos'],
    reclamo: ['Tu reclamo está abierto', 'Tu dinero sigue quieto hasta que el trabajo quede bien.', 'Ver mi reclamo'],
    pago_reportado: ['Estamos confirmando tu pago', 'En cuanto lo veamos queda apartado y el profesional te escribe por WhatsApp.', 'Ver mi pedido'],
    pedido: ['Buscando a tu profesional', 'Un profesional verificado de tu zona te manda su precio y su día. Te avisamos por WhatsApp.', 'Ver mi pedido']
  }[p.estado];
  const [titulo, texto, boton] = px ? ['Te piden un trabajo extra', `${quien[0].toUpperCase() + quien.slice(1)} encontró algo más: mira qué es y cuánto cuesta. Sin tu visto bueno, el precio no sube.`, 'Ver y responder'] : T;
  const i = PASO_DE[p.estado] || 0;
  return `<a class="cx-prox" href="#/p/${esc(p.token)}">
    <div class="cx-prox-top"><span class="cx-vivo">Lo próximo</span><small>Paso ${i + 1} de 6</small></div>
    <h3>${esc(titulo)}</h3><p>${esc(texto)}</p>${segs(p.estado)}
    <div class="cx-prox-pie">${p.tecnico ? `<span class="cx-av">${iniciales(p.tecnico)}</span><span class="cx-prox-quien"><b>${esc(p.tecnico)}</b><small>${esc(NOMBRE_CORTO[p.servicio] || srv(p.servicio))}</small></span>` : `<span class="cx-ped-ic sm">${ico(p.servicio)}</span><span class="cx-prox-quien"><b>${esc(NOMBRE_CORTO[p.servicio] || srv(p.servicio))}</b><small>${hace(p.creado)}</small></span>`}<span class="cx-btn">${esc(boton)} ${ico('flecha')}</span></div></a>`;
}
function panelCliente(ps) {
  if (!ps.length) return `<div class="cx-hero">
      <span class="cx-pill">${ico('lock')} Prueba de lanzamiento en Caracas</span>
      <h3>¿Qué se dañó en tu casa?</h3>
      <p>Mandas una foto, un profesional revisado te dice su precio y tu dinero queda guardado con nosotros hasta que veas el trabajo listo.</p>
      <a class="cx-cta" href="#/pedir">${ico('mas')} Pedir mi primer arreglo</a></div>
    <h3 class="cx-sec">¿Qué necesitas?</h3>${cxServicios()}
    <h3 class="cx-sec">Así te cuidamos</h3>${cxProteccion()}`;
  const apartado = suma(ps.filter(p => DINERO_APARTADO.includes(p.estado)), totalP);
  const enCurso = ps.filter(p => !CERRADOS.includes(p.estado)), listos = ps.filter(p => ['finalizado', 'pagado'].includes(p.estado));
  const orden = ps.slice().sort((a, b) => (CERRADOS.includes(a.estado) - CERRADOS.includes(b.estado)) || (new Date(b.creado) - new Date(a.creado)));
  return `<div class="cx-hero">
      <div class="cx-hero-top"><span class="cx-pill">${ico('lock')} Tu dinero protegido</span></div>
      <div class="cx-monto">${dinero(apartado)}</div>
      <p>${apartado ? 'Guardado con nosotros. Sigue siendo tuyo hasta que des tu visto bueno.' : 'Cuando pagues un arreglo, aquí verás el dinero guardado hasta tu visto bueno.'}</p>
      <div class="cx-kpis"><div><b>${enCurso.length}</b><small>en curso</small></div><div><b>${listos.length}</b><small>arreglos listos</small></div><div><b>${dinero(suma(listos, totalP))}</b><small>pagado en total</small></div></div>
      <a class="cx-cta" href="#/pedir">${ico('mas')} Pedir un arreglo</a></div>
    ${siguienteCliente(ps)}
    <div class="cx-sec-row"><h3 class="cx-sec">Mis arreglos</h3><small>${ps.length}</small></div>
    <div class="cx-lista">${orden.map(cxFila).join('')}</div>
    <h3 class="cx-sec">¿Qué más necesitas?</h3>${cxServicios()}
    <h3 class="cx-sec">Así te cuidamos</h3>${cxProteccion()}`;
}
function siguientePro(d, tt) {
  const m = d.mios || [], ab = d.abiertos || [];
  const ap = m.find(p => p.estado === 'apartado'), tr = m.find(p => ['en_trabajo', 'reclamo'].includes(p.estado));
  if (tr) return proximo('#/t/' + tt, tr.estado === 'reclamo' ? 'Un cliente pidió un ajuste' : 'Termina y sube las fotos', tr.estado === 'reclamo' ? 'Vuelve sin costo, arréglalo y sube fotos nuevas: el dinero sigue apartado para ti.' : 'Cuando el cliente vea las fotos y dé su visto bueno, te pagamos.', 'Ver el trabajo');
  if (ap) return proximo('#/t/' + tt, 'Tienes un trabajo con el pago apartado', `${srv(ap.servicio)} ${ap.dia ? 'el ' + ap.dia : ''}: el cliente ya pagó ${dinero(totalP(ap))} y está guardado para ti.`, 'Ver dirección y código');
  if (ab.length) return proximo('#/t/' + tt, ab.length === 1 ? 'Hay 1 trabajo nuevo en tu zona' : `Hay ${ab.length} trabajos nuevos en tu zona`, 'Manda tu precio y tu día: el cliente lo ve al momento y te avisamos por WhatsApp si lo acepta.', 'Mandar mi propuesta');
  return `<div class="card suave"><h3>Ahora no hay trabajos nuevos en tu zona</h3><p class="muted">Te avisamos por WhatsApp apenas llegue uno.</p></div>`;
}
/* v15: billetera. El dinero sale por Pago Móvil a la cuenta que cada quien registra. Sin recargas ni envíos entre usuarios. */
const BANCOS = [['0102', 'Banco de Venezuela'], ['0134', 'Banesco'], ['0105', 'Mercantil'], ['0108', 'Provincial'], ['0191', 'BNC'], ['0114', 'Bancaribe'], ['0172', 'Bancamiga'], ['0104', 'Venezolano de Crédito'], ['0115', 'Exterior'], ['0151', 'BFC Fondo Común'], ['0174', 'Banplus'], ['0175', 'Banco Digital de los Trabajadores'], ['0163', 'Banco del Tesoro'], ['0171', 'Activo'], ['0169', 'R4'], ['0138', 'Plaza'], ['0137', 'Sofitasa'], ['0128', 'Caroní'], ['0156', '100% Banco'], ['0157', 'Delsur'], ['0166', 'Agrícola de Venezuela'], ['0168', 'Bancrecer'], ['0173', 'Internacional de Desarrollo'], ['0177', 'Banfanb'], ['0178', 'N58'], ['0146', 'Bangente']];
const nombreBanco = c => (BANCOS.find(b => b[0] === c) || [c, c])[1];
const ESTADO_RETIRO = { pendiente: 'En camino', pagado: '✓ Llegó', anulado: 'Anulado' };
function formCuenta(quien, c, boton) {
  c = c || {};
  return `<form class="form" id="fcuenta" data-quien="${quien}">
    <label>Banco<select name="banco" required><option value="">Elige tu banco</option>${BANCOS.map(([k, n]) => `<option value="${k}" ${c.banco === k ? 'selected' : ''}>${k} · ${esc(n)}</option>`).join('')}</select></label>
    <label>Teléfono del Pago Móvil<input name="telefono" required inputmode="tel" placeholder="0414 123 4567" value="${esc(c.telefono || '')}"></label>
    <label>Cédula del titular<input name="cedula" required placeholder="V12345678" value="${esc(c.cedula || '')}"></label>
    <label>Nombre y apellido del titular<input name="titular" required minlength="5" value="${esc(c.titular || '')}"></label>
    <button class="btn" type="submit">${esc(boton)}</button>
    <p class="fine">Solo te mandamos dinero a esta cuenta. Nunca te pedimos claves ni códigos.</p></form>`;
}
const cuentaCorta = c => c ? `${esc(nombreBanco(c.banco))} · ${esc(c.telefono.replace(/^(\d{4})(\d{3})(\d{4})$/, '$1 $2 $3'))} · ${esc(c.titular)}` : '';
const listaRetiros = rs => (rs || []).length ? `<ul class="cx-hist">${rs.map(r => `<li><b>${dinero(r.monto)} · ${esc(ESTADO_RETIRO[r.estado] || r.estado)}</b><small>${fecha(r.pagado || r.creado)}</small></li>`).join('')}</ul>` : '';
function billeteraPro(b) {
  if (!b) return '';
  const pend = (b.retiros || []).some(r => r.estado === 'pendiente');
  const btn = b.cuenta && +b.disponible > 0 && !pend ? `<button class="btn big" id="bretirar" data-quien="tecnico">Retirar ${dinero(b.disponible)} a mi Pago Móvil</button>` : '';
  return `<div class="card destacado" id="billetera"><p class="eyebrow">Mi billetera</p>
    <div class="tiles">${tile(dinero(b.disponible), 'Disponible', 'Con visto bueno: puedes retirarlo ya')}${tile(dinero(b.por_cobrar), 'Por cobrar', 'El cliente ya pagó: es tuyo al terminar')}${tile(dinero(b.cobrado), 'Cobrado', 'Ya llegó a tu Pago Móvil')}</div>
    ${pend ? '<p class="ok">Tu retiro va en camino. Te avisamos cuando llegue.</p>' : ''}
    ${btn}
    ${b.cuenta ? `<p class="muted">Cobras en: ${cuentaCorta(b.cuenta)}</p><details class="reclamo"><summary>Cambiar mi cuenta de Pago Móvil</summary>${formCuenta('tecnico', b.cuenta, 'Guardar cuenta')}</details>` : `<p>Agrega tu Pago Móvil para retirar tu dinero cuando quieras.</p>${formCuenta('tecnico', null, 'Guardar mi Pago Móvil')}`}
    ${listaRetiros(b.retiros)}</div>`;
}
function saldoCliente(b) {
  if (!b || (!(+b.saldo > 0) && !(b.retiros || []).length)) return '';
  const pend = (b.retiros || []).some(r => r.estado === 'pendiente');
  return `<div class="card destacado" id="saldo"><p class="eyebrow">Tu saldo a favor</p><div class="cx-monto">${dinero(b.saldo)}</div>
    <p class="muted">${+b.saldo > 0 ? 'Es tu dinero: úsalo en tu próximo arreglo o retíralo a tu Pago Móvil.' : 'No tienes saldo ahora.'}</p>
    ${pend ? '<p class="ok">Tu retiro va en camino. Te avisamos cuando llegue.</p>' : ''}
    ${+b.saldo > 0 && !pend ? `<details class="reclamo"><summary>Retirar a mi Pago Móvil</summary>${formCuenta('cliente', null, 'Retirar ' + dinero(b.saldo))}</details>` : ''}
    ${listaRetiros(b.retiros)}</div>`;
}
function resumenPro(d, conBilletera) {
  const t = d.tecnico, m = d.mios || [], hoy = new Date();
  const cobrados = m.filter(p => ['finalizado', 'pagado'].includes(p.estado));
  const cuando = p => new Date(p.visto_final || p.pagado || p.terminado || p.creado);
  const delMes = (f, y, mm) => f.getMonth() === mm && f.getFullYear() === y;
  const meses = [...Array(6)].map((_, i) => { const f = new Date(hoy.getFullYear(), hoy.getMonth() - 5 + i, 1); return { f, v: suma(cobrados.filter(p => delMes(cuando(p), f.getFullYear(), f.getMonth())), p => (+p.precio || 0) + (+p.extra_monto || 0)) }; });
  const max = Math.max(1, ...meses.map(x => x.v)), total = suma(cobrados, p => (+p.precio || 0) + (+p.extra_monto || 0));
  const enviadas = m.filter(p => p.estado !== 'pedido').length, aceptadas = m.filter(p => !['pedido', 'propuesta', 'cancelado'].includes(p.estado)).length;
  return `<div class="tiles">
    ${tile(dinero(meses[5].v), 'Ganaste este mes', 'Sin comisión de servicio: toda la ganancia es tuya')}
    ${conBilletera ? '' : tile(dinero(suma(m.filter(p => DINERO_APARTADO.includes(p.estado)), p => (+p.precio || 0) + (+p.extra_monto || 0))), 'Por cobrar', 'El cliente ya pagó: es tuyo al terminar')}
    ${tile(t.trabajos || 0, 'Trabajos hechos')}
    ${tile(t.nota ? (+t.nota).toLocaleString('es-VE') + ' ★' : '—', 'Tu nota', t.nota ? 'De clientes que ya pagaron' : 'Llega con tu primer trabajo')}</div>
    ${enviadas ? `<p class="fine">Propuestas aceptadas: ${aceptadas} de ${enviadas}</p>` : ''}
    ${total ? `<div class="card"><p class="eyebrow">Tu ganancia, mes a mes</p><div class="barras">${meses.map(x => `<div><i style="height:${Math.round(x.v / max * 100)}%" title="${esc(dinero(x.v))}"></i><small>${esc(x.f.toLocaleString('es-VE', { month: 'short' }).replace('.', ''))}</small></div>`).join('')}</div><p class="fine">Total cobrado con VistoBueno: ${dinero(total)}</p></div>` : ''}`;
}
async function vistaMis() {
  const c = CUENTA || await store.cuenta(), d = await store.vb('mis_pedidos');
  let pro = '';
  if (d.tecnico) {
    try {
      const tp = await store.vb('tecnico_panel', { ttoken: d.tecnico });
      pro = (tp.tecnico.verificado ? siguientePro(tp, d.tecnico) : '<div class="card destacado"><h3>Tu cuenta de profesional está en revisión</h3><p class="muted">Estamos verificando tus documentos y llamando a tus referencias. Te avisamos por WhatsApp apenas puedas recibir trabajos.</p></div>')
        + resumenPro(tp) + `<a class="btn big" href="#/t/${esc(d.tecnico)}">Ver trabajos y mandar propuestas</a>`;
    } catch (e) { pro = `<a class="btn big" href="#/t/${esc(d.tecnico)}">Ver mis trabajos de profesional</a>`; }
  } else if (c.rol === 'pro') {
    pro = `<div class="card destacado"><h3>${REG.paso > 1 ? 'Termina tu registro de profesional' : 'Empieza a recibir trabajos'}</h3><p class="muted">${REG.paso > 1 ? `Vas en el paso ${REG.paso} de 5 y guardamos lo que llenaste.` : 'Toma 5 minutos. Por nuestro lanzamiento no te cobramos comisión de servicio: toda la ganancia es 100% tuya.'}</p><a class="btn big" href="#/registro">${REG.paso > 1 ? 'Seguir donde quedé' : 'Registrarme como profesional'}</a></div>`;
  }
  let bil = null; if (store.modo === 'real') { try { bil = await store.vb('billetera', {}); } catch (e) { bil = null; } }
  const cli = (c.rol !== 'pro' || d.pedidos.length || (bil && +bil.saldo > 0)) ? saldoCliente(bil) + panelCliente(d.pedidos) : '';
  const dos = pro && cli;
  const bloques = c.rol === 'pro' ? [[pro, 'Como profesional'], [cli, 'Como cliente']] : [[cli, 'Como cliente'], [pro, 'Como profesional']];
  const n = nombreLlave();
  const esCliente = c.rol !== 'pro';
  return cabecera(`<button type="button" class="toplink link" id="csalir">Salir</button>`) + `<main class="wrap narrow ${esCliente ? 'cx' : ''}">
    <div class="cx-hola"><span class="cx-av lg">${iniciales(c.nombre || primerNombre() || c.email)}</span><div><h2>Hola${primerNombre() ? ', ' + esc(primerNombre()) : ''}</h2>
    <p class="muted">${c.rol === 'pro' ? 'Tus trabajos y tu dinero, en un solo lugar.' : 'Tus arreglos y tu dinero, en un solo lugar.'}</p></div></div>
    ${bloques.filter(([h]) => h).map(([h, t]) => `<section class="bloque">${dos ? `<h3 class="sec">${t}</h3>` : ''}${h}</section>`).join('')}
    <div class="card suave seg" id="cx-cuenta"><p class="eyebrow">Tu cuenta y tu seguridad</p><p><b>${esc(c.email)}</b></p>
      <p class="muted">${c.llave ? '✓ Entras con ' + esc(n) + ': nadie más puede entrar a tu cuenta, aunque sepa tu correo.' : 'Hoy entras con un código al correo.'}</p>
      ${c.llave ? '' : `<button type="button" class="btn" id="lact2">Activar ${esc(n)}</button> `}<button type="button" class="btn ghost" id="csalir2">Salir de mi cuenta</button></div>
  </main>${esCliente ? cxNav('mis') : ''}`;
}

/* ---------------- Inicio ---------------- */
function vistaInicio() {
  return cabecera(`<a class="toplink" href="#/mis">${CUENTA && CUENTA.nombre ? esc(primerNombre()) : "Mi cuenta"}</a> <a class="toplink" href="#/registro">Soy técnico</a>`) + `
  <main>
    <section class="hero"><div class="wrap">
      <span class="pill">Lanzamiento en Caracas · pagas solo el precio del profesional, sin comisión</span>
      <h1>Arréglalo hoy.<br><span>El profesional cobra solo cuando quedó bien.</span></h1>
      <p class="sub">Un técnico verificado te manda su propuesta. Tu pago queda apartado y solo se le paga cuando das el visto bueno al trabajo terminado.</p>
      <a class="btn big" href="#/pedir">Pide un arreglo</a>
    </div></section>
    <section class="wrap pasos">
      <div><b>1</b><h3>Mandas una foto</h3><p>De lo que se dañó, con tu zona.</p></div>
      <div><b>2</b><h3>Recibes una propuesta</h3><p>El técnico pone su precio y su día.</p></div>
      <div><b>3</b><h3>Das tu visto bueno</h3><p>Pagas y tu dinero queda apartado.</p></div>
      <div><b>✓✓</b><h3>Visto bueno final</h3><p>Ves las fotos del trabajo listo y recién ahí se le paga.</p></div>
    </section>
    <section class="wrap"><div class="card suave"><h3>¿Eres profesional?</h3><p class="muted">Pronto abrimos la entrada para profesionales. Anótate y te avisamos primero: recibirás trabajos con el dinero del cliente ya guardado antes de salir de tu casa.</p><a class="btn" href="#/registro">Anotarme en la lista</a></div>
    <p class="fine"><a href="#/condiciones">Condiciones de la prueba</a></p></section>
  </main>`;
}

/* ---------------- Pedir ---------------- */
function vistaPedir(cupo) {
  const quedan = cupo && !cupo.dentro && cupo.quedan > 0 && cupo.quedan <= 25 ? cupo.quedan : 0;
  return cabecera() + `<main class="wrap narrow">
    ${quedan ? `<p class="cupos"><b>Prueba de lanzamiento en Caracas</b> · quedan ${quedan} de 25 cupos</p>` : ''}
    <h2>¿Qué necesitas?</h2>
    <form id="fpedir" class="form">
      <label>¿Dónde es el trabajo?<select id="municipio" required><option value="">Elige tu municipio…</option>${MUNICIPIOS.map(([v, t]) => `<option value="${v}">${esc(t)}</option>`).join('')}<option value="otra">Otra ciudad de Venezuela</option></select></label>
      <div id="restopedido">
      <label>Servicio<select id="servicio" required>${SERVICIOS.map(s => `<option value="${s.id}" ${(location.hash.split('/')[2] || '') === s.id ? 'selected' : ''}>${esc(s.nombre)}</option>`).join('')}</select></label>
      <label>Cuéntanos qué necesitas<textarea id="descripcion" rows="3" required placeholder="Ej.: el aire del cuarto enfría poco y gotea"></textarea></label>
      <label>Fotos o capturas (hasta 4)<input id="fotos" type="file" accept="image/*" multiple></label>
      <div id="prev" class="fotos"></div>
      <label>Tu urbanización o sector<input id="zona" required maxlength="80" placeholder="Ej.: El Paraíso"></label>
      <label>Tu nombre<input id="nombre" required autocomplete="given-name" value="${esc(CUENTA && CUENTA.nombre || '')}"></label>
      <label>Tu WhatsApp<input id="tel" required inputmode="tel" placeholder="0414 000 0000"></label>
      <p class="fine">Tu teléfono solo lo ve el técnico cuando tu pago esté apartado.</p>
      <label class="chk"><input type="checkbox" id="acepto" required> Acepto las <a href="#/condiciones" target="_blank">condiciones de la prueba</a></label>
      <button class="btn big" type="submit">Pedir propuestas</button>
      </div>
    </form>
      <div id="otraciudad" class="card suave" hidden><h3>Por ahora solo estamos en Caracas</h3><p class="muted">Pronto llegamos a tu ciudad. Déjanos tus datos y te escribimos el día que abramos allí.</p>${formEspera('cliente')}</div>
  </main>`;
}

/* ---------------- Seguimiento del cliente ---------------- */
const PASOS = ['pedido', 'propuesta', 'aceptado', 'apartado', 'terminado', 'finalizado'];
function linea(estado) {
  const map = { pago_reportado: 'aceptado', en_trabajo: 'apartado', reclamo: 'terminado', pagado: 'finalizado' };
  const i = PASOS.indexOf(map[estado] || estado);
  const nombres = ['Pedido', 'Propuesta', 'Visto bueno para empezar', 'Pago apartado', 'Trabajo terminado', 'Visto bueno final'];
  return `<ol class="linea">${nombres.map((n, k) => `<li class="${k < i ? 'ok' : k === i ? 'ya' : ''}">${n}</li>`).join('')}</ol>`;
}
function tarjetaTecnico(t) {
  if (!t) return '';
  return `<a class="tec" href="#/perfil/${esc(t.id)}"><span class="av">${esc(t.nombre.split(' ').map(x => x[0]).join('').slice(0, 2))}</span>
    <span><b>${esc(t.nombre)}</b>${t.verificado ? ' <em class="ver">✓ verificado</em>' : ''}<small>${t.trabajos ? t.trabajos + ' trabajos con visto bueno' : 'Nuevo en VistoBueno'}${t.nota ? ' · ' + t.nota + ' ★' : ''} · ver perfil</small></span></a>`;
}
async function vistaPedido(tk) {
  const p = await store.vb('ver_pedido', { token: tk });
  if (store.modo === 'demo') ultimo.set(tk);
  const total = totalP(p);
  let saldo = 0; if (p.estado === 'aceptado' && store.modo === 'real') { try { saldo = +(await store.vb('billetera', {})).saldo || 0; } catch (e) { saldo = 0; } }
  let accion = '';
  switch (p.estado) {
    case 'pedido': accion = `<div class="card"><h3>Estamos buscando técnico</h3><p class="muted">Un técnico verificado de tu zona te mandará su propuesta (precio y día). Te avisamos por WhatsApp.</p><button class="btn ghost" data-a="cliente_cancela">Cancelar pedido</button></div>`; break;
    case 'propuesta': accion = `<div class="card destacado"><h3>Tienes una propuesta</h3>${tarjetaTecnico(p.tecnico)}${insignias(p.tecnico && p.tecnico.controles)}
      <dl class="dl"><dt>Trabajo</dt><dd>${esc(srv(p.servicio))}</dd><dt>Día</dt><dd>${esc(p.dia)}</dd><dt>Precio del técnico</dt><dd>${dinero(p.precio)}</dd>${p.materiales ? `<dt>Materiales</dt><dd>${dinero(p.materiales)}</dd>` : ''}<dt>Total</dt><dd><b>${dinero(total)}</b></dd><dt>Comisión de servicio</dt><dd>0 $ (por el lanzamiento)</dd></dl>
      ${p.nota_tecnico ? `<p class="nota">“${esc(p.nota_tecnico)}”</p>` : ''}
      <button class="btn big" data-a="cliente_acepta" data-total="${esc(total)}" data-dia="${esc(p.dia || '')}">✓✓ Dar visto bueno para empezar</button>
      <button class="btn ghost" data-a="cliente_rechaza">Prefiero otra propuesta</button></div>`; break;
    case 'aceptado': accion = `<div class="card destacado"><h3>Paga para apartar el trabajo</h3>${saldo >= total && total > 0 ? `<button class="btn big" id="psaldo">Pagar ${dinero(total)} con mi saldo</button><p class="fine">Tienes ${dinero(saldo)} a favor. Queda apartado al instante.</p><p class="muted">O paga ahora:</p>` : ''}${botonPagar('pago', total)}${manualPagar(`<p>Te mandamos por WhatsApp los datos del Pago Móvil. Paga <b>${dinero(total)}</b> y escribe aquí la referencia.</p>
      <form id="fpago" class="form row"><input id="ref" required placeholder="Referencia del Pago Móvil" inputmode="numeric"><button class="btn" type="submit">Ya pagué</button></form>`)}
      <p class="fine">Tu dinero queda apartado hasta tu visto bueno final. Si el trabajo no se hace, te lo devolvemos completa.</p></div>`; break;
    case 'pago_reportado': accion = `<div class="card"><h3>Confirmando tu pago</h3><p class="muted">Referencia ${esc(p.pago_ref)}. En cuanto lo veamos, queda apartado y el técnico te escribe.</p></div>`; break;
    case 'apartado': accion = `<div class="card"><h3>✓ Pago apartado</h3><p class="muted">${dinero(total)} guardados hasta tu visto bueno final. El técnico va el ${esc(p.dia)} y te escribe antes de llegar.</p>${tarjetaTecnico(p.tecnico)}${insignias(p.tecnico && p.tecnico.controles)}${p.codigo ? `<div class="codigo"><small>Tu código de puerta</small><b>${esc(p.codigo)}</b><p>El técnico debe decírtelo al llegar. Si no lo sabe, no le abras y escríbenos.</p></div>` : ''}</div>`; break;
    case 'en_trabajo': accion = `<div class="card"><h3>El técnico está trabajando</h3>${fotos(p.fotos_antes)}<p class="muted">Estas son las fotos de antes. Cuando termine verás las de después.</p></div>`; break;
    case 'terminado': accion = `<div class="card destacado"><h3>Trabajo terminado</h3><p class="muted">Antes</p>${fotos(p.fotos_antes)}<p class="muted">Después</p>${fotos(p.fotos_despues)}
      <button class="btn big" data-a="cliente_visto_final">✓✓ Visto bueno final: pagar al técnico</button>
      <details class="reclamo"><summary>Algo quedó mal</summary><form id="freclamo" class="form"><textarea id="rtexto" rows="3" required placeholder="¿Qué quedó mal?"></textarea><button class="btn ghost" type="submit">Avisar y dejar el dinero quieto</button></form></details>
      <p class="fine">Si no respondes en 72 horas, se le paga al técnico.</p></div>`; break;
    case 'reclamo': accion = `<div class="card"><h3>Reclamo abierto</h3><p class="muted">“${esc(p.reclamo)}”. Tu dinero sigue quieto. El técnico vuelve sin costo; si no se resuelve, te lo devolvemos.</p>${p.fotos_despues.length ? fotos(p.fotos_despues) : ''}<button class="btn" data-a="cliente_visto_final">Ya quedó bien: dar visto bueno final</button></div>`; break;
    case 'finalizado': case 'pagado': accion = p.resena ? `<div class="card"><h3>✓✓ ¡Gracias!</h3><p class="muted">Dejaste ${estrellas(p.resena.nota)}. Tu reseña ayuda a otras familias a elegir.</p><a class="btn" href="#/pedir">Pedir otro arreglo</a></div>` : `<div class="card destacado"><h3>✓✓ Visto bueno final</h3><p>Le pagamos al técnico. ¿Cómo te fue?</p>
      <form id="fresena" class="form"><div class="stars" id="stars">${[1, 2, 3, 4, 5].map(n => `<button type="button" data-n="${n}">★</button>`).join('')}</div>
      <textarea id="rstexto" rows="3" placeholder="Cuéntales a otros cómo trabajó"></textarea>
      <label>¿Qué te dio más confianza?<input id="q1"></label><label>¿Qué te costó o te dio miedo?<input id="q2"></label>
      <label>¿Pagarías 6% por esta protección la próxima vez?<select id="q3"><option value="">Elige</option><option>Sí</option><option>No</option><option>Depende</option></select></label>
      <button class="btn big" type="submit">Enviar reseña</button></form></div>`; break;
    case 'devuelto': accion = `<div class="card"><h3>Te devolvimos tu dinero</h3><p class="muted">Lamentamos que no se hiciera. Si tu pago ya estaba apartado, el dinero está en tu saldo a favor (en Mi cuenta): úsalo en otro arreglo o retíralo a tu Pago Móvil.</p><a class="btn" href="#/pedir">Pedir de nuevo</a></div>`; break;
    case 'cancelado': accion = `<div class="card"><h3>Pedido cancelado</h3><a class="btn" href="#/pedir">Pedir otro arreglo</a></div>`; break;
  }
  accion = tarjetaExtra(p) + accion;
  const i = PASO_DE[p.estado];
  return cabecera() + `<main class="wrap narrow cx cx-pedido">
    <a class="cx-volver" href="#/mis">${ico('atras')} Mis arreglos</a>
    <div class="cx-ped-head"><span class="cx-ped-ic lg">${ico(p.servicio)}</span><div><small>${esc(NOMBRE_CORTO[p.servicio] || srv(p.servicio))} · ${esc(p.zona)}</small><h2>${esc(ESTADOS[p.estado] || p.estado)}</h2></div></div>
    ${i != null ? `<div class="cx-paso"><div class="cx-paso-top"><b>Paso ${i + 1} de 6</b><small>${esc(PASOS_NOMBRE[i])}</small></div>${segs(p.estado)}${i < 5 ? `<small class="cx-luego">Después: ${esc(PASOS_NOMBRE[i + 1])}</small>` : ''}</div>` : ''}
    ${accion}
    <div class="card cx-detalle"><h3>Tu pedido</h3><p>${esc(p.descripcion)}</p>${fotos(p.fotos_pedido)}
      <ul class="cx-hist">${(p.historial || []).slice().reverse().map(h => `<li><b>${esc(h.texto)}</b><small>${fecha(h.t)}</small></li>`).join('')}</ul></div>
    <p class="fine">Guarda este enlace: es tu seguimiento.</p>
  </main>${CUENTA && CUENTA.rol !== 'pro' ? cxNav('') : ''}`;
}

/* ---------------- Técnico ---------------- */
async function vistaTecnico(tt) {
  if (!tt) throw new Error('Abre el enlace que te mandamos por WhatsApp.');
  const d = await store.vb('tecnico_panel', { ttoken: tt });
  const t = d.tecnico;
  let bil = null; if (t.verificado) { try { bil = await store.vb('billetera', { ttoken: tt }); } catch (e) { bil = null; } }
  const tarjeta = p => {
    const total = totalP(p);
    let act = '';
    if (p.estado === 'pedido') act = formPropuesta(p);
    else if (p.estado === 'propuesta') act = `<p class="muted">Esperando el visto bueno del cliente: ${dinero(total)} · ${esc(p.dia)}.</p><details class="reclamo"><summary>Cambiar mi propuesta</summary>${formPropuesta(p, true)}</details>`;
    else if (['aceptado', 'pago_reportado'].includes(p.estado)) act = `<p class="muted">El cliente aceptó. Esperando que su pago quede apartado.</p>`;
    else if (p.estado === 'apartado') act = `<p class="ok">✓ Pago apartado (${dinero(total)}). Cliente: ${esc(p.cliente_nombre)} · ${esc(p.cliente_tel)}</p>${p.codigo ? `<div class="codigo"><small>Código de puerta</small><b>${esc(p.codigo)}</b><p>Díselo al cliente al llegar: así sabe que eres tú.</p></div>` : ''}
      ${extraTecnico(p)}<form class="form" data-f="tecnico_inicio" data-id="${esc(p.id)}"><label>${CUIDADO.includes(p.servicio) ? 'Al llegar, una foto de la entrada de la casa (nunca de los niños ni de la persona que cuidas)' : 'Al llegar, fotos de antes'}<input type="file" accept="image/*" multiple capture="environment" required></label><button class="btn" type="submit">Empezar el trabajo</button></form>`;
    else if (['en_trabajo', 'reclamo'].includes(p.estado)) act = `${p.estado === 'reclamo' ? `<p class="warn">Reclamo: “${esc(p.reclamo)}”. Vuelve sin costo y sube fotos nuevas.</p>` : ''}
      ${p.estado === 'en_trabajo' ? extraTecnico(p) : ''}${extraAbierto(p) ? '' : `<form class="form" data-f="tecnico_termina" data-id="${esc(p.id)}"><label>${CUIDADO.includes(p.servicio) ? 'Al terminar, una foto de cómo queda la casa (nunca de los niños ni de la persona que cuidas)' : 'Fotos del trabajo terminado'}<input type="file" accept="image/*" multiple capture="environment" required></label><button class="btn" type="submit">Terminé: mandar fotos al cliente</button></form>`}`;
    else if (p.estado === 'terminado') act = `<p class="muted">Esperando el visto bueno final (máximo 72 horas).</p>`;
    else if (p.estado === 'finalizado') act = `<p class="ok">✓✓ Visto bueno final: ${dinero((+p.precio || 0) + (+p.extra_monto || 0))} ya están en tu billetera. Retíralos a tu Pago Móvil cuando quieras.</p>`;
    else if (p.estado === 'pagado') act = `<p class="ok">✓✓ Cobrado: ${dinero((+p.precio || 0) + (+p.extra_monto || 0))}.</p>`;
    return `<div class="card"><p class="eyebrow">${esc(srv(p.servicio))} · ${esc(p.zona)} · ${esc(ESTADOS[p.estado])}</p><p>${esc(p.descripcion)}</p>${fotos(p.fotos_pedido)}${act}</div>`;
  };
  return cabecera(`<span class="toplink">Técnico</span>`) + `<main class="wrap narrow">
    <div class="card suave">${tarjetaTecnico(t)}<p class="fine">Tú pones el precio y lo cobras completo: por nuestro lanzamiento no te cobramos comisión de servicio, toda la ganancia es 100% tuya.</p></div>
    ${t.verificado ? billeteraPro(bil) + resumenPro(d, !!bil) : '<div class="card destacado"><h3>Tu cuenta está en revisión</h3><p class="muted">Estamos verificando tus datos. Cuando estés verificado vas a ver aquí los trabajos de tu zona.</p></div>'}
    <h2>Trabajos nuevos en tu zona</h2>
    ${d.abiertos.length ? d.abiertos.map(p => `<div class="card"><p class="eyebrow">${esc(srv(p.servicio))} · ${esc(p.zona)} · ${fecha(p.creado)}</p><p>${esc(p.descripcion)}</p>${fotos(p.fotos_pedido)}${formPropuesta(p)}</div>`).join('') : '<p class="muted">Ahora no hay trabajos nuevos. Te avisamos por WhatsApp.</p>'}
    <h2>Mis trabajos</h2>
    ${d.mios.length ? d.mios.slice().reverse().map(tarjeta).join('') : '<p class="muted">Todavía no tienes trabajos.</p>'}
  </main>`;
}
function formPropuesta(p, editar) {
  const s = SERVICIOS.find(x => x.id === p.servicio);
  const v = k => editar ? ` value="${esc(p[k] ?? '')}"` : '';
  return `<form class="form" data-f="tecnico_propuesta" data-id="${esc(p.id)}">
    ${editar ? '<p class="sug">El cliente ve la propuesta nueva antes de aceptar. Después de que acepte, el precio ya no se cambia.</p>' : s && s.sugerido ? `<p class="sug">Valor normal del mercado: ${esc(s.sugerido)}</p>` : '<p class="sug">Pon un precio justo por el trabajo completo o por las horas acordadas.</p>'}
    <div class="row"><label>Tu precio ($)<input name="precio" type="number" min="1" step="0.5" required${v('precio')}></label><label>Materiales ($)<input name="materiales" type="number" min="0" step="0.5"${editar ? v('materiales') : ' value="0"'}></label></div>
    <label>Día y hora<input name="dia" required placeholder="Ej.: jueves entre 9 y 11 am"${v('dia')}></label>
    <label>Nota para el cliente (opcional)<input name="nota" placeholder="Ej.: incluye limpieza del filtro"${editar ? ` value="${esc(p.nota_tecnico || '')}"` : ''}></label>
    <button class="btn" type="submit">${editar ? 'Guardar cambios' : 'Mandar propuesta'}</button></form>`;
}
/* v14: el técnico pide trabajo extra; el cliente lo aprueba y paga la diferencia antes. */
function extraTecnico(p) {
  const x = p.extra || {};
  let h = '';
  if (x.estado === 'pendiente') h = `<p class="warn">Pediste un trabajo extra de ${dinero(x.monto)}: esperando que el cliente lo apruebe. Mientras tanto, sigue con lo acordado.</p><button class="btn sm ghost" data-tx="tecnico_extra_retira" data-id="${esc(p.id)}">Retirar el pedido de extra</button>`;
  else if (x.estado === 'pago_reportado') h = `<p class="muted">El cliente aprobó el extra de ${dinero(x.monto)}. Estamos confirmando su pago: te avisamos para que lo hagas.</p>`;
  else if (x.estado === 'apartado') h = `<p class="ok">✓ Extra aprobado y apartado: ${dinero(x.monto)}. Ya puedes hacerlo.</p>`;
  else if (x.estado === 'rechazado') h = `<p class="muted">El cliente no aprobó el extra: haz lo acordado al precio acordado.</p>`;
  if (!extraAbierto(p) && (+x.n || 0) < 3) h += `<details class="reclamo"><summary>Encontré algo más: pedir trabajo extra</summary><form class="form" data-f="tecnico_extra" data-id="${esc(p.id)}">
    <label>¿Qué encontraste y qué hay que hacer?<textarea name="motivo" rows="3" required minlength="10" maxlength="400" placeholder="Ej.: el capacitor está inflado y hay que cambiarlo"></textarea></label>
    <label>Cuánto cuesta el extra, materiales incluidos ($)<input name="monto" type="number" min="1" step="0.5" required></label>
    <label>Foto de lo que encontraste<input type="file" accept="image/*" multiple capture="environment" required></label>
    <button class="btn" type="submit">Mandar al cliente</button>
    <p class="fine">El cliente lo aprueba y paga la diferencia antes de que lo hagas. Si dice que no, haces lo acordado. Tope de la prueba: 150 $ en total.</p></form></details>`;
  return h;
}

/* ---------------- Perfil público ---------------- */
async function vistaPerfil(id) {
  const d = await store.vb('perfil_tecnico', { id });
  const t = d.tecnico;
  return cabecera() + `<main class="wrap narrow">
    <div class="card">${tarjetaTecnico(t).replace('<a ', '<div ').replace('</a>', '</div>').replace(' · ver perfil', '')}
      <p class="muted">${esc(t.servicios.map(srv).join(' · '))} · ${esc(t.zona)}</p>${insignias(t.controles)}</div>
    <h2>Reseñas de trabajos pagados</h2>
    ${d.resenas.length ? d.resenas.slice().reverse().map(r => `<div class="card"><p class="stars-ro">${estrellas(r.nota)}</p>${r.texto ? `<p>“${esc(r.texto)}”</p>` : ''}${fotos(r.fotos, 'mini')}<p class="ver">✓✓ Trabajo pagado y verificado · ${esc(srv(r.servicio))}${r.precio ? ' · ' + dinero(r.precio) : ''} · ${fecha(r.creado)}</p></div>`).join('') : '<p class="muted">Todavía no tiene reseñas.</p>'}
  </main>`;
}

/* ---------------- Panel (Armando) ---------------- */
async function vistaAdmin() {
  const nivel = store.modo === 'real' ? await store.adminNivel() : 'ok';
  if (nivel === 'inscribir') {
    const m = await store.adminInscribir(); window._vbFactor = m.id;
    const qr = /^data:image\/svg\+xml/.test(m.qr) ? m.qr : '';
    return cabecera() + `<main class="wrap narrow"><h2>Protege tu panel</h2><div class="card destacado form">
      <p>Desde ahora, para entrar al panel hace falta tu clave y un código de 6 números que cambia cada 30 segundos en tu teléfono. Así, aunque alguien robe tu clave, no puede entrar.</p>
      <p><b>1.</b> Instala <b>Google Authenticator</b> (o Microsoft Authenticator) en tu teléfono.</p>
      <p><b>2.</b> En la app toca «+» → «Escanear un código QR» y escanea este:</p>
      ${qr ? `<img src="${esc(qr)}" alt="Código QR para vincular tu teléfono" style="width:220px;height:220px;background:#fff;padding:10px;border-radius:14px;align-self:center">` : ''}
      <p class="fine">¿No puedes escanear? Escribe esta clave en la app: <code style="word-break:break-all">${esc(m.secreto)}</code></p>
      <form id="fmfa" class="form"><label><b>3.</b> Escribe el código de 6 números que te muestra la app<input id="mfac" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="\\d{6}" required></label><button class="btn big" type="submit">Vincular mi teléfono</button></form>
    </div></main>`;
  }
  if (nivel === 'codigo') {
    return cabecera() + `<main class="wrap narrow"><h2>Panel</h2><form id="fmfa" class="form card"><label>Código de 6 números de tu app (Google Authenticator)<input id="mfac" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="\\d{6}" required autofocus></label><button class="btn big" type="submit">Entrar</button><button class="link" type="button" id="msalir">Salir</button></form></main>`;
  }
  if (nivel === 'sin-sesion') {
    return cabecera() + `<main class="wrap narrow"><h2>Panel</h2><form id="flogin" class="form"><label>Correo<input id="em" type="email" required autocomplete="username"></label><label>Clave<input id="pw" type="password" required autocomplete="current-password"></label><button class="btn" type="submit">Entrar</button></form></main>`;
  }
  const d = await store.vb('admin_todo');
  const tec = id => d.tecnicos.find(t => t.id === id);
  const base = location.href.split('#')[0];
  const cuenta = e => d.pedidos.filter(p => p.estado === e).length;
  const apartado = d.pedidos.filter(p => ['apartado', 'en_trabajo', 'terminado', 'reclamo', 'finalizado'].includes(p.estado)).reduce((s, p) => s + totalP(p), 0);
  const fila = p => {
    const vencido = p.estado === 'terminado' && (Date.now() - Date.parse(p.terminado)) / 36e5 >= 72;
    const botones = [
      p.estado === 'pedido' ? `<select data-asignar="${esc(p.id)}"><option value="">Asignar técnico…</option>${d.tecnicos.filter(t => t.servicios.includes(p.servicio)).map(t => `<option value="${esc(t.id)}" ${p.tecnico_id === t.id ? 'selected' : ''}>${esc(t.nombre)}</option>`).join('')}</select>` : '',
      ['pago_reportado', 'aceptado'].includes(p.estado) ? `<button class="btn sm" data-ad="admin_confirmar_pago" data-id="${esc(p.id)}">Confirmar pago apartado</button>` : '',
      p.extra && p.extra.estado === 'pago_reportado' ? `<button class="btn sm" data-ad="admin_confirmar_extra" data-id="${esc(p.id)}">Confirmar pago extra (${dinero(p.extra.monto)} · ref ${esc(p.extra.ref || '')})</button>` : '',
      (p.estado === 'finalizado' || vencido) && !(d.retiros || []).some(r => r.estado === 'pendiente' && (r.pedidos || []).includes(p.id)) ? `<button class="btn sm" data-ad="admin_pagar_tecnico" data-id="${esc(p.id)}">Pagué al técnico (sin billetera)</button>` : '',
      ['apartado', 'en_trabajo', 'terminado', 'reclamo', 'pago_reportado'].includes(p.estado) ? `<button class="btn sm ghost" data-ad="admin_devolver" data-id="${esc(p.id)}">Devolver al cliente</button>` : '',
    ].join('');
    return `<div class="card fila"><div class="fhead"><b>${esc(srv(p.servicio))}</b> · ${esc(p.zona)} <span class="estado e-${esc(p.estado)}">${esc(ESTADOS[p.estado])}${vencido ? ' · 72 h cumplidas' : ''}</span></div>
      <p class="muted">${esc(p.cliente_nombre)} · ${esc(p.cliente_tel)} · ${fecha(p.creado)}${p.tecnico_id ? ' · ' + esc((tec(p.tecnico_id) || {}).nombre || '') : ''}${p.precio ? ' · ' + dinero(totalP(p)) + (+p.extra_monto ? ' (con ' + dinero(p.extra_monto) + ' de extra)' : '') : ''}${p.extra && p.extra.estado === 'pendiente' ? ' · extra de ' + dinero(p.extra.monto) + ' esperando al cliente' : ''}${p.pago_ref ? ' · ref ' + esc(p.pago_ref) : ''}</p>
      <div class="acciones">${botones}${waBtn(p.cliente_tel, msgCliente(p), 'WhatsApp al cliente')}${p.tecnico_id && tec(p.tecnico_id) ? waBtn(tec(p.tecnico_id).telefono, msgTecnico(p, tec(p.tecnico_id)), 'WhatsApp al técnico') : ''}${p.estado === 'pedido' && !p.tecnico_id ? d.tecnicos.filter(t => t.verificado && t.servicios.includes(p.servicio)).map(t => waBtn(t.telefono, msgTecnico(p, t), 'Avisar a ' + t.nombre.split(' ')[0])).join('') : ''}<button class="btn sm ghost" data-copiar="${esc(base + '#/p/' + p.token)}">Copiar enlace del cliente</button></div></div>`;
  };
  return cabecera(`<span class="toplink">Panel</span>`) + `<main class="wrap">
    <div class="kpis"><div><b>${cuenta('pedido') + cuenta('propuesta')}</b><small>Por cerrar</small></div><div><b>${cuenta('pago_reportado')}</b><small>Pagos por confirmar</small></div><div><b>${dinero(apartado)}</b><small>Dinero apartado</small></div><div><b>${(d.retiros || []).filter(r => r.estado === 'pendiente').length}</b><small>Retiros por pagar</small></div><div><b>${cuenta('finalizado') + cuenta('pagado')}</b><small>Con visto bueno / meta 30</small></div></div>
    ${(d.retiros || []).some(r => r.estado === 'pendiente') ? `<h2>Retiros por pagar</h2>${d.retiros.filter(r => r.estado === 'pendiente').map(r => { const c = r.cuenta || {}; const t = r.tecnico_id && tec(r.tecnico_id); return `<div class="card fila"><div class="fhead"><b>${dinero(r.monto)}</b> · ${r.quien === 'tecnico' ? 'Técnico ' + esc(t ? t.nombre : '') + ' · ' + (r.pedidos || []).length + ' trabajo(s)' : 'Saldo de un cliente'} <span class="estado e-terminado">Por pagar</span></div>
      <p>Pago Móvil: <b>${esc(c.banco)} ${esc(nombreBanco(c.banco))}</b> · <b>${esc(c.telefono)}</b> · <b>${esc(c.cedula)}</b> · ${esc(c.titular)}</p><p class="muted">Pedido el ${fecha(r.creado)}</p>
      <div class="acciones"><button class="btn sm ghost" data-copiar="${esc([c.banco, c.telefono, c.cedula, r.monto].join(' '))}">Copiar datos</button><input data-rtref="${esc(r.id)}" placeholder="Referencia del pago" inputmode="numeric" style="max-width:180px"><button class="btn sm" data-rt="admin_pagar_retiro" data-id="${esc(r.id)}">Ya lo pagué</button><button class="btn sm ghost" data-rt="admin_anular_retiro" data-id="${esc(r.id)}">Anular</button></div></div>`; }).join('')}` : ''}
    <h2>Pedidos</h2>
    ${d.pedidos.length ? d.pedidos.slice().reverse().map(fila).join('') : '<p class="muted">Todavía no hay pedidos.</p>'}
    ${d.tecnicos.some(t => !t.verificado) ? `<h2>Solicitudes de técnicos</h2>${d.tecnicos.filter(t => !t.verificado).map(t => `<div class="card fila"><div class="fhead"><b>${esc(t.nombre)}</b> · ${esc(t.zona)} <span class="estado e-terminado">Por verificar</span></div>
      <p class="muted">${esc(t.servicios.map(srv).join(' · '))} · ${esc(t.telefono)}</p>${t.experiencia ? `<p>${esc(t.experiencia)}</p>` : ''}${t.referencias ? `<p class="muted">Referencias: ${esc(t.referencias)}</p>` : ''}${fotos(t.fotos, 'mini')}
      ${t.cedula ? `<p class="muted">Cédula ${esc(t.cedula)}${t.rif ? ' · RIF ' + esc(t.rif) : ''}${t.prueba_puntaje != null ? ' · Prueba de oficio: ' + esc(t.prueba_puntaje) + '%' : ''}</p>` : ''}
      ${t.auto && t.auto.revisado ? `<p class="auto">Revisión automática: cara ${t.auto.cara ? '✓' : '✗'}${t.auto.distancia != null ? ' (' + esc(t.auto.distancia) + ')' : ''} · número de cédula ${t.auto.cedula_num ? '✓' : '✗'} · residencia ${t.auto.residencia_nombre ? '✓' : (t.auto.nota_residencia ? 'a mano' : '✗')} · antecedentes ${t.auto.antecedentes_ok ? '✓' : 'pendiente'}${t.auto.nota_cara ? ' · ' + esc(t.auto.nota_cara) : ''}</p>` : '<p class="auto">Revisión automática: pendiente</p>'}
      ${(t.refs || []).map(r => `<p class="muted">Referencia ${esc(r.nombre)}: ${r.respuesta ? (r.respuesta.trabajo === 'si' && r.respuesta.recomienda === 'si' ? '✓ lo recomienda' : '✗ no lo recomienda') + ' · ' + esc(r.respuesta.nota) + '★' : 'sin responder'} ${r.respuesta ? '' : waBtn(r.telefono, `Hola ${r.nombre} 👋 ${t.nombre} quiere trabajar con VistoBueno y te puso como referencia. ¿Nos ayudas con 3 respuestas? Toma 30 segundos: ${BASE()}#/ref/${r.token}`, 'Pedir referencia')}</p>`).join('')}
      <div class="acciones"><button class="btn sm" data-auto="${esc(t.id)}" ${t.auto && t.auto.revisado ? '' : 'data-pend="1"'}>Revisar documentos automáticamente</button></div>
      <div class="acciones">${Object.entries(t.documentos || {}).filter(([, v]) => v).map(([k, v]) => `<button class="btn sm ghost" data-doc-ver="${esc(v)}">Ver ${esc(k)}</button>`).join('')}</div>
      <div class="controles">${CONTROLES.map(([k, l]) => `<label class="chk"><input type="checkbox" data-control="${k}" data-id="${esc(t.id)}" ${(t.controles || {})[k] ? 'checked' : ''}> ${esc(l)}</label>`).join('')}</div>
      <div class="acciones">${waBtn(t.telefono, `Hola ${t.nombre}, gracias por registrarte en VistoBueno ✓ Para verificarte, ¿podemos hablar 10 minutos hoy? Ten a mano tu cédula.`, 'Escribirle')}<button class="btn sm" data-ad="admin_verificar" data-id="${esc(t.id)}">Aprobar</button></div></div>`).join('')}` : ''}
    ${(d.lista_espera || []).length ? `<h2>Lista de espera (${d.lista_espera.length})</h2>${d.lista_espera.map(x => `<div class="card fila"><div class="fhead"><b>${esc(x.nombre)}</b> · ${esc(x.zona || x.ciudad)} <span class="estado ${x.tipo === 'cliente' ? 'e-pedido' : 'e-terminado'}">${x.tipo === 'cliente' ? 'Cliente' : 'Profesional'}</span></div><p class="muted">${x.servicio ? `${esc(x.servicio)} · ` : ''}${x.correo ? `${esc(x.correo)} · ` : ''}${esc(x.telefono)} · ${esc(String(x.creado || '').slice(0, 10))}</p>${x.detalle ? `<p>${esc(x.detalle)}</p>` : ''}</div>`).join('')}` : ''}
    <h2>Técnicos verificados</h2>
    ${d.tecnicos.filter(t => t.verificado).map(t => `<div class="card fila"><div class="fhead"><b>${esc(t.nombre)}</b> · ${esc(t.zona)} <span class="estado ${t.verificado ? 'e-pagado' : 'e-pedido'}">${t.verificado ? 'Verificado' : 'Sin verificar'}</span></div><p class="muted">${esc(t.servicios.map(srv).join(' · '))}${t.telefono ? ' · ' + esc(t.telefono) : ''}</p>
      <div class="acciones"><button class="btn sm ghost" data-ad="admin_verificar" data-id="${esc(t.id)}">${t.verificado ? 'Quitar verificación' : 'Marcar verificado'}</button>${waBtn(t.telefono, msgBienvenida(t), 'Mandarle su enlace')}<button class="btn sm ghost" data-copiar="${esc(base + '#/t/' + t.token)}">Copiar enlace del técnico</button></div></div>`).join('') || '<p class="muted">Todavía no hay técnicos verificados.</p>'}
    <details class="card"><summary><b>Agregar técnico</b></summary><form id="ftec" class="form">
      <label>Nombre<input id="tn" required></label><label>WhatsApp<input id="tt" inputmode="tel"></label><label>Zona<input id="tz" value="Caracas"></label>
      <fieldset class="checks">${SERVICIOS.map(s => `<label class="chk"><input type="checkbox" value="${s.id}"> ${esc(s.nombre)}</label>`).join('')}</fieldset>
      <label class="chk"><input type="checkbox" id="tv"> Ya pasó la verificación (cédula, 2 referencias, fotos de 3 trabajos)</label>
      <button class="btn" type="submit">Agregar</button></form></details>
  </main>`;
}

/* ---------------- Registro de técnicos (por pasos) ---------------- */
const PRUEBA = {
  limpieza: [['Limpiando un baño con cloro, ¿qué nunca haces?', ['Abrir la ventana', 'Mezclar el cloro con amoníaco u otros limpiadores', 'Usar guantes']], ['¿En qué orden limpias un cuarto?', ['De arriba hacia abajo: primero el polvo de lo alto y al final el piso', 'Primero el piso y después el polvo de arriba', 'Da igual el orden']], ['Un mueble de madera se limpia con…', ['Agua con cloro', 'Esponja de alambre', 'Un paño apenas húmedo y producto para madera']]],
  mecanica: [['El carro no prende y las luces del tablero casi no encienden. Lo primero que revisas es…', ['El aceite', 'La batería y sus bornes', 'Los cauchos']], ['Antes de cambiarle el aceite al motor…', ['Revisas qué aceite y cuánto lleva ese motor', 'Le echas cualquier aceite que tengas', 'Lo haces con el motor encendido']], ['Para trabajar debajo del carro…', ['Basta con el gato', 'Te metes rápido sin apoyo', 'Usas el gato y además burros o soportes firmes']]],
  ninera: [['Un niño de 2 años se atraganta y no puede toser ni llorar. ¿Qué haces?', ['Le das agua', 'Le haces la maniobra de primeros auxilios para atragantamiento y pides ayuda', 'Lo acuestas a dormir']], ['Los productos de limpieza y las medicinas de la casa…', ['Se guardan fuera del alcance de los niños', 'Se dejan en el piso', 'Da igual dónde estén']], ['Si el niño tiene fiebre alta mientras lo cuidas…', ['Le das cualquier medicina que encuentres', 'No le dices nada a nadie', 'Avisas a los padres de inmediato y sigues lo que te digan']]],
  cuidadora: [['Para que una persona mayor no se caiga en casa…', ['La dejas caminar sola de noche a oscuras', 'Quitas alfombras sueltas, dejas luz de noche y la acompañas al baño', 'Le pides que no camine nunca']], ['Las medicinas de la persona que cuidas…', ['Se dan solo como indicó su familia o su médico, a su hora', 'Se dan cuando tú creas', 'Se duplican si se olvidó una']], ['Si la persona se cae y se queja de un dolor fuerte en la cadera…', ['La levantas rápido de un jalón', 'La dejas así sin avisar', 'No la levantas a la fuerza, la abrigas y llamas a la familia y a emergencias']]],
  electricidad: [['Antes de cambiar un breaker, ¿qué haces primero?', ['Trabajo con cuidado con la corriente puesta', 'Bajo el principal y compruebo que no hay corriente', 'Mojo el tablero para enfriarlo']], ['Un breaker que salta cada vez que prenden el aire suele indicar…', ['Sobrecarga o breaker de menor capacidad', 'Que el aire está muy frío', 'Que falta pintar el tablero']], ['¿Con qué compruebas si un cable tiene tensión?', ['Con una linterna', 'Tocándolo con el dedo', 'Con multímetro o probador de tensión']]],
  tomacorrientes: [['En una instalación de 110 V, el cable de tierra suele ser…', ['Rojo', 'Verde o desnudo', 'Azul']], ['Un tomacorriente que echa chispas al enchufar suele tener…', ['Contactos flojos o quemados', 'Demasiada pintura', 'Exceso de tierra']], ['Antes de abrir un tomacorriente debes…', ['Desenchufar la nevera', 'Nada, es poco voltaje', 'Cortar la corriente de ese circuito']]],
  lavadoras: [['La lavadora llena pero no centrifuga. Una causa común es…', ['Poco jabón', 'Correa, motor o sensor de la tapa', 'Agua muy fría']], ['Si no bota el agua, primero revisas…', ['La bomba de desagüe y el filtro', 'El enchufe del televisor', 'La tapa del jabón']], ['Antes de abrir una lavadora…', ['La pones a centrifugar', 'La llenas de agua', 'La desenchufas y cierras el agua']]],
  aires: [['En el mantenimiento de un split se limpia…', ['Solo el control', 'Filtros, serpentines y bandeja de drenaje', 'Solo la pared']], ['Si el aire gotea dentro de la casa, suele ser…', ['Drenaje tapado o mal nivelado', 'Exceso de frío normal', 'El control sin pilas']], ['Enfría poco y hay hielo en la tubería. Puede ser…', ['Mucho voltaje', 'La hora del día', 'Falta de gas o filtro sucio']]],
  plomeria: [['Antes de cambiar un grifo…', ['Abres toda el agua', 'Cierras la llave de paso', 'Desconectas la luz']], ['Para sellar las roscas de una tubería se usa…', ['Teflón', 'Cinta adhesiva de papel', 'Pega blanca escolar']], ['Una mancha de humedad que crece en la pared suele indicar…', ['Pintura vieja', 'Mucho sol', 'Una fuga en la tubería']]],
  pintura: [['Antes de pintar una pared con hongos o humedad…', ['Se pinta encima directo', 'Se limpia, se trata y se sella', 'Se moja más']], ['En una pared de friso nuevo, antes de la pintura va…', ['Un fondo o sellador', 'Agua con jabón', 'Nada']], ['Antes de pintar se protege…', ['Nada', 'Solo el techo', 'El piso, los muebles y los enchufes']]],
};
const REG = { paso: 1, datos: {}, servicios: [], fotos: [], prueba: {}, docs: {}, refs: [{}, {}] };
/* El registro se guarda en el teléfono (sin los documentos) para seguir donde quedó si cierra la página. */
const hoyISO = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
// El certificado de antecedentes vale si se sacó hace menos de 1 mes (30 días) y no tiene fecha futura.
const antecedentesVigente = f => { if (!/^\d{4}-\d{2}-\d{2}$/.test(f || '')) return false; const dias = (new Date(hoyISO()) - new Date(f)) / 864e5; return dias >= 0 && dias <= 30; };
const REG_KEY = 'vb-registro';
const guardarReg = () => { try { const { docs, retomado, ...resto } = REG; const { cedula, ...datos } = REG.datos; localStorage.setItem(REG_KEY, JSON.stringify({ ...resto, datos })); } catch (e) {} };
const borrarReg = () => { try { localStorage.removeItem(REG_KEY); } catch (e) {} };
(() => { try { const g = JSON.parse(localStorage.getItem(REG_KEY)); if (g && g.paso > 1) Object.assign(REG, g, { docs: {}, paso: Math.min(g.paso, 4), retomado: true }); } catch (e) {} })();
const MIN_REG = [5, 4, 2, 2, 0];
const ANIMO_REG = ['', 'Las fotos de tus trabajos son lo que más convence a un cliente.', 'Son preguntas del día a día del oficio: nada de exámenes raros.', 'Este paso es el que hace que los clientes te abran la puerta.', 'Ya casi: un toque y listo.'];
const PASOS_REG = ['Tus datos', 'Tu oficio', 'Prueba rápida', 'Tu verificación', 'Enviar'];
function vistaRegistro() {
  const p = REG.paso, d = REG.datos;
  if (!d.nombre && CUENTA && CUENTA.nombre) d.nombre = CUENTA.nombre;
  guardarReg();
  const barra = `<div class="pasos-reg"><div class="barra"><i style="width:${(p - 1) / (PASOS_REG.length - 1) * 100}%"></i></div><small>Paso ${p} de ${PASOS_REG.length} · ${PASOS_REG[p - 1]}${MIN_REG[p - 1] ? ' · te faltan unos ' + MIN_REG[p - 1] + ' minutos' : ''}</small></div>`
    + (REG.retomado ? '<p class="animo">✓ Seguimos donde quedaste.</p>' : ANIMO_REG[p - 1] ? `<p class="animo">${esc(ANIMO_REG[p - 1])}</p>` : '');
  REG.retomado = false;
  let cuerpo = '';
  if (p === 1) cuerpo = `<h2>Recibe trabajos con el dinero apartado antes de salir</h2><p class="muted">Toma 5 minutos. Tú pones tu precio y, por nuestro lanzamiento, no te cobramos comisión de servicio: toda la ganancia es 100% tuya.</p>
    <label>Tu nombre y apellido<input id="rn" value="${esc(d.nombre || '')}" autocomplete="name"></label>
    <label>Tu WhatsApp<input id="rt" value="${esc(d.telefono || '')}" inputmode="tel" placeholder="0414 000 0000"></label>
    <label>¿En qué zona trabajas?<input id="rz" value="${esc(d.zona || '')}" placeholder="Ej.: El Paraíso y Montalbán"></label>`;
  if (p === 2) cuerpo = `<h2>¿Qué trabajos haces?</h2><p class="muted">Toca todos los que hagas.</p>
    <div class="chips-sel">${SERVICIOS.map(x => `<button type="button" class="chip-sel ${REG.servicios.includes(x.id) ? 'on' : ''}" data-serv="${x.id}">${esc(x.nombre)}</button>`).join('')}</div>
    <label>¿Cuántos años tienes en el oficio? (opcional)<input id="re" value="${esc(d.experiencia || '')}" placeholder="Ej.: 8 años, sobre todo aires split"></label>
    <div class="subir"><span>📷 Fotos de 3 trabajos tuyos</span><small>${REG.fotos.length ? '✓ ' + REG.fotos.length + ' foto(s)' : 'Toca para elegirlas'}</small><input id="rf" type="file" accept="image/*" multiple></div>
    <div class="fotos mini">${REG.fotos.map(u => `<img src="${esc(safeUrl(u))}" alt="">`).join('')}</div>`;
  if (p === 3) cuerpo = `<h2>Prueba rápida del oficio</h2><p class="muted">Tres preguntas por oficio. Es para mostrarle al cliente que sabes.</p>
    ${REG.servicios.slice(0, 2).map(sv => PRUEBA[sv].map(([q, ops], k) => `<fieldset class="preg"><legend>${esc(q)}</legend>${ops.map((o, i) => `<label class="opc"><input type="radio" name="${sv}-${k}" value="${i}" ${REG.prueba[sv + '-' + k] === i ? 'checked' : ''}> ${esc(o)}</label>`).join('')}</fieldset>`).join('')).join('')}`;
  if (p === 4) {
    const card = (k, t, extra = '') => `<div class="subir ${REG.docs[k] ? 'listo' : ''}"><span>${t}</span><small>${REG.docs[k] ? '✓ Guardado' : 'Toca para subir'}</small><input type="file" data-doc="${k}" ${extra}></div>`;
    cuerpo = `<h2>Tu verificación</h2><p class="muted">Los clientes te abren la puerta de su casa, por eso verificamos a cada técnico. Tus documentos solo los ve el sistema de verificación y nunca salen en tu perfil.</p>
    <label>Número de cédula<input id="rced" value="${esc(d.cedula || '')}" inputmode="numeric" placeholder="12345678"></label>
    ${card('cedula', '🪪 Foto de tu cédula', 'accept="image/*"')}
    ${card('selfie', '🤳 Foto tuya sosteniendo la cédula', 'accept="image/*" capture="user"')}
    ${card('residencia', '🏠 Recibo de servicio o constancia a tu nombre', 'accept="image/*,application/pdf"')}
    ${card('antecedentes', '📄 Certificado de antecedentes penales (sacado hace menos de 1 mes)', 'accept="image/*,application/pdf"')}
    <label>¿Qué día lo sacaste?<input id="rantf" type="date" value="${esc(d.antecedentes_fecha || '')}" max="${hoyISO()}"></label>
    <h3 style="margin-top:14px">Dos clientes que te recomienden</h3><p class="fine">Les mandamos un mensaje corto para confirmar.</p>
    ${[0, 1].map(i => `<div class="row"><label>Nombre<input data-ref="${i}" data-k="nombre" value="${esc(REG.refs[i].nombre || '')}"></label><label>WhatsApp<input data-ref="${i}" data-k="telefono" inputmode="tel" value="${esc(REG.refs[i].telefono || '')}"></label></div>`).join('')}
    <p class="fine" id="docestado"></p>`;
  }
  if (p === 5) cuerpo = `<h2>Último paso</h2><div class="card suave"><p><b>${esc(d.nombre)}</b> · ${esc(d.zona)}</p><p class="muted">${esc(REG.servicios.map(srv).join(' · '))}</p><p class="muted">${Object.keys(REG.docs).length} documentos · ${REG.fotos.length} fotos de trabajos</p></div>
    <label class="chk grande"><input type="checkbox" id="racepto" ${d.acepto ? 'checked' : ''}> Acepto las <a href="#/condiciones-tecnicos" target="_blank">condiciones para técnicos</a> y que VistoBueno verifique mis datos.</label>`;
  return cabecera() + `<main class="wrap narrow">${barra}<form id="freg" class="form" novalidate>${cuerpo}
    <div class="nav-reg">${p > 1 ? '<button type="button" class="btn ghost" id="ratras">Atrás</button>' : ''}<button type="submit" class="btn big" id="rsig">${p < 5 ? 'Seguir' : 'Enviar mi solicitud'}</button></div></form></main>`;
}
function guardarPaso() {
  const v = id => ($(id) ? $(id).value.trim() : undefined);
  if (REG.paso === 1) Object.assign(REG.datos, { nombre: v('#rn'), telefono: v('#rt'), zona: v('#rz') });
  if (REG.paso === 2) REG.datos.experiencia = v('#re');
  if (REG.paso === 3) document.querySelectorAll('.preg input:checked').forEach(r => (REG.prueba[r.name] = +r.value));
  if (REG.paso === 4) { REG.datos.cedula = v('#rced'); REG.datos.antecedentes_fecha = v('#rantf'); document.querySelectorAll('[data-ref]').forEach(i => (REG.refs[+i.dataset.ref][i.dataset.k] = i.value.trim())); }
  if (REG.paso === 5) REG.datos.acepto = $('#racepto').checked;
}
function faltaPaso() {
  const d = REG.datos;
  if (REG.paso === 1 && (!d.nombre || !d.telefono || !d.zona)) return 'Completa tu nombre, tu WhatsApp y tu zona.';
  if (REG.paso === 2 && !REG.servicios.length) return 'Toca al menos un trabajo que hagas.';
  if (REG.paso === 2 && !REG.fotos.length) return 'Sube al menos una foto de un trabajo tuyo.';
  if (REG.paso === 3 && REG.servicios.slice(0, 2).some(sv => PRUEBA[sv].some((_, k) => REG.prueba[sv + '-' + k] === undefined))) return 'Responde todas las preguntas.';
  if (REG.paso === 4 && !d.cedula) return 'Escribe tu número de cédula.';
  if (REG.paso === 4 && !(REG.docs.cedula && REG.docs.selfie && REG.docs.residencia && REG.docs.antecedentes)) return 'Sube la foto de tu cédula, tu foto con la cédula, el comprobante de residencia y tu certificado de antecedentes penales.';
  if (REG.paso === 4 && !antecedentesVigente(d.antecedentes_fecha)) return 'Tu certificado de antecedentes penales debe tener menos de 1 mes. Pon el día en que lo sacaste, o saca uno nuevo.';
  if (REG.paso === 4 && REG.refs.some(r => !r.nombre || !r.telefono)) return 'Pon el nombre y el WhatsApp de dos clientes que te recomienden.';
  if (REG.paso === 5 && !d.acepto) return 'Para enviar hay que aceptar las condiciones.';
  return '';
}
function vistaCondicionesTecnicos() {
  return cabecera() + `<main class="wrap narrow"><h2>Condiciones para técnicos</h2><div class="card"><p class="eyebrow">Borrador de la prueba</p><ol class="cond">
    <li>Tú pones tu precio. VistoBueno solo te sugiere el valor normal del mercado.</li>
    <li>Por nuestro lanzamiento no te cobramos comisión de servicio: toda la ganancia es 100% tuya.</li>
    <li>Te pagamos los materiales al empezar y el resto el día del visto bueno del cliente, o a las 72 horas si no responde.</li>
    <li>Subes fotos de antes y después de cada trabajo.</li>
    <li>Si el cliente reporta algo, vuelves sin costo. Si no hay acuerdo, decidimos con las fotos de los dos en 48 horas.</li>
    <li>Para recibir trabajos necesitas un certificado de antecedentes penales sacado hace menos de 1 mes.</li>
    <li>Aceptas que verifiquemos tu identidad, residencia, referencias y antecedentes. Tus documentos no se muestran en público.</li>
    <li>Tus reseñas son de trabajos pagados por VistoBueno y quedan en tu perfil.</li>
  </ol><p class="fine">Las condiciones definitivas se publican antes del lanzamiento oficial.</p></div><a class="btn" href="#/registro">Volver al registro</a></main>`;
}

/* ---------------- Condiciones ---------------- */
function vistaCondiciones() {
  return cabecera() + `<main class="wrap narrow"><h2>Condiciones de la prueba</h2><div class="card"><ol class="cond">
    <li>Un técnico verificado te manda su propuesta (precio y día). El precio lo pone el técnico; VistoBueno solo le sugiere el valor normal del mercado.</li>
    <li>Si das tu visto bueno para empezar, pagas por Pago Móvil y el dinero queda apartado hasta tu visto bueno final.</li>
    <li>Si hay materiales, se le pasan al técnico al empezar, y el monto lo ves en la propuesta.</li>
    <li>Al terminar, el técnico sube fotos de antes y después. Tienes 72 horas para dar tu visto bueno o avisar si algo quedó mal; si no respondes, se le paga al técnico.</li>
    <li>Si algo quedó mal, el técnico vuelve sin costo. Si no se resuelve, te devolvemos lo que esté apartado en 24 horas.</li>
    <li>Si el trabajo no se hace, te devolvemos todo en 24 horas.</li>
    <li>En esta prueba no cobramos comisión a nadie: pagas solo el precio del técnico.</li>
    <li>Trabajos de hasta 150 $ en esta etapa.</li>
    <li>Cada técnico pasa por controles antes de recibir trabajos: identidad (cédula y foto), teléfono y RIF, residencia, dos referencias llamadas, entrevista y certificado de antecedentes penales sacado hace menos de 1 mes. Al llegar, el técnico te dice tu código de puerta.</li>
    <li>Tus datos solo se usan para tu pedido. Tu teléfono solo lo ve el técnico cuando tu pago está apartado.</li>
    <li>Al terminar te pedimos tu reseña. Solo opina quien pagó el trabajo, y la reseña queda pegada a sus fotos.</li>
  </ol></div><a class="btn" href="#/pedir">Pedir un arreglo</a></main>`;
}

/* Mensajes de WhatsApp listos para mandar desde el panel. */
function msgCliente(p) {
  const link = BASE() + '#/p/' + p.token, total = dinero((+p.precio || 0) + (+p.materiales || 0)), n = p.cliente_nombre;
  return ({
    pedido: `Hola ${n} 👋 Recibimos tu pedido en VistoBueno. En cuanto un técnico verificado mande su propuesta te aviso. Tu seguimiento: ${link}`,
    propuesta: `Hola ${n}, ya tienes la propuesta del técnico: ${total} · ${p.dia}. Si te parece bien, da tu visto bueno para empezar aquí: ${link}`,
    aceptado: `Perfecto ✓ Para apartar el trabajo paga ${total} por Pago Móvil a: [DATOS DE PAGO]. Luego escribe la referencia aquí: ${link}`,
    pago_reportado: `Recibimos tu referencia, la estamos confirmando. Seguimiento: ${link}`,
    apartado: `✓ Pago apartado. ${total} quedan guardados hasta tu visto bueno final. El técnico va el ${p.dia}. Seguimiento: ${link}`,
    en_trabajo: `El técnico ya está trabajando. Cuando termine verás las fotos aquí: ${link}`,
    terminado: `El técnico terminó ✓ Mira las fotos de antes y después y da tu visto bueno final aquí: ${link}`,
    reclamo: `Recibimos tu reclamo. Tu dinero sigue quieto y el técnico vuelve sin costo. Seguimiento: ${link}`,
    finalizado: `✓✓ ¡Gracias por tu visto bueno! ¿Nos dejas tu reseña? Ayuda a otras familias: ${link}`,
    pagado: `✓✓ ¡Gracias por usar VistoBueno! Si no dejaste tu reseña, aquí puedes: ${link}`,
    devuelto: `Te devolvimos tu dinero. Lamentamos que no se hiciera; cuando quieras pides de nuevo: ${BASE()}#/pedir`,
  })[p.estado] || `Tu seguimiento en VistoBueno: ${link}`;
}
function msgTecnico(p, t) {
  const link = BASE() + '#/t/' + t.token;
  return ({
    pedido: `Hola ${t.nombre}, hay un trabajo nuevo de ${srv(p.servicio)} en ${p.zona}. Mándale tu propuesta aquí: ${link}`,
    aceptado: `El cliente aceptó tu propuesta ✓ En cuanto confirme su pago te aviso.`,
    apartado: `✓ Pago apartado para el trabajo de ${srv(p.servicio)}. Cliente: ${p.cliente_nombre} · ${p.cliente_tel}. Al llegar sube las fotos de antes aquí: ${link}`,
    reclamo: `El cliente reportó algo: "${p.reclamo}". Toca volver sin costo y subir fotos nuevas: ${link}`,
    finalizado: `✓✓ El cliente dio el visto bueno final del trabajo de ${srv(p.servicio)}. Hoy te pago ${dinero(p.precio)} por Pago Móvil.`,
    pagado: `✓✓ Te pagué ${dinero(p.precio)} por el trabajo de ${srv(p.servicio)}. ¡Gracias!`,
  })[p.estado] || `Tu enlace de VistoBueno: ${link}`;
}
const msgBienvenida = t => `¡Bienvenido a VistoBueno, ${t.nombre}! ✓ Ya estás verificado. Este es tu enlace para ver trabajos de tu zona y mandar propuestas (guárdalo): ${BASE()}#/t/${t.token}`;

/* ---------------- Referencias (enlace que recibe el cliente que recomienda) ---------------- */
async function vistaReferencia(tk) {
  const r = await store.vb('referencia_ver', { token: tk });
  if (r.respondida) return cabecera() + '<main class="wrap narrow"><div class="card"><h3>✓ Ya respondiste</h3><p class="muted">¡Gracias por ayudarnos!</p></div></main>';
  const sn = (n, t) => `<div class="sino" data-sn="${n}"><button type="button" data-v="si">Sí</button><button type="button" data-v="no">No</button></div>`;
  return cabecera() + `<main class="wrap narrow"><p class="eyebrow">Referencia</p><h2>Hola ${esc(r.nombre)}, ¿nos ayudas con 3 respuestas?</h2>
    <p class="muted">${esc(r.tecnico)} quiere trabajar con VistoBueno (${esc(r.servicios.map(srv).join(', '))}) y te puso como referencia.</p>
    <form id="fref" class="form"><div class="card"><h3>¿${esc(r.tecnico)} hizo un trabajo para ti?</h3>${sn('trabajo')}</div>
    <div class="card"><h3>¿Lo recomendarías a tu familia?</h3>${sn('recomienda')}</div>
    <div class="card"><h3>¿Qué nota le das a su trabajo?</h3><div class="stars" id="stars">${[1, 2, 3, 4, 5].map(n => `<button type="button" data-n="${n}">★</button>`).join('')}</div>
    <label>Algo que quieras contar (opcional)<input id="refc"></label></div>
    <button class="btn big" type="submit">Enviar</button></form></main>`;
}

/* ---------------- Revisión automática de documentos (corre en el panel) ---------------- */
/* Seguridad: cada librería externa lleva su huella; si alguien la cambia en el servidor de origen, el navegador no la ejecuta. */
const HUELLAS = {
  'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.13/dist/face-api.js': 'sha384-5SEinnOIOK1Nl6bzEIWwfXWMg4EaJhN2bXKgrjYC0Bq+fYNZHwhD3ntM92lTHnfL',
  'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.0/dist/tesseract.min.js': 'sha384-1zP4ZOtlk2FXAOiUArpMuWf7INJJKe/ROfYFAVSeUa11DEfXdKWGiPI3dVma2Gt0',
};
const cargarScript = src => new Promise((ok, mal) => { if (document.querySelector(`script[src="${src}"]`)) return ok(); const el = document.createElement('script'); el.src = src; if (HUELLAS[src]) { el.integrity = HUELLAS[src]; el.crossOrigin = 'anonymous'; } el.onload = ok; el.onerror = () => mal(new Error('No se pudo cargar ' + src)); document.head.appendChild(el); });
const FACE = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.13/dist/face-api.js', FACE_MODELOS = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.13/model/';
const TESS = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.0/dist/tesseract.min.js';
const normal = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
async function imagenDe(url) { const img = new Image(); img.crossOrigin = 'anonymous'; img.src = url; await img.decode(); return img; }
let motores = null;
async function prepararMotores() {
  if (motores) return motores;
  await cargarScript(FACE); await cargarScript(TESS);
  await faceapi.nets.ssdMobilenetv1.loadFromUri(FACE_MODELOS);
  await faceapi.nets.faceLandmark68Net.loadFromUri(FACE_MODELOS);
  await faceapi.nets.faceRecognitionNet.loadFromUri(FACE_MODELOS);
  const ocr = await Tesseract.createWorker('spa');
  return (motores = { ocr });
}
async function autoVerificar(t, avisar) {
  const R = {};
  const m = await prepararMotores();
  const url = async k => (t.documentos && t.documentos[k] ? store.verDocumento(t.documentos[k]) : null);
  const esPdf = k => /\.pdf$|^data:application\/pdf/.test((t.documentos || {})[k] || '');
  // 1. Cara: la de la selfie con la de la cédula
  avisar('Comparando la cara de la selfie con la cédula…');
  try {
    const [ced, sel] = await Promise.all([url('cedula'), url('selfie')]);
    const caraDe = async u => { const img = await imagenDe(u); const all = await faceapi.detectAllFaces(img).withFaceLandmarks().withFaceDescriptors(); return all; };
    const fc = await caraDe(ced), fs = await caraDe(sel);
    if (fc.length && fs.length) {
      let mejor = 9; for (const a of fc) for (const b of fs) mejor = Math.min(mejor, faceapi.euclideanDistance(a.descriptor, b.descriptor));
      R.distancia = +mejor.toFixed(3); R.cara = mejor < 0.55;
    } else { R.cara = false; R.nota_cara = 'No se vio una cara clara en ' + (!fc.length ? 'la cédula' : 'la selfie'); }
  } catch (e) { R.cara = false; R.nota_cara = e.message; }
  // 2. Número de cédula leído en la foto
  avisar('Leyendo el número de la cédula…');
  const dig = String(t.cedula || '').replace(/\D/g, '');
  try { const { data } = await m.ocr.recognize(await url('cedula')); const leido = (data.text || '').replace(/[^\d]/g, ''); R.cedula_num = !!dig && leido.includes(dig); }
  catch (e) { R.cedula_num = false; }
  // 3. Residencia: el apellido en el comprobante
  if (esPdf('residencia')) R.nota_residencia = 'Es PDF: revisar a mano';
  else {
    avisar('Leyendo el comprobante de residencia…');
    try { const { data } = await m.ocr.recognize(await url('residencia')); const txt = normal(data.text); const partes = normal(t.nombre).split(/\s+/).filter(p => p.length > 2); R.residencia_nombre = partes.some(p => txt.includes(p)) || (!!dig && txt.replace(/\D/g, '').includes(dig)); }
    catch (e) { R.residencia_nombre = false; }
  }
  // 4. Antecedentes: su cédula y "no registra"
  if (t.documentos && t.documentos.antecedentes && !esPdf('antecedentes')) {
    avisar('Leyendo el certificado de antecedentes…');
    try { const { data } = await m.ocr.recognize(await url('antecedentes')); const txt = normal(data.text); const f = (t.documentos.antecedentes_fecha || '').split('-'); const fechas = f.length === 3 ? [`${f[2]}/${f[1]}/${f[0]}`, `${f[2]}-${f[1]}-${f[0]}`, `${+f[2]}/${+f[1]}/${f[0]}`] : [];
      R.antecedentes_fecha = fechas.some(x => data.text.includes(x)); R.antecedentes_ok = !!dig && txt.replace(/\D/g, '').includes(dig) && /no (registra|posee|presenta)/.test(txt) && R.antecedentes_fecha && antecedentesVigente(t.documentos.antecedentes_fecha); }
    catch (e) { R.antecedentes_ok = false; }
  }
  return R;
}

/* ---------------- Eventos ---------------- */
function enlazar(ruta, param) {
  document.querySelectorAll('[data-chat]').forEach(b => b.onclick = abrirChat);
  document.querySelectorAll('[data-ir]').forEach(a => a.onclick = e => {
    e.preventDefault();
    const ir = () => { const el = document.getElementById(a.dataset.ir); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    if ((location.hash || '').startsWith('#/mis')) ir(); else { location.hash = '#/mis'; setTimeout(ir, 700); }
  });
  const f = $('#fpedir');
  if (f) {
    let subidas = [];
    $('#fotos').onchange = async e => { subidas = await leerFotos(e.target); $('#prev').innerHTML = subidas.map(u => `<img src="${esc(safeUrl(u))}" alt="">`).join(''); };
    const mun = $('#municipio');
    mun.onchange = () => { const otra = mun.value === 'otra'; $('#otraciudad').hidden = !otra; $('#restopedido').hidden = otra; };
    enlazarEspera();
    f.onsubmit = async e => {
      e.preventDefault();
      if (!MUNICIPIOS.some(([v]) => v === mun.value)) return aviso(mun.value === 'otra' ? 'Por ahora solo trabajamos en Caracas.' : 'Elige el municipio donde es el trabajo.');
      const b = f.querySelector('#restopedido button'); b.disabled = true;
      const r = await hacer('crear_pedido', { servicio: $('#servicio').value, descripcion: $('#descripcion').value.trim(), zona: $('#zona').value.trim(), municipio: mun.value, cliente_nombre: $('#nombre').value.trim(), cliente_tel: $('#tel').value.trim(), acepto: $('#acepto').checked, fotos: subidas });
      b.disabled = false;
      if (r) { if (store.modo === 'demo') ultimo.set(r.token); location.hash = '#/p/' + r.token; }
    };
  }
  document.querySelectorAll('[data-a]').forEach(b => b.onclick = async () => {
    b.disabled = true;
    const args = { token: param };
    if (b.dataset.total != null) Object.assign(args, { total: +b.dataset.total, dia: b.dataset.dia });
    const r = await hacer(b.dataset.a, args, () => render());
    if (r === null && b.dataset.total != null) render(); // el técnico cambió la propuesta: se muestra la nueva
    b.disabled = false;
  });
  const fx = $('#fextra'); if (fx) fx.onsubmit = async e => { e.preventDefault(); const r = await hacer('cliente_extra_acepta', { token: param, monto: +fx.dataset.monto, referencia: $('#xref').value.trim() }, () => render()); if (r === null) render(); };
  document.querySelectorAll('[data-tx]').forEach(b => b.onclick = async () => { b.disabled = true; await hacer(b.dataset.tx, { ttoken: param, pedido_id: b.dataset.id }, () => render()); b.disabled = false; });
  const fc = $('#fcuenta');
  if (fc) fc.onsubmit = async e => {
    e.preventDefault(); const b = fc.querySelector('button'); b.disabled = true;
    const cuenta = { banco: fc.banco.value, telefono: fc.telefono.value.trim(), cedula: fc.cedula.value.trim(), titular: fc.titular.value.trim() };
    if (fc.dataset.quien === 'tecnico') await hacer('tecnico_cuenta', { ttoken: param, cuenta }, () => { aviso('Cuenta guardada ✓', 'ok'); render(); });
    else await hacer('cliente_retirar', { cuenta }, () => { aviso('Listo: tu retiro va en camino ✓', 'ok'); render(); });
    b.disabled = false;
  };
  const br = $('#bretirar'); if (br) br.onclick = async () => { br.disabled = true; await hacer('tecnico_retirar', { ttoken: param }, () => { aviso('Listo: tu retiro va en camino ✓', 'ok'); render(); }); br.disabled = false; };
  const ps = $('#psaldo'); if (ps) ps.onclick = async () => { ps.disabled = true; await hacer('cliente_pago_saldo', { token: param }, () => { aviso('Pagado con tu saldo ✓', 'ok'); render(); }); ps.disabled = false; };
  document.querySelectorAll('[data-rt]').forEach(b => b.onclick = async () => {
    const ref = (document.querySelector(`[data-rtref="${b.dataset.id}"]`) || {}).value || '';
    if (b.dataset.rt === 'admin_pagar_retiro' && !ref.trim()) return aviso('Escribe la referencia del Pago Móvil que hiciste.');
    if (b.dataset.rt === 'admin_anular_retiro' && !confirm('¿Anular este retiro? El dinero vuelve a su billetera.')) return;
    b.disabled = true; await hacer(b.dataset.rt, { id: b.dataset.id, referencia: ref.trim() }, () => render()); b.disabled = false;
  });
  document.querySelectorAll('[data-pl]').forEach(b => b.onclick = async () => {
    b.disabled = true; const txt = b.textContent; b.textContent = 'Abriendo el pago…';
    const listo = () => { b.disabled = false; b.textContent = txt; };
    let s; try { s = await store.pagar(param, b.dataset.pl); } catch (e) { aviso(e.message); return listo(); }
    const antes = JSON.stringify(await store.vb('ver_pedido', { token: param }).then(p => [p.estado, p.extra_monto]).catch(() => ''));
    const esperar = async () => {
      b.textContent = 'Confirmando tu pago…';
      for (let i = 0; i < 40; i++) {
        const p = await store.vb('ver_pedido', { token: param }).catch(() => null);
        if (p && JSON.stringify([p.estado, p.extra_monto]) !== antes) { aviso('Pago recibido ✓ Quedó apartado.', 'ok'); return render(); }
        await new Promise(r => setTimeout(r, 3000));
      }
      aviso('Tu pago se está confirmando. Te avisamos apenas entre.', 'ok'); render();
    };
    try {
      await cargarScript('https://cdn.pagolink.co/v1/pagolink.iife.js');
      window.pagolink(s.pk).charge({ sessionId: s.sessionId, onSuccess: esperar, onCancel: listo, onError: e => { aviso((e && e.message) || 'El pago no se completó.'); listo(); } });
    } catch (e) { location.href = s.checkoutUrl; }
  });
  const fp = $('#fpago'); if (fp) fp.onsubmit = async e => { e.preventDefault(); await hacer('cliente_pago', { token: param, referencia: $('#ref').value.trim() }, () => render()); };
  const fr = $('#freclamo'); if (fr) fr.onsubmit = async e => { e.preventDefault(); await hacer('cliente_reclamo', { token: param, texto: $('#rtexto').value.trim() }, () => render()); };
  const fs = $('#fresena');
  if (fs) {
    let nota = 0;
    fs.querySelectorAll('#stars button').forEach(b => b.onclick = () => { nota = +b.dataset.n; fs.querySelectorAll('#stars button').forEach(x => x.classList.toggle('on', +x.dataset.n <= nota)); });
    fs.onsubmit = async e => { e.preventDefault(); await hacer('cliente_resena', { token: param, nota, texto: $('#rstexto').value.trim(), respuestas: { confianza: $('#q1').value, miedo: $('#q2').value, pagaria6: $('#q3').value } }, () => render()); };
  }
  document.querySelectorAll('form[data-f]').forEach(fm => fm.onsubmit = async e => {
    e.preventDefault();
    const b = fm.querySelector('button'); b.disabled = true;
    const args = { ttoken: param, pedido_id: fm.dataset.id };
    if (fm.dataset.f === 'tecnico_propuesta') Object.assign(args, { precio: fm.precio.value, materiales: fm.materiales.value, dia: fm.dia.value.trim(), nota: fm.nota.value.trim() });
    else {
      if (fm.dataset.f === 'tecnico_extra') Object.assign(args, { motivo: fm.motivo.value.trim(), monto: fm.monto.value });
      b.textContent = 'Subiendo fotos…'; args.fotos = await leerFotos(fm.querySelector('input[type=file]'));
    }
    await hacer(fm.dataset.f, args, () => { aviso('Listo ✓', 'ok'); render(); });
    b.disabled = false;
  });
  const fl = $('#flogin'); if (fl) fl.onsubmit = async e => { e.preventDefault(); try { await store.adminEntrar($('#em').value, $('#pw').value); render(); } catch (er) { aviso(er.message); } };
  const fm = $('#fmfa'); if (fm) fm.onsubmit = async e => { e.preventDefault(); try { await store.adminVerificar($('#mfac').value.trim(), window._vbFactor); window._vbFactor = null; render(); } catch (er) { aviso(er.message); } };
  const ms = $('#msalir'); if (ms) ms.onclick = async () => { await store.adminSalir(); render(); };
  document.querySelectorAll('[data-ad]').forEach(b => b.onclick = async () => { b.disabled = true; await hacer(b.dataset.ad, { pedido_id: b.dataset.id, id: b.dataset.id }, () => render()); b.disabled = false; });
  document.querySelectorAll('[data-doc-ver]').forEach(b => b.onclick = async () => { try { const u = await store.verDocumento(b.dataset.docVer); const w = window.open(u, '_blank', 'noopener'); if (!w) location.href = u; } catch (e) { aviso(e.message); } });
  document.querySelectorAll('[data-control]').forEach(c => c.onchange = () => hacer('admin_controles', { id: c.dataset.id, control: c.dataset.control, valor: c.checked }));
  const fref = $('#fref');
  if (fref) {
    const resp = {}; let nota = 0;
    fref.querySelectorAll('.sino').forEach(g => g.querySelectorAll('button').forEach(bt => bt.onclick = () => { resp[g.dataset.sn] = bt.dataset.v; g.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === bt)); }));
    fref.querySelectorAll('#stars button').forEach(bt => bt.onclick = () => { nota = +bt.dataset.n; fref.querySelectorAll('#stars button').forEach(x => x.classList.toggle('on', +x.dataset.n <= nota)); });
    fref.onsubmit = async e => { e.preventDefault(); const r = await hacer('referencia_responder', { token: param, trabajo: resp.trabajo, recomienda: resp.recomienda, nota, comentario: $('#refc').value.trim() }); if (r) $('#app').innerHTML = cabecera() + '<main class="wrap narrow"><div class="card destacado"><h3>✓ ¡Gracias!</h3><p class="muted">Tu respuesta ayuda a que más familias contraten con confianza.</p></div></main>'; };
  }
  const correrAuto = async (id, b) => {
    const d = await store.vb('admin_todo'); const t = d.tecnicos.find(x => x.id === id); if (!t) return;
    const txt = m => { if (b) b.textContent = m; };
    try { const res = await autoVerificar(t, txt); await hacer('admin_auto', { id, resultados: res }); aviso('Revisión automática lista ✓', 'ok'); render(); }
    catch (e) { txt('Revisar documentos automáticamente'); aviso('La revisión automática no pudo correr: ' + e.message); }
  };
  document.querySelectorAll('[data-auto]').forEach(b => b.onclick = () => { b.disabled = true; correrAuto(b.dataset.auto, b); });
  if (ruta === 'admin' && !window.__autoCorrio) {
    window.__autoCorrio = true;
    const pend = Array.from(document.querySelectorAll('[data-auto][data-pend]'));
    (async () => { for (const b of pend) { b.disabled = true; await correrAuto(b.dataset.auto, b); } })();
  }
  document.querySelectorAll('[data-asignar]').forEach(s => s.onchange = () => hacer('admin_asignar', { pedido_id: s.dataset.asignar, tecnico_id: s.value }, () => render()));
  document.querySelectorAll('[data-copiar]').forEach(b => b.onclick = async () => { try { await navigator.clipboard.writeText(b.dataset.copiar); aviso('Copiado ✓', 'ok'); } catch (e) { prompt('Copia esto:', b.dataset.copiar); } });
  const fg = $('#freg');
  if (fg) {
    const rf = $('#rf'); if (rf) rf.onchange = async e => { $('.subir small') && ($('.subir small').textContent = 'Subiendo…'); REG.fotos = REG.fotos.concat(await leerFotos(e.target)).slice(0, 6); guardarPaso(); $('#app').innerHTML = vistaRegistro(); enlazar('registro'); };
    fg.querySelectorAll('[data-serv]').forEach(b => b.onclick = () => { const k = b.dataset.serv; REG.servicios = REG.servicios.includes(k) ? REG.servicios.filter(x => x !== k) : REG.servicios.concat(k); b.classList.toggle('on'); });
    fg.querySelectorAll('input[data-doc]').forEach(inp => inp.onchange = async () => {
      const f = inp.files && inp.files[0]; if (!f) return;
      const box = inp.closest('.subir'); box.querySelector('small').textContent = 'Subiendo…';
      try { REG.docs[inp.dataset.doc] = await store.subirDocumento(f); box.classList.add('listo'); box.querySelector('small').textContent = '✓ Guardado'; }
      catch (er) { box.querySelector('small').textContent = 'Toca para subir'; aviso(er.message); }
    });
    const atras = $('#ratras'); if (atras) atras.onclick = () => { guardarPaso(); REG.paso--; $('#app').innerHTML = vistaRegistro(); enlazar('registro'); window.scrollTo(0, 0); };
    fg.onsubmit = async e => {
      e.preventDefault(); guardarPaso();
      const falta = faltaPaso(); if (falta) return aviso(falta);
      if (REG.paso < 5) { REG.paso++; $('#app').innerHTML = vistaRegistro(); enlazar('registro'); window.scrollTo(0, 0); return; }
      const b = $('#rsig'); b.disabled = true; b.textContent = 'Enviando…';
      const d = REG.datos;
      const r = await hacer('solicitud_tecnico', { invitacion: invitacion(), nombre: d.nombre, telefono: d.telefono, zona: d.zona, servicios: REG.servicios, experiencia: d.experiencia || '', fotos: REG.fotos, cedula: d.cedula, antecedentes_fecha: d.antecedentes_fecha, documentos: REG.docs, prueba: REG.prueba, referencias_lista: REG.refs, acepto: true });
      b.disabled = false; b.textContent = 'Enviar mi solicitud';
      if (r) {
        const nom = (d.nombre || '').split(' ')[0];
        Object.assign(REG, { paso: 1, datos: {}, servicios: [], fotos: [], prueba: {}, docs: {}, refs: [{}, {}] }); borrarReg();
        $('#app').innerHTML = cabecera() + `<main class="wrap narrow"><div class="bienvenida"><span class="ok-grande">✓</span><h2>¡Listo${nom ? ', ' + esc(nom) : ''}! Recibimos tu solicitud</h2></div>
          <div class="card"><p class="eyebrow">Lo que sigue</p><ol class="linea-tiempo"><li data-n="1">Revisamos tus documentos.</li><li data-n="2">Les escribimos a los dos clientes que te recomiendan.</li><li data-n="3">Te avisamos por WhatsApp y empiezas a ver los trabajos de tu zona, con el pago apartado antes de salir.</li></ol></div>
          <a class="btn big" href="#/mis">Ir a mi cuenta</a></main>`;
      }
    };
  }
  ['#csalir', '#csalir2'].forEach(id => { const cs = $(id); if (cs) cs.onclick = async () => { await store.salir(); CUENTA = null; borrarReg(); Object.assign(REG, { paso: 1, datos: {}, servicios: [], fotos: [], prueba: {}, docs: {}, refs: [{}, {}] }); location.hash = '#/'; }; });
  const l2 = $('#lact2'); if (l2) l2.onclick = async () => { l2.disabled = true; try { await store.activarLlave(); aviso('Listo: ya entras con ' + nombreLlave() + ' ✓', 'ok'); render(); } catch (er) { aviso(er.message); l2.disabled = false; } };
  const ft = $('#ftec');
  if (ft) ft.onsubmit = async e => { e.preventDefault(); const servicios = Array.from(ft.querySelectorAll('fieldset input:checked')).map(x => x.value); await hacer('admin_crear_tecnico', { nombre: $('#tn').value.trim(), telefono: $('#tt').value.trim(), zona: $('#tz').value.trim(), servicios, verificado: $('#tv').checked }, () => { aviso('Técnico agregado ✓', 'ok'); render(); }); };
}

iniciar();

/* Service worker: permite instalar VistoBueno como app (y empaquetarla para Google Play). */
if ('serviceWorker' in navigator && location.protocol === 'https:') window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
