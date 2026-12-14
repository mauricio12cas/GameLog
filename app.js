/* GameLog — lógica de la app */
'use strict';

/* ===== Constantes ===== */
const CLAVE = 'gamelog.v1';
const LISTAS = {
  porJugar: 'Por jugar',
  descargados: 'Descargados',
  deck: 'Steam Deck'
};
const ESTADOS = ['Pendiente', 'Jugando', 'Terminado', 'Abandonado'];
const UBICACIONES = ['Mac', 'Steam Deck interna', 'Bodega', 'Disco Juegos', 'Nube / Luna'];
const PLATAFORMAS_BASE = ['PC', 'Steam Deck', 'Mac', 'Switch', 'PS5', 'PS4', 'PS2', 'Xbox', 'GameCube', 'Wii', 'Emulador'];

/* ===== Estado ===== */
let juegos = cargar();
let listaActiva = localStorage.getItem(CLAVE + '.lista') || 'porJugar';
if (!LISTAS[listaActiva]) listaActiva = 'porJugar';
let juegoAbierto = null;   // id del juego en la ficha
let editando = null;        // id del juego en edición (null = nuevo)
let portadaForm = '';       // URL de portada en el formulario
let candidatos = [];        // resultados del buscador de portadas
let indiceCandidato = 0;
let temporizadorBusqueda = null;
let busquedaId = 0;

/* ===== Utilidades ===== */
const $ = (id) => document.getElementById(id);

function cargar() {
  try {
    const datos = JSON.parse(localStorage.getItem(CLAVE));
    return Array.isArray(datos) ? datos : [];
  } catch (e) {
    return [];
  }
}

function guardar() {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(juegos));
  } catch (e) {
    alert('No se pudo guardar. El almacenamiento del dispositivo está lleno.');
  }
}

function nuevoId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function iniciales(nombre) {
  const palabras = (nombre || '?').replace(/[^\p{L}\p{N}\s]/gu, ' ').trim().split(/\s+/).filter(Boolean);
  if (!palabras.length) return '?';
  return (palabras[0][0] + (palabras[1] ? palabras[1][0] : '')).toUpperCase();
}

function colorDe(nombre) {
  let h = 0;
  for (const c of nombre || '') h = (h * 31 + c.charCodeAt(0)) % 360;
  return `hsl(${h} 32% 30%)`;
}

function formatoGB(n) {
  const v = Number(n) || 0;
  return (Math.round(v * 10) / 10).toLocaleString('es-MX') + ' GB';
}

/* Dibuja portada o iniciales dentro de un contenedor */
function pintarPortada(contenedor, nombre, url) {
  contenedor.textContent = '';
  contenedor.style.background = '';
  const ponerIniciales = () => {
    contenedor.textContent = '';
    contenedor.style.background = colorDe(nombre);
    const span = document.createElement('span');
    span.className = 'iniciales';
    span.textContent = iniciales(nombre);
    contenedor.appendChild(span);
  };
  if (url) {
    const img = document.createElement('img');
    img.alt = '';
    img.loading = 'lazy';
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    img.src = url;
    img.onerror = ponerIniciales;
    contenedor.appendChild(img);
  } else {
    ponerIniciales();
  }
}

function llenarSelect(select, opciones, conVacio) {
  select.textContent = '';
  if (conVacio) {
    const o = document.createElement('option');
    o.value = '';
    o.textContent = conVacio;
    select.appendChild(o);
  }
  for (const op of opciones) {
    const o = document.createElement('option');
    if (Array.isArray(op)) { o.value = op[0]; o.textContent = op[1]; }
    else { o.value = op; o.textContent = op; }
    select.appendChild(o);
  }
}

/* ===== Vista de lista ===== */
function juegosDeLista() {
  return juegos.filter((j) => j.lista === listaActiva);
}

function prepararFiltros() {
  const propios = juegosDeLista();
  const plataformas = [...new Set(propios.map((j) => j.plataforma).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
  const ubicaciones = [...new Set([...UBICACIONES, ...propios.map((j) => j.ubicacion).filter(Boolean)])];

  const conservar = (sel, fn) => { const v = sel.value; fn(); sel.value = [...sel.options].some((o) => o.value === v) ? v : ''; };
  conservar($('f-estado'), () => llenarSelect($('f-estado'), ESTADOS, 'Estado'));
  conservar($('f-ubicacion'), () => llenarSelect($('f-ubicacion'), ubicaciones, 'Ubicación'));
  conservar($('f-plataforma'), () => llenarSelect($('f-plataforma'), plataformas, 'Plataforma'));

  pintarFiltros();
}

/* ===== Selectores tipo app (reemplazan las listas desplegables de Safari) ===== */
const FILTROS = ['f-estado', 'f-plataforma', 'f-ubicacion', 'f-orden'];
let filtroAbierto = null;

function crearChip(texto, seleccionado, alTocar) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'chip-op' + (seleccionado ? ' sel' : '');
  b.setAttribute('aria-pressed', seleccionado ? 'true' : 'false');
  b.textContent = texto;
  b.addEventListener('click', alTocar);
  return b;
}

function elegirEn(select, valor) {
  select.value = valor;
  select.dispatchEvent(new Event('change'));
}

function textoOpcion(select) {
  const o = select.options[select.selectedIndex];
  return o ? o.textContent : '';
}

/* Botones de filtro y el panel que se abre debajo */
function pintarFiltros() {
  const cont = $('filtros-botones');
  cont.textContent = '';
  for (const id of FILTROS) {
    const sel = $(id);
    const esOrden = id === 'f-orden';
    const activo = !esOrden && !!sel.value;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'pildora' + (activo ? ' activo' : '') + (filtroAbierto === id ? ' abierto' : '');
    b.setAttribute('aria-expanded', filtroAbierto === id ? 'true' : 'false');
    const t = document.createElement('span');
    t.textContent = esOrden ? 'Orden: ' + textoOpcion(sel) : activo ? textoOpcion(sel) : sel.options[0].textContent;
    const flecha = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    flecha.setAttribute('class', 'ico flecha');
    flecha.innerHTML = '<use href="#i-chevron"/>';
    b.append(t, flecha);
    b.addEventListener('click', () => {
      filtroAbierto = filtroAbierto === id ? null : id;
      pintarFiltros();
    });
    cont.appendChild(b);
  }
  pintarPanelFiltro();
}

function pintarPanelFiltro() {
  const panel = $('panel-filtro');
  const id = filtroAbierto;
  panel.hidden = !id;
  if (!id) return;
  const sel = $(id);
  const esOrden = id === 'f-orden';
  $('panel-titulo').textContent = esOrden ? 'Ordenar por' : sel.options[0].textContent;
  const cont = $('panel-opciones');
  cont.textContent = '';
  [...sel.options].forEach((o, i) => {
    const texto = !esOrden && i === 0 ? 'Todos' : o.textContent;
    cont.appendChild(crearChip(texto, sel.value === o.value, () => elegirEn(sel, o.value)));
  });
  $('panel-restablecer').hidden = esOrden ? sel.value === 'nombre' : !sel.value;
}

function restablecerFiltro() {
  if (!filtroAbierto) return;
  elegirEn($(filtroAbierto), filtroAbierto === 'f-orden' ? 'nombre' : '');
}

/* En el formulario: cada lista se muestra como botones siempre visibles */
const SELECTORES_FORM = ['c-lista', 'c-estado', 'c-ubicacion', 'c-calificacion'];

function pintarSelectorForm(id) {
  const sel = $(id);
  let cont = sel.nextElementSibling;
  if (!cont || !cont.classList.contains('opciones')) {
    cont = document.createElement('div');
    cont.className = 'opciones';
    cont.setAttribute('role', 'group');
    sel.after(cont);
    sel.hidden = true;
  }
  cont.textContent = '';
  for (const o of sel.options) {
    cont.appendChild(crearChip(o.textContent, sel.value === o.value, () => {
      sel.value = o.value;
      pintarSelectorForm(id);
    }));
  }
}

function filtrados() {
  const texto = $('buscar').value.trim().toLowerCase();
  const est = $('f-estado').value;
  const ubi = $('f-ubicacion').value;
  const pla = $('f-plataforma').value;
  const orden = $('f-orden').value;

  const lista = juegosDeLista().filter((j) => {
    if (est && j.estado !== est) return false;
    if (ubi && j.ubicacion !== ubi) return false;
    if (pla && j.plataforma !== pla) return false;
    if (texto) {
      const pajar = [j.nombre, j.plataforma, j.genero, j.desarrollador, j.notas, j.ruta, j.mods].join(' ').toLowerCase();
      if (!pajar.includes(texto)) return false;
    }
    return true;
  });

  const porNombre = (a, b) => a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' });
  lista.sort((a, b) => {
    if (orden === 'anio') return (Number(b.anio) || 0) - (Number(a.anio) || 0) || porNombre(a, b);
    if (orden === 'tamano') return (Number(b.tamano) || 0) - (Number(a.tamano) || 0) || porNombre(a, b);
    if (orden === 'calificacion') return (Number(b.calificacion) || 0) - (Number(a.calificacion) || 0) || porNombre(a, b);
    if (orden === 'reciente') return (b.creado || 0) - (a.creado || 0);
    return porNombre(a, b);
  });
  return lista;
}

function pintarEspacio() {
  const cont = $('espacio');
  cont.textContent = '';
  if (listaActiva === 'porJugar') return;

  const totales = {};
  for (const j of juegosDeLista()) {
    const gb = Number(j.tamano) || 0;
    if (!gb) continue;
    const clave = j.ubicacion || 'Sin ubicación';
    totales[clave] = (totales[clave] || 0) + gb;
  }
  const claves = Object.keys(totales);
  if (!claves.length) return;

  const total = claves.reduce((s, k) => s + totales[k], 0);
  const items = [['Total', total], ...claves.sort().map((k) => [k, totales[k]])];
  for (const [etiqueta, gb] of items) {
    const d = document.createElement('div');
    d.className = 'espacio-item';
    const et = document.createElement('div');
    et.className = 'et';
    et.textContent = etiqueta;
    const ev = document.createElement('div');
    ev.className = 'ev';
    ev.textContent = (Math.round(gb * 10) / 10).toLocaleString('es-MX') + ' ';
    const sm = document.createElement('small');
    sm.textContent = 'GB';
    ev.appendChild(sm);
    d.append(et, ev);
    cont.appendChild(d);
  }
}

function pintarLista() {
  $('titulo-lista').textContent = LISTAS[listaActiva];
  document.querySelectorAll('.pestana').forEach((p) => p.classList.toggle('activa', p.dataset.lista === listaActiva));

  prepararFiltros();
  pintarEspacio();

  const cuadricula = $('cuadricula');
  cuadricula.textContent = '';
  const lista = filtrados();
  const hayJuegos = juegosDeLista().length > 0;

  $('vacio').hidden = hayJuegos;
  if (hayJuegos && !lista.length) {
    const p = document.createElement('p');
    p.className = 'vacio-texto';
    p.style.gridColumn = '1 / -1';
    p.style.textAlign = 'center';
    p.textContent = 'Ningún juego coincide con la búsqueda o los filtros.';
    cuadricula.appendChild(p);
  }

  for (const j of lista) {
    const b = document.createElement('button');
    b.className = 'tarjeta';
    b.addEventListener('click', () => abrirFicha(j.id));

    const port = document.createElement('div');
    port.className = 'portada';
    pintarPortada(port, j.nombre, j.portada);

    const nombre = document.createElement('div');
    nombre.className = 'nombre';
    nombre.textContent = j.nombre;

    const meta = document.createElement('div');
    meta.className = 'meta';
    const est = document.createElement('span');
    est.className = 'est-' + j.estado;
    est.textContent = j.estado;
    meta.appendChild(est);
    if (listaActiva !== 'porJugar' && j.ubicacion) {
      meta.appendChild(document.createTextNode(' · ' + j.ubicacion));
    }

    b.append(port, nombre, meta);
    cuadricula.appendChild(b);
  }
}

function cambiarLista(lista) {
  listaActiva = lista;
  localStorage.setItem(CLAVE + '.lista', lista);
  $('buscar').value = '';
  $('f-estado').value = '';
  $('f-ubicacion').value = '';
  $('f-plataforma').value = '';
  $('f-orden').value = 'nombre';
  filtroAbierto = null;
  pintarLista();
  window.scrollTo(0, 0);
}

/* ===== Ficha ===== */
function abrirFicha(id) {
  const j = juegos.find((x) => x.id === id);
  if (!j) return;
  juegoAbierto = id;
  pintarFicha(j);
  $('vista-ficha').hidden = false;
  $('vista-ficha').scrollTop = 0;
}

function pintarFicha(j) {
  pintarPortada($('ficha-portada'), j.nombre, j.portada);
  $('ficha-nombre').textContent = j.nombre;
  $('ficha-sub').textContent = [j.plataforma, j.genero, j.anio].filter(Boolean).join(' · ') || LISTAS[j.lista];
  $('ficha-desc').textContent = j.descripcion || '';
  $('ficha-desc').hidden = !j.descripcion;

  // Estados
  const cont = $('ficha-estados');
  cont.textContent = '';
  for (const e of ESTADOS) {
    const b = document.createElement('button');
    b.textContent = e;
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(j.estado === e));
    if (j.estado === e) b.classList.add('sel');
    b.addEventListener('click', () => {
      j.estado = e;
      guardar();
      pintarFicha(j);
      pintarLista();
    });
    cont.appendChild(b);
  }

  // Estrellas
  const est = $('ficha-estrellas');
  est.textContent = '';
  for (let i = 1; i <= 5; i++) {
    const b = document.createElement('button');
    b.textContent = '★';
    b.setAttribute('aria-label', i + ' estrellas');
    if ((Number(j.calificacion) || 0) >= i) b.classList.add('on');
    b.addEventListener('click', () => {
      j.calificacion = Number(j.calificacion) === i ? 0 : i;
      guardar();
      pintarFicha(j);
      pintarLista();
    });
    est.appendChild(b);
  }

  // Datos
  const dl = $('ficha-datos');
  dl.textContent = '';
  const filas = [
    ['Desarrollador', j.desarrollador],
    ['Lista', LISTAS[j.lista]],
    ['Ubicación', j.ubicacion],
    ['Tamaño', j.tamano ? formatoGB(j.tamano) : ''],
    ['Proton', j.proton],
    ['Ruta', j.ruta, 'bloque mono'],
    ['Arreglos', j.arreglos, 'bloque'],
    ['Mods', j.mods, 'bloque'],
    ['Notas', j.notas, 'bloque']
  ];
  for (const [etq, valor, tipo] of filas) {
    if (!valor) continue;
    const d = document.createElement('div');
    if (tipo && tipo.includes('bloque')) d.className = 'bloque';
    const dt = document.createElement('dt');
    dt.textContent = etq;
    const dd = document.createElement('dd');
    if (tipo && tipo.includes('mono')) dd.className = 'mono';
    dd.textContent = valor;
    d.append(dt, dd);
    dl.appendChild(d);
  }
  dl.hidden = !dl.children.length;
}

function cerrarFicha() {
  $('vista-ficha').hidden = true;
  juegoAbierto = null;
}

function borrarJuego() {
  const j = juegos.find((x) => x.id === juegoAbierto);
  if (!j) return;
  if (!confirm(`¿Borrar "${j.nombre}"? No se puede deshacer.`)) return;
  juegos = juegos.filter((x) => x.id !== j.id);
  guardar();
  cerrarFicha();
  pintarLista();
}

/* ===== Formulario ===== */
function abrirForm(id) {
  editando = id || null;
  const j = id ? juegos.find((x) => x.id === id) : null;

  $('form-titulo').textContent = j ? 'Editar juego' : 'Nuevo juego';
  llenarSelect($('c-lista'), Object.entries(LISTAS));
  llenarSelect($('c-estado'), ESTADOS);
  llenarSelect($('c-ubicacion'), UBICACIONES, 'Sin ubicación');

  const plataformas = [...new Set([...PLATAFORMAS_BASE, ...juegos.map((x) => x.plataforma).filter(Boolean)])];
  const dlp = $('lista-plataformas');
  dlp.textContent = '';
  for (const p of plataformas) { const o = document.createElement('option'); o.value = p; dlp.appendChild(o); }

  $('c-nombre').value = j ? j.nombre : '';
  $('c-lista').value = j ? j.lista : listaActiva;
  $('c-plataforma').value = j ? j.plataforma || '' : '';
  $('c-anio').value = j ? j.anio || '' : '';
  $('c-genero').value = j ? j.genero || '' : '';
  $('c-estado').value = j ? j.estado : 'Pendiente';
  if (j && j.ubicacion && !UBICACIONES.includes(j.ubicacion)) {
    const o = document.createElement('option'); o.value = j.ubicacion; o.textContent = j.ubicacion; $('c-ubicacion').appendChild(o);
  }
  $('c-ubicacion').value = j ? j.ubicacion || '' : ubicacionPorDefecto();
  $('c-tamano').value = j ? j.tamano || '' : '';
  $('c-calificacion').value = j ? String(j.calificacion || 0) : '0';
  $('c-ruta').value = j ? j.ruta || '' : '';
  $('c-proton').value = j ? j.proton || '' : '';
  $('c-arreglos').value = j ? j.arreglos || '' : '';
  $('c-mods').value = j ? j.mods || '' : '';
  $('c-notas').value = j ? j.notas || '' : '';
  $('c-desarrollador').value = j ? j.desarrollador || '' : '';
  $('c-descripcion').value = j ? j.descripcion || '' : '';
  SELECTORES_FORM.forEach(pintarSelectorForm);
  pintarPlataformas([]);
  autollenado = {};

  $('c-nombre').classList.remove('invalido');
  $('err-nombre').hidden = true;

  portadaForm = j ? j.portada || '' : '';
  candidatos = [];
  indiceCandidato = 0;
  pintarPortadaForm(portadaForm ? 'Portada guardada.' : 'Escribe el nombre para buscar la portada y la información.');

  $('vista-form').hidden = false;
  $('vista-form').scrollTop = 0;
  if (!j) setTimeout(() => $('c-nombre').focus(), 250);
}

function ubicacionPorDefecto() {
  if (listaActiva === 'deck') return 'Steam Deck interna';
  if (listaActiva === 'descargados') return 'Mac';
  return '';
}

function cerrarForm() {
  $('vista-form').hidden = true;
  editando = null;
  clearTimeout(temporizadorBusqueda);
  busquedaId++;
}

function guardarForm() {
  const nombre = $('c-nombre').value.trim();
  if (!nombre) {
    $('c-nombre').classList.add('invalido');
    $('err-nombre').hidden = false;
    $('c-nombre').focus();
    return;
  }
  const datos = {
    nombre,
    lista: $('c-lista').value,
    plataforma: $('c-plataforma').value.trim(),
    anio: $('c-anio').value ? Number($('c-anio').value) : '',
    genero: $('c-genero').value.trim(),
    estado: $('c-estado').value,
    ubicacion: $('c-ubicacion').value,
    tamano: $('c-tamano').value ? Number($('c-tamano').value) : '',
    calificacion: Number($('c-calificacion').value) || 0,
    ruta: $('c-ruta').value.trim(),
    proton: $('c-proton').value.trim(),
    arreglos: $('c-arreglos').value.trim(),
    mods: $('c-mods').value.trim(),
    notas: $('c-notas').value.trim(),
    desarrollador: $('c-desarrollador').value.trim(),
    descripcion: $('c-descripcion').value.trim(),
    portada: portadaForm
  };

  let id = editando;
  if (editando) {
    const j = juegos.find((x) => x.id === editando);
    Object.assign(j, datos);
  } else {
    id = nuevoId();
    juegos.push({ id, creado: Date.now(), ...datos });
  }
  guardar();
  if (datos.portada) precargarPortada(datos.portada);

  const veniaDeFicha = !!juegoAbierto;
  cerrarForm();
  if (datos.lista !== listaActiva) cambiarLista(datos.lista);
  else pintarLista();
  if (veniaDeFicha) abrirFicha(id);
}

/* ===== Buscador de portadas e información (Wikipedia + Wikidata, sin clave) ===== */
const Q_VIDEOJUEGO = 'Q7889';

function pintarPortadaForm(mensaje) {
  pintarPortada($('form-portada'), $('c-nombre').value.trim() || '?', portadaForm);
  $('portada-estado').textContent = mensaje;
  $('portada-otra').disabled = candidatos.length < 2;
  $('portada-quitar').disabled = !portadaForm;
}

async function pedirJSON(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}

/* Busca páginas de Wikipedia: título, imagen y su id de Wikidata */
async function buscarEnWikipedia(idioma, consulta) {
  const params = new URLSearchParams({
    action: 'query', format: 'json', origin: '*',
    generator: 'search', gsrsearch: consulta, gsrlimit: '8', gsrnamespace: '0',
    prop: 'pageimages|pageprops', piprop: 'thumbnail', pithumbsize: '600', pilicense: 'any',
    ppprop: 'wikibase_item'
  });
  const datos = await pedirJSON(`https://${idioma}.wikipedia.org/w/api.php?${params}`);
  return Object.values((datos.query && datos.query.pages) || {})
    .sort((a, b) => a.index - b.index)
    .map((p) => ({
      titulo: p.title,
      qid: p.pageprops && p.pageprops.wikibase_item,
      img: p.thumbnail && p.thumbnail.source && !/\.svg/i.test(p.thumbnail.source) ? p.thumbnail.source : ''
    }))
    .filter((c) => c.qid);
}

/* Trae entidades de Wikidata en grupos de 50 */
async function entidadesWikidata(ids, props) {
  const res = {};
  for (let i = 0; i < ids.length; i += 50) {
    const params = new URLSearchParams({
      action: 'wbgetentities', format: 'json', origin: '*',
      ids: ids.slice(i, i + 50).join('|'), props, languages: 'es|en', sitefilter: 'eswiki|enwiki'
    });
    const datos = await pedirJSON(`https://www.wikidata.org/w/api.php?${params}`);
    Object.assign(res, datos.entities || {});
  }
  return res;
}

function idsDe(ent, prop) {
  return ((ent.claims && ent.claims[prop]) || [])
    .map((c) => c.mainsnak && c.mainsnak.datavalue && c.mainsnak.datavalue.value && c.mainsnak.datavalue.value.id)
    .filter(Boolean);
}

function anioDe(ent) {
  const anios = ((ent.claims && ent.claims.P577) || [])
    .map((c) => c.mainsnak && c.mainsnak.datavalue && c.mainsnak.datavalue.value && c.mainsnak.datavalue.value.time)
    .filter(Boolean)
    .map((t) => parseInt(t.slice(1, 5), 10))
    .filter((n) => n > 1950);
  return anios.length ? Math.min(...anios) : '';
}

/* Tamaño del juego (P3575 en Wikidata), con la plataforma si la indica */
const FACTOR_BYTES = { '': 1, kilo: 1e3, mega: 1e6, giga: 1e9, tera: 1e12, kibi: 2 ** 10, mebi: 2 ** 20, gibi: 2 ** 30, tebi: 2 ** 40 };

function qidDeUnidad(unidad) {
  const m = /(Q\d+)$/.exec(unidad || '');
  return m ? m[1] : '';
}

function reclamosTamano(ent) {
  return ((ent.claims && ent.claims.P3575) || []).filter(
    (c) => c.rank !== 'deprecated' && c.mainsnak && c.mainsnak.datavalue && c.mainsnak.datavalue.value
  );
}

function idsRelacionadosTamano(ent) {
  const ids = [];
  for (const c of reclamosTamano(ent)) {
    const u = qidDeUnidad(c.mainsnak.datavalue.value.unit);
    if (u) ids.push(u);
    for (const q of (c.qualifiers && c.qualifiers.P400) || []) {
      if (q.datavalue && q.datavalue.value && q.datavalue.value.id) ids.push(q.datavalue.value.id);
    }
  }
  return ids;
}

function tamanosDe(ent, nombres) {
  const res = [];
  for (const c of reclamosTamano(ent)) {
    const v = c.mainsnak.datavalue.value;
    const unidad = nombres[qidDeUnidad(v.unit)];
    const nombreUnidad = ((unidad && unidad.labels && unidad.labels.en) || {}).value || '';
    const m = /^(kilo|mega|giga|tera|kibi|mebi|gibi|tebi)?byte$/i.exec(nombreUnidad.trim());
    const cantidad = parseFloat(v.amount);
    if (!m || !(cantidad > 0)) continue;
    const gb = (cantidad * FACTOR_BYTES[(m[1] || '').toLowerCase()]) / 1e9;
    if (gb < 0.05) continue; // menos de 50 MB: casi siempre son juegos viejos o datos raros
    const plataformas = ((c.qualifiers && c.qualifiers.P400) || [])
      .map((q) => q.datavalue && q.datavalue.value && etiqueta(nombres[q.datavalue.value.id]))
      .filter(Boolean);
    res.push({ gb: Math.round(gb * 10) / 10, plataformas });
  }
  return res;
}

/* Elige el tamaño para la plataforma escrita; si no hay uno específico, el general o el mayor */
function tamanoPara(c, plataforma) {
  const lista = (c && c.tamanos) || [];
  if (!lista.length) return '';
  const exacto = plataforma && lista.find((t) => t.plataformas.some((p) => p.toLowerCase() === plataforma.trim().toLowerCase()));
  if (exacto) return exacto.gb;
  const generales = lista.filter((t) => !t.plataformas.length);
  return Math.max(...(generales.length ? generales : lista).map((t) => t.gb));
}

function etiqueta(ent) {
  if (!ent || !ent.labels) return '';
  return (ent.labels.es || ent.labels.en || {}).value || '';
}

/* Resumen corto de Wikipedia (español si existe) */
async function resumenDe(info) {
  if (!info.pagina) return '';
  const params = new URLSearchParams({
    action: 'query', format: 'json', origin: '*', prop: 'extracts',
    exintro: '1', explaintext: '1', exsentences: '3', redirects: '1', titles: info.pagina.titulo
  });
  const datos = await pedirJSON(`https://${info.pagina.idioma}.wikipedia.org/w/api.php?${params}`);
  const p = Object.values((datos.query && datos.query.pages) || {})[0];
  return p && p.extract ? p.extract.replace(/\s+/g, ' ').trim() : '';
}

async function buscarPortadas(nombre) {
  const id = ++busquedaId;
  if (!navigator.onLine) {
    pintarPortadaForm('Sin conexión. La portada y la información se buscan cuando tengas internet.');
    return;
  }
  pintarPortadaForm('Buscando portada e información…');

  const consultas = [['en', `${nombre} video game`], ['es', `${nombre} videojuego`], ['en', nombre]];
  const paginas = [];
  try {
    for (const [idioma, consulta] of consultas) {
      const encontradas = await buscarEnWikipedia(idioma, consulta);
      if (id !== busquedaId) return;
      for (const c of encontradas) if (!paginas.some((x) => x.qid === c.qid)) paginas.push(c);
      if (paginas.length >= 8) break;
    }

    // Datos de cada página en Wikidata; se quedan solo los videojuegos
    const ents = await entidadesWikidata(paginas.map((p) => p.qid), 'claims|sitelinks');
    if (id !== busquedaId) return;
    let juegosEncontrados = paginas.filter((p) => ents[p.qid] && idsDe(ents[p.qid], 'P31').includes(Q_VIDEOJUEGO));
    juegosEncontrados = juegosEncontrados.slice(0, 5);

    // Nombres de géneros, desarrolladores y plataformas
    const relacionados = new Set();
    for (const p of juegosEncontrados) {
      for (const prop of ['P136', 'P178', 'P400']) idsDe(ents[p.qid], prop).forEach((x) => relacionados.add(x));
      idsRelacionadosTamano(ents[p.qid]).forEach((x) => relacionados.add(x));
    }
    const nombres = relacionados.size ? await entidadesWikidata([...relacionados], 'labels') : {};
    if (id !== busquedaId) return;

    const nuevos = juegosEncontrados.map((p) => {
      const ent = ents[p.qid];
      const links = ent.sitelinks || {};
      const sitio = links.eswiki ? { idioma: 'es', titulo: links.eswiki.title } : links.enwiki ? { idioma: 'en', titulo: links.enwiki.title } : null;
      const lista = (prop, max) => [...new Set(idsDe(ent, prop).map((x) => etiqueta(nombres[x])).filter(Boolean))].slice(0, max);
      return {
        img: p.img,
        titulo: sitio ? sitio.titulo : p.titulo,
        pagina: sitio,
        anio: anioDe(ent),
        genero: lista('P136', 3).join(', '),
        desarrollador: lista('P178', 3).join(', '),
        plataformas: lista('P400', 20),
        tamanos: tamanosDe(ent, nombres),
        descripcion: null
      };
    });

    // Al editar, la portada que ya tenía queda como primera opción (sin cambiar datos)
    const original = editando ? (juegos.find((x) => x.id === editando) || {}).portada : '';
    if (original && !nuevos.some((c) => c.img === original)) nuevos.unshift({ img: original, original: true, plataformas: [] });

    candidatos = nuevos;
    indiceCandidato = 0;
    if (!candidatos.length) {
      portadaForm = '';
      pintarPlataformas([]);
      pintarPortadaForm('No encontré ese juego. Llena los datos a mano.');
      return;
    }
    await aplicarCandidato(id);
  } catch (e) {
    if (id !== busquedaId) return;
    pintarPortadaForm('No se pudo buscar. Revisa tu conexión e inténtalo de nuevo.');
  }
}

/* Pone portada e información del candidato actual en el formulario */
async function aplicarCandidato(id) {
  const c = candidatos[indiceCandidato];
  portadaForm = c.img || '';
  const pos = candidatos.length > 1 ? ` (${indiceCandidato + 1} de ${candidatos.length})` : '';

  if (c.original) {
    pintarPlataformas([]);
    pintarPortadaForm('Portada guardada' + pos + '.');
    return;
  }

  ponerAuto('c-anio', c.anio);
  ponerAuto('c-genero', c.genero);
  ponerAuto('c-desarrollador', c.desarrollador);
  ponerAuto('c-tamano', tamanoPara(c, $('c-plataforma').value));
  pintarPlataformas(c.plataformas);
  pintarPortadaForm(c.titulo + pos);

  if (c.descripcion === null) {
    try {
      c.descripcion = await resumenDe(c);
    } catch (e) {
      c.descripcion = '';
    }
    if (id !== busquedaId || candidatos[indiceCandidato] !== c) return;
  }
  ponerAuto('c-descripcion', c.descripcion);
}

/* Pone el valor encontrado; si no hay, borra lo que puso otro resultado antes */
let autollenado = {};
function ponerAuto(campo, valor) {
  const el = $(campo);
  if (valor) {
    el.value = valor;
    autollenado[campo] = String(valor);
  } else if (autollenado[campo] && el.value === autollenado[campo]) {
    el.value = '';
    delete autollenado[campo];
  }
}

/* Botones para elegir la plataforma entre las encontradas */
function pintarPlataformas(lista) {
  const cont = $('plataformas-sugeridas');
  cont.textContent = '';
  cont.hidden = !lista.length;
  for (const p of lista) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip';
    b.textContent = p;
    if ($('c-plataforma').value === p) b.classList.add('sel');
    b.addEventListener('click', () => {
      $('c-plataforma').value = p;
      const actual = candidatos[indiceCandidato];
      if (actual && !actual.original) ponerAuto('c-tamano', tamanoPara(actual, p));
      cont.querySelectorAll('.chip').forEach((x) => x.classList.toggle('sel', x === b));
    });
    cont.appendChild(b);
  }
}

function programarBusqueda() {
  clearTimeout(temporizadorBusqueda);
  const nombre = $('c-nombre').value.trim();
  if (nombre.length < 2) {
    busquedaId++;
    if (!editando) { portadaForm = ''; candidatos = []; }
    pintarPlataformas([]);
    pintarPortadaForm('Escribe el nombre para buscar la portada y la información.');
    return;
  }
  temporizadorBusqueda = setTimeout(() => buscarPortadas(nombre), 700);
}

function otraPortada() {
  if (candidatos.length < 2) return;
  indiceCandidato = (indiceCandidato + 1) % candidatos.length;
  aplicarCandidato(busquedaId);
}

function quitarPortada() {
  portadaForm = '';
  pintarPortadaForm('Sin portada.');
}

/* Pide la imagen para que el service worker la guarde y se vea sin conexión */
function precargarPortada(url) {
  const img = new Image();
  img.referrerPolicy = 'no-referrer';
  img.src = url;
}

/* ===== Eventos ===== */
document.querySelectorAll('.pestana').forEach((p) => p.addEventListener('click', () => cambiarLista(p.dataset.lista)));
$('btn-agregar').addEventListener('click', () => abrirForm(null));
$('buscar').addEventListener('input', pintarLista);
for (const id of FILTROS) $(id).addEventListener('change', pintarLista);
$('panel-restablecer').addEventListener('click', restablecerFiltro);

$('ficha-volver').addEventListener('click', cerrarFicha);
$('ficha-editar').addEventListener('click', () => abrirForm(juegoAbierto));
$('ficha-borrar').addEventListener('click', borrarJuego);

$('form-cancelar').addEventListener('click', cerrarForm);
$('form-guardar').addEventListener('click', guardarForm);
$('formulario').addEventListener('submit', (e) => { e.preventDefault(); guardarForm(); });
$('c-nombre').addEventListener('input', () => {
  $('c-nombre').classList.remove('invalido');
  $('err-nombre').hidden = true;
  programarBusqueda();
});
$('portada-otra').addEventListener('click', otraPortada);
$('portada-quitar').addEventListener('click', quitarPortada);

/* ===== Inicio ===== */
pintarLista();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
}
