// ═══════════════════════════════════════════════════════════════
// prefs-nativas.js — LO DE localStorage QUE KOTLIN NECESITA (v419)
// ═══════════════════════════════════════════════════════════════
//
// QUÉ HACE
// Copia al almacén nativo (native-plugins/prefs/PrefsNativas.kt) las
// claves de localStorage que una pantalla nativa lee o escribe: la firma
// del gestor, el gestor activo y su bolsa de ajustes, los avisos, el
// avance del Centro de envío y las preferencias de pantalla. Las dos
// listas de abajo son las mismas que PrefsNativas.EXACTAS / PREFIJOS.
//
// CÓMO, SIN TOCAR index.html
// Se envuelven setItem y removeItem de localStorage: la escritura de
// siempre ocurre igual y, si la clave es de las listas, se copia al
// plugin (juntas, una llamada por vuelta del bucle de eventos). Ninguna
// línea que ya lee o escribe localStorage cambia.
//
// QUIÉN ES LA VERDAD
// La primera vez se copia TODO lo de las listas al almacén nativo. Desde
// ahí la verdad es el almacén: al cargar, lo de allá se pone en
// localStorage (salvo lo que JS ya escribió en este arranque, que es más
// nuevo). Así lo que cambió una pantalla nativa con el WebView apagado
// aparece aquí. Si Kotlin escribe con el WebView encendido, avisa con
// 'prefsCambio' y se aplica al momento.
//
// Es un <script> clásico al principio de <head>: tiene que envolver
// localStorage antes de que nadie escriba. Sin plugin (navegador) no hace
// nada y todo sigue en localStorage como siempre.
// ═══════════════════════════════════════════════════════════════
(function(){
  var EXACTAS = ['nombreGestor','telGestor','telControlaMx','gestorActivo','ultimoGestor',
                 'modoSol','theme','iaTono','iaPanelV2',
                 'convau_grupos_excluidas_v1','convau_grupos_recibo_v1'];
  var PREFIJOS = ['ajustes:','aviso:','smsProgreso_'];

  function esNativa(k){
    k = String(k);
    if(EXACTAS.indexOf(k) !== -1) return true;
    for(var i=0;i<PREFIJOS.length;i++) if(k.indexOf(PREFIJOS[i]) === 0) return true;
    return false;
  }
  function traza(donde, e){
    try{ window._traza && window._traza('prefs-nativas/'+donde, e); }catch(err){ /* SILENCIOS-OK: la traza misma falló */ }
  }
  function plugin(){
    try{
      var P = window.Capacitor && window.Capacitor.Plugins;
      var m = P && P.PrefsNativas;
      return (m && typeof m.leerTodo === 'function' && typeof m.escribir === 'function') ? m : null;
    }catch(e){ return null; }
  }
  var ls;
  try{ ls = window.localStorage; }catch(e){ ls = null; }
  if(!ls || !window.Storage || !window.Storage.prototype || !plugin()) return;

  var proto = window.Storage.prototype;
  var setOrig = proto.setItem, remOrig = proto.removeItem;
  var aplicando = false;        // escribiendo lo que llegó de Kotlin: no se copia de vuelta
  var tocadas = {};             // lo que JS escribió en este arranque (gana a lo de allá)
  var cola = null;

  function mandar(cambios, extra){
    var P = plugin(); if(!P) return;
    var arg = { cambios: cambios };
    if(extra) for(var k in extra) arg[k] = extra[k];
    Promise.resolve().then(function(){ return P.escribir(arg); })
      .catch(function(e){ traza('escribir', e); });
  }
  function encolar(k, v){
    tocadas[k] = true;
    if(!cola){
      cola = {};
      Promise.resolve().then(function(){ var c = cola; cola = null; mandar(c); });
    }
    cola[k] = (v == null) ? null : String(v);
  }

  proto.setItem = function(k, v){
    var r = setOrig.apply(this, arguments);
    try{ if(!aplicando && this === ls && esNativa(k)) encolar(String(k), String(v)); }
    catch(e){ traza('setItem', e); }
    return r;
  };
  proto.removeItem = function(k){
    var r = remOrig.apply(this, arguments);
    try{ if(!aplicando && this === ls && esNativa(k)) encolar(String(k), null); }
    catch(e){ traza('removeItem', e); }
    return r;
  };

  function ponerLocal(k, v){
    aplicando = true;
    try{ if(v == null) remOrig.call(ls, k); else setOrig.call(ls, k, v); }
    catch(e){ traza('ponerLocal', e); }
    finally{ aplicando = false; }
  }
  function clavesLocales(){
    var out = [];
    try{ for(var i=0;i<ls.length;i++){ var k = ls.key(i); if(k != null && esNativa(k)) out.push(k); } }
    catch(e){ traza('clavesLocales', e); }
    return out;
  }

  var estado = { fuente:'localStorage', motivo:'cargando' };
  window._prefsNativasEstado = function(){ return estado; };

  Promise.resolve()
    .then(function(){ return plugin().leerTodo(); })
    .then(function(r){
      if(!r || typeof r !== 'object' || !r.datos || typeof r.datos !== 'object') throw new Error('el plugin contestó sin datos');
      var nat = r.datos, k, cambios = {};
      if(r.migrado !== true){
        // LA PRIMERA VEZ: localStorage tiene la verdad. Se copia entera.
        var locales = clavesLocales();
        for(k in nat) if(locales.indexOf(k) === -1 && esNativa(k)) cambios[k] = null;
        for(var i=0;i<locales.length;i++){
          var v = null;
          try{ v = ls.getItem(locales[i]); }catch(e){ traza('copiar', e); }
          if(v != null) cambios[locales[i]] = v;
        }
        mandar(cambios, { migrado: true });
        estado = { fuente:'nativa', motivo:'copiada de localStorage' };
        return;
      }
      // DESDE LA SEGUNDA: la verdad es el almacén nativo.
      var locales2 = clavesLocales();
      for(var j=0;j<locales2.length;j++){
        k = locales2[j];
        if(!tocadas[k] && !Object.prototype.hasOwnProperty.call(nat, k)) ponerLocal(k, null);
      }
      for(k in nat){
        if(!esNativa(k) || tocadas[k] || typeof nat[k] !== 'string') continue;
        var actual = null;
        try{ actual = ls.getItem(k); }catch(e){ traza('adoptar', e); }
        if(actual !== nat[k]) ponerLocal(k, nat[k]);
      }
      estado = { fuente:'nativa', motivo:'adoptada' };
    })
    .catch(function(e){
      estado = { fuente:'localStorage', motivo:'plugin falló: '+String((e && (e.message || e.errorMessage)) || e) };
      traza('leerTodo', e);
    });

  try{
    plugin().addListener('prefsCambio', function(d){
      try{
        var k = d && d.clave;
        if(!k || !esNativa(k)) return;
        ponerLocal(String(k), (d.valor == null) ? null : String(d.valor));
      }catch(e){ traza('prefsCambio', e); }
    });
  }catch(e){ traza('addListener', e); }
})();
