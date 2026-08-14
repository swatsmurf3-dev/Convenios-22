#!/usr/bin/env node
/**
 * espejo-voronoi.mjs — el reparto del plano en zonas, comprobado
 *
 * ─────────────────────────────────────────────────────────────────
 * QUÉ RESUELVE
 * ─────────────────────────────────────────────────────────────────
 * Un mapa de zonas dibujado a mano solo le sirve a un gestor: García y
 * Romero tienen otras colonias y comparten el mismo APK. Y una zona
 * nueva en Firebase no aparecería nunca.
 *
 * Aquí entra UN PUNTO por zona —el centro de la colonia— y salen los
 * polígonos que reparten el plano completo, cada uno pegado a sus
 * vecinos reales. Zona nueva = punto nuevo = mapa redibujado, sin que
 * nadie toque un SVG.
 *
 * ─────────────────────────────────────────────────────────────────
 * CÓMO, Y POR QUÉ ASÍ
 * ─────────────────────────────────────────────────────────────────
 * Voronoi por RECORTE DE SEMIPLANOS, no por el algoritmo de Fortune.
 *
 * Fortune es O(n log n) y unas 400 líneas con estructuras de datos que
 * hay que depurar. Esto es O(n²) y unas 40 líneas: para cada zona se
 * arranca del rectángulo completo y se le recorta un semiplano por cada
 * otra zona. Con quince zonas, O(n²) son 225 recortes — nada.
 *
 * Y O(n²) simple se puede leer, probar y portar a Kotlin sin miedo.
 * O(n log n) con un error sutil es una app que dibuja mal y nadie sabe
 * por qué.
 *
 * Uso:  node herramientas/espejo-voronoi.mjs
 */

/* ═══════════════════════════════════════════════════════════════════
   PROYECCIÓN — de grados a plano
   ═══════════════════════════════════════════════════════════════════
   Equirectangular con corrección por coseno de la latitud. A escala de
   ciudad el error es de metros, y esto es un esquema, no un plano
   catastral.

   La `y` va NEGADA porque en pantalla crece hacia abajo y la latitud
   crece hacia arriba. Sin eso el mapa sale volteado y el norte queda
   al sur — un error que se ve, pero solo si conoces la ciudad. */
export function proyectar(sitios) {
  if (!sitios.length) return [];
  const latMedia = sitios.reduce((s, z) => s + z.lat, 0) / sitios.length;
  const k = Math.cos(latMedia * Math.PI / 180);
  return sitios.map(z => ({ ...z, x: z.lng * k, y: -z.lat }));
}

/** Lleva los puntos proyectados a una caja 0..1, con margen. */
export function normalizar(puntos, margen = 0.12) {
  if (!puntos.length) return [];
  const xs = puntos.map(p => p.x), ys = puntos.map(p => p.y);
  const x0 = Math.min(...xs), x1 = Math.max(...xs);
  const y0 = Math.min(...ys), y1 = Math.max(...ys);
  // Una sola zona, o todas en línea: se evita dividir entre cero.
  const anx = (x1 - x0) || 1, any = (y1 - y0) || 1;
  const esc = 1 - margen * 2;
  return puntos.map(p => ({
    ...p,
    x: margen + (p.x - x0) / anx * esc,
    y: margen + (p.y - y0) / any * esc,
  }));
}

/* ═══════════════════════════════════════════════════════════════════
   RECORTE POR SEMIPLANO
   ═══════════════════════════════════════════════════════════════════
   Deja del polígono solo la parte más cercana a `a` que a `b`.

   La frontera es la mediatriz del segmento a–b. Un punto p está del
   lado de `a` cuando (p − M) · (b − a) ≤ 0, con M el punto medio.
   Se recorta con Sutherland–Hodgman: se recorre el polígono por aristas
   y se conservan los vértices de dentro más los cruces con la frontera. */
export function recortarPorMediatriz(poligono, a, b) {
  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
  const dx = b.x - a.x, dy = b.y - a.y;
  const f = p => (p.x - mx) * dx + (p.y - my) * dy;

  const salida = [];
  for (let i = 0; i < poligono.length; i++) {
    const p1 = poligono[i];
    const p2 = poligono[(i + 1) % poligono.length];
    const f1 = f(p1), f2 = f(p2);
    const dentro1 = f1 <= 0, dentro2 = f2 <= 0;

    if (dentro1) salida.push(p1);
    // Cruza la frontera: se añade el punto exacto de cruce.
    if (dentro1 !== dentro2) {
      const t = f1 / (f1 - f2);
      salida.push({ x: p1.x + t * (p2.x - p1.x), y: p1.y + t * (p2.y - p1.y) });
    }
  }
  return salida;
}

/**
 * Una celda por sitio. `caja` es el rectángulo a repartir, en el orden
 * de las manecillas empezando arriba a la izquierda.
 */
export function celdas(sitios, caja) {
  const marco = caja || [
    { x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 },
  ];
  return sitios.map(a => {
    let poli = marco;
    for (const b of sitios) {
      if (b === a) continue;
      // Dos zonas geocodificadas al mismo punto se recortarían entre sí
      // hasta dejar las dos vacías. Se salta: la segunda hereda el
      // espacio y el aviso lo da quien geocodifica.
      if (b.x === a.x && b.y === a.y) continue;
      poli = recortarPorMediatriz(poli, a, b);
      if (poli.length < 3) break;
    }
    return { ...a, poligono: poli };
  });
}

/** Área con la fórmula del cordón de zapato. Sirve para comprobar. */
export function area(poli) {
  let s = 0;
  for (let i = 0; i < poli.length; i++) {
    const p = poli[i], q = poli[(i + 1) % poli.length];
    s += p.x * q.y - q.x * p.y;
  }
  return Math.abs(s) / 2;
}

/** ¿Está el punto dentro del polígono? Cruce de rayo. */
export function dentro(p, poli) {
  let d = false;
  for (let i = 0, j = poli.length - 1; i < poli.length; j = i++) {
    const a = poli[i], b = poli[j];
    if ((a.y > p.y) !== (b.y > p.y) &&
        p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) d = !d;
  }
  return d;
}

// ── Comprobación ────────────────────────────────────────────────────

if (import.meta.url === `file://${process.argv[1]}`) {
  // Colonias reales de Ciudad Victoria, con coordenadas aproximadas
  // solo para la prueba: lo que se comprueba es la geometría, no dónde
  // queda cada colonia.
  const zonas = [
    { n: 'Centro',              lat: 23.7369, lng: -99.1411 },
    { n: 'Mainero',             lat: 23.7455, lng: -99.1462 },
    { n: 'Libertad',            lat: 23.7280, lng: -99.1550 },
    { n: 'Obrera',              lat: 23.7220, lng: -99.1490 },
    { n: 'Adelitas',            lat: 23.7150, lng: -99.1380 },
    { n: 'Horacio Terán',       lat: 23.7520, lng: -99.1310 },
    { n: 'Norberto Treviño',    lat: 23.7580, lng: -99.1420 },
    { n: 'Santa Martha',        lat: 23.7310, lng: -99.1260 },
    { n: 'Florida',             lat: 23.7400, lng: -99.1600 },
    { n: 'México',              lat: 23.7190, lng: -99.1620 },
    { n: 'Adolfo López Mateos', lat: 23.7620, lng: -99.1530 },
    { n: 'Asunción Gómez',      lat: 23.7480, lng: -99.1210 },
    { n: 'Cuentas Pase',        lat: 23.7250, lng: -99.1180 },
    { n: 'Pedro Mendez',        lat: 23.7550, lng: -99.1650 },
    { n: 'Sosa',                lat: 23.7350, lng: -99.1720 },
  ];

  const pts = normalizar(proyectar(zonas));
  const cs = celdas(pts);
  const fallos = [];

  // 1 · Cada zona tiene una celda con al menos tres lados.
  for (const c of cs) {
    if (!c.poligono || c.poligono.length < 3) {
      fallos.push(`${c.n}: celda degenerada (${c.poligono.length} vértices)`);
    }
  }

  // 2 · Cada zona cae DENTRO de su propia celda. Si esto falla, el
  //     rótulo se dibujaría fuera de su región y el mapa mentiría.
  for (const c of cs) {
    if (!dentro(c, c.poligono)) fallos.push(`${c.n}: su punto queda fuera de su celda`);
  }

  // 3 · Las celdas reparten el rectángulo COMPLETO, sin huecos ni
  //     solapes: la suma de áreas tiene que dar 1.
  const suma = cs.reduce((s, c) => s + area(c.poligono), 0);
  if (Math.abs(suma - 1) > 1e-9) {
    fallos.push(`las áreas suman ${suma.toFixed(12)}, deberían sumar 1`);
  }

  // 4 · Ninguna celda se come el mapa: con quince zonas, que una pase
  //     del 40% significa que las coordenadas están mal.
  for (const c of cs) {
    const a = area(c.poligono);
    if (a > 0.4) fallos.push(`${c.n}: ocupa el ${(a * 100).toFixed(0)}% del mapa`);
  }

  if (fallos.length) {
    console.error('✗ ' + fallos.length + ' problema(s):');
    fallos.forEach(f => console.error('   ' + f));
    process.exit(1);
  }

  console.log(`✓ ${cs.length} zonas · las celdas reparten el plano completo`);
  console.log(`  suma de áreas = ${suma.toFixed(12)}`);
  console.log('  reparto:');
  for (const c of [...cs].sort((a, b) => area(b.poligono) - area(a.poligono))) {
    const pct = (area(c.poligono) * 100).toFixed(1).padStart(5);
    console.log(`    ${pct}%  ${c.poligono.length} lados  ${c.n}`);
  }
}
