/* VistoBueno · app (cliente, técnico y panel). Sin dependencias: rutas por #hash. */
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const srv = id => (SERVICIOS.find(s => s.id === id) || { nombre: id }).nombre;
const fecha = iso => iso ? new Date(iso).toLocaleString('es-VE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
const dinero = n => (n == null ? '' : (+n).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' $');
const safeUrl = u => (typeof u === 'string' && (u.startsWith('https://') || u.startsWith('data:image/'))) ? u : '';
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

async function render() {
  const [, ruta, param] = (location.hash || '#/').split('/');
  const app = $('#app');
  window.scrollTo(0, 0);
  try {
    if (ruta === 'pedir') app.innerHTML = vistaPedir();
    else if (ruta === 'registro') app.innerHTML = vistaRegistro();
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

/* ---------------- Inicio ---------------- */
function vistaInicio() {
  return cabecera(`<a class="toplink" href="#/registro">Soy técnico</a>`) + `
  <main>
    <section class="hero"><div class="wrap">
      <span class="pill">Prueba en Caracas · sin comisión</span>
      <h1>Arréglalo hoy.<br><span>Paga cuando lo veas listo.</span></h1>
      <p class="sub">Un técnico verificado te manda su propuesta. Tu pago queda apartado y solo se le paga cuando das el visto bueno al trabajo terminado.</p>
      <a class="btn big" href="#/pedir">Pide un arreglo</a>
    </div></section>
    <section class="wrap pasos">
      <div><b>1</b><h3>Mandas una foto</h3><p>De lo que se dañó, con tu zona.</p></div>
      <div><b>2</b><h3>Recibes una propuesta</h3><p>El técnico pone su precio y su día.</p></div>
      <div><b>3</b><h3>Das tu visto bueno</h3><p>Pagas y tu plata queda apartada.</p></div>
      <div><b>✓✓</b><h3>Visto bueno final</h3><p>Ves las fotos del trabajo listo y recién ahí se le paga.</p></div>
    </section>
    <section class="wrap"><div class="card suave"><h3>¿Eres técnico?</h3><p class="muted">Recibe trabajos de tu zona con el pago apartado antes de salir. Tú pones tu precio y no pagas comisión.</p><a class="btn" href="#/registro">Quiero trabajar con VistoBueno</a></div>
    <p class="fine"><a href="#/condiciones">Condiciones de la prueba</a></p></section>
  </main>`;
}

/* ---------------- Pedir ---------------- */
function vistaPedir() {
  return cabecera() + `<main class="wrap narrow">
    <h2>¿Qué necesitas arreglar?</h2>
    <form id="fpedir" class="form">
      <label>Servicio<select id="servicio" required>${SERVICIOS.map(s => `<option value="${s.id}">${esc(s.nombre)}</option>`).join('')}</select></label>
      <label>Cuéntanos qué pasa<textarea id="descripcion" rows="3" required placeholder="Ej.: el aire del cuarto enfría poco y gotea"></textarea></label>
      <label>Fotos o capturas (hasta 4)<input id="fotos" type="file" accept="image/*" multiple></label>
      <div id="prev" class="fotos"></div>
      <label>Tu zona<input id="zona" required placeholder="Ej.: El Paraíso, Caracas"></label>
      <label>Tu nombre<input id="nombre" required autocomplete="given-name"></label>
      <label>Tu WhatsApp<input id="tel" required inputmode="tel" placeholder="0414 000 0000"></label>
      <p class="fine">Tu teléfono solo lo ve el técnico cuando tu pago esté apartado.</p>
      <label class="chk"><input type="checkbox" id="acepto" required> Acepto las <a href="#/condiciones" target="_blank">condiciones de la prueba</a></label>
      <button class="btn big" type="submit">Pedir propuestas</button>
    </form>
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
  const total = (+p.precio || 0) + (+p.materiales || 0);
  let accion = '';
  switch (p.estado) {
    case 'pedido': accion = `<div class="card"><h3>Estamos buscando técnico</h3><p class="muted">Un técnico verificado de tu zona te mandará su propuesta (precio y día). Te avisamos por WhatsApp.</p><button class="btn ghost" data-a="cliente_cancela">Cancelar pedido</button></div>`; break;
    case 'propuesta': accion = `<div class="card destacado"><h3>Tienes una propuesta</h3>${tarjetaTecnico(p.tecnico)}${insignias(p.tecnico && p.tecnico.controles)}
      <dl class="dl"><dt>Trabajo</dt><dd>${esc(srv(p.servicio))}</dd><dt>Día</dt><dd>${esc(p.dia)}</dd><dt>Precio del técnico</dt><dd>${dinero(p.precio)}</dd>${p.materiales ? `<dt>Materiales</dt><dd>${dinero(p.materiales)}</dd>` : ''}<dt>Total</dt><dd><b>${dinero(total)}</b></dd><dt>Comisión</dt><dd>0 $ (prueba)</dd></dl>
      ${p.nota_tecnico ? `<p class="nota">“${esc(p.nota_tecnico)}”</p>` : ''}
      <button class="btn big" data-a="cliente_acepta">✓✓ Dar visto bueno para empezar</button>
      <button class="btn ghost" data-a="cliente_rechaza">Prefiero otra propuesta</button></div>`; break;
    case 'aceptado': accion = `<div class="card destacado"><h3>Paga para apartar el trabajo</h3><p>Te mandamos por WhatsApp los datos del Pago Móvil. Paga <b>${dinero(total)}</b> y escribe aquí la referencia.</p>
      <form id="fpago" class="form row"><input id="ref" required placeholder="Referencia del Pago Móvil" inputmode="numeric"><button class="btn" type="submit">Ya pagué</button></form>
      <p class="fine">Tu plata queda apartada hasta tu visto bueno final. Si el trabajo no se hace, te la devolvemos completa.</p></div>`; break;
    case 'pago_reportado': accion = `<div class="card"><h3>Confirmando tu pago</h3><p class="muted">Referencia ${esc(p.pago_ref)}. En cuanto lo veamos, queda apartado y el técnico te escribe.</p></div>`; break;
    case 'apartado': accion = `<div class="card"><h3>✓ Pago apartado</h3><p class="muted">${dinero(total)} guardados hasta tu visto bueno final. El técnico va el ${esc(p.dia)} y te escribe antes de llegar.</p>${tarjetaTecnico(p.tecnico)}${insignias(p.tecnico && p.tecnico.controles)}${p.codigo ? `<div class="codigo"><small>Tu código de puerta</small><b>${esc(p.codigo)}</b><p>El técnico debe decírtelo al llegar. Si no lo sabe, no le abras y escríbenos.</p></div>` : ''}</div>`; break;
    case 'en_trabajo': accion = `<div class="card"><h3>El técnico está trabajando</h3>${fotos(p.fotos_antes)}<p class="muted">Estas son las fotos de antes. Cuando termine verás las de después.</p></div>`; break;
    case 'terminado': accion = `<div class="card destacado"><h3>Trabajo terminado</h3><p class="muted">Antes</p>${fotos(p.fotos_antes)}<p class="muted">Después</p>${fotos(p.fotos_despues)}
      <button class="btn big" data-a="cliente_visto_final">✓✓ Visto bueno final: pagar al técnico</button>
      <details class="reclamo"><summary>Algo quedó mal</summary><form id="freclamo" class="form"><textarea id="rtexto" rows="3" required placeholder="¿Qué quedó mal?"></textarea><button class="btn ghost" type="submit">Avisar y dejar la plata quieta</button></form></details>
      <p class="fine">Si no respondes en 72 horas, se le paga al técnico.</p></div>`; break;
    case 'reclamo': accion = `<div class="card"><h3>Reclamo abierto</h3><p class="muted">“${esc(p.reclamo)}”. Tu plata sigue quieta. El técnico vuelve sin costo; si no se resuelve, te la devolvemos.</p>${p.fotos_despues.length ? fotos(p.fotos_despues) : ''}<button class="btn" data-a="cliente_visto_final">Ya quedó bien: dar visto bueno final</button></div>`; break;
    case 'finalizado': case 'pagado': accion = p.resena ? `<div class="card"><h3>✓✓ ¡Gracias!</h3><p class="muted">Dejaste ${estrellas(p.resena.nota)}. Tu reseña ayuda a otras familias a elegir.</p><a class="btn" href="#/pedir">Pedir otro arreglo</a></div>` : `<div class="card destacado"><h3>✓✓ Visto bueno final</h3><p>Le pagamos al técnico. ¿Cómo te fue?</p>
      <form id="fresena" class="form"><div class="stars" id="stars">${[1, 2, 3, 4, 5].map(n => `<button type="button" data-n="${n}">★</button>`).join('')}</div>
      <textarea id="rstexto" rows="3" placeholder="Cuéntales a otros cómo trabajó"></textarea>
      <label>¿Qué te dio más confianza?<input id="q1"></label><label>¿Qué te costó o te dio miedo?<input id="q2"></label>
      <label>¿Pagarías 6% por esta protección la próxima vez?<select id="q3"><option value="">Elige</option><option>Sí</option><option>No</option><option>Depende</option></select></label>
      <button class="btn big" type="submit">Enviar reseña</button></form></div>`; break;
    case 'devuelto': accion = `<div class="card"><h3>Te devolvimos tu plata</h3><p class="muted">Lamentamos que no se hiciera. Puedes pedir de nuevo cuando quieras.</p><a class="btn" href="#/pedir">Pedir de nuevo</a></div>`; break;
    case 'cancelado': accion = `<div class="card"><h3>Pedido cancelado</h3><a class="btn" href="#/pedir">Pedir otro arreglo</a></div>`; break;
  }
  return cabecera() + `<main class="wrap narrow">
    <p class="eyebrow">${esc(srv(p.servicio))} · ${esc(p.zona)}</p>
    <h2>${esc(ESTADOS[p.estado] || p.estado)}</h2>
    ${linea(p.estado)}
    ${accion}
    <div class="card suave"><h3>Tu pedido</h3><p>${esc(p.descripcion)}</p>${fotos(p.fotos_pedido)}
      <ul class="hist">${(p.historial || []).slice().reverse().map(h => `<li><span>${fecha(h.t)}</span>${esc(h.texto)}</li>`).join('')}</ul></div>
    <p class="fine">Guarda este enlace: es tu seguimiento.</p>
  </main>`;
}

/* ---------------- Técnico ---------------- */
async function vistaTecnico(tt) {
  if (!tt) throw new Error('Abre el enlace que te mandamos por WhatsApp.');
  const d = await store.vb('tecnico_panel', { ttoken: tt });
  const t = d.tecnico;
  const tarjeta = p => {
    const total = (+p.precio || 0) + (+p.materiales || 0);
    let act = '';
    if (p.estado === 'pedido') act = formPropuesta(p);
    else if (p.estado === 'propuesta') act = `<p class="muted">Esperando el visto bueno del cliente.</p>`;
    else if (['aceptado', 'pago_reportado'].includes(p.estado)) act = `<p class="muted">El cliente aceptó. Esperando que su pago quede apartado.</p>`;
    else if (p.estado === 'apartado') act = `<p class="ok">✓ Pago apartado (${dinero(total)}). Cliente: ${esc(p.cliente_nombre)} · ${esc(p.cliente_tel)}</p>${p.codigo ? `<div class="codigo"><small>Código de puerta</small><b>${esc(p.codigo)}</b><p>Díselo al cliente al llegar: así sabe que eres tú.</p></div>` : ''}
      <form class="form" data-f="tecnico_inicio" data-id="${esc(p.id)}"><label>Al llegar, fotos de antes<input type="file" accept="image/*" multiple capture="environment" required></label><button class="btn" type="submit">Empezar el trabajo</button></form>`;
    else if (['en_trabajo', 'reclamo'].includes(p.estado)) act = `${p.estado === 'reclamo' ? `<p class="warn">Reclamo: “${esc(p.reclamo)}”. Vuelve sin costo y sube fotos nuevas.</p>` : ''}
      <form class="form" data-f="tecnico_termina" data-id="${esc(p.id)}"><label>Fotos del trabajo terminado<input type="file" accept="image/*" multiple capture="environment" required></label><button class="btn" type="submit">Terminé: mandar fotos al cliente</button></form>`;
    else if (p.estado === 'terminado') act = `<p class="muted">Esperando el visto bueno final (máximo 72 horas).</p>`;
    else if (p.estado === 'finalizado') act = `<p class="ok">✓✓ Visto bueno final. Te pagamos hoy por ${esc(t.cobro || 'Pago Móvil')}: ${dinero(p.precio)}.</p>`;
    else if (p.estado === 'pagado') act = `<p class="ok">✓✓ Cobrado: ${dinero(p.precio)}.</p>`;
    return `<div class="card"><p class="eyebrow">${esc(srv(p.servicio))} · ${esc(p.zona)} · ${esc(ESTADOS[p.estado])}</p><p>${esc(p.descripcion)}</p>${fotos(p.fotos_pedido)}${act}</div>`;
  };
  return cabecera(`<span class="toplink">Técnico</span>`) + `<main class="wrap narrow">
    <div class="card suave">${tarjetaTecnico(t)}<p class="fine">Tú pones el precio y lo cobras completo. En la prueba no cobramos comisión.</p></div>
    ${t.verificado ? '' : '<div class="card destacado"><h3>Tu cuenta está en revisión</h3><p class="muted">Estamos verificando tus datos. Cuando estés verificado vas a ver aquí los trabajos de tu zona.</p></div>'}
    <h2>Trabajos nuevos en tu zona</h2>
    ${d.abiertos.length ? d.abiertos.map(p => `<div class="card"><p class="eyebrow">${esc(srv(p.servicio))} · ${esc(p.zona)} · ${fecha(p.creado)}</p><p>${esc(p.descripcion)}</p>${fotos(p.fotos_pedido)}${formPropuesta(p)}</div>`).join('') : '<p class="muted">Ahora no hay trabajos nuevos. Te avisamos por WhatsApp.</p>'}
    <h2>Mis trabajos</h2>
    ${d.mios.length ? d.mios.slice().reverse().map(tarjeta).join('') : '<p class="muted">Todavía no tienes trabajos.</p>'}
  </main>`;
}
function formPropuesta(p) {
  const s = SERVICIOS.find(x => x.id === p.servicio);
  return `<form class="form" data-f="tecnico_propuesta" data-id="${esc(p.id)}">
    <p class="sug">Valor normal del mercado: ${esc(s ? s.sugerido : '—')}</p>
    <div class="row"><label>Tu precio ($)<input name="precio" type="number" min="1" step="0.5" required></label><label>Materiales ($)<input name="materiales" type="number" min="0" step="0.5" value="0"></label></div>
    <label>Día y hora<input name="dia" required placeholder="Ej.: jueves entre 9 y 11 am"></label>
    <label>Nota para el cliente (opcional)<input name="nota" placeholder="Ej.: incluye limpieza del filtro"></label>
    <button class="btn" type="submit">Mandar propuesta</button></form>`;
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
  if (store.modo === 'real' && !(await store.adminSesion())) {
    return cabecera() + `<main class="wrap narrow"><h2>Panel</h2><form id="flogin" class="form"><label>Correo<input id="em" type="email" required autocomplete="username"></label><label>Clave<input id="pw" type="password" required autocomplete="current-password"></label><button class="btn" type="submit">Entrar</button></form></main>`;
  }
  const d = await store.vb('admin_todo');
  const tec = id => d.tecnicos.find(t => t.id === id);
  const base = location.href.split('#')[0];
  const cuenta = e => d.pedidos.filter(p => p.estado === e).length;
  const apartado = d.pedidos.filter(p => ['apartado', 'en_trabajo', 'terminado', 'reclamo', 'finalizado'].includes(p.estado)).reduce((s, p) => s + (+p.precio || 0) + (+p.materiales || 0), 0);
  const fila = p => {
    const vencido = p.estado === 'terminado' && (Date.now() - Date.parse(p.terminado)) / 36e5 >= 72;
    const botones = [
      p.estado === 'pedido' ? `<select data-asignar="${esc(p.id)}"><option value="">Asignar técnico…</option>${d.tecnicos.filter(t => t.servicios.includes(p.servicio)).map(t => `<option value="${esc(t.id)}" ${p.tecnico_id === t.id ? 'selected' : ''}>${esc(t.nombre)}</option>`).join('')}</select>` : '',
      ['pago_reportado', 'aceptado'].includes(p.estado) ? `<button class="btn sm" data-ad="admin_confirmar_pago" data-id="${esc(p.id)}">Confirmar pago apartado</button>` : '',
      (p.estado === 'finalizado' || vencido) ? `<button class="btn sm" data-ad="admin_pagar_tecnico" data-id="${esc(p.id)}">Pagué al técnico</button>` : '',
      ['apartado', 'en_trabajo', 'terminado', 'reclamo', 'pago_reportado'].includes(p.estado) ? `<button class="btn sm ghost" data-ad="admin_devolver" data-id="${esc(p.id)}">Devolver al cliente</button>` : '',
    ].join('');
    return `<div class="card fila"><div class="fhead"><b>${esc(srv(p.servicio))}</b> · ${esc(p.zona)} <span class="estado e-${esc(p.estado)}">${esc(ESTADOS[p.estado])}${vencido ? ' · 72 h cumplidas' : ''}</span></div>
      <p class="muted">${esc(p.cliente_nombre)} · ${esc(p.cliente_tel)} · ${fecha(p.creado)}${p.tecnico_id ? ' · ' + esc((tec(p.tecnico_id) || {}).nombre || '') : ''}${p.precio ? ' · ' + dinero((+p.precio) + (+p.materiales || 0)) : ''}${p.pago_ref ? ' · ref ' + esc(p.pago_ref) : ''}</p>
      <div class="acciones">${botones}${waBtn(p.cliente_tel, msgCliente(p), 'WhatsApp al cliente')}${p.tecnico_id && tec(p.tecnico_id) ? waBtn(tec(p.tecnico_id).telefono, msgTecnico(p, tec(p.tecnico_id)), 'WhatsApp al técnico') : ''}${p.estado === 'pedido' && !p.tecnico_id ? d.tecnicos.filter(t => t.verificado && t.servicios.includes(p.servicio)).map(t => waBtn(t.telefono, msgTecnico(p, t), 'Avisar a ' + t.nombre.split(' ')[0])).join('') : ''}<button class="btn sm ghost" data-copiar="${esc(base + '#/p/' + p.token)}">Copiar enlace del cliente</button></div></div>`;
  };
  return cabecera(`<span class="toplink">Panel</span>`) + `<main class="wrap">
    <div class="kpis"><div><b>${cuenta('pedido') + cuenta('propuesta')}</b><small>Por cerrar</small></div><div><b>${cuenta('pago_reportado')}</b><small>Pagos por confirmar</small></div><div><b>${dinero(apartado)}</b><small>Plata apartada</small></div><div><b>${cuenta('finalizado') + cuenta('pagado')}</b><small>Con visto bueno / meta 30</small></div></div>
    <h2>Pedidos</h2>
    ${d.pedidos.length ? d.pedidos.slice().reverse().map(fila).join('') : '<p class="muted">Todavía no hay pedidos.</p>'}
    ${d.tecnicos.some(t => !t.verificado) ? `<h2>Solicitudes de técnicos</h2>${d.tecnicos.filter(t => !t.verificado).map(t => `<div class="card fila"><div class="fhead"><b>${esc(t.nombre)}</b> · ${esc(t.zona)} <span class="estado e-terminado">Por verificar</span></div>
      <p class="muted">${esc(t.servicios.map(srv).join(' · '))} · ${esc(t.telefono)}</p>${t.experiencia ? `<p>${esc(t.experiencia)}</p>` : ''}${t.referencias ? `<p class="muted">Referencias: ${esc(t.referencias)}</p>` : ''}${fotos(t.fotos, 'mini')}
      ${t.cedula ? `<p class="muted">Cédula ${esc(t.cedula)}${t.rif ? ' · RIF ' + esc(t.rif) : ''}</p>` : ''}
      <div class="acciones">${Object.entries(t.documentos || {}).filter(([, v]) => v).map(([k, v]) => `<button class="btn sm ghost" data-doc-ver="${esc(v)}">Ver ${esc(k)}</button>`).join('')}</div>
      <div class="controles">${CONTROLES.map(([k, l]) => `<label class="chk"><input type="checkbox" data-control="${k}" data-id="${esc(t.id)}" ${(t.controles || {})[k] ? 'checked' : ''}> ${esc(l)}</label>`).join('')}</div>
      <div class="acciones">${waBtn(t.telefono, `Hola ${t.nombre}, gracias por registrarte en VistoBueno ✓ Para verificarte, ¿podemos hablar 10 minutos hoy? Ten a mano tu cédula.`, 'Escribirle')}<button class="btn sm" data-ad="admin_verificar" data-id="${esc(t.id)}">Aprobar</button></div></div>`).join('')}` : ''}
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

/* ---------------- Registro de técnicos ---------------- */
function vistaRegistro() {
  return cabecera() + `<main class="wrap narrow">
    <p class="eyebrow">Para técnicos</p>
    <h2>Recibe trabajos con el pago apartado antes de salir</h2>
    <p class="muted">Tú pones tu precio y lo cobras completo el mismo día que el cliente da el visto bueno. En la prueba no cobramos comisión.</p>
    <form id="freg" class="form">
      <label>Tu nombre y apellido<input id="rn" required autocomplete="name"></label>
      <label>Tu WhatsApp<input id="rt" required inputmode="tel" placeholder="0414 000 0000"></label>
      <label>Zona donde trabajas<input id="rz" required placeholder="Ej.: Caracas, El Paraíso y Montalbán"></label>
      <fieldset class="checks">${SERVICIOS.map(x => `<label class="chk"><input type="checkbox" value="${x.id}"> ${esc(x.nombre)}</label>`).join('')}</fieldset>
      <label>¿Cuántos años tienes en el oficio y qué haces?<textarea id="re" rows="3"></textarea></label>
      <label>Dos clientes que te recomienden (nombre y teléfono)<textarea id="rr" rows="2"></textarea></label>
      <label>Fotos de 3 trabajos tuyos<input id="rf" type="file" accept="image/*" multiple></label>
      <div id="rprev" class="fotos"></div>
      <div class="card suave"><h3>Tu verificación</h3><p class="muted">Los clientes te abren la puerta de su casa: por eso verificamos a cada técnico. Tus documentos solo los ve el equipo de verificación de VistoBueno y nunca se muestran en tu perfil.</p>
        <label>Número de cédula<input id="rced" required inputmode="numeric" placeholder="V-12.345.678"></label>
        <label>RIF (si lo tienes)<input id="rrif" placeholder="V-12345678-9"></label>
        <label>Foto de tu cédula (por delante)<input type="file" data-doc="cedula" accept="image/*,application/pdf" required></label>
        <label>Foto tuya sosteniendo la cédula<input type="file" data-doc="selfie" accept="image/*" capture="user" required></label>
        <label>Comprobante de residencia (constancia o un recibo de servicio a tu nombre)<input type="file" data-doc="residencia" accept="image/*,application/pdf" required></label>
        <label>Certificado de antecedentes penales (si ya lo tienes; si no, te ayudamos a sacarlo)<input type="file" data-doc="antecedentes" accept="image/*,application/pdf"></label>
        <p class="fine" id="docestado"></p>
      </div>
      <p class="fine">Después te llamamos 10 minutos y llamamos a tus referencias. Cuando estés verificado te mandamos tu enlace por WhatsApp.</p>
      <button class="btn big" type="submit">Enviar mi solicitud</button>
    </form>
  </main>`;
}

/* ---------------- Condiciones ---------------- */
function vistaCondiciones() {
  return cabecera() + `<main class="wrap narrow"><h2>Condiciones de la prueba</h2><div class="card"><ol class="cond">
    <li>Un técnico verificado te manda su propuesta (precio y día). El precio lo pone el técnico; VistoBueno solo le sugiere el valor normal del mercado.</li>
    <li>Si das tu visto bueno para empezar, pagas por Pago Móvil y la plata queda apartada hasta tu visto bueno final.</li>
    <li>Si hay materiales, se le pasan al técnico al empezar, y el monto lo ves en la propuesta.</li>
    <li>Al terminar, el técnico sube fotos de antes y después. Tienes 72 horas para dar tu visto bueno o avisar si algo quedó mal; si no respondes, se le paga al técnico.</li>
    <li>Si algo quedó mal, el técnico vuelve sin costo. Si no se resuelve, te devolvemos lo que esté apartado en 24 horas.</li>
    <li>Si el trabajo no se hace, te devolvemos todo en 24 horas.</li>
    <li>En esta prueba no cobramos comisión a nadie: pagas solo el precio del técnico.</li>
    <li>Trabajos de hasta 150 $ en esta etapa.</li>
    <li>Cada técnico pasa por controles antes de recibir trabajos: identidad (cédula y foto), teléfono y RIF, residencia, dos referencias llamadas y entrevista; el certificado de antecedentes penales lo trae en sus primeros 30 días. Al llegar, el técnico te dice tu código de puerta.</li>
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
    reclamo: `Recibimos tu reclamo. Tu plata sigue quieta y el técnico vuelve sin costo. Seguimiento: ${link}`,
    finalizado: `✓✓ ¡Gracias por tu visto bueno! ¿Nos dejas tu reseña? Ayuda a otras familias: ${link}`,
    pagado: `✓✓ ¡Gracias por usar VistoBueno! Si no dejaste tu reseña, aquí puedes: ${link}`,
    devuelto: `Te devolvimos tu plata. Lamentamos que no se hiciera; cuando quieras pides de nuevo: ${BASE()}#/pedir`,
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

/* ---------------- Eventos ---------------- */
function enlazar(ruta, param) {
  const f = $('#fpedir');
  if (f) {
    let subidas = [];
    $('#fotos').onchange = async e => { subidas = await leerFotos(e.target); $('#prev').innerHTML = subidas.map(u => `<img src="${esc(safeUrl(u))}" alt="">`).join(''); };
    f.onsubmit = async e => {
      e.preventDefault();
      const b = f.querySelector('button'); b.disabled = true;
      const r = await hacer('crear_pedido', { servicio: $('#servicio').value, descripcion: $('#descripcion').value.trim(), zona: $('#zona').value.trim(), cliente_nombre: $('#nombre').value.trim(), cliente_tel: $('#tel').value.trim(), acepto: $('#acepto').checked, fotos: subidas });
      b.disabled = false;
      if (r) { if (store.modo === 'demo') ultimo.set(r.token); location.hash = '#/p/' + r.token; }
    };
  }
  document.querySelectorAll('[data-a]').forEach(b => b.onclick = async () => { b.disabled = true; await hacer(b.dataset.a, { token: param }, () => render()); b.disabled = false; });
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
    else { b.textContent = 'Subiendo fotos…'; args.fotos = await leerFotos(fm.querySelector('input[type=file]')); }
    await hacer(fm.dataset.f, args, () => { aviso('Listo ✓', 'ok'); render(); });
    b.disabled = false;
  });
  const fl = $('#flogin'); if (fl) fl.onsubmit = async e => { e.preventDefault(); try { await store.adminEntrar($('#em').value, $('#pw').value); render(); } catch (er) { aviso(er.message); } };
  document.querySelectorAll('[data-ad]').forEach(b => b.onclick = async () => { b.disabled = true; await hacer(b.dataset.ad, { pedido_id: b.dataset.id, id: b.dataset.id }, () => render()); b.disabled = false; });
  document.querySelectorAll('[data-doc-ver]').forEach(b => b.onclick = async () => { try { const u = await store.verDocumento(b.dataset.docVer); const w = window.open(u, '_blank', 'noopener'); if (!w) location.href = u; } catch (e) { aviso(e.message); } });
  document.querySelectorAll('[data-control]').forEach(c => c.onchange = () => hacer('admin_controles', { id: c.dataset.id, control: c.dataset.control, valor: c.checked }));
  document.querySelectorAll('[data-asignar]').forEach(s => s.onchange = () => hacer('admin_asignar', { pedido_id: s.dataset.asignar, tecnico_id: s.value }, () => render()));
  document.querySelectorAll('[data-copiar]').forEach(b => b.onclick = async () => { try { await navigator.clipboard.writeText(b.dataset.copiar); aviso('Enlace copiado ✓', 'ok'); } catch (e) { prompt('Copia este enlace:', b.dataset.copiar); } });
  const fg = $('#freg');
  if (fg) {
    let subidas = [];
    $('#rf').onchange = async e => { subidas = await leerFotos(e.target); $('#rprev').innerHTML = subidas.map(u => `<img src="${esc(safeUrl(u))}" alt="">`).join(''); };
    const docs = {};
    fg.querySelectorAll('input[data-doc]').forEach(inp => inp.onchange = async () => {
      const f = inp.files && inp.files[0]; if (!f) return;
      $('#docestado').textContent = 'Subiendo documento…';
      try { docs[inp.dataset.doc] = await store.subirDocumento(f); $('#docestado').textContent = '✓ Documento guardado'; }
      catch (er) { $('#docestado').textContent = ''; aviso(er.message); }
    });
    fg.onsubmit = async e => {
      e.preventDefault(); const b = fg.querySelector('button[type=submit]'); b.disabled = true;
      const servicios = Array.from(fg.querySelectorAll('fieldset input:checked')).map(x => x.value);
      const r = await hacer('solicitud_tecnico', { nombre: $('#rn').value.trim(), telefono: $('#rt').value.trim(), zona: $('#rz').value.trim(), servicios, experiencia: $('#re').value.trim(), referencias: $('#rr').value.trim(), fotos: subidas, cedula: $('#rced').value.trim(), rif: $('#rrif').value.trim(), documentos: docs });
      b.disabled = false;
      if (r) $('#app').innerHTML = cabecera() + '<main class="wrap narrow"><div class="card destacado"><h3>✓ Recibimos tu solicitud</h3><p class="muted">Te escribimos por WhatsApp en estos días para una llamada corta. Cuando estés verificado te mandamos tu enlace para ver trabajos.</p><a class="btn" href="#/">Volver al inicio</a></div></main>';
    };
  }
  const ft = $('#ftec');
  if (ft) ft.onsubmit = async e => { e.preventDefault(); const servicios = Array.from(ft.querySelectorAll('fieldset input:checked')).map(x => x.value); await hacer('admin_crear_tecnico', { nombre: $('#tn').value.trim(), telefono: $('#tt').value.trim(), zona: $('#tz').value.trim(), servicios, verificado: $('#tv').checked }, () => { aviso('Técnico agregado ✓', 'ok'); render(); }); };
}

iniciar();
