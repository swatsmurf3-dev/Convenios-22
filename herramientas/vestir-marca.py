#!/usr/bin/env python3
"""
vestir-marca.py — le pone a la app otra cara: ícono, colores y nombre.

POR QUÉ EXISTE (v557)
Angel pidió la misma app con otro nombre («Ubaldo»), otro ícono y otros
colores, y que ese cambio NO les llegue a los que ya tienen Convenios. Si
los colores se cambiaran en native-plugins/, el siguiente merge a main se los
mandaría a todos. Así, el código es UNO y sigue siendo Convenios: la otra cara
se pone encima solo en la copia que se va a compilar.

QUÉ HACE
Corre en el CI justo antes de «Compilar», y solo si se pidió Ubaldo, sobre
android/ (la carpeta que el CI genera en cada build; no está en el repo):

  1. Ícono, splash y letra   marcas/<marca>/android-icons, splash.png, web/, res/
  2. Colores                 los de marca.json, en el Kotlin, los XML y www/.
                             Solo cambia el RGB: la transparencia se conserva.
                             Los ESTADOS (vencido, cobrado, ruta, sin deuda…) no
                             están en la tabla: significan lo mismo en las dos.
                             «tokens» (v558) cambia unos pocos por su nombre.
  3. Nombre                  los textos donde «Convenios» es la app, uno por uno.
                             «Convenios de hoy» (los convenios de pago) se queda.
  4. Paquete                 applicationId propio: para Android es OTRA app. Se
                             instala junto a Convenios, no encima.
  5. Actualización           apagada: app-version contesta con el APK de Convenios.

No toca lógica: ni una condición, ni una fecha, ni dinero, ni Firebase. Lo más
que hace es mover un interruptor de Gala.kt («textos»): PRIVACIDAD (v558), que
solo Ubaldo trae prendido, y ACTUALIZAR. Corre
después de las pruebas y los validadores, que ven siempre el código del repo.

SI ALGO NO CUADRA, FALLA (código 1) y ese APK no se publica: un texto de
marca.json que ya no está en el código, un «Convenios» nuevo sin clasificar, un
XML roto, un ícono que falta o un color de la marca vieja que se quedó. No
afecta a Convenios: su build nunca pasa por aquí.

USO (desde la raíz del repo)
  python3 herramientas/vestir-marca.py ubaldo android
  python3 herramientas/vestir-marca.py ubaldo --probar     (sin compilar: arma una
        copia chica de las fuentes, la viste, y comprueba que un texto nuevo sin
        clasificar y un color que se queda sí hagan fallar)
"""
import argparse, fnmatch, glob, json, os, re, shutil, sys, tempfile
import xml.etree.ElementTree as ET

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# 0xAARRGGBB, "#RRGGBB"/#AARRGGBB y, solo en SolGala, 0xRRGGBB.
HEX_KT = re.compile(r'(0x[0-9A-Fa-f]{2}|#[0-9A-Fa-f]{2}|#)([0-9A-Fa-f]{6})\b')
HEX_XML = re.compile(r'(#[0-9A-Fa-f]{2}|#)([0-9A-Fa-f]{6})\b')
HEX_SOL = re.compile(r'(0x[0-9A-Fa-f]{2}|0x|#)([0-9A-Fa-f]{6})\b')
RGB_CSS = re.compile(r'(rgba?\(\s*)(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})')
CADENA = re.compile(r'"[^"\n]*"')


class NoCuadra(Exception):
    pass


def leer(p):
    with open(p, encoding='utf-8') as f:
        return f.read()


def escribir(p, s):
    with open(p, 'w', encoding='utf-8') as f:
        f.write(s)


def tabla(d):
    """La tabla de colores sin sus renglones de explicación (los que empiezan con _)."""
    t = {k.upper(): v.upper() for k, v in d.items() if not k.startswith('_')}
    for k, v in t.items():
        if not (re.fullmatch('[0-9A-F]{6}', k) and re.fullmatch('[0-9A-F]{6}', v)):
            raise NoCuadra(f'marca.json: «{k}» → «{v}» no son dos colores RRGGBB')
    return t


def pintar(texto, t, patron, css=False):
    """Cambia los colores de la tabla; la transparencia y el estilo de escritura se quedan."""
    n = 0

    def hexa(m):
        nonlocal n
        nuevo = t.get(m.group(2).upper())
        if nuevo is None:
            return m.group(0)
        n += 1
        return m.group(1) + (nuevo.lower() if m.group(2).islower() else nuevo)

    def rgb(m):
        nonlocal n
        nuevo = t.get('%02X%02X%02X' % tuple(int(x) & 255 for x in m.groups()[1:]))
        if nuevo is None:
            return m.group(0)
        n += 1
        return m.group(1) + ','.join(str(int(nuevo[i:i + 2], 16)) for i in (0, 2, 4))

    texto = patron.sub(hexa, texto)
    if css:
        texto = RGB_CSS.sub(rgb, texto)
    return texto, n


def sin_comentarios(p, s):
    """El texto sin comentarios, con los mismos renglones (para decir en cuál está)."""
    if p.endswith('.xml'):
        return re.sub(r'<!--.*?-->', lambda m: '\n' * m.group(0).count('\n'), s, flags=re.S)
    return '\n'.join('' if x.lstrip().startswith(('//', '*', '/*')) else x for x in s.split('\n'))


class Vestir:
    def __init__(self, marca, android):
        self.carpeta = os.path.join(RAIZ, 'marcas', marca)
        self.m = json.loads(leer(os.path.join(self.carpeta, 'marca.json')))
        self.main = os.path.join(android, 'app', 'src', 'main')
        self.gradle = os.path.join(android, 'app', 'build.gradle')
        self.res = os.path.join(self.main, 'res')
        self.www = os.path.join(self.main, 'assets', 'public')
        self.kt = sorted(glob.glob(os.path.join(self.main, 'java', '**', '*.kt'), recursive=True))
        self.xml = sorted(glob.glob(os.path.join(self.res, '**', '*.xml'), recursive=True))
        self.xml.append(os.path.join(self.main, 'AndroidManifest.xml'))
        self.config = os.path.join(self.main, 'assets', 'capacitor.config.json')
        self.web = [os.path.join(self.www, f) for f in ('index.html', 'native.css', 'manifest.json')]
        for p in [self.gradle, self.config, self.xml[-1]] + self.web:
            if not os.path.isfile(p):
                raise NoCuadra(f'falta {p}: vestir-marca corre sobre el proyecto que arma el CI')
        if not self.kt:
            raise NoCuadra(f'no hay Kotlin en {self.main}/java')

    # ── 1. Ícono y splash ───────────────────────────────────────────
    def dibujos(self):
        iconos = os.path.join(self.carpeta, 'android-icons')
        n = 0
        for origen in sorted(glob.glob(os.path.join(iconos, '**', '*.*'), recursive=True)):
            destino = os.path.join(self.res, os.path.relpath(origen, iconos))
            if not os.path.isfile(destino):
                raise NoCuadra(f'el proyecto no tiene {destino}: el ícono de la marca no entraría')
            shutil.copyfile(origen, destino)
            n += 1
        if n < 25:
            raise NoCuadra(f'el ícono trae {n} capas; van 25 (5 por densidad)')
        splash = glob.glob(os.path.join(self.res, '**', 'splash.png'), recursive=True)
        for s in splash:
            shutil.copyfile(os.path.join(self.carpeta, 'splash.png'), s)
        for f in glob.glob(os.path.join(self.carpeta, 'web', '*.png')):
            shutil.copyfile(f, os.path.join(self.www, os.path.basename(f)))
        # Dibujos y letra (v558: gala_serif) propios de la marca, con el nombre del que reemplazan.
        extra = os.path.join(self.carpeta, 'res')
        for origen in glob.glob(os.path.join(extra, '*', '*.*')):
            destino = os.path.join(self.res, os.path.relpath(origen, extra))
            if not os.path.isfile(destino):
                raise NoCuadra(f'la marca reemplaza {os.path.relpath(origen, extra)}, que ya no existe')
            shutil.copyfile(origen, destino)
        print(f'ícono: {n} capas · splash: {len(splash)}')

    # ── 2. Colores ──────────────────────────────────────────────────
    def colores(self):
        todos = tabla(self.m['colores'])
        self.t_kt = todos
        self.t_xml = {**todos, **tabla(self.m['colores_solo_xml'])}
        self.t_web = {**todos, **tabla(self.m['colores_solo_web'])}
        # Que ningún color nuevo sea a la vez uno de los viejos: la revisión
        # del final no podría distinguir uno puesto de uno que se quedó.
        for t in (self.t_kt, self.t_xml, self.t_web):
            choque = set(t) & set(t.values())
            if choque:
                raise NoCuadra(f'marca.json: {sorted(choque)} está de los dos lados de la tabla')
        total = 0
        for p in self.kt + self.xml + self.web + [self.config]:
            t, patron = self.reglas(p)
            s, n = pintar(leer(p), t, patron, css=p in self.web)
            if n:
                escribir(p, s)
                total += n
        if total < 400:
            raise NoCuadra(f'solo se cambiaron {total} colores; se esperaban más de 400')
        print(f'colores: {total} cambiados')

    def reglas(self, p):
        if p in self.web:
            return self.t_web, HEX_XML
        if p.endswith('.kt'):
            return self.t_kt, HEX_SOL if os.path.basename(p) == 'SolGala.kt' else HEX_KT
        return self.t_xml, HEX_XML

    # v558 · Por nombre, cuando la tabla no alcanza: el mismo color en otro token no cambia.
    def tokens(self):
        n = 0
        for carpeta, t in self.m.get('tokens', {}).items():
            if carpeta.startswith('_'):
                continue
            p = os.path.join(self.res, carpeta, 'colors_gala.xml')
            s = leer(p)
            for token, valor in t.items():
                if not re.fullmatch('#[0-9A-F]{8}', valor):
                    raise NoCuadra(f'marca.json: el token {token} dice «{valor}», no un #AARRGGBB')
                if valor[3:] in self.t_xml:
                    raise NoCuadra(f'marca.json: el token {token} usa {valor[3:]}, un color de Convenios')
                s, k = re.subn(rf'(<color name="{re.escape(token)}">)[^<]*(</color>)', rf'\g<1>{valor}\g<2>', s)
                if k != 1:
                    raise NoCuadra(f'{carpeta}/colors_gala.xml ya no tiene el token {token}')
                n += 1
            escribir(p, s)
        print(f'tokens: {n}')

    # ── 3. Nombre · 5. Actualización ────────────────────────────────
    def textos(self):
        archivos = self.kt + self.xml + self.web + [self.config]
        total = 0
        for donde, antes, despues in self.m['textos'] + self.m['sin_actualizacion_automatica']['textos']:
            for patron in donde.split():
                n = 0
                for p in archivos:
                    if not fnmatch.fnmatch(os.path.basename(p), patron):
                        continue
                    s = leer(p)
                    if antes in s:
                        n += s.count(antes)
                        escribir(p, s.replace(antes, despues))
                # Con comodín basta que esté en alguno; con nombre, tiene que estar ahí.
                if n == 0 and not patron.startswith('*'):
                    raise NoCuadra(f'{patron} ya no dice «{antes}»: hay que actualizar marca.json')
                total += n
        print(f'nombre: {total} textos')

    # ── 4. Paquete ──────────────────────────────────────────────────
    def paquete(self):
        s = leer(self.gradle)
        marca = '// [marca] paquete propio — ver herramientas/vestir-marca.py'
        if marca not in s:
            escribir(self.gradle, s + f'\n{marca}\nandroid {{\n    defaultConfig {{\n'
                                      f'        applicationId "{self.m["paquete"]}"\n    }}\n}}\n')
        print('paquete:', self.m['paquete'])

    # ── La revisión ─────────────────────────────────────────────────
    def revisar(self):
        mal = []
        quedan = self.m['convenios_que_si_se_quedan']
        for p in self.kt + self.xml + self.web + [self.config]:
            s = leer(p)
            nombre = os.path.basename(p)
            t, patron = self.reglas(p)
            for m in patron.finditer(s):
                if m.group(2).upper() in t:
                    mal.append(f'{nombre}: se quedó el color {m.group(0)}')
            for i, linea in enumerate(sin_comentarios(p, s).split('\n'), 1):
                for q in quedan:
                    linea = linea.replace(q, '')
                hallado = CADENA.findall(linea) if p.endswith('.kt') else [linea]
                for c in hallado:
                    if re.search(r'\bConvenios\b|\bCONVENIOS\b|Conv·AU|Conv\\u00b7AU', c) and p not in self.web:
                        mal.append(f'{nombre}:{i}: dice {c.strip()[:90]} (si es la app, va en «textos» de '
                                   f'marca.json; si son convenios de pago, en «convenios_que_si_se_quedan»)')
            if p.endswith('.xml'):
                try:
                    ET.fromstring(s.encode('utf-8'))
                except ET.ParseError as e:
                    mal.append(f'{nombre}: XML roto: {e}')
        json.loads(leer(self.config))
        manifest = leer(self.xml[-1])
        if '"mx.controla.convau.camara"' in manifest:
            mal.append('AndroidManifest.xml: el FileProvider es el de Convenios (Android no dejaría instalar las dos)')
        if not re.search(r'const val ACTUALIZAR = false', ''.join(leer(p) for p in self.kt if p.endswith('Gala.kt'))):
            mal.append('Gala.kt: la actualización automática sigue prendida (le ofrecería Convenios)')
        if mal:
            raise NoCuadra('\n  · '.join([f'{len(mal)} cosas sin vestir:'] + mal[:40]))
        print('revisión: sin restos de Convenios, XML bien formado')

    def todo(self):
        print(f'Vistiendo la app de «{self.m["nombre"]}»')
        self.dibujos()
        self.colores()
        self.tokens()
        self.textos()
        self.paquete()
        self.revisar()


def copia_chica(destino):
    """Lo que vestir-marca toca, sacado del repo sin compilar (como lo deja el CI)."""
    main = os.path.join(destino, 'app', 'src', 'main')
    java = os.path.join(main, 'java', 'mx', 'controla', 'convau')
    os.makedirs(java)
    for p in glob.glob(os.path.join(RAIZ, 'native-plugins', '*', 'java', '**', '*.kt'), recursive=True):
        shutil.copy2(p, java)
    res = os.path.join(main, 'res')
    for base in glob.glob(os.path.join(RAIZ, 'native-plugins', '*', 'res')) + [
            os.path.join(RAIZ, 'native-plugins', 'tema'),
            os.path.join(RAIZ, 'resources', 'android-icons'), os.path.join(RAIZ, 'resources', 'android-shortcuts')]:
        for sub in os.listdir(base):
            if os.path.isdir(os.path.join(base, sub)):
                shutil.copytree(os.path.join(base, sub), os.path.join(res, sub), dirs_exist_ok=True)
    escribir(os.path.join(res, 'values', 'strings.xml'),
             '<resources><string name="app_name">Convenios</string>'
             '<string name="package_name">mx.controla.convau</string></resources>')
    escribir(os.path.join(main, 'AndroidManifest.xml'),
             '<manifest xmlns:android="http://schemas.android.com/apk/res/android"><application>'
             '<provider android:authorities="mx.controla.convau.camara" /></application></manifest>')
    shutil.copytree(os.path.join(RAIZ, 'www'), os.path.join(main, 'assets', 'public'))
    shutil.copy2(os.path.join(RAIZ, 'capacitor.config.json'), os.path.join(main, 'assets'))
    escribir(os.path.join(destino, 'app', 'build.gradle'), 'android {\n}\n')
    return java, res


def probar(marca):
    """Que vista, y que de verdad falle con lo que tiene que fallar."""
    with tempfile.TemporaryDirectory() as d:
        copia_chica(os.path.join(d, 'a'))
        Vestir(marca, os.path.join(d, 'a')).todo()
        casos = {
            'un texto nuevo que dice Convenios': lambda java, res: escribir(
                os.path.join(java, 'Nuevo.kt'), 'val x = "Abre Convenios otra vez"\n'),
            'un texto de marca.json que ya no está': lambda java, res: escribir(
                os.path.join(java, 'IntroRonda.kt'), leer(os.path.join(java, 'IntroRonda.kt')).replace('"CONVENIOS"', '"OTRO"')),
            'un token de la marca que ya no está': lambda java, res: escribir(
                os.path.join(res, 'values', 'colors_gala.xml'),
                leer(os.path.join(res, 'values', 'colors_gala.xml')).replace('"gala_sobre_oro"', '"gala_sobre_otro"')),
            'un XML roto': lambda java, res: escribir(os.path.join(res, 'values', 'roto.xml'), '<resources><color>'),
        }
        for i, (nombre, romper) in enumerate(casos.items()):
            raiz = os.path.join(d, f'b{i}')
            romper(*copia_chica(raiz))
            silencio, sys.stdout = sys.stdout, open(os.devnull, 'w')
            try:
                Vestir(marca, raiz).todo()
                fallo = None
            except NoCuadra as e:
                fallo = str(e)
            finally:
                sys.stdout = silencio
            if fallo is None:
                raise NoCuadra(f'la prueba negativa no falló: {nombre}')
            print(f'✓ falla como debe con {nombre}')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('marca')
    ap.add_argument('android', nargs='?')
    ap.add_argument('--probar', action='store_true')
    a = ap.parse_args()
    if not a.probar and not a.android:
        ap.error('falta la carpeta android (o --probar)')
    try:
        if a.probar:
            probar(a.marca)
        else:
            Vestir(a.marca, a.android).todo()
    except NoCuadra as e:
        print(f'::error::vestir-marca: {e}')
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
