/* VistoBueno · capa de datos.
   Dos motores con la misma interfaz:
   - LocalStore: modo demo, todo en el navegador (localStorage). Sirve para probar el flujo sin cuentas.
   - SupabaseStore: modo real, base de datos gratis en Supabase (ver supabase.sql y config.js).
   Toda acción pasa por vb(accion, args) para que las reglas vivan en un solo lugar. */

const SERVICIOS = [
  { id: 'electricidad', nombre: 'Electricidad', sugerido: 'Breaker que se dispara 15–20 $ · revisión de tablero ~35 $' },
  { id: 'tomacorrientes', nombre: 'Tomacorrientes e interruptores', sugerido: '8–12 $ por punto, materiales aparte' },
  { id: 'lavadoras', nombre: 'Lavadoras', sugerido: 'Visita 10 $ · reparación general ~70 $, piezas aparte' },
  { id: 'aires', nombre: 'Aire acondicionado', sugerido: 'Mantenimiento 20–40 $ · carga de gas 60–80 $ · instalación 180–350 $' },
  { id: 'plomeria', nombre: 'Plomería', sugerido: 'Grifería 20–30 $ · fuga 100–150 $' },
  { id: 'pintura', nombre: 'Pintura', sugerido: '20–25 $ por habitación (2,5–4 $/m²), materiales aparte' },
  { id: 'limpieza', nombre: 'Limpieza del hogar', sugerido: '' },
  { id: 'mecanica', nombre: 'Mecánica a domicilio', sugerido: '' },
  { id: 'ninera', nombre: 'Niñera', sugerido: '' },
  { id: 'cuidadora', nombre: 'Cuidado de adultos mayores', sugerido: '' },
];

const ESTADOS = {
  pedido: 'Buscando técnico',
  propuesta: 'Propuesta recibida',
  aceptado: 'Esperando tu pago',
  pago_reportado: 'Confirmando tu pago',
  apartado: 'Pago apartado',
  en_trabajo: 'Trabajo en curso',
  terminado: 'Trabajo terminado',
  reclamo: 'Reclamo abierto',
  finalizado: 'Visto bueno final',
  pagado: 'Técnico pagado',
  devuelto: 'Dinero devuelto',
  cancelado: 'Cancelado',
};

const TOPE_TEST = 150; // $ por trabajo en la prueba
const HORAS_LIBERACION = 72;

function token(n = 20) {
  const a = new Uint8Array(n);
  crypto.getRandomValues(a);
  return Array.from(a, b => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
}
const ahora = () => new Date().toISOString();

/* Reglas del negocio, iguales en los dos motores (en Supabase están repetidas en SQL). */
function aplicar(db, accion, a) {
  const P = id => db.pedidos.find(p => p.id === id);
  const PT = t => db.pedidos.find(p => p.token === t);
  const T = t => db.tecnicos.find(x => x.token === t);
  const err = m => { throw new Error(m); };
  const hist = (p, texto) => (p.historial = p.historial || []).push({ t: ahora(), texto });
  const publicoTecnico = tec => tec && {
    id: tec.id, nombre: tec.nombre, servicios: tec.servicios, zona: tec.zona, verificado: tec.verificado, controles: tec.controles || {},
    trabajos: db.pedidos.filter(p => p.tecnico_id === tec.id && ['finalizado', 'pagado'].includes(p.estado)).length,
    nota: (() => { const r = db.resenas.filter(r => r.tecnico_id === tec.id && r.de === 'cliente'); return r.length ? +(r.reduce((s, x) => s + x.nota, 0) / r.length).toFixed(1) : null; })(),
  };
  const vistaCliente = p => ({ ...p, cliente_tel: undefined, tecnico: publicoTecnico(db.tecnicos.find(t => t.id === p.tecnico_id)), resena: db.resenas.find(r => r.pedido_id === p.id && r.de === 'cliente') || null });

  switch (accion) {
    /* ---------- cliente ---------- */
    case 'crear_pedido': {
      if (!a.servicio || !a.descripcion || !a.zona || !a.cliente_nombre || !a.cliente_tel) err('Faltan datos del pedido.');
      if (!a.acepto) err('Para pedir hay que aceptar las condiciones de la prueba.');
      if (!['Libertador', 'Chacao', 'Baruta', 'Sucre', 'El Hatillo'].includes(a.municipio)) err('Por ahora solo trabajamos en Caracas. Pronto llegamos a tu ciudad.');
      a = { ...a, zona: a.zona + ', ' + a.municipio + ', Caracas' };
      const p = { id: token(10), token: token(), creado: ahora(), estado: 'pedido', servicio: a.servicio, descripcion: a.descripcion, zona: a.zona,
        cliente_nombre: a.cliente_nombre, cliente_tel: a.cliente_tel, acepto: true, fotos_pedido: a.fotos || [], fotos_antes: [], fotos_despues: [], historial: [] };
      hist(p, 'Pedido creado');
      db.pedidos.push(p);
      return { id: p.id, token: p.token };
    }
    case 'ver_pedido': { const p = PT(a.token); if (!p) err('No encontramos ese pedido.'); return vistaCliente(p); }
    case 'cliente_acepta': { const p = PT(a.token); if (!p || p.estado !== 'propuesta') err('Esta propuesta ya no se puede aceptar.'); if (('total' in a && +a.total !== (+p.precio || 0) + (+p.materiales || 0)) || ('dia' in a && a.dia !== p.dia)) err('El técnico acaba de cambiar su propuesta: revísala antes de dar tu visto bueno.'); p.estado = 'aceptado'; p.aceptado = ahora(); hist(p, 'Visto bueno para empezar'); return vistaCliente(p); }
    case 'cliente_rechaza': { const p = PT(a.token); if (!p || p.estado !== 'propuesta') err('Esta propuesta ya no está abierta.'); p.estado = 'pedido'; p.precio = null; p.dia = null; p.materiales = null; p.tecnico_id = null; hist(p, 'Propuesta rechazada: buscamos otro técnico'); return vistaCliente(p); }
    case 'cliente_pago': { const p = PT(a.token); if (!p || p.estado !== 'aceptado') err('Todavía no toca pagar.'); if (!a.referencia) err('Escribe la referencia del Pago Móvil.'); p.estado = 'pago_reportado'; p.pago_ref = a.referencia; hist(p, 'Cliente reportó su pago'); return vistaCliente(p); }
    case 'cliente_extra_acepta': { const p = PT(a.token); if (!p || !p.extra || p.extra.estado !== 'pendiente' || !['apartado', 'en_trabajo'].includes(p.estado)) err('No hay trabajo extra por aprobar.'); if (!a.referencia) err('Escribe la referencia del Pago Móvil.'); Object.assign(p.extra, { estado: 'pago_reportado', ref: a.referencia }); hist(p, `Trabajo extra aprobado: cliente reportó el pago de ${p.extra.monto} $`); return vistaCliente(p); }
    case 'cliente_extra_rechaza': { const p = PT(a.token); if (!p || !p.extra || p.extra.estado !== 'pendiente') err('No hay trabajo extra por responder.'); p.extra.estado = 'rechazado'; hist(p, 'Trabajo extra no aprobado: se hace lo acordado'); return vistaCliente(p); }
    case 'cliente_visto_final': { const p = PT(a.token); if (!p || !['terminado', 'reclamo'].includes(p.estado)) err('El trabajo todavía no está terminado.'); p.estado = 'finalizado'; p.visto_final = ahora(); hist(p, 'Visto bueno final ✓✓'); return vistaCliente(p); }
    case 'cliente_reclamo': { const p = PT(a.token); if (!p || p.estado !== 'terminado') err('Solo se reclama un trabajo terminado.'); if (!a.texto) err('Cuéntanos qué quedó mal.'); p.estado = 'reclamo'; p.reclamo = a.texto; hist(p, 'Reclamo: ' + a.texto); return vistaCliente(p); }
    case 'cliente_cancela': { const p = PT(a.token); if (!p || !['pedido', 'propuesta', 'aceptado'].includes(p.estado)) err('Ya no se puede cancelar desde aquí: escríbenos.'); p.estado = 'cancelado'; hist(p, 'Cancelado por el cliente'); return vistaCliente(p); }
    case 'cliente_resena': {
      const p = PT(a.token); if (!p || !['finalizado', 'pagado'].includes(p.estado)) err('La reseña va después del visto bueno final.');
      if (db.resenas.some(r => r.pedido_id === p.id && r.de === 'cliente')) err('Ya dejaste tu reseña.');
      const nota = Math.max(1, Math.min(5, +a.nota || 0)); if (!nota) err('Elige de 1 a 5 estrellas.');
      db.resenas.push({ id: token(10), pedido_id: p.id, tecnico_id: p.tecnico_id, de: 'cliente', nota, texto: a.texto || '', respuestas: a.respuestas || {}, servicio: p.servicio, precio: p.precio, fotos: p.fotos_despues.slice(0, 2), creado: ahora() });
      return vistaCliente(p);
    }
    /* ---------- técnico ---------- */
    case 'mis_pedidos': {
      const tn = id => (db.tecnicos.find(t => t.id === id) || {}).nombre || null;
      return { pedidos: db.pedidos.slice().reverse().map(p => ({ token: p.token, servicio: p.servicio, estado: p.estado, creado: p.creado, precio: p.precio ?? null, materiales: p.materiales ?? 0, dia: p.dia || null, tecnico: tn(p.tecnico_id) })),
        tecnico: (db.tecnicos[0] || {}).token || null };
    }
    case 'tecnico_panel': {
      const t = T(a.ttoken); if (!t) err('Enlace de técnico no válido.');
      const conContacto = ['apartado', 'en_trabajo', 'terminado', 'reclamo', 'finalizado', 'pagado'];
      const mios = db.pedidos.filter(p => p.tecnico_id === t.id).map(p => ({ ...p, token: undefined, pago_ref: undefined, cliente_tel: conContacto.includes(p.estado) ? p.cliente_tel : null }));
      const abiertos = !t.verificado ? [] : db.pedidos.filter(p => p.estado === 'pedido' && (!p.tecnico_id || p.tecnico_id === t.id) && t.servicios.includes(p.servicio)).map(p => ({ id: p.id, servicio: p.servicio, descripcion: p.descripcion, zona: p.zona, fotos_pedido: p.fotos_pedido, creado: p.creado }));
      return { tecnico: { ...publicoTecnico(t), cobro: t.cobro }, mios, abiertos };
    }
    case 'tecnico_propuesta': {
      const t = T(a.ttoken); const p = P(a.pedido_id); if (!t || !p) err('Pedido no encontrado.');
      if (!((p.estado === 'pedido' && (!p.tecnico_id || p.tecnico_id === t.id)) || (p.estado === 'propuesta' && p.tecnico_id === t.id))) err('Esta propuesta ya no se puede cambiar: el cliente ya la aceptó o la tomó otro técnico.');
      const precio = +a.precio; if (!(precio > 0)) err('Pon tu precio.'); if (precio + (+a.materiales || 0) > TOPE_TEST) err(`En la prueba el tope es ${TOPE_TEST} $ por trabajo, materiales incluidos.`);
      if (!a.dia) err('Pon el día y la hora.');
      Object.assign(p, { tecnico_id: t.id, precio, materiales: +a.materiales || 0, dia: a.dia, nota_tecnico: a.nota || '', estado: 'propuesta' }); hist(p, `Propuesta: ${precio} $ · ${a.dia}`);
      return { ok: true };
    }
    case 'tecnico_inicio': { const t = T(a.ttoken); const p = P(a.pedido_id); if (!t || !p || p.tecnico_id !== t.id || p.estado !== 'apartado') err('Solo se empieza con el pago apartado.'); if (!(a.fotos || []).length) err('Sube al menos una foto de antes.'); p.fotos_antes = a.fotos; p.estado = 'en_trabajo'; p.inicio = ahora(); hist(p, 'Trabajo iniciado (fotos de antes)'); return { ok: true }; }
    case 'tecnico_extra': {
      const t = T(a.ttoken); const p = P(a.pedido_id); if (!t || !p || p.tecnico_id !== t.id || !['apartado', 'en_trabajo'].includes(p.estado)) err('Solo se pide trabajo extra con el pago apartado y antes de terminar.');
      const x = p.extra || {}; if (['pendiente', 'pago_reportado'].includes(x.estado)) err('Ya hay un trabajo extra esperando respuesta.'); if ((x.n || 0) >= 3) err('Máximo 3 pedidos de trabajo extra por trabajo: escríbenos.');
      const monto = +a.monto; if (!(monto > 0)) err('Pon cuánto cuesta el trabajo extra.');
      if ((+p.precio || 0) + (+p.materiales || 0) + (+p.extra_monto || 0) + monto > TOPE_TEST) err(`En la prueba el tope es ${TOPE_TEST} $ por trabajo, contando el extra.`);
      if ((a.motivo || '').trim().length < 10) err('Explica al cliente qué encontraste y qué hay que hacer.'); if (!(a.fotos || []).length) err('Sube al menos una foto de lo que encontraste.');
      p.extra = { n: (x.n || 0) + 1, monto, motivo: a.motivo.trim(), fotos: a.fotos, estado: 'pendiente', t: ahora() }; hist(p, `El técnico pide trabajo extra: ${monto} $`); return { ok: true };
    }
    case 'tecnico_extra_retira': { const t = T(a.ttoken); const p = P(a.pedido_id); if (!t || !p || p.tecnico_id !== t.id || !p.extra || p.extra.estado !== 'pendiente') err('No hay trabajo extra pendiente.'); p.extra.estado = 'retirado'; hist(p, 'El técnico retiró el trabajo extra'); return { ok: true }; }
    case 'tecnico_termina': { const t = T(a.ttoken); const p = P(a.pedido_id); if (!t || !p || p.tecnico_id !== t.id || !['en_trabajo', 'reclamo'].includes(p.estado)) err('Este trabajo no está en curso.'); if (p.extra && ['pendiente', 'pago_reportado'].includes(p.extra.estado)) err('Espera a que se resuelva el trabajo extra antes de terminar.'); if (!(a.fotos || []).length) err('Sube al menos una foto del trabajo terminado.'); p.fotos_despues = a.fotos; p.estado = 'terminado'; p.terminado = ahora(); hist(p, 'Trabajo terminado (fotos de después)'); return { ok: true }; }
    case 'tecnico_resena': {
      const t = T(a.ttoken); const p = P(a.pedido_id); if (!t || !p || p.tecnico_id !== t.id || !['finalizado', 'pagado'].includes(p.estado)) err('Todavía no puedes reseñar este trabajo.');
      if (db.resenas.some(r => r.pedido_id === p.id && r.de === 'tecnico')) err('Ya reseñaste a este cliente.');
      db.resenas.push({ id: token(10), pedido_id: p.id, tecnico_id: t.id, de: 'tecnico', nota: Math.max(1, Math.min(5, +a.nota || 5)), texto: a.texto || '', creado: ahora() }); return { ok: true };
    }
    /* ---------- público ---------- */
    case 'perfil_tecnico': {
      const t = db.tecnicos.find(x => x.id === a.id); if (!t) err('Técnico no encontrado.');
      return { tecnico: publicoTecnico(t), resenas: db.resenas.filter(r => r.tecnico_id === t.id && r.de === 'cliente').map(({ respuestas, ...r }) => r) };
    }
    /* ---------- panel (Armando) ---------- */
    case 'admin_todo': return { pedidos: db.pedidos, tecnicos: db.tecnicos, resenas: db.resenas, lista_espera: db.lista_espera || [] };
    case 'cupo_clientes': return { total: 25, quedan: 25 - new Set(db.pedidos.map(p => p.user_id || 'demo')).size, dentro: db.pedidos.length > 0 };
    case 'lista_espera': {
      if (!(a.nombre || '').trim().includes(' ')) err('Escribe tu nombre y apellido.');
      if ((a.ciudad || '').trim().length < 3) err('Escribe tu ciudad.');
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(a.correo || '')) err('Escribe un correo válido.');
      if (String(a.telefono || '').replace(/\D/g, '').length < 10) err('Escribe tu teléfono completo, por ejemplo 0414 123 4567.');
      db.lista_espera = db.lista_espera || [];
      if (!db.lista_espera.some(x => x.correo === a.correo.toLowerCase())) db.lista_espera.unshift({ tipo: a.tipo === 'cliente' ? 'cliente' : 'profesional', nombre: a.nombre.trim(), ciudad: a.ciudad.trim(), correo: a.correo.toLowerCase(), telefono: a.telefono.trim(), creado: new Date().toISOString() });
      return { ok: true };
    }
    case 'solicitud_tecnico': {
      if (!a.nombre || !a.telefono || !(a.servicios || []).length) err('Pon tu nombre, tu WhatsApp y al menos un servicio.');
      if (!(a.fotos || []).length) err('Sube al menos una foto de un trabajo tuyo.');
      if (!a.cedula) err('Escribe tu número de cédula.');
      if (!a.acepto) err('Para enviar hay que aceptar las condiciones.');
      const doc = a.documentos || {};
      if (!doc.cedula || !doc.selfie || !doc.residencia || !doc.antecedentes) err('Faltan documentos: foto de la cédula, foto tuya con la cédula, comprobante de residencia y certificado de antecedentes penales.');
      { const dias = (Date.now() - new Date(a.antecedentes_fecha || 'x').getTime()) / 864e5; if (!(dias >= -1 && dias <= 31)) err('Tu certificado de antecedentes penales debe tener menos de 1 mes.'); }
      const refs = (a.referencias_lista || []).filter(r => r && r.nombre && r.telefono).slice(0, 3).map(r => ({ token: token(), nombre: r.nombre, telefono: r.telefono, respuesta: null }));
      if (refs.length < 2) err('Pon dos clientes que te recomienden.');
      const puntaje = puntajePrueba(a.servicios, a.prueba || {});
      const t = { id: token(10), token: token(), nombre: a.nombre, telefono: a.telefono, zona: a.zona || 'Caracas', servicios: a.servicios, verificado: false, cobro: '', experiencia: a.experiencia || '', fotos: a.fotos, cedula: a.cedula, rif: a.rif || '', documentos: { ...doc, antecedentes_fecha: a.antecedentes_fecha }, refs, prueba_puntaje: puntaje, auto: {}, controles: { entrevista: puntaje >= 70 }, acepto: true, solicitud: true, creado: ahora() };
      db.tecnicos.push(t);
      return { ok: true };
    }
    case 'referencia_ver': {
      const t = db.tecnicos.find(x => (x.refs || []).some(r => r.token === a.token)); if (!t) err('Enlace no válido.');
      const r = t.refs.find(r => r.token === a.token);
      return { tecnico: t.nombre, servicios: t.servicios, nombre: r.nombre, respondida: !!r.respuesta };
    }
    case 'referencia_responder': {
      const t = db.tecnicos.find(x => (x.refs || []).some(r => r.token === a.token)); if (!t) err('Enlace no válido.');
      const r = t.refs.find(r => r.token === a.token); if (r.respuesta) err('Ya respondiste. ¡Gracias!');
      if (!a.trabajo || !a.recomienda) err('Responde las dos preguntas.');
      r.respuesta = { trabajo: a.trabajo, recomienda: a.recomienda, nota: Math.max(1, Math.min(5, +a.nota || 0)), comentario: a.comentario || '', t: ahora() };
      const buenas = t.refs.filter(x => x.respuesta && x.respuesta.trabajo === 'si' && x.respuesta.recomienda === 'si').length;
      t.controles = { ...(t.controles || {}), referencias: buenas >= 2 };
      revisarTecnico(t);
      return { ok: true };
    }
    case 'admin_auto': {
      const t = db.tecnicos.find(x => x.id === a.id); if (!t) err('No existe.');
      t.auto = { ...(t.auto || {}), ...(a.resultados || {}), revisado: ahora() };
      const R = t.auto;
      t.controles = { ...(t.controles || {}), identidad: !!(R.cara && R.cedula_num), residencia: !!R.residencia_nombre, antecedentes: !!R.antecedentes_ok };
      revisarTecnico(t);
      return t;
    }
    case 'admin_controles': {
      const t = db.tecnicos.find(x => x.id === a.id); if (!t) err('No existe.');
      t.controles = { ...(t.controles || {}), [a.control]: !!a.valor }; revisarTecnico(t); return t;
    }
    case 'admin_verificar': {
      const t = db.tecnicos.find(x => x.id === a.id); if (!t) err('No existe.');
      const c = t.controles || {};
      if (!t.verificado && !['identidad', 'residencia', 'referencias', 'entrevista'].every(k => c[k])) err('Para aprobar faltan controles: identidad, residencia, referencias y entrevista.');
      t.verificado = !t.verificado; return t;
    }
    case 'admin_asignar': { const p = P(a.pedido_id); if (!p || p.estado !== 'pedido') err('Solo se asigna un pedido sin propuesta.'); p.tecnico_id = a.tecnico_id || null; hist(p, 'Asignado a un técnico'); return p; }
    case 'admin_confirmar_pago': { const p = P(a.pedido_id); if (!p || !['pago_reportado', 'aceptado'].includes(p.estado)) err('No hay pago por confirmar.'); p.estado = 'apartado'; p.apartado = ahora(); p.codigo = String(1000 + (crypto.getRandomValues(new Uint16Array(1))[0] % 9000)); hist(p, 'Pago confirmado y apartado'); return p; }
    case 'admin_confirmar_extra': { const p = P(a.pedido_id); if (!p || !p.extra || p.extra.estado !== 'pago_reportado') err('No hay pago de trabajo extra por confirmar.'); p.extra_monto = (+p.extra_monto || 0) + (+p.extra.monto); p.extra.estado = 'apartado'; hist(p, 'Pago del trabajo extra confirmado y apartado'); return p; }
    case 'admin_pagar_tecnico': {
      const p = P(a.pedido_id); if (!p) err('No existe.');
      const vencido = p.estado === 'terminado' && (Date.now() - Date.parse(p.terminado)) / 36e5 >= HORAS_LIBERACION;
      if (!(p.estado === 'finalizado' || vencido)) err('Se paga con el visto bueno final o a las 72 horas de terminado.');
      p.estado = 'pagado'; p.pagado = ahora(); hist(p, vencido ? 'Liberado a las 72 horas y pagado al técnico' : 'Pagado al técnico'); return p;
    }
    case 'admin_devolver': { const p = P(a.pedido_id); if (!p || !['apartado', 'en_trabajo', 'terminado', 'reclamo', 'pago_reportado'].includes(p.estado)) err('No hay dinero apartado que devolver.'); p.estado = 'devuelto'; p.devuelto = ahora(); hist(p, 'Dinero devuelto al cliente'); return p; }
    default: err('Acción desconocida: ' + accion);
  }
}

/* Prueba de oficio: la clave de respuestas vive solo en la base de datos real (supabase.sql). En la demo se aprueba si respondió todo. */
function puntajePrueba(servicios, resp) {
  const sv = (servicios || []).slice(0, 2); const total = sv.length * 3;
  const dadas = sv.reduce((n, s) => n + [0, 1, 2].filter(k => resp[s + '-' + k] !== undefined).length, 0);
  return total ? Math.round(dadas / total * 100) : 0;
}
/* Aprobación automática: con identidad, residencia, referencias y prueba de oficio, el técnico queda verificado. */
function revisarTecnico(t) {
  const c = t.controles || {};
  if (!t.verificado && ['identidad', 'residencia', 'referencias', 'entrevista'].every(k => c[k])) { t.verificado = true; t.aprobado_auto = ahora(); }
}

class LocalStore {
  constructor() { this.modo = 'demo'; this.key = 'vistobueno-demo-v1'; }
  _load() {
    let db; try { db = JSON.parse(localStorage.getItem(this.key)); } catch (e) { db = null; }
    if (!db) { db = { pedidos: [], tecnicos: [], resenas: [] }; this._seed(db); }
    return db;
  }
  _save(db) { try { localStorage.setItem(this.key, JSON.stringify(db)); } catch (e) { /* sin almacenamiento: la demo vive solo en esta pestaña */ this._mem = db; } }
  _seed(db) {
    db.tecnicos.push({ id: 'tecdemo1', token: 'tecnico-demo', nombre: 'Técnico de prueba', telefono: '', zona: 'Caracas', servicios: ['electricidad', 'tomacorrientes', 'lavadoras', 'aires'], verificado: true, cobro: 'Pago Móvil', creado: ahora() });
  }
  async vb(accion, args = {}) {
    const db = this._mem || this._load();
    const r = aplicar(db, accion, args);
    this._save(db);
    return JSON.parse(JSON.stringify(r ?? null));
  }
  async subirFoto(file) { return reducirFoto(file, 900, 0.7); }
  async subirDocumento(file) {
    if (file.type === 'application/pdf') return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(new Error('No se pudo leer el PDF.')); r.readAsDataURL(file); });
    return reducirFoto(file, 1400, 0.8);
  }
  async verDocumento(ref) { return ref; }
  async adminEntrar() { return true; }
  async adminNivel() { return 'ok'; }
  async cuenta() { let p = {}; try { p = JSON.parse(localStorage.getItem('vb-demo-perfil')) || {}; } catch (e) {} return { email: 'demo@vistobueno', llave: true, nombre: p.nombre || '', rol: p.rol || '' }; }
  async perfil(datos) { try { localStorage.setItem('vb-demo-perfil', JSON.stringify(datos)); } catch (e) {} }
  async soporteLlave() { return false; }
  async asistente(m) { await new Promise(r => setTimeout(r, 700)); return 'Esto es la demostración: en la app real te respondo con los datos de tus pedidos. Para una persona, escribe a soporte@tuvistobueno.com.'; }
  reiniciar() { try { localStorage.removeItem(this.key); } catch (e) {} this._mem = null; }
}

class SupabaseStore {
  constructor(url, key) {
    this.modo = 'real';
    this.sb = window.supabase.createClient(url, key);
  }
  async vb(accion, args = {}) {
    const { data, error } = await this.sb.rpc('vb', { accion, args });
    if (error) throw new Error(error.message.replace(/^.*?: /, ''));
    return data;
  }
  async subirFoto(file) {
    const blob = await reducirFoto(file, 1200, 0.75, true);
    const path = `${new Date().toISOString().slice(0, 10)}/${token(16)}.jpg`;
    const { error } = await this.sb.storage.from('fotos').upload(path, blob, { contentType: 'image/jpeg' });
    if (error) throw new Error('No se pudo subir la foto: ' + error.message);
    return this.sb.storage.from('fotos').getPublicUrl(path).data.publicUrl;
  }
  async subirDocumento(file) {
    const esPdf = file.type === 'application/pdf';
    const blob = esPdf ? file : await reducirFoto(file, 1600, 0.82, true);
    const path = `${new Date().toISOString().slice(0, 10)}/${token(20)}.${esPdf ? 'pdf' : 'jpg'}`;
    const { error } = await this.sb.storage.from('documentos').upload(path, blob, { contentType: esPdf ? 'application/pdf' : 'image/jpeg' });
    if (error) throw new Error('No se pudo subir el documento: ' + error.message);
    return path;
  }
  async verDocumento(path) {
    const { data, error } = await this.sb.storage.from('documentos').createSignedUrl(path, 600);
    if (error) throw new Error('No se pudo abrir el documento.');
    return data.signedUrl;
  }
  async adminEntrar(email, password) {
    const { error } = await this.sb.auth.signInWithPassword({ email, password });
    if (error) throw new Error('Correo o clave incorrectos.');
    return true;
  }
  async adminSesion() { const { data } = await this.sb.auth.getSession(); return !!data.session; }
  /* Verificación en dos pasos del panel: clave + código de 6 números de la app del teléfono.
     Devuelve 'sin-sesion' (pedir clave), 'inscribir' (primera vez: escanear QR), 'codigo' (pedir los 6 números) u 'ok'. */
  async adminNivel() {
    const { data: s } = await this.sb.auth.getSession();
    if (!s.session) return 'sin-sesion';
    const { data, error } = await this.sb.auth.mfa.getAuthenticatorAssuranceLevel();
    if (error) throw new Error('No se pudo revisar tu sesión.');
    if (data.currentLevel === 'aal2') return 'ok';
    const f = await this.sb.auth.mfa.listFactors();
    return ((f.data && f.data.totp) || []).some(x => x.status === 'verified') ? 'codigo' : 'inscribir';
  }
  async adminInscribir() {
    const f = await this.sb.auth.mfa.listFactors();
    for (const x of ((f.data && f.data.all) || [])) if (x.status !== 'verified') await this.sb.auth.mfa.unenroll({ factorId: x.id });
    const { data, error } = await this.sb.auth.mfa.enroll({ factorType: 'totp', issuer: 'VistoBueno', friendlyName: 'Panel ' + new Date().toISOString().slice(0, 10) });
    if (error) throw new Error('No se pudo preparar el código QR: ' + error.message);
    return { id: data.id, qr: data.totp.qr_code, secreto: data.totp.secret };
  }
  async adminVerificar(codigo, factorId) {
    if (!/^\d{6}$/.test(codigo)) throw new Error('Escribe los 6 números de la app.');
    if (!factorId) { const f = await this.sb.auth.mfa.listFactors(); const v = ((f.data && f.data.totp) || []).find(x => x.status === 'verified'); factorId = v && v.id; }
    if (!factorId) throw new Error('No hay un teléfono vinculado.');
    const { error } = await this.sb.auth.mfa.challengeAndVerify({ factorId, code: codigo });
    if (error) throw new Error('Código incorrecto o vencido: prueba con el que aparece ahora.');
  }
  async adminSalir() { await this.sb.auth.signOut(); }

  /* Cuentas de clientes y técnicos (05/12/2026): se entra con un código de 6 números al correo
     y después se sugiere Face ID o huella (llave de acceso). */
  async asistente(mensajes) {
    const { data, error } = await this.sb.functions.invoke('asistente', { body: { mensajes } });
    if (error) {
      let msg = ''; try { msg = (await error.context.json()).error; } catch (e) {}
      throw new Error(msg || 'No pude responder ahora. Escríbenos a soporte@tuvistobueno.com.');
    }
    return data.respuesta;
  }
  async pagar(token, tipo) {
    const { data, error } = await this.sb.functions.invoke('pagos', { body: { token, tipo } });
    if (error) { let msg = ''; try { msg = (await error.context.json()).error; } catch (e) {} throw new Error(msg || 'No se pudo abrir el pago. Intenta de nuevo.'); }
    return data;
  }
  async cuenta() {
    const { data } = await this.sb.auth.getSession();
    const u = data.session && data.session.user;
    if (!u || u.is_anonymous) return null;
    let llave = false;
    try { const r = await this.sb.auth.passkey.list(); llave = !!(r.data && r.data.length); } catch (e) {}
    const m = u.user_metadata || {};
    return { email: u.email || '', llave, nombre: String(m.nombre || '').slice(0, 40), rol: m.rol === 'pro' ? 'pro' : m.rol === 'cliente' ? 'cliente' : '' };
  }
  /* Nombre y para qué viene (cliente o profesional): solo personaliza la app, no da permisos. */
  async perfil({ nombre, rol }) {
    nombre = String(nombre || '').trim().replace(/\s+/g, ' ').slice(0, 40);
    if (nombre.length < 2) throw new Error('Escribe tu nombre.');
    const { error } = await this.sb.auth.updateUser({ data: { nombre, rol: rol === 'pro' ? 'pro' : 'cliente' } });
    if (error) throw new Error('No pudimos guardar tu nombre. Intenta de nuevo.');
  }
  async soporteLlave() {
    try { return !!(window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()); } catch (e) { return false; }
  }
  async mandarCodigo(email) {
    email = String(email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 120) throw new Error('Escribe un correo válido.');
    const { error } = await this.sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
    if (error) throw new Error(/rate|security purposes|seconds/i.test(error.message) ? 'Espera un minuto antes de pedir otro código.' : 'No pudimos mandar el código. Revisa el correo e intenta de nuevo.');
    return email;
  }
  async verificarCodigo(email, codigo) {
    codigo = String(codigo || '').replace(/\D/g, '');
    if (!/^\d{6,8}$/.test(codigo)) throw new Error('Escribe el código que te llegó al correo.');
    const { error } = await this.sb.auth.verifyOtp({ email, token: codigo, type: 'email' });
    if (error) throw new Error('Código incorrecto o vencido: pide uno nuevo.');
  }
  async entrarConLlave() {
    const { error } = await this.sb.auth.signInWithPasskey();
    if (error) throw new Error('No se pudo entrar con Face ID o huella. Entra con tu correo.');
  }
  async activarLlave() {
    const { error } = await this.sb.auth.registerPasskey();
    if (error) throw new Error(/cancel|abort|NotAllowed/i.test(error.message) ? 'Se canceló. Puedes activarlo cuando quieras.' : 'No se pudo activar en este teléfono.');
  }
  async salir() { await this.sb.auth.signOut(); }
}

/* Achica la foto en el teléfono antes de guardarla (ahorra datos y espacio gratis). */
function reducirFoto(file, max, calidad, comoBlob) {
  return new Promise((res, rej) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      if (comoBlob) c.toBlob(b => b ? res(b) : rej(new Error('Foto no válida')), 'image/jpeg', calidad);
      else res(c.toDataURL('image/jpeg', calidad));
    };
    img.onerror = () => rej(new Error('Esa foto no se pudo leer.'));
    img.src = url;
  });
}
