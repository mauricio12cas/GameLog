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

  for (const id of ['f-estado', 'f-ubicacion', 'f-plataforma']) {
    $(id).classList.toggle('activo', !!$(id).value);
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
      const pajar = [j.nombre, j.plataforma, j.genero, j.notas, j.ruta, j.mods].join(' ').toLowerCase();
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

  $('c-nombre').classList.remove('invalido');
  $('err-nombre').hidden = true;

  portadaForm = j ? j.portada || '' : '';
  candidatos = portadaForm ? [portadaForm] : [];
  indiceCandidato = 0;
  pintarPortadaForm(portadaForm ? 'Portada guardada.' : 'Escribe el nombre para buscar la portada.');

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

/* ===== Buscador de portadas (Wikipedia, sin clave) ===== */
function pintarPortadaForm(mensaje) {
  pintarPortada($('form-portada'), $('c-nombre').value.trim() || '?', portadaForm);
  $('portada-estado').textContent = mensaje;
  $('portada-otra').disabled = candidatos.length < 2;
  $('portada-quitar').disabled = !portadaForm;
}

async function buscarEnWikipedia(idioma, consulta) {
  const params = new URLSearchParams({
    action: 'query',
    format: 'json',
    origin: '*',
    generator: 'search',
    gsrsearch: consulta,
    gsrlimit: '8',
    gsrnamespace: '0',
    prop: 'pageimages',
    piprop: 'thumbnail',
    pithumbsize: '600',
    pilicense: 'any'
  });
  const r = await fetch(`https://${idioma}.wikipedia.org/w/api.php?${params}`);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const datos = await r.json();
  const paginas = Object.values((datos.query && datos.query.pages) || {});
  return paginas
    .filter((p) => p.thumbnail && p.thumbnail.source && !/\.svg/i.test(p.thumbnail.source))
    .sort((a, b) => a.index - b.index)
    .map((p) => p.thumbnail.source);
}

async function buscarPortadas(nombre) {
  const id = ++busquedaId;
  if (!navigator.onLine) {
    candidatos = portadaForm ? [portadaForm] : [];
    pintarPortadaForm('Sin conexión. Busca la portada cuando tengas internet.');
    return;
  }
  pintarPortadaForm('Buscando portada…');

  const consultas = [
    ['en', `${nombre} video game`],
    ['es', `${nombre} videojuego`],
    ['en', nombre]
  ];
  const encontrados = [];
  try {
    for (const [idioma, consulta] of consultas) {
      const urls = await buscarEnWikipedia(idioma, consulta);
      if (id !== busquedaId) return; // llegó una búsqueda más nueva
      for (const u of urls) if (!encontrados.includes(u)) encontrados.push(u);
      if (encontrados.length >= 3) break;
    }
  } catch (e) {
    if (id !== busquedaId) return;
    pintarPortadaForm('No se pudo buscar la portada. Inténtalo de nuevo.');
    return;
  }
  if (id !== busquedaId) return;

  // Al editar, la portada que ya tenía se queda como primera opción
  const original = editando ? (juegos.find((x) => x.id === editando) || {}).portada : '';
  if (original && !encontrados.includes(original)) encontrados.unshift(original);

  candidatos = encontrados;
  indiceCandidato = 0;
  if (candidatos.length) {
    portadaForm = candidatos[0];
    pintarPortadaForm(candidatos.length > 1 ? `Portada 1 de ${candidatos.length}.` : 'Portada encontrada.');
  } else {
    portadaForm = '';
    pintarPortadaForm('No encontré portada para ese nombre.');
  }
}

function programarBusqueda() {
  clearTimeout(temporizadorBusqueda);
  const nombre = $('c-nombre').value.trim();
  if (nombre.length < 2) {
    busquedaId++;
    if (!editando) { portadaForm = ''; candidatos = []; }
    pintarPortadaForm('Escribe el nombre para buscar la portada.');
    return;
  }
  temporizadorBusqueda = setTimeout(() => buscarPortadas(nombre), 700);
}

function otraPortada() {
  if (candidatos.length < 2) return;
  indiceCandidato = (indiceCandidato + 1) % candidatos.length;
  portadaForm = candidatos[indiceCandidato];
  pintarPortadaForm(`Portada ${indiceCandidato + 1} de ${candidatos.length}.`);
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
for (const id of ['f-estado', 'f-ubicacion', 'f-plataforma', 'f-orden']) $(id).addEventListener('change', pintarLista);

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
