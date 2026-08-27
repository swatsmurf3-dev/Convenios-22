// ═══════════════════════════════════════════════════════════════
// ia-imagen.js — reducir la foto ANTES de que toque la red
// ═══════════════════════════════════════════════════════════════
//
// POR QUÉ EXISTE ESTE ARCHIVO
//
// El escaneo dejó de funcionar el día que la llamada a Gemini pasó por
// la función de Netlify (gemini-proxy) para sacar la key del APK. El
// cambio era correcto y no se revierte — pero metió dos topes que antes
// no existían, porque una función de Netlify corre sobre Lambda:
//
//   · 6 MB de cuerpo de petición (tope duro; por encima ni se invoca)
//   · 10 segundos de ejecución (plan gratuito de Netlify)
//
// Y los cuatro escáneres mandaban el archivo TAL COMO SALE DE LA
// CÁMARA. Un teléfono de hoy da 3–8 MB por foto; en base64 son 4–11 MB.
// O sea: por encima del tope, siempre, con cualquier foto decente.
//
// El aviso ya estaba escrito en ia-nucleo-escaneo.js —"mandar fotos a
// través de una función que se corta a los 10 segundos habría sido
// cambiar un problema por otro peor"— y el proxy lo deshizo sin que
// nadie lo notara, porque el error que salía decía "toma la foto más de
// frente", que manda a repetir la foto para siempre.
//
// QUÉ HACE ESTO
//
// Reduce y recomprime antes de enviar. Una pantalla de PAX o del SRCyC
// es texto sobre fondo plano: comprime muchísimo. De 4 MB se baja a
// 150–250 KB sin perder un dígito. Eso arregla los 6 MB con veinte
// veces de margen y, de paso, ataca los 10 segundos por dos lados:
// se sube en un par de segundos en vez de treinta, y Gemini tiene que
// leer menos mosaicos de imagen.
//
// POR QUÉ NO SE REUSA _comprimir DE fotos-cliente.js
//
// No es la misma decisión. Ahí se comprime la CARA de una persona o la
// fachada de una casa: lo que importa es reconocerla, y 30–90 KB sobran.
// Aquí lo que importa es que un 8 no se confunda con un 3 en un número
// de veinte dígitos. Son dos compromisos distintos sobre la misma
// operación, y fundirlos obligaría a que uno de los dos cediera. Lo que
// sí se comparte es la lección: nada sale hacia la red sin pasar por
// aquí.
//
// Módulo sin importaciones a propósito: lo usan ia-mensajes.js y
// ia-directos.js, y una dependencia cruzada más en ese grafo es justo
// lo que no hace falta.
// ═══════════════════════════════════════════════════════════════

// Lado mayor en píxeles y calidad JPEG, en dos escalones.
//
// NORMAL es el que se usa siempre. DEGRADADO solo entra cuando el
// servidor se quedó sin tiempo: menos píxeles son menos mosaicos que
// leer, y por tanto una respuesta más rápida. Es peor lectura, pero
// una lectura peor con aviso gana a ninguna lectura.
//
// 1400 y no 1600: por debajo de ~1200 el OCR empieza a perder dígitos
// en los números de cuenta (probado con la cartera real); por encima de
// 1400 lo único que crece es la espera.
export const ESCANEO_NORMAL    = { lado: 1400, calidad: 0.75 };
export const ESCANEO_DEGRADADO = { lado: 1000, calidad: 0.65 };

// Tope propio, por debajo del de Lambda. Si tras comprimir sigue por
// encima, algo salió muy mal (una foto rarísima, un PNG enorme) y es
// mejor decirlo que mandar algo que va a rebotar sin explicación.
const TOPE_BASE64_KB = 3500;

/**
 * Reduce un dataURL y devuelve otro dataURL JPEG.
 *
 * ── POR QUÉ ESTO LLEVA RELOJ ────────────────────────────────────────
 * Esta función corre en un WebView que está TAPADO por una hoja nativa.
 * Capacitor le llama onPause() y, aunque ejecutarEnJs() lo despierta
 * antes de cada llamada, decodificar una imagen no es JavaScript: es
 * trabajo del motor de render, en otro hilo, que entrega el `load` por
 * la cola del hilo principal.
 *
 * Si ese `load` no llega —renderizador en segundo plano, memoria justa
 * con la cartera entera cargada, una foto de 12 MP que son 48 MB de
 * mapa de bits— la promesa NO SE RESUELVE NUNCA. Y una promesa que no
 * resuelve, dentro de un async, es exactamente lo mismo que una app
 * colgada: ni resultado, ni error, ni una letra. Setenta segundos de
 * sondeo y "Tardó demasiado".
 *
 * Es el mismo tipo de fallo que ya obligó a poner tope a los fetch, y
 * lo metí yo al añadir la compresión. Con reloj, lo peor que pasa es
 * que se manda la imagen sin comprimir — que en el camino nativo ya
 * viene a 1600px y es perfectamente utilizable.
 *
 * Si algo falla —canvas bloqueado, imagen que no decodifica, tiempo
 * agotado— devuelve el original sin tocar. Perder la compresión es
 * malo; perder el escaneo entero por un fallo del canvas sería peor.
 */
export function comprimirParaEscaneo(dataUrl, perfil){
  const p = perfil || ESCANEO_NORMAL;
  return new Promise(resolve => {
    let listo = false;
    const entregar = (v, motivo) => {
      if(listo) return;
      listo = true;
      if(motivo) window._traza && window._traza('ia-imagen/comprimir', motivo);
      resolve(v);
    };
    // 8 s de sobra para decodificar y redibujar. Si no dio tiempo, no
    // va a dar: se sigue con la original en vez de esperar sentado.
    const reloj = setTimeout(() => entregar(dataUrl, 'sin decodificar en 8 s; se manda sin comprimir'), 8000);
    try{
      const im = new Image();
      im.onload = () => {
        clearTimeout(reloj);
        try{
          const lado = Math.max(im.naturalWidth || im.width, im.naturalHeight || im.height);
          if(!lado){ entregar(dataUrl, 'imagen sin medidas'); return; }
          const f = lado > p.lado ? (p.lado / lado) : 1;
          const w = Math.max(1, Math.round((im.naturalWidth  || im.width)  * f));
          const h = Math.max(1, Math.round((im.naturalHeight || im.height) * f));
          const cv = document.createElement('canvas');
          cv.width = w; cv.height = h;
          const ctx = cv.getContext('2d');
          // Fondo blanco antes de dibujar: un PNG con transparencia
          // sobre JPEG sale con el fondo NEGRO, y una pantalla de PAX
          // en negativo no la lee nadie.
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(im, 0, 0, w, h);
          entregar(cv.toDataURL('image/jpeg', p.calidad), null);
        }catch(e){ entregar(dataUrl, e); }
      };
      im.onerror = (e) => { clearTimeout(reloj); entregar(dataUrl, 'no decodifica'); };
      im.src = dataUrl;
    }catch(e){
      clearTimeout(reloj);
      entregar(dataUrl, e);
    }
  });
}

/** Lee un File del <input type="file"> como dataURL completo. */
export function archivoADataUrl(file){
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload  = () => res(String(r.result || ''));
    r.onerror = () => rej(new Error('No se pudo leer la imagen.'));
    r.readAsDataURL(file);
  });
}

/**
 * Parte un dataURL en lo que pide la API de Gemini, comprobando de paso
 * que quepa. Devuelve {b64, mime, kb}.
 *
 * Lanza si sigue siendo enorme — con un mensaje que dice QUÉ pasó, no
 * "toma la foto más de frente".
 */
export function partirDataUrl(dataUrl){
  const s = String(dataUrl || '');
  const b64 = s.split(',')[1] || '';
  const mime = (s.match(/^data:([^;]+);/) || [])[1] || 'image/jpeg';
  const kb = Math.round(b64.length / 1024);
  if(!b64) throw new Error('La imagen llegó vacía. Vuelve a tomar la foto.');
  if(kb > TOPE_BASE64_KB){
    throw new Error(`La imagen pesa ${Math.round(kb/1024*10)/10} MB y el servidor solo admite unos 3 MB. Toma la foto más cerca de la pantalla, sin abarcar todo el escritorio.`);
  }
  return { b64, mime, kb };
}

/**
 * Prepara una imagen para mandarla a Gemini: comprime y parte.
 * Un solo punto de entrada para los cuatro escáneres.
 */
export async function prepararImagen(dataUrl, perfil){
  const chico = await comprimirParaEscaneo(dataUrl, perfil);
  return partirDataUrl(chico);
}
