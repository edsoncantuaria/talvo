# Talvo

Identidad visual: campo azul acero profundo, el archivo repetido en ecos que colapsan en la cuarentena y la regla de economía proporcional como espina de la página; display condensada Archivo Narrow, cuerpo Inter y hash en mono.

Archivos duplicados de la empresa encontrados y espacio recuperado sin
borrar nada. Talvo son dos piezas que trabajan juntas:

- **`dupfind`** — buscador de duplicados en C11. Agrupa por tamaño, compara
  una muestra de inicio, medio y fin y confirma con SHA-256 completo, en
  paralelo. Los hardlinks del mismo archivo no cuentan como desperdicio, no se
  siguen enlaces simbólicos salvo pedido explícito y el defecto es simulación:
  nada se mueve sin `--apply` y nada se borra, nunca.
- **El panel Talvo** — Vue 3 + Hono + `node:sqlite`. Autoriza carpetas del
  servidor, revisa al momento o con programación diaria/semanal, revisa los
  grupos duplicados en una tabla, conserva la copia elegida (más nueva, más
  antigua o carpeta preferida) y mueve el resto a la cuarentena reversible
  después de la confirmación en el modal. Informe de ahorro e historial incluidos.

![Landing de Talvo](docs/assets/landing-1440.png)
![Grupos duplicados](docs/assets/grupos-1440.png)
![Grupos duplicados en el móvil](docs/assets/grupos-390.png)

## El motor

```sh
make                      # compila ./dupfind (cc, gcc o clang)
./dupfind /srv/empresa
./dupfind --json /srv/empresa
./dupfind --min-size 1M --exclude '*.tmp' --threads 8 /srv/empresa
./dupfind --quarantine /srv/cuarentena /srv/empresa        # simulación
./dupfind --quarantine /srv/cuarentena --apply /srv/empresa
make check
make install PREFIX=/usr/local
```

Opciones: `--json`, `-0`, `--min-size N` (sufijos K/M/G), `--exclude GLOB`
(repetible), `--threads N`, `--follow-symlinks`, `--include-empty`,
`--lang en|pt|es` (o `LANG`). Salida estable: `0` revisión completa, `2`
uso inválido, `3` errores parciales. La cuarentena conserva la copia más
nueva, mueve las demás a `DIR/<prefijo-sha256>/` sin sobrescribir y registra
cada movimiento en `manifest.tsv`.

## El panel

```sh
npm ci
npm run build
TALVO_ALLOWED_ROOTS=/srv/empresa:/srv/archivo npm start
```

Abrir http://localhost:4173, crear cuenta y autorizar una carpeta dentro de
las raíces liberadas — fuera de ellas, Talvo se niega. La configuración vive
en variables de entorno; ver `.env.example` (SMTP para recuperar la
contraseña, Pix/Stripe/Mercado Pago para el plan Empresa en 1–12 cuotas con
pago parcial y webhooks firmados).

## Pruebas

```sh
npm run check
npm test
npm run test:e2e
npm run screenshots
```

Licencia MIT. Interfaz y CLI en español, portugués e inglés.
