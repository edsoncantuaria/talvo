# Talvo

Archivos duplicados de la empresa encontrados y espacio recuperado sin borrar
nada. Dos piezas trabajan juntas:

- **`dupfind`**: buscador de duplicados en C11. Agrupa por tamaño, compara una
  muestra del inicio, del medio y del final y confirma con SHA-256 completo, en
  paralelo. Los hardlinks del mismo archivo no cuentan como desperdicio, los
  enlaces simbólicos no se siguen sin pedido explícito y lo predeterminado es
  simulación: nada se mueve sin `--apply` y nunca se borra nada.
- **El panel**: Vue 3 + Hono + `node:sqlite`. Autoriza carpetas dentro de
  raíces liberadas en el servidor, analiza al instante o con programación
  diaria/semanal, lista los grupos duplicados en una revisión maestro-detalle,
  aplica la regla de copia conservada (más nueva, más antigua o carpeta
  preferida) y mueve las copias sobrantes a una cuarentena reversible tras la
  confirmación en un modal. Informe de ahorro, historial, exportación en CSV y
  JSON y plan de empresa pagado con Pix, Stripe o Mercado Pago.

![Landing](docs/assets/landing-1440.png)
![Revisión](docs/assets/grupos-1440.png)

## Qué hace

| Área | Comportamiento |
| --- | --- |
| Carpetas | Solo rutas cuya ruta real queda dentro de `TALVO_ALLOWED_ROOTS`. Lo demás se rechaza con el motivo. |
| Análisis | Al instante o programado (diario, o semanal en un día elegido) a la hora elegida. Reprogramar y cancelar en cualquier momento. |
| Revisión | Grupos ordenados por espacio recuperable. Búsqueda y filtros de extensión, tamaño y estado. Cambiar la regla de copia conservada actualiza la revisión sin nuevo análisis. |
| Cuarentena | Las copias sobrantes van a una carpeta separada tras la confirmación en un modal. Cada movimiento se registra y se restaura en la ruta original. |
| Ahorro | Recuperable, en cuarentena, encontrado e historial. La lista de grupos y el informe se exportan en CSV. |
| Cuenta | Nombre y logo de la empresa, recuperación de contraseña por SMTP, copia de seguridad de la cuenta en JSON sin contraseñas, sesiones ni claves de pago. |
| Plan | Pix copia y pega, Stripe Checkout y preferencia de Mercado Pago, 1 a 12 cuotas, pago parcial, webhooks firmados e idempotentes, cancelación de cobros pendientes sin tocar lo ya pagado. |
| Idiomas | Portugués (Brasil), inglés y español, elegidos por bandera. |

## Límites

- No se borra nada. La cuarentena es la única acción.
- La restauración falla, sin sobrescribir, cuando otro archivo ocupó la ruta original.
- La cuarentena usa `rename` y pasa a copiar + eliminar entre sistemas de archivos; mantenerla en el mismo volumen que las raíces hace el movimiento instantáneo.
- Pix, Stripe y Mercado Pago solo funcionan con credenciales reales en el entorno. Sin ellas el cobro falla con un mensaje visible, sin aprobación simulada.
- Un cobro cancelado localmente no se cancela en el proveedor. Si el proveedor lo confirma después, el webhook aún registra el pago: el dinero recibido nunca se descarta.
- El registro de marca (INPI) y de dominio del nombre no se verificaron aquí.

## Pantallas

| | |
| --- | --- |
| ![Carpetas](docs/assets/pastas-1440.png) | ![Cuarentena](docs/assets/quarentena-1440.png) |
| ![Ahorro](docs/assets/economia-1440.png) | ![Plan](docs/assets/plano-1440.png) |
| ![Vacío guiado](docs/assets/onboarding-1440.png) | ![Navegación contraída](docs/assets/sistema-recolhido-1440.png) |
| ![Revisión en móvil](docs/assets/grupos-390.png) | ![Landing en móvil](docs/assets/landing-inicial-390.png) |

## Ejecutar

```sh
npm ci
npm run build                 # motor + web + servidor
TALVO_ALLOWED_ROOTS=/srv/empresa:/srv/archivo npm start
```

Abrir http://localhost:4173, crear la cuenta, autorizar una carpeta dentro de
una raíz liberada y analizar. El motor también corre solo:

```sh
make                          # compila ./dupfind (cc, gcc o clang)
./dupfind --json /srv/empresa
./dupfind --min-size 1M --exclude '*.tmp' --threads 8 /srv/empresa
./dupfind --quarantine /srv/cuarentena /srv/empresa           # simulación
./dupfind --quarantine /srv/cuarentena --apply /srv/empresa   # mueve y escribe manifest.tsv
```

Opciones: `--json`, `-0`, `--min-size N` (K/M/G), `--exclude GLOB` (repetible),
`--threads N`, `--follow-symlinks` (con protección contra ciclos),
`--include-empty`, `--lang en|pt|es`. Códigos de salida: `0` completo, `2` uso,
`3` errores parciales.

Datos de demostración (archivos duplicados reales y una cuenta, nunca parte de
la instalación predeterminada):

```sh
mkdir -p /tmp/talvo-demo
TALVO_ALLOWED_ROOTS=/tmp/talvo-demo npm start &
node scripts/seed-demo.mjs http://127.0.0.1:4173 /tmp/talvo-demo
```

## Entorno

Ver `.env.example`. Necesarias para una instalación útil: `TALVO_ALLOWED_ROOTS`,
`TALVO_QUARANTINE_DIR`, `TALVO_DB`, `APP_URL`. Opcionales: `SMTP_*`
(recuperación de contraseña), `PIX_KEY`/`PIX_CITY`, `STRIPE_SECRET_KEY`/
`STRIPE_WEBHOOK_SECRET`, `MERCADOPAGO_ACCESS_TOKEN`/`MERCADOPAGO_WEBHOOK_SECRET`.
Los secretos nunca salen por la API, ni en logs, ni en exportaciones.

## Producción

- Ejecutar `node dist/main.js` detrás de un proxy inverso con TLS. Con
  `APP_URL=https://…` o `X-Forwarded-Proto: https`, la cookie de sesión sale `Secure`.
- Mantener `data/` (SQLite, WAL) y la carpeta de cuarentena en almacenamiento
  persistente y con copia de seguridad; el JSON del panel cubre configuración e
  historial, no el contenido de los archivos.
- Apuntar los webhooks de los proveedores a `/api/webhooks/stripe` y
  `/api/webhooks/mercadopago`.
- Los análisis programados corren en el propio proceso, revisados cada minuto.

## Validación

```sh
npm run check       # motor + typecheck + lint
npm test            # fixtures en C + Vitest (motor, API, aislamiento, exportación, cobro, iconos)
npm run test:e2e    # Playwright: recorrido completo con datos creados, axe, móvil, reduced-motion
npm run screenshots # capturas-depois/ y docs/assets/
```

El recorrido e2e cubre: alta, primera carpeta guiada (el rechazo fuera de la
raíz conserva lo escrito), análisis real con el motor C, cambio de regla,
cuarentena con modal, restauración, nuevo análisis, programar/reprogramar/
cancelar, logo de la empresa, descargas de CSV y copia de seguridad, Pix
parcial y cancelación del cobro, salir y entrar de nuevo, aislamiento entre
empresas y 401 anónimo.

## Estructura

`src/` motor en C · `t/`, `tests/` pruebas del motor · `server/` API Hono ·
`web/` panel Vue · `test/` Vitest · `e2e/` Playwright · `docs/decisions.md`
decisiones.

## Créditos

IBM Plex Sans y Mono (SIL OFL 1.1), iconos Lucide (ISC) y flag-icons (MIT)
incluidos localmente; las licencias están junto a los archivos en
`web/src/assets/`. No hay fotografías. Licencia MIT en el código. Interfaz y
CLI en English, Português (pt-BR) y Español.
