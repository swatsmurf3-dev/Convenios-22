#!/usr/bin/env node
/**
 * ESPEJO DEL CIERRE DIFERIDO Y DEL TELÓN
 * =====================================================================
 *
 * POR QUÉ EXISTE
 * --------------
 * El menú hacía esto en dos líneas seguidas:
 *
 *     ShellPlugin.emitirNavegar(destino)   // avisa a JS, ASÍNCRONO
 *     activity.finish()                    // se cierra YA
 *
 * La pantalla de salida se cerraba ANTES de que JS hubiera empezado a
 * pedir la de entrada, y en ese hueco el MainActivity —o sea el
 * WebView, o sea el HTML— quedaba al frente. Eso es lo que se veía al
 * saltar entre pestañas.
 *
 * La corrección es una máquina de estados pequeña con CUATRO salidas, y
 * si falta una el resultado no es un dibujo feo: es una pantalla que no
 * se cierra o una que se cierra sola 1,2 s después de llegar.
 *
 * Kotlin no se puede verificar antes de entregarlo. Esta máquina sí,
 * porque es cálculo puro: identidades, un reloj y unas ramas. Mismo
 * criterio que espejo-cartera.mjs y espejo-voronoi.mjs.
 *
 * QUÉ PRUEBA
 * ----------
 *   1. Navegar a otra pantalla        -> el MainActivity NUNCA se ve.
 *   2. Ajustes -> Mensajes            -> misma Activity repintada en
 *                                        sitio: NO se apaga sola.
 *   3. Doble toque en la barra        -> una sola emisión, no dos.
 *   4. El destino no llega            -> a los 1,2 s se cierra igual.
 *   5. La pendiente muere por su lado -> el reloj no dispara sobre ella.
 *   6. Atrás desde una nativa         -> el telón baja.
 *   7. Quién se ve durante el turno   -> la saliente, no el contenedor.
 *   8. El destino no llega porque la  -> el reloj no cierra nada en
 *      app se fue a segundo plano        segundo plano; se resuelve solo
 *                                        al volver (18-sep-2026).
 *
 * Si esto pasa y aun así falla en el teléfono, el fallo está en el
 * puente o en el ciclo de vida de Android, no en estas ramas.
 */

const fallos = [];
const hechos = [];

function comprueba(que, condicion, detalle) {
  if (condicion) hechos.push('  ✓ ' + que);
  else fallos.push('  ✗ ' + que + (detalle ? '  — ' + detalle : ''));
}

// ── EL MUNDO: Activities y reloj, lo mínimo para que la máquina corra ──

class Pantalla {
  constructor(nombre, esContenedor) {
    this.nombre = nombre;
    this.esContenedor = !!esContenedor;
    this.viva = true;
  }
  get isFinishing() { return !this.viva; }
  get isDestroyed() { return !this.viva; }
}

class Reloj {
  constructor() { this.pendientes = new Map(); this.siguiente = 1; this.ahora = 0; }
  postDelayed(fn, ms) {
    const id = this.siguiente++;
    this.pendientes.set(id, { fn, cuando: this.ahora + ms });
    return id;
  }
  removeCallbacks(id) { this.pendientes.delete(id); }
  armados() { return this.pendientes.size; }
  avanzar(ms) {
    this.ahora += ms;
    for (const [id, t] of [...this.pendientes.entries()]) {
      if (t.cuando <= this.ahora) { this.pendientes.delete(id); t.fn(); }
    }
  }
}

// ── LA MÁQUINA — transcripción de ShellNav.kt, rama por rama ──────────

const ESPERA_MAX_CIERRE = 1200;

class ShellNav {
  constructor() {
    this.reloj = new Reloj();
    this.porCerrar = null;
    this.relojDeCierre = null;
    this.visible = null;
    this.telon = null;        // última orden mandada a JS
    this.cerradas = [];
    this.emisiones = [];
    this.primerPlano = true;  // por defecto, como en las pruebas viejas
  }

  yaSeVa(act) { return this.porCerrar === act; }

  olvidarCierre() {
    if (this.relojDeCierre !== null) this.reloj.removeCallbacks(this.relojDeCierre);
    this.relojDeCierre = null;
    this.porCerrar = null;
  }

  cerrarPendiente() {
    const act = this.porCerrar;
    this.olvidarCierre();
    if (act === null || act.isFinishing || act.isDestroyed) return;
    this.cerradas.push(act.nombre);
    this.alDestruirse(act);          // finish() -> onDestroy
  }

  cerrarCuandoLlegueLaSiguiente(saliente) {
    const previa = this.porCerrar;
    if (previa !== null && previa !== saliente) this.cerrarPendiente();
    this.olvidarCierre();
    this.porCerrar = saliente;
    this.relojDeCierre = this.reloj.postDelayed(() => {
      // Ver ShellNav.kt: el reloj no se pausa en segundo plano, así
      // que "nadie llegó" no significa abandono si la app entera está
      // fuera — significa que nadie PUDO llegar. Se deja pendiente.
      if (!this.primerPlano) return;
      this.cerrarPendiente();
    }, ESPERA_MAX_CIERRE);
  }

  alReanudarse(a) {
    this.visible = a;
    const pendiente = this.porCerrar;
    if (pendiente !== null) {
      if (pendiente === a) this.olvidarCierre();
      else this.cerrarPendiente();
    }
    this.telon = !a.esContenedor;
  }

  alDestruirse(a) {
    a.viva = false;
    if (this.porCerrar === a) this.olvidarCierre();
  }

  instalar(act) {
    if (this.yaSeVa(act)) this.olvidarCierre();
    const esperandoTurno = this.porCerrar;
    if (esperandoTurno === null || esperandoTurno === act) this.visible = act;
  }

  /**
   * Salida 5. La llama el plugin cuando el destino ya estaba vivo y se
   * repinta en sitio: no hay startActivity, así que no habrá onResume.
   */
  repintadoEnSitio() {
    if (this.porCerrar !== null) this.cerrarPendiente();
  }

  /** El toque en la barra. Devuelve si el menú marca la pestaña. */
  tocarPestana(act, tabPropia, destino, cerrarAlNavegar) {
    if (destino === tabPropia) return true;
    if (this.yaSeVa(act)) return false;
    this.emisiones.push(destino);
    if (cerrarAlNavegar) this.cerrarCuandoLlegueLaSiguiente(act);
    return true;
  }
}

// ── 1 · NAVEGAR A OTRA PANTALLA: EL CONTENEDOR NO SE VE ──────────────
{
  const nav = new ShellNav();
  const principal = new Pantalla('MainActivity', true);
  const cartera = new Pantalla('CarteraSheet');
  const hoy = new Pantalla('HoySheet');

  nav.alReanudarse(cartera);
  const vistas = [];
  const anota = () => vistas.push(nav.visible.nombre);
  anota();

  nav.tocarPestana(cartera, 'cartera', 'hoy', true);
  anota();
  // JS recibe navegar -> showView('hoy') -> marcarPestana(MainActivity)
  nav.instalar(principal); anota();
  // ...y pide Hoy, que no existe: se lanza de verdad.
  nav.instalar(hoy); anota();          // onCreate
  nav.alReanudarse(hoy); anota();      // onResume

  comprueba('navegar entre pestañas nunca deja ver el contenedor del WebView',
    !vistas.includes('MainActivity'), 'se vio: ' + vistas.join(' → '));
  comprueba('la saliente se cierra cuando la entrante ya está encima',
    nav.cerradas.length === 1 && nav.cerradas[0] === 'CarteraSheet',
    'cerradas: ' + JSON.stringify(nav.cerradas));
  comprueba('el reloj de cierre queda desarmado',
    nav.reloj.armados() === 0 && nav.porCerrar === null);

  // Y a los 1,2 s no pasa nada más: nadie cierra a Hoy.
  nav.reloj.avanzar(5000);
  comprueba('la entrante sigue viva pasada la espera máxima', hoy.viva);
}

// ── 2 · AJUSTES -> MENSAJES: MISMA ACTIVITY, REPINTADA EN SITIO ──────
// El plugin ve yaEstaAbierta() y NO lanza nada: llama a pintar(), que
// llama a instalar(). Sin la salida 3, el reloj la apagaría sola.
{
  const nav = new ShellNav();
  const ajustes = new Pantalla('AjustesSheet');
  nav.alReanudarse(ajustes);

  nav.tocarPestana(ajustes, 'ajustes', 'mensajes', true);
  comprueba('al navegar queda una pantalla esperando turno',
    nav.porCerrar === ajustes);

  nav.instalar(ajustes);               // pintar() con la pestaña nueva
  comprueba('repintarse en sitio cancela el cierre pendiente',
    nav.porCerrar === null && nav.reloj.armados() === 0);

  nav.reloj.avanzar(5000);
  comprueba('Ajustes/Mensajes NO se apaga sola pasada la espera',
    ajustes.viva && nav.cerradas.length === 0,
    'cerradas: ' + JSON.stringify(nav.cerradas));
}

// La otra mitad del mismo caso: si en vez de repintar se REUSA la
// Activity con singleTop, onResume llega sobre ella misma.
{
  const nav = new ShellNav();
  const ajustes = new Pantalla('AjustesSheet');
  nav.alReanudarse(ajustes);
  nav.tocarPestana(ajustes, 'ajustes', 'mensajes', true);
  nav.alReanudarse(ajustes);           // onNewIntent -> onResume, la misma
  nav.reloj.avanzar(5000);
  comprueba('volver al frente ella misma también cancela el cierre',
    ajustes.viva && nav.cerradas.length === 0);
}

// ── 3 · DOBLE TOQUE EN LA BARRA ──────────────────────────────────────
// La saliente sigue en pantalla a propósito, así que sigue respondiendo
// al tacto. Sin la guardia, el segundo toque abre una segunda pantalla.
{
  const nav = new ShellNav();
  const cartera = new Pantalla('CarteraSheet');
  nav.alReanudarse(cartera);

  nav.tocarPestana(cartera, 'cartera', 'hoy', true);
  const marca = nav.tocarPestana(cartera, 'cartera', 'ajustes', true);

  comprueba('el segundo toque durante el turno no emite otra navegación',
    nav.emisiones.length === 1 && nav.emisiones[0] === 'hoy',
    'emisiones: ' + JSON.stringify(nav.emisiones));
  comprueba('y tampoco marca una pestaña a la que no se va',
    marca === false);
}

// ── 4 · EL DESTINO NO LLEGA ──────────────────────────────────────────
// El peor caso tiene que ser el comportamiento de ayer con retraso,
// nunca una pantalla que se queda para siempre.
{
  const nav = new ShellNav();
  const cartera = new Pantalla('CarteraSheet');
  nav.alReanudarse(cartera);
  nav.tocarPestana(cartera, 'cartera', 'hoy', true);

  nav.reloj.avanzar(ESPERA_MAX_CIERRE - 1);
  comprueba('antes de la espera máxima la saliente sigue puesta', cartera.viva);

  nav.reloj.avanzar(2);
  comprueba('si nadie llega, la saliente se cierra igual',
    !cartera.viva && nav.cerradas[0] === 'CarteraSheet');
}

// ── 4 bis · EL DESTINO NO LLEGA PORQUE LA APP SE FUE (18-sep-2026) ───
// Reportado en campo: cambiar a otra app (o mandar un mensaje, que
// abre WhatsApp) justo tras armar el reloj. postDelayed no se pausa
// solo porque nada se vea, así que el reloj cumplía IGUAL en segundo
// plano y cerraba la saliente sin que nadie hubiera podido llegar —
// dejándola a medio morir (finish llamado, onDestroy todavía no)
// justo cuando el gestor volvía y tocaba algo.
{
  const nav = new ShellNav();
  const hoy = new Pantalla('HoySheet');
  const mensaje = new Pantalla('MensajeSheet');
  nav.alReanudarse(hoy);
  nav.tocarPestana(hoy, 'hoy', 'cartera', true);   // arma el reloj sobre Hoy

  nav.primerPlano = false;                         // se fue a otra app
  nav.reloj.avanzar(ESPERA_MAX_CIERRE + 100);
  comprueba('el reloj cumplido en segundo plano NO cierra nada',
    hoy.viva && nav.cerradas.length === 0,
    'cerradas: ' + JSON.stringify(nav.cerradas));
  comprueba('la pantalla se queda pendiente para resolverse al volver',
    nav.porCerrar === hoy);

  // Vuelve — y lo que resume no es Hoy (viene de mandar un mensaje):
  // la salida 1 de siempre resuelve lo que el reloj dejó pendiente.
  nav.primerPlano = true;
  nav.alReanudarse(mensaje);
  comprueba('al volver, la salida normal cierra lo pendiente — no el reloj',
    !hoy.viva && nav.cerradas[0] === 'HoySheet');
}

// ── 4 ter · LA MISMA SALIENTE VUELVE AL FRENTE TRAS EL SEGUNDO PLANO ─
{
  const nav = new ShellNav();
  const hoy = new Pantalla('HoySheet');
  nav.alReanudarse(hoy);
  nav.tocarPestana(hoy, 'hoy', 'cartera', true);

  nav.primerPlano = false;
  nav.reloj.avanzar(ESPERA_MAX_CIERRE + 100);
  nav.primerPlano = true;
  nav.alReanudarse(hoy);                            // la misma, no otra
  comprueba('si vuelve la misma pantalla, se cancela el cierre sin cerrarla',
    hoy.viva && nav.cerradas.length === 0 && nav.porCerrar === null);
}

// ── 5 · LA PENDIENTE MUERE POR SU CUENTA ─────────────────────────────
{
  const nav = new ShellNav();
  const cartera = new Pantalla('CarteraSheet');
  nav.alReanudarse(cartera);
  nav.tocarPestana(cartera, 'cartera', 'hoy', true);

  nav.alDestruirse(cartera);           // Android la recicla, o atrás
  comprueba('una pendiente que muere sola suelta el reloj',
    nav.porCerrar === null && nav.reloj.armados() === 0);

  nav.reloj.avanzar(5000);
  comprueba('y el reloj no dispara sobre una pantalla muerta',
    nav.cerradas.length === 0, 'cerradas: ' + JSON.stringify(nav.cerradas));
}

// ── 5 bis · IDA Y VUELTA RÁPIDA: Hoy -> Cartera -> Hoy ───────────────
// El enganche fino de todo esto: cuando se cierra la saliente, los
// plugins tienen que dejar de considerarla abierta EN EL ACTO, o la
// vuelta la repintaría en vez de lanzarla y se quedaría escondida
// detrás hasta que el reloj cerrara a la de encima.
//
// Funciona porque finish() pone isFinishing en true de forma síncrona y
// las tres yaEstaAbierta() del proyecto lo miran
// (`!isFinishing && !isDestroyed`). Si alguien las cambia por un simple
// "la referencia no es nula", esto se rompe y aquí se ve.
{
  const nav = new ShellNav();
  const hoy1 = new Pantalla('HoySheet#1');
  const cartera = new Pantalla('CarteraSheet');

  // El plugin: repinta si la pantalla sigue viva, lanza si no.
  const yaEstaAbierta = (p) => p !== null && !p.isFinishing && !p.isDestroyed;

  nav.alReanudarse(hoy1);
  nav.tocarPestana(hoy1, 'hoy', 'cartera', true);
  nav.instalar(cartera); nav.alReanudarse(cartera);
  comprueba('la ida cierra la primera Hoy', !hoy1.viva);

  nav.tocarPestana(cartera, 'cartera', 'hoy', true);
  comprueba('la vuelta ya NO considera abierta a la Hoy que se cerró',
    !yaEstaAbierta(hoy1), 'la repintaría escondida detrás de Cartera');

  const hoy2 = new Pantalla('HoySheet#2');   // se lanza una nueva
  nav.instalar(hoy2); nav.alReanudarse(hoy2);
  comprueba('la vuelta cierra Cartera y deja arriba la Hoy nueva',
    !cartera.viva && hoy2.viva && nav.visible === hoy2);
}

// ── 5 ter · EL DESTINO YA ESTABA VIVO DEBAJO ─────────────────────────
// «Ver los vencidos» desde Hoy abre Cartera ENCIMA de Hoy sin cerrarla.
// Al tocar luego «Hoy», el plugin ve que sigue viva y la REPINTA: no
// hay startActivity, o sea que no hay onResume y la salida 1 no puede
// disparar. Sin la salida 5 el menú tardaba 1,2 s en responder.
{
  const nav = new ShellNav();
  const hoy = new Pantalla('HoySheet');
  const cartera = new Pantalla('CarteraSheet');

  nav.alReanudarse(hoy);
  nav.instalar(cartera); nav.alReanudarse(cartera);   // showView desde el HTML
  comprueba('abrir Cartera desde el HTML no cierra Hoy', hoy.viva);

  nav.tocarPestana(cartera, 'cartera', 'hoy', true);
  nav.repintadoEnSitio();                             // el plugin repinta Hoy
  comprueba('la saliente se cierra en el acto, sin esperar el reloj',
    !cartera.viva && nav.reloj.armados() === 0);

  // Y en Ajustes -> Mensajes, donde el destino es la MISMA Activity, la
  // salida 3 ya canceló antes: no queda nada que cerrar.
  const nav2 = new ShellNav();
  const ajustes = new Pantalla('AjustesSheet');
  nav2.alReanudarse(ajustes);
  nav2.tocarPestana(ajustes, 'ajustes', 'mensajes', true);
  nav2.instalar(ajustes);        // pintar() -> salida 3
  nav2.repintadoEnSitio();       // y despues el plugin
  comprueba('el mismo gancho no cierra Ajustes al ir a Mensajes',
    ajustes.viva && nav2.cerradas.length === 0);
}

// ── 6 · EL TELÓN ─────────────────────────────────────────────────────
{
  const nav = new ShellNav();
  const principal = new Pantalla('MainActivity', true);
  const hoy = new Pantalla('HoySheet');

  nav.alReanudarse(principal);
  comprueba('con el contenedor delante, el telón baja', nav.telon === false);

  nav.alReanudarse(hoy);
  comprueba('con una pantalla nativa delante, el telón sube', nav.telon === true);

  nav.alDestruirse(hoy);               // atrás
  nav.alReanudarse(principal);
  comprueba('al volver atrás al contenedor, el telón baja otra vez',
    nav.telon === false);
}

// ── 7 · EL TELÓN NO PARPADEA EN EL HUECO ─────────────────────────────
// El lado de JS baja con retardo cancelable a propósito: si bajara al
// recibir la orden, lo haría justo en el hueco que viene a tapar.
{
  const reloj = new Reloj();
  let puesto = false, pendiente = null;
  const subir = () => {
    if (pendiente !== null) { reloj.removeCallbacks(pendiente); pendiente = null; }
    puesto = true;
  };
  const bajar = () => {
    if (pendiente !== null) reloj.removeCallbacks(pendiente);
    pendiente = reloj.postDelayed(() => { puesto = false; pendiente = null; }, 250);
  };

  subir();
  bajar();                 // una orden de bajar que llega en el salto
  reloj.avanzar(20);
  subir();                 // y la siguiente pantalla, 20 ms después
  reloj.avanzar(2000);
  comprueba('una bajada seguida de una subida no descubre el HTML', puesto);

  bajar();
  reloj.avanzar(2000);
  comprueba('una bajada sola sí baja el telón', !puesto);
}

// ── 8 · EL REVELADO NO SE TAPA ───────────────────────────────────────
// Mismo mal de la familia, otra pareja: la hoja de login es un
// BottomSheetDialogFragment y Hoy es una Activity de pantalla completa.
// Abrir Hoy al confirmar sesión dejaba los 4,45 s del revelado
// corriendo DEBAJO — y con caché de cartera, empezados ni siquiera.
{
  class Arranque {
    constructor(hojaNativaAbierta) {
      this.hojaAbierta = hojaNativaAbierta;
      this.reloj = new Reloj();
      this.reveladoEnCurso = false;
      this.tope = null;
      this.arranqueHecho = false;
      this.hoyAbierta = false;
      this.telon = false;
    }
    esperarRevelado() {
      if (this.reveladoEnCurso) return;
      this.reveladoEnCurso = true;
      this.telon = true;
      this.tope = this.reloj.postDelayed(() => this.terminarRevelado(), 7000);
    }
    terminarRevelado() {
      if (!this.reveladoEnCurso) return;
      if (this.tope !== null) this.reloj.removeCallbacks(this.tope);
      this.tope = null;
      this.reveladoEnCurso = false;
      this.abrirHoyAlArrancar();
    }
    /** onAuthStateChanged, rama con sesión. */
    sesionConfirmada() {
      if (this.hojaAbierta) this.esperarRevelado();
      this.abrirHoyAlArrancar();          // el camino de caché, síncrono
    }
    /** El snapshot de Firebase, que llega solo. */
    llegaronDatos() { this.abrirHoyAlArrancar(); }
    abrirHoyAlArrancar() {
      if (this.reveladoEnCurso) return;
      if (this.arranqueHecho) return;
      this.arranqueHecho = true;
      this.hoyAbierta = true;
    }
  }

  const conHoja = new Arranque(true);
  conHoja.sesionConfirmada();
  conHoja.llegaronDatos();
  conHoja.reloj.avanzar(4450);            // dura lo que dura el revelado
  comprueba('Hoy NO se abre mientras corre el revelado',
    !conHoja.hoyAbierta);
  comprueba('y el telón queda puesto para el hueco tras el dismiss()',
    conHoja.telon);

  conHoja.terminarRevelado();             // avisó 'loginExitoso'
  comprueba('Hoy se abre en cuanto la hoja avisa que terminó',
    conHoja.hoyAbierta);

  // Si el aviso no llegara, el gestor no puede quedarse sin cartera.
  const sinAviso = new Arranque(true);
  sinAviso.sesionConfirmada();
  sinAviso.reloj.avanzar(6999);
  comprueba('antes del tope duro Hoy sigue esperando', !sinAviso.hoyAbierta);
  sinAviso.reloj.avanzar(2);
  comprueba('si el aviso nunca llega, el tope de 7 s abre Hoy igual',
    sinAviso.hoyAbierta);

  // Login HTML o navegador: no hay revelado que respetar.
  const sinHoja = new Arranque(false);
  sinHoja.sesionConfirmada();
  comprueba('sin hoja nativa no se retiene nada', sinHoja.hoyAbierta);
}

// ── RESULTADO ────────────────────────────────────────────────────────
console.log('');
console.log('  ── espejo del cierre diferido y del telón ──');
for (const h of hechos) console.log(h);
for (const f of fallos) console.log(f);
console.log('');
console.log('════ comprobaciones: ' + (hechos.length + fallos.length) +
            ' · PROBLEMAS: ' + fallos.length + ' ════');
console.log('');
process.exit(fallos.length ? 1 : 0);
