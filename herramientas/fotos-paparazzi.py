#!/usr/bin/env python3
"""
fotos-paparazzi.py — fotografía todas las pantallas nativas con Paparazzi.

POR QUÉ EXISTE
Sin computadora no había forma de VER una pantalla sin compilar el APK,
instalarlo y llegar hasta ella con datos de verdad. Esto toma una foto de
cada pantalla nativa (Hoy, Cartera, Mensajes, Ajustes y sus paneles, la
ficha, nuevo/editar cliente, login, intro, pendientes y diálogos), en modo
normal y en Modo Sol, sin teléfono y sin Firebase.

QUÉ HACE
1. Arma el proyecto Android con la MISMA receta del CI
   (herramientas/compilar-local.py), hasta el paso anterior a las pruebas.
2. Le agrega Paparazzi 1.3.5 solo a esa copia: Gradle 8.7 (Paparazzi no
   corre con el 8.2.1 del CI) y la Guava de JVM en las pruebas. El repo y el
   CI no se tocan.
3. Copia las pruebas de herramientas/fotos-paparazzi/ y corre
   recordPaparazziDebug.
4. Deja los PNG en <salida>/ y una hoja de contacto por grupo si hay Pillow.

CÓMO FOTOGRAFÍA (ver Montaje.kt)
Paparazzi solo sabe fotografiar vistas sueltas; las pantallas son
Activities. Montaje le da a cada Activity lo que le pondría Android en
attach() y llama a SU onCreate: la foto sale del código de la app, no de
una copia. Los datos salen de los mismos contratos de nucleo/ (HoyContrato,
CarteraContrato, FichaContrato, PendientesContrato…) alimentados con una
cartera inventada a la escala real (CarteraDePrueba.kt) y con «ahora»
fijo en el lunes 5-oct-2026 11:20.

LO QUE LAS FOTOS NO DICEN
- Paparazzi lee los layouts sin pasar por aapt: un "\\n" escrito en un
  android:text sale como «\\n» literal (en el teléfono es salto de línea).
- Sin Firebase de verdad: el formulario se abre sin su compuerta de sesión.
- La cámara (CameraX) y el mapa (osmdroid) no se fotografían.

USO (desde la raíz del repo; antes, en sesión nueva: bash herramientas/preparar-android.sh)
  python3 herramientas/fotos-paparazzi.py
  python3 herramientas/fotos-paparazzi.py --salida /ruta --solo HoyFotos
  python3 herramientas/fotos-paparazzi.py --app Ubaldo   # con la cara de la otra app (v557)
"""
import argparse, glob, os, re, shutil, subprocess, sys, tempfile
import yaml

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PRUEBAS = os.path.join(RAIZ, 'herramientas', 'fotos-paparazzi')
WORKFLOW = os.path.join(RAIZ, '.github', 'workflows', 'build-apk.yml')
PASO_PRUEBAS = 'Preparar y ejecutar las pruebas de Kotlin'

PAPARAZZI = '1.3.5'
GRADLE = '8.7'

GRADLE_APP = """
// [fotos-paparazzi] solo en la copia de trabajo, nunca en el repo
apply plugin: 'app.cash.paparazzi'
// Las clases de fotos no comparten nada entre procesos: tres a la vez (v558, ya son más de 400).
android.testOptions.unitTests.all { maxParallelForks = 3 }
dependencies.constraints {
    testImplementation('com.google.guava:guava') {
        attributes {
            attribute(TargetJvmEnvironment.TARGET_JVM_ENVIRONMENT_ATTRIBUTE,
                      objects.named(TargetJvmEnvironment, TargetJvmEnvironment.STANDARD_JVM))
        }
        because 'layoutlib de Paparazzi necesita la Guava de JVM, no la de Android'
    }
}
"""


def correr(cmd, cwd, env=None):
    r = subprocess.run(cmd, cwd=cwd, env=env)
    if r.returncode != 0:
        sys.exit(f'✗ Falló: {" ".join(cmd)} (código {r.returncode})')


def ultimo_paso_antes_de_pruebas():
    pasos = yaml.safe_load(open(WORKFLOW, encoding='utf-8'))['jobs']['apk']['steps']
    nombres = [p.get('name', '') for p in pasos]
    if PASO_PRUEBAS not in nombres:
        sys.exit(f'No encuentro el paso «{PASO_PRUEBAS}» en build-apk.yml.')
    return nombres[nombres.index(PASO_PRUEBAS) - 1]


def parchar(android):
    raiz = os.path.join(android, 'build.gradle')
    s = open(raiz).read()
    if 'paparazzi-gradle-plugin' not in s:
        s, n = re.subn(r"(classpath 'com\.android\.tools\.build:gradle:[^']+')",
                       r"\1\n        classpath 'app.cash.paparazzi:paparazzi-gradle-plugin:" + PAPARAZZI + "'", s)
        if n != 1:
            sys.exit('No encontré el classpath de AGP en android/build.gradle.')
        open(raiz, 'w').write(s)
    app = os.path.join(android, 'app', 'build.gradle')
    s = open(app).read()
    if 'app.cash.paparazzi' not in s:
        open(app, 'w').write(s + GRADLE_APP)
    wrapper = os.path.join(android, 'gradle', 'wrapper', 'gradle-wrapper.properties')
    s = open(wrapper).read()
    s = re.sub(r'gradle-[0-9.]+-(all|bin)\.zip', f'gradle-{GRADLE}-all.zip', s)
    open(wrapper, 'w').write(s)


def hojas_de_contacto(salida):
    try:
        from PIL import Image, ImageDraw
    except ImportError:
        print('(sin Pillow: no se arman hojas de contacto; pip install pillow)')
        return
    grupos = {}
    for f in sorted(glob.glob(os.path.join(salida, '*.png'))):
        grupos.setdefault(os.path.basename(f).split('_')[0], []).append(f)
    for grupo, fs in grupos.items():
        ims = [Image.open(f).convert('RGB') for f in fs]
        w = max(i.width for i in ims); h = max(i.height for i in ims)
        cols = min(4, len(ims)); filas = (len(ims) + cols - 1) // cols
        hoja = Image.new('RGB', (cols * (w + 12), filas * (h + 34)), 'white')
        d = ImageDraw.Draw(hoja)
        for k, (f, i) in enumerate(zip(fs, ims)):
            x = (k % cols) * (w + 12); y = (k // cols) * (h + 34)
            hoja.paste(i, (x, y + 28))
            d.text((x + 4, y + 8), os.path.basename(f)[:-4], fill='black')
        hoja.save(os.path.join(salida, 'contacto', grupo + '.png'))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dir', default=os.path.join(tempfile.gettempdir(), 'convau-fotos-build'))
    ap.add_argument('--salida', default=os.path.join(tempfile.gettempdir(), 'convau-fotos'))
    ap.add_argument('--solo', help='solo una clase de pruebas, p. ej. HoyFotos')
    ap.add_argument('--sin-armar', action='store_true',
                    help='reusar --dir ya armado (solo copia pruebas y corre)')
    ap.add_argument('--app', default='Convenios', choices=['Convenios', 'Ubaldo'])
    a = ap.parse_args()

    if not a.sin_armar:
        correr([sys.executable, os.path.join(RAIZ, 'herramientas', 'compilar-local.py'),
                '--dir', a.dir, '--hasta', ultimo_paso_antes_de_pruebas()], RAIZ)
        if a.app != 'Convenios':
            correr([sys.executable, os.path.join(RAIZ, 'herramientas', 'vestir-marca.py'),
                    a.app.lower(), os.path.join(a.dir, 'android')], RAIZ)
    android = os.path.join(a.dir, 'android')
    parchar(android)

    destino = os.path.join(android, 'app', 'src', 'test', 'java', 'mx', 'controla', 'convau', 'fotos')
    shutil.rmtree(destino, ignore_errors=True)
    os.makedirs(destino)
    for f in glob.glob(os.path.join(PRUEBAS, '*.kt')):
        shutil.copy2(f, destino)
    shutil.rmtree(os.path.join(android, 'app', 'src', 'test', 'snapshots'), ignore_errors=True)

    env = dict(os.environ)
    env['JAVA_HOME'] = env.get('JAVA_HOME_17') or '/usr/lib/jvm/java-17-openjdk-amd64'
    env['ANDROID_HOME'] = env['ANDROID_SDK_ROOT'] = env.get('ANDROID_HOME') or '/opt/android-sdk'
    filtro = 'mx.controla.convau.fotos.' + (a.solo or '*')
    correr(['./gradlew', ':app:recordPaparazziDebug', '--tests', filtro, '-q'], android, env)

    shutil.rmtree(a.salida, ignore_errors=True)
    os.makedirs(os.path.join(a.salida, 'contacto'))
    fotos = glob.glob(os.path.join(android, 'app', 'src', 'test', 'snapshots', 'images', '*.png'))
    for f in fotos:
        # mx.controla.convau.fotos_HoyFotos_tablero.png -> HoyFotos_tablero.png
        shutil.copy2(f, os.path.join(a.salida, os.path.basename(f).split('_', 1)[1]))
    hojas_de_contacto(a.salida)
    print(f'\n✓ {len(fotos)} fotos en {a.salida} (hojas de contacto en {a.salida}/contacto)')


if __name__ == '__main__':
    main()
