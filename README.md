# Conv·AU — APK

Todo esto se hace desde el celular. No necesitas computadora ni Termux.

---

## Antes de instalar el primer APK: dos permisos que hay que dar

**Esto es lo único que puede arruinarte el intento.** Dentro del APK la app ya
no vive en `jade-toffee-d2238c.netlify.app`, sino en `https://localhost`. Si no
autorizas ese origen, la app abre pero no genera mensajes y no te deja entrar.

### 1. Firebase — dominio autorizado

1. Entra a `console.firebase.google.com` y abre tu proyecto.
2. **Authentication → Settings → Authorized domains → Add domain**
3. Agrega: `localhost`

Sin esto, el inicio de sesión falla con `auth/unauthorized-domain`.

### 2. Google Cloud — la llave de Gemini

1. Entra a `console.cloud.google.com/apis/credentials`
2. Abre la llave que usa la app.
3. En **Application restrictions**, si tienes *HTTP referrers*, agrega:
   - `https://localhost/*`
   - `http://localhost/*`

Sin esto, Gemini responde 403 y ningún generador escribe nada.

> Si prefieres no tocar la llave, la otra opción es quitarle la restricción de
> referrer y dejarla solo restringida por API. Menos seguro. Tú decides.

---

## Subir el proyecto a GitHub

1. Crea cuenta en `github.com` si no tienes.
2. **New repository** → nombre `convau` → **Private** → Create.
3. **Add file → Upload files.** Arrastra o selecciona todo lo que viene aquí.
   Respeta las carpetas: `www/` con sus archivos dentro, y `.github/workflows/`
   con el `build-apk.yml`.
4. **Commit changes.**

En cuanto termines, GitHub empieza a compilar solo.

### Si la carpeta `.github` no se sube

Es normal: algunos navegadores ignoran las carpetas que empiezan con punto.
Créala a mano: **Add file → Create new file**, y en el nombre escribe
`.github/workflows/build-apk.yml` — al escribir las diagonales se van creando
las carpetas. Pega ahí el contenido del archivo.

---

## Descargar el APK

1. Pestaña **Actions**. Verás la compilación corriendo.
2. Tarda entre 3 y 6 minutos la primera vez.
3. Cuando termine con palomita verde, ve a **Releases** (columna derecha del
   inicio del repositorio).
4. Toca el archivo `ConvAU-vN.apk`.
5. Android te va a preguntar si permites instalar desde el navegador. Acepta.

De ahí en adelante, cada archivo que subas genera un APK nuevo con número más
alto. Se instala encima del anterior sin borrar datos.

---

## Cuando falle

Va a fallar alguna vez, normalmente por versiones. En **Actions**, entra a la
corrida en rojo, abre el paso marcado y copia el bloque del error. Pégamelo
y lo corrijo.

---

## Qué hay adentro

| Archivo | Para qué |
|---|---|
| `www/` | Tu app completa, igual que en Netlify |
| `www/native.css` | Zonas seguras del notch, pantalla de arranque, detalles de app |
| `capacitor.config.json` | Nombre, ícono, colores de la barra de estado |
| `package.json` | Versiones de Capacitor |
| `.github/workflows/build-apk.yml` | La receta que compila en la nube |

La carpeta `android/` no está y no debe estar: se genera sola en cada
compilación. Por eso no tienes que subirla desde el celular.

---

## Sobre Netlify

El archivo principal ahora se llama `index.html` en vez de `index-3-2-2.html`.
Viene incluido un `_redirects` que manda las URLs viejas al nuevo nombre, así
que la PWA instalada que ya traes va a seguir funcionando.

Puedes subir el contenido de `www/` a Netlify tal cual. Web y APK quedan
sirviendo lo mismo.
