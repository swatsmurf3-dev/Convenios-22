#!/usr/bin/env bash
# preparar-android.sh — deja lista la máquina para compilar-local.py
#
# Instala Java 17 y el SDK de Android (plataformas 34 y 35, build-tools
# 34). Es lo que necesita herramientas/compilar-local.py para correr los
# pasos de build-apk.yml aquí mismo.
#
# Pensado para una sesión en la nube de Claude Code, que empieza limpia
# cada vez: se puede correr a mano o ponerse como script de arranque del
# entorno. Necesita que la red permita dl.google.com.
#
# Si ya está todo, no hace nada. Tarda unos 2 minutos la primera vez.
set -euo pipefail

SDK="${ANDROID_HOME:-/opt/android-sdk}"
JAVA17=/usr/lib/jvm/java-17-openjdk-amd64

if [ ! -x "$JAVA17/bin/java" ]; then
  echo "Instalando Java 17…"
  (apt-get install -y --no-install-recommends openjdk-17-jdk-headless >/dev/null 2>&1) || {
    apt-get update >/dev/null 2>&1
    apt-get install -y --no-install-recommends openjdk-17-jdk-headless >/dev/null
  }
fi

if [ ! -d "$SDK/platforms/android-35" ]; then
  echo "Instalando el SDK de Android en $SDK…"
  mkdir -p "$SDK/cmdline-tools"
  tmp=$(mktemp -d)
  curl -sSfL -o "$tmp/cmdtools.zip" \
    https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip
  unzip -q -o "$tmp/cmdtools.zip" -d "$SDK/cmdline-tools"
  rm -rf "$SDK/cmdline-tools/latest"
  mv "$SDK/cmdline-tools/cmdline-tools" "$SDK/cmdline-tools/latest"
  rm -rf "$tmp"
  export JAVA_HOME="$JAVA17"
  yes | "$SDK/cmdline-tools/latest/bin/sdkmanager" --licenses >/dev/null 2>&1 || true
  "$SDK/cmdline-tools/latest/bin/sdkmanager" \
    "platform-tools" "platforms;android-34" "platforms;android-35" "build-tools;34.0.0" >/dev/null
fi

echo "Listo: Java 17 en $JAVA17 · SDK en $SDK"
echo "Siguiente: python3 herramientas/compilar-local.py"
