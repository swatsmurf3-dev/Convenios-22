#!/usr/bin/env python3
"""
compilar-local.py — compila el APK aquí, con la MISMA receta que el CI.

POR QUÉ EXISTE
Kotlin solo se sabía si compilaba subiéndolo a GitHub: seis minutos por
intento y, si fallaba, una tarde. Esto corre los pasos de
.github/workflows/build-apk.yml en orden, en una copia del repo, antes
de subir nada.

NO ES UNA SEGUNDA RECETA. Lee el workflow y ejecuta sus bloques `run:`
tal cual; los pasos `uses:` (checkout, preparar Node y Java, caché,
artefacto y release) se sustituyen por el entorno de aquí. Si el
workflow cambia, esto cambia solo.

QUÉ NECESITA
  · Java 17 (Capacitor 6 no compila con 21)  -> JAVA_HOME o /usr/lib/jvm/java-17-openjdk-amd64
  · SDK de Android con platforms;android-35  -> ANDROID_HOME o /opt/android-sdk
  · Node y red hacia dl.google.com, Maven Central, npm y GitHub

USO (desde la raíz del repo)
  python3 herramientas/compilar-local.py                # todo, hasta el APK
  python3 herramientas/compilar-local.py --hasta "Preparar y ejecutar las pruebas de Kotlin"
  python3 herramientas/compilar-local.py --dir /ruta/de/trabajo
  python3 herramientas/compilar-local.py --app Ubaldo   # la otra app (v557, marcas/ubaldo)

El APK queda en <dir>/salida/. El directorio de trabajo se borra y se
vuelve a crear en cada corrida, como un runner limpio.
"""
import argparse, os, shutil, subprocess, sys, tempfile, time
import yaml

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WORKFLOW = os.path.join(RAIZ, '.github', 'workflows', 'build-apk.yml')


def entorno():
    env = dict(os.environ)
    java = env.get('JAVA_HOME_17') or '/usr/lib/jvm/java-17-openjdk-amd64'
    sdk = env.get('ANDROID_HOME') or '/opt/android-sdk'
    for ruta, que in ((java, 'Java 17'), (os.path.join(sdk, 'platforms'), 'el SDK de Android')):
        if not os.path.isdir(ruta):
            sys.exit(f'No encuentro {que} en {ruta}. Ver la cabecera de este archivo.')
    env['JAVA_HOME'] = java
    env['ANDROID_HOME'] = env['ANDROID_SDK_ROOT'] = sdk
    env['PATH'] = os.pathsep.join([os.path.join(java, 'bin'),
                                   os.path.join(sdk, 'platform-tools'), env['PATH']])
    env['CI'] = 'true'
    return env


def copiar_repo(destino):
    """Solo lo que está en git, como hace actions/checkout."""
    archivos = subprocess.run(['git', 'ls-files', '-z'], cwd=RAIZ, check=True,
                              capture_output=True).stdout.decode().split('\0')
    for rel in filter(None, archivos):
        origen = os.path.join(RAIZ, rel)
        if not os.path.exists(origen):
            continue  # borrado en el árbol de trabajo y aún no confirmado
        dst = os.path.join(destino, rel)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        shutil.copy2(origen, dst)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dir', default=os.path.join(tempfile.gettempdir(), 'convau-build'))
    ap.add_argument('--hasta', help='nombre del último paso a correr')
    ap.add_argument('--numero', default='0', help='sustituye a github.run_number')
    ap.add_argument('--app', default='Convenios', choices=['Convenios', 'Ubaldo'],
                    help='sustituye a la app que se escoge en Actions')
    a = ap.parse_args()

    pasos = yaml.safe_load(open(WORKFLOW, encoding='utf-8'))['jobs']['apk']['steps']
    if a.hasta and not any(p.get('name') == a.hasta for p in pasos):
        sys.exit(f'No hay ningún paso llamado «{a.hasta}».')

    env = entorno()
    env['APP'] = a.app
    shutil.rmtree(a.dir, ignore_errors=True)
    os.makedirs(a.dir)
    copiar_repo(a.dir)
    print(f'Trabajando en {a.dir}\n')

    inicio = time.time()
    for i, p in enumerate(pasos, 1):
        nombre = p.get('name', f'paso {i}')
        if 'run' not in p:
            print(f'[{i:02}] (se omite, lo cubre este entorno) {nombre}')
        else:
            codigo = p['run'].replace('${{ github.run_number }}', a.numero)
            t = time.time()
            print(f'[{i:02}] {nombre} …', flush=True)
            r = subprocess.run(['bash', '--noprofile', '--norc', '-eo', 'pipefail', '-c', codigo],
                               cwd=a.dir, env=env, capture_output=True, text=True)
            if r.returncode != 0:
                print(r.stdout[-6000:])
                print(r.stderr[-6000:], file=sys.stderr)
                print(f'\n✗ FALLÓ el paso {i}: «{nombre}» (código {r.returncode}, '
                      f'{time.time() - t:.0f} s)')
                return 1
            print(f'     ✓ {time.time() - t:.0f} s')
        if a.hasta and nombre == a.hasta:
            print(f'\nDetenido después de «{nombre}».')
            break
    print(f'\n✓ Todo en verde en {(time.time() - inicio) / 60:.1f} min. '
          f'APK en {os.path.join(a.dir, "salida")}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
