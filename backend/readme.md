# Backend — Sistema de delivery

Backend del proyecto anual Practica Profesionalizante 2. Node.js + Express + MySQL.

---

## Estructura

```
backend/
├── scripts/
│   ├── aTuPuerta.sql               <- esquema completo + datos de prueba (arranca con DROP DATABASE)
│   ├── migraciones/                <- para actualizar una base que ya tiene datos
│   ├── prueba-flujos.js            <- prueba automática de punta a punta (semana 14)
│   ├── prueba-horarios.js          <- prueba de las funciones puras del horario de atención (no necesita servidor)
│   └── cliente-seguimiento.js      <- cliente de socket para probar el tiempo real a mano
├── postman/
│   ├── ATuPuerta.postman_collection.json <- colección importable con TODOS los endpoints
│   ├── backend-registro.js         <- guía de pruebas: registro y login
│   ├── backend-productos.js        <- guía de pruebas: catálogo y stock
│   ├── backend-pagos.js            <- guía de pruebas: pagos (CU07)
│   ├── backend-repartidores.js     <- guía de pruebas: repartidores (CU19, CU20)
│   ├── backend-geolocalizacion.js  <- guía de pruebas: ubicación y rutas (CU21, CU22)
│   ├── backend-seguimiento.js      <- guía de pruebas: tiempo real (CU08, CU26)
│   ├── backend-imagenes.js         <- guía de pruebas: logo del comercio y fotos de productos
│   ├── backend-favoritos.js        <- guía de pruebas: comercios favoritos
│   ├── backend-calificaciones.js   <- guía de pruebas: calificaciones de los pedidos
│   ├── archivos/                   <- logo-prueba.png, la imagen que suben los pedidos de Postman
│   ├── lista-semanas-8-10.js       <- las semanas 8, 9 y 10 en una sola lista, para ir tildando
│   └── lista-semanas-11-14.js      <- perfiles, notificaciones, historial, administración y seguridad
├── src/
│   ├── config/
│   │   └── webPush.js              <- claves VAPID; sin ellas el push queda apagado
│   ├── controllers/
│   │   ├── registro.controller.js      <- registro de cliente con verificación del correo, y su login
│   │   ├── registroComercio.controller.js
│   │   ├── registroRepartidor.controller.js
│   │   ├── perfil.controller.js        <- perfil propio, contraseña y baja (semana 3)
│   │   ├── comercio.controller.js      <- catálogo público, perfil y ventas del comercio
│   │   ├── producto.controller.js
│   │   ├── carrito.controller.js
│   │   ├── favorito.controller.js      <- favoritos del cliente: guardar, sacar y listar
│   │   ├── calificacion.controller.js  <- calificar un pedido entregado y las opiniones de un comercio
│   │   ├── pago.controller.js
│   │   ├── pedido.controller.js        <- lado repartidor del pedido
│   │   ├── pedidoCliente.controller.js <- lado cliente: historial, repetir y cancelar (semana 12)
│   │   ├── repartidor.controller.js
│   │   ├── notificacion.controller.js  <- listar y marcar como leídas
│   │   ├── notificaciones.controller.js <- Web Push: suscripción y envío
│   │   ├── seguimiento.controller.js
│   │   ├── administrador.controller.js <- login de administrador, usuarios y comercios (CU23)
│   │   ├── supervision.controller.js   <- pedidos y auditoría (CU24)
│   │   └── reclamo.controller.js       <- reclamos (CU25)
│   ├── database/
│   │   └── database.js
│   ├── middlewares/
│   │   ├── autenticacion.middleware.js <- token + sesión viva contra la base
│   │   ├── cliente.middleware.js
│   │   ├── comercio.middleware.js
│   │   ├── repartidor.middleware.js
│   │   ├── administrador.middleware.js
│   │   ├── imagen.middleware.js        <- recibe la imagen de un multipart (multer, en memoria)
│   │   └── limites.middleware.js       <- rate limiting (semana 14)
│   ├── routes/
│   │   ├── registro.routes.js
│   │   ├── registroComercio.routes.js
│   │   ├── registroRepartidor.routes.js
│   │   ├── perfil.routes.js
│   │   ├── comercio.routes.js
│   │   ├── producto.routes.js
│   │   ├── carrito.routes.js
│   │   ├── favorito.routes.js
│   │   ├── calificacion.routes.js
│   │   ├── pago.routes.js
│   │   ├── pedido.routes.js
│   │   ├── pedidoCliente.routes.js
│   │   ├── repartidor.routes.js
│   │   ├── notificacion.routes.js
│   │   ├── notificaciones.routes.js
│   │   ├── seguimiento.routes.js
│   │   ├── administrador.routes.js
│   │   └── reclamo.routes.js
│   ├── services/
│   │   ├── auditoria.service.js
│   │   ├── catalogo.service.js     <- la consulta de comercios, compartida por el catálogo y los favoritos
│   │   ├── calificacion.service.js <- reglas de las calificaciones, cómo se firma una opinión y los promedios
│   │   ├── horario.service.js      <- franjas de atención: la hora de Argentina, validarlas, abierto o cerrado y los SQL del catálogo
│   │   ├── imagen.service.js       <- logo y fotos: tipo real, nombre al azar, dónde se guardan y se borran
│   │   ├── pedido.service.js       <- máquina de estados, stock, cancelación, asignación, entrega, comisión, costo de envío y cobro en efectivo
│   │   ├── pago.service.js         <- adaptador de MercadoPago
│   │   ├── maps.service.js         <- adaptador de Mapbox (Directions + Geocoding)
│   │   ├── email.service.js        <- adaptador del correo (Nodemailer): EMAIL_MODO off, mock, consola o smtp
│   │   ├── verificacion.service.js <- código de verificación del registro: generarlo, hashearlo y compararlo
│   │   ├── ubicacion.service.js    <- posiciones del repartidor y coordenadas guardadas
│   │   ├── repartidor.service.js   <- disponibilidad del repartidor
│   │   ├── usuario.service.js      <- cuentas: alta del cliente, perfiles, pedidos en curso y eliminación definitiva
│   │   ├── notificacion.service.js <- filas de notificaciones y envío push
│   │   ├── seguimiento.service.js  <- negocio del seguimiento: autorización, ETA y su caché
│   │   └── tiemporeal.service.js   <- adaptador de Socket.IO (handshake, salas, emisión)
│   ├── utils/
│   │   ├── paginacion.js
│   │   └── validacion.js
│   ├── app.js
│   └── index.js
├── uploads/                        <- logos y fotos que suben los comercios (no se sube al repo)
├── .env
├── .env.example
├── .gitignore
├── package-lock.json
└── package.json
```

---

## Instrucciones para ejecutar

### 1 — Base de datos

- Encender XAMPP
- Importar `scripts/aTuPuerta.sql` en phpMyAdmin

> El script arranca con `DROP DATABASE IF EXISTS aTuPuerta`, así que re-importarlo
> borra los datos locales. Los usuarios de prueba quedan con la contraseña `Test1234!`.
> Cada vez que el script cambia hay que volver a importarlo entero.

> **Si lo importás desde la consola** en vez de phpMyAdmin, el `.sql` ya trae
> `SET NAMES utf8mb4` en la primera línea. Sin eso, `mysql.exe` en Windows usa la
> codepage de la consola y guarda todos los acentos doble-codificados: *Librería del Sur*
> queda como *Librer├¡a del Sur* en la base y no hay forma de darse cuenta hasta que
> falla una comparación.

> **Para no perder los datos de una base existente**, en vez de reimportar se pueden correr
> las migraciones de `scripts/migraciones/`, en orden de fecha. La del 29/09
> (`20260929_semanas_11_a_14.sql`) explica en su encabezado qué hace falta antes. Normaliza
> el estado "esperando el pago" a `pago_espera` venga la base de la rama que venga (en
> `ramaSanti` se llamaba `pendiente_pago`, y XAMPP guardaba el estado vacío cuando no
> coincidía con el ENUM). La del 01/10 (`20261001_pedidos_retirado_en.sql`) agrega la
> columna del retiro en el comercio: sin ella, el seguimiento, la ruta y las entregas del
> repartidor responden `500`. La del 11/11 (`20261111_registros_pendientes.sql`) crea la
> tabla donde espera un registro hasta que se verifica el correo: sin ella,
> `POST /api/registro` responde `500` y el backend avisa por consola qué falta (salvo con
> `EMAIL_MODO=off`, que no la usa). No toca ninguna tabla existente y se puede correr más
> de una vez.

La semilla trae un usuario de cada rol, todos con la contraseña `Test1234!`:

| Rol | Email | Login |
|---|---|---|
| Cliente | `juan.perez@test.com`, `maria.gomez@test.com` | `POST /api/inicioSesion` |
| Comercio | `ferreteria.central@test.com` (CUIL `20304050607`), `libreria.sur@test.com` (CUIL `20405060708`) | `POST /api/inicioSesionComercio` |
| Repartidor | `carlos.repartidor@test.com`, `lucia.repartidor@test.com` | `POST /api/inicioSesionRepartidor` |
| Administrador | `admin@test.com` | `POST /api/inicioSesionAdministrador` |

### 2 — Variables de entorno

Crear `.env` en la raíz de `backend/` copiando `.env.example`:

```
DB_HOST=localhost
DB_PORT=3306
DB_NAME=aTuPuerta
DB_USER=root
DB_PASSWORD=
JWT_SECRET=ClaveSecretaProyecto2026
JWT_EXPIRES_IN=8h
PORT=4000

MP_MODO=mock
MP_ACCESS_TOKEN=
MP_WEBHOOK_SECRET=
URL_PUBLICA=http://localhost:4000
FRONT_URL=http://localhost:5173

MAPS_MODO=mock
MAPS_ACCESS_TOKEN=
MAPS_GEOCODING_PERMANENT=false
MAPS_CENTRO_LAT=-31.6667
MAPS_CENTRO_LNG=-60.7667
MAPS_RADIO_MOCK_KM=5
MAPS_RADIO_ZONA_KM=15
MAPS_VELOCIDAD_KMH=25
MAPS_FACTOR_RUTA=1.3
MAPS_DISTANCIA_FALLBACK_KM=3

COMISION_BASE=500
COMISION_POR_KM=80

VAPID_PUBLIC_KEY=
VAPID_PRIVATE_KEY=
VAPID_SUBJECT=mailto:ATuPuerta@gmail.org

CORS_ORIGEN=http://localhost:5173
RATE_LIMIT_VENTANA_MINUTOS=15
RATE_LIMIT_MAX=1000
RATE_LIMIT_LOGIN_MAX=10
RATE_LIMIT_CODIGOS_MAX=20
TRUST_PROXY=

EMAIL_MODO=mock
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_USER=
SMTP_PASS=
EMAIL_REMITENTE=
EMAIL_CODIGO_MINUTOS=15
EMAIL_CODIGO_INTENTOS=5
EMAIL_REENVIO_SEGUNDOS=60
```

> `DB_PASSWORD` es la contraseña del usuario de MySQL. En XAMPP recién instalado `root` va
> **sin** contraseña, o sea `DB_PASSWORD=` vacío. Si al arrancar aparece
> `Access denied for user 'root'@'localhost'`, el problema es este valor.

> **`DB_*` desde la semana 14.** Los nombres viejos (`HOST`, `DATABASE`, `USER`,
> `PASSWORD`) siguen funcionando para no romper los `.env` que ya existen, pero conviene
> pasarse: en Mac y Linux `USER` es una variable del sistema operativo y dotenv no la pisa,
> así que el `USER=root` del `.env` se ignoraba y la conexión salía con el usuario de la
> computadora.

> **Si falta `JWT_SECRET` o el nombre de la base, el servidor no arranca** y dice qué
> falta. Antes arrancaba igual y cada login contestaba un `500`.

> **`.env` no se versiona.** Cada uno tiene el suyo, porque la contraseña de MySQL
> cambia de máquina en máquina. Si al pullear no lo tenés, copiá `.env.example`.

#### Variables de pago (semana 6)

| Variable | Para qué sirve |
|---|---|
| `MP_MODO` | `mock` no llama a MercadoPago y habilita `POST /api/pagos/simular`. `sandbox` usa el SDK real con credenciales de prueba |
| `MP_ACCESS_TOKEN` | Access token de prueba de la aplicación (empieza con `TEST-`). Solo con `MP_MODO=sandbox` |
| `MP_WEBHOOK_SECRET` | Clave con la que MercadoPago firma las notificaciones. Es lo que autentica el webhook |
| `URL_PUBLICA` | URL desde la que se llega al backend. Con `sandbox` tiene que ser la de ngrok, porque MercadoPago necesita alcanzar el webhook desde afuera |
| `FRONT_URL` | URL del front. Al volver de MercadoPago, `GET /api/pagos/retorno` redirige al detalle del pedido ahí. Vacía, contesta un JSON |

Para desarrollo y para la defensa alcanza con `MP_MODO=mock`: no hace falta cuenta,
credenciales ni ngrok. Las credenciales de prueba de MercadoPago tampoco cuestan nada
(simulan transacciones sin dinero real), pero requieren exponer el backend a internet
para poder recibir el webhook.

#### Variables de geolocalización (semana 9)

| Variable | Para qué sirve |
|---|---|
| `MAPS_MODO` | `mock` no llama a Mapbox: geocodifica de forma determinística y estima la distancia con Haversine. `real` usa la Directions API y la Geocoding API |
| `MAPS_ACCESS_TOKEN` | Access token de Mapbox. Solo con `MAPS_MODO=real` |
| `MAPS_GEOCODING_PERMANENT` | En `true` pide derechos de almacenamiento permanente al geocodificar, que es lo que habilita a guardar las coordenadas en la base. Cuesta más por request y exige una tarjeta cargada en la cuenta, así que viene en `false` |
| `MAPS_CENTRO_LAT` / `MAPS_CENTRO_LNG` | Centro de la zona de reparto (por defecto, Santo Tomé). El modo mock reparte las direcciones alrededor; el real busca las direcciones cerca |
| `MAPS_RADIO_MOCK_KM` | Radio en el que el mock las dispersa |
| `MAPS_RADIO_ZONA_KM` | Solo con `MAPS_MODO=real`: radio de la zona en la que la geocodificación busca las direcciones. Por defecto 15; `0` = sin límite |
| `MAPS_VELOCIDAD_KMH` | Velocidad promedio del repartidor, para estimar el tiempo de viaje sin Mapbox |
| `MAPS_FACTOR_RUTA` | Factor calle / línea recta que se le aplica al Haversine |
| `MAPS_DISTANCIA_FALLBACK_KM` | Distancia que se usa cuando no hay ni coordenadas para estimar |
| `COMISION_BASE` / `COMISION_POR_KM` | `comision = COMISION_BASE + COMISION_POR_KM × distancia_km`. El envío que paga el cliente es esa misma cuenta redondeada al peso |

Igual que con los pagos, para la defensa alcanza con `MAPS_MODO=mock`: no hace falta
access token ni cargar una tarjeta. El modo mock es determinístico, así que la misma
dirección da siempre la misma coordenada y los números no cambian entre corridas.

#### Variables del seguimiento en tiempo real (semana 10)

| Variable | Para qué sirve |
|---|---|
| `SOCKET_ORIGEN` | Orígenes permitidos en el handshake del socket. Socket.IO **no** hereda el `cors()` de Express, así que sin esto un front servido desde otro puerto no conecta. En desarrollo, `*` |
| `SEGUIMIENTO_PINGS_REFRESCO` | Cada cuántos pings del repartidor se le vuelve a pedir la ruta real a Mapbox. Entre refrescos el ETA se reescala localmente, que es gratis |
| `SEGUIMIENTO_MINUTOS_REFRESCO` | Tope de tiempo entre refrescos, por si el repartidor pingea muy espaciado |
| `SEGUIMIENTO_SESIONES_MAX` | Tope de pedidos con sesión de seguimiento viva en memoria |

Las cuatro tienen valor por defecto en el código: el seguimiento funciona sin tocar el
`.env`.

#### Variables de notificaciones push (semana 11)

| Variable | Para qué sirve |
|---|---|
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | Identifican al servidor ante el servicio de push del navegador. Se generan una sola vez con `npx web-push generate-vapid-keys` |
| `VAPID_SUBJECT` | Contacto del dueño de las claves (`mailto:...`) |

Son opcionales. Sin ellas el push queda apagado —el servidor lo avisa al arrancar— y todo lo
demás funciona igual: las notificaciones se guardan en la base y se leen con
`GET /api/notificaciones`. Antes, sin estas claves el servidor directamente no arrancaba.

#### Variables de seguridad (semana 14)

| Variable | Para qué sirve |
|---|---|
| `CORS_ORIGEN` | Orígenes que pueden llamar a la API desde un navegador, separados por coma. Vacío = cualquiera (se avisa al arrancar). El socket usa este mismo valor si no hay `SOCKET_ORIGEN` |
| `RATE_LIMIT_VENTANA_MINUTOS` | Ventana de los dos límites de abajo |
| `RATE_LIMIT_MAX` | Pedidos totales a `/api` por IP en la ventana. Generoso: alcanza para correr las guías enteras |
| `RATE_LIMIT_LOGIN_MAX` | Intentos **fallidos** de login, registro, código de verificación y contraseña por IP en la ventana. Confirmar la recuperación de la contraseña usa el mismo máximo, pero con su propio contador |
| `RATE_LIMIT_CODIGOS_MAX` | Códigos de verificación que **salen bien** por IP en la ventana (registros y reenvíos). Solo cuenta con `EMAIL_MODO=smtp`, que es cuando se mandan correos de verdad |
| `TRUST_PROXY` | Solo detrás de un proxy (ngrok, un despliegue): cuántos saltos creerle para sacar la IP real |

#### Variables de la verificación del correo

| Variable | Para qué sirve |
|---|---|
| `EMAIL_MODO` | `off` no verifica nada: `POST /api/registro` crea la cuenta directo. `mock` (el valor por defecto) pide el código pero no manda ningún correo: el código sale por la consola del backend y en la respuesta del registro (`codigo_mock`). `consola` es igual, pero el código sale solo por la consola del backend y no viaja en la respuesta. `smtp` lo manda de verdad |
| `SMTP_HOST` / `SMTP_PORT` | Servidor de correo saliente. Solo con `EMAIL_MODO=smtp`. Con el puerto `465` la conexión va cifrada desde el arranque; con `587` se usa STARTTLS |
| `SMTP_USER` / `SMTP_PASS` | La cuenta que manda los correos. Con Gmail, `SMTP_PASS` es una contraseña de aplicación, no la de la cuenta |
| `EMAIL_REMITENTE` | Remitente que ve la persona. Vacío = `ATuPuerta <SMTP_USER>` |
| `EMAIL_CODIGO_MINUTOS` | Minutos que vale un código. Por defecto 15 |
| `EMAIL_CODIGO_INTENTOS` | Códigos incorrectos que se le perdonan a un mismo código. Por defecto 5 |
| `EMAIL_REENVIO_SEGUNDOS` | Espera para pedirle otro código al mismo correo. Por defecto 60 |

Igual que con los pagos y los mapas, para desarrollo y para la defensa alcanza con
`EMAIL_MODO=mock`: se ve el paso del código completo con correos inventados
(`pedro@test.com`), sin crear ninguna cuenta. Ninguna es obligatoria: sin tocar el `.env`
el backend queda en `mock`, y las `SMTP_*` recién se leen con `EMAIL_MODO=smtp` (si falta
el servidor, el usuario o la contraseña, el registro contesta `503` y la consola lo avisa).

Para exponer sin cuenta de correo está `EMAIL_MODO=consola`: el paso del código se ve
igual que con correos de verdad (sin el recuadro de modo de prueba) y el código sale solo
por la consola del backend, que hace de bandeja de entrada. Conviene dejar la terminal a
la vista y aclarar que el correo está simulado.

| Modo | Qué hace `POST /api/registro` | Para qué |
|---|---|---|
| `off` | Crea la cuenta directo (`201`), como antes de que existiera la verificación | Cargar muchos usuarios de prueba rápido |
| `mock` | Pide el código (`202`) y lo devuelve en `codigo_mock`. No sale ningún correo | Desarrollo, demo y pruebas |
| `consola` | Pide el código (`202`) y lo imprime solo en la consola del backend. `codigo_mock` no viaja nunca, así que la pantalla se ve como con correo real | Demo y exposición sin cuenta de correo |
| `smtp` | Pide el código (`202`) y lo manda por correo. `codigo_mock` no viaja nunca | Uso real |

Cambiar de modo es cambiar la variable y reiniciar el backend. El front no se configura:
se adapta a lo que contesta el registro. Con `off` el servidor avisa al arrancar que el
registro no está verificando el correo, para que no quede así en un despliegue. Un valor
mal escrito se avisa una vez y queda en `mock`.

**Para mandar correos de verdad con Gmail** (`EMAIL_MODO=smtp`):

1. En la cuenta de Google que va a mandar los correos, activar la verificación en dos pasos.
2. Generar una **contraseña de aplicación** en <https://myaccount.google.com/apppasswords>:
   son 16 caracteres. La contraseña común de la cuenta no sirve para SMTP.
3. En el `.env`: `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`, la dirección en `SMTP_USER` y
   la contraseña de aplicación en `SMTP_PASS`.

Sirve cualquier otro proveedor de SMTP cambiando esos cuatro valores. Una cuenta común de
Gmail tiene un cupo diario de envíos: alcanza para una demo, no para un sitio con tráfico.
Como la contraseña de aplicación da acceso a mandar correos desde esa cuenta, conviene usar
una cuenta del equipo creada para esto y no una personal. Y, como todo el `.env`, no se
versiona.

#### Variables de las imágenes

| Variable | Para qué sirve |
|---|---|
| `IMAGENES_CARPETA` | Carpeta donde quedan los logos y las fotos que suben los comercios, relativa a `backend/` o absoluta. Por defecto `uploads`. No se sube al repo |
| `IMAGENES_MAX_MB` | Peso máximo de cada imagen. Por defecto 2: el front ya las achica antes de subirlas, así que el tope es para lo que llega por Postman |

Ninguna es obligatoria. Ver [Imágenes](#imágenes--logo-del-comercio-y-fotos-de-los-productos).

### 3 — Instalar y correr

```bash
npm install
npm run dev
```

Servidor en `http://localhost:4000`

### 4 — Probar

**Prueba automática (semana 14).** Con la base recién importada y el servidor corriendo:

```bash
node scripts/prueba-flujos.js
```

Recorre todos los flujos de punta a punta —registro, perfiles, carrito, pago, preparación,
reparto, entrega, historial, repetición, notificaciones, administración, reclamos,
auditoría, sesiones, socket, imágenes, medios de pago, favoritos, calificaciones, el catálogo por
calificación, la propina, la cancelación del cliente, los horarios de atención y límites— y verifica
los códigos y los datos clave de cada respuesta (590 verificaciones). Termina con código distinto de 0
si algo falla, así que sirve como prueba de regresión antes de entregar o de mergear. Otra URL:
`BASE_URL=http://localhost:4100/api node scripts/prueba-flujos.js`.

> Funciona con `EMAIL_MODO=mock` (lee el código de la respuesta del registro) y con `off`
> (saltea los pasos del código: quedan 571 verificaciones). Con `smtp` o `consola` no tiene forma de
> leer el código, así que corta en el primer registro y pide cambiar de modo. Cuenta con
> `CANCELACION_MINUTOS` sin definir (vale 5). Como los horarios dependen del día, esta prueba nunca
> carga franjas que cubran "hoy": usa siete días de 00:00 a 24:00 (siempre abierto) o una sola franja
> dentro de tres días (cerrado hoy), así que da lo mismo a la hora que se corra.

**Horarios sin servidor.** Las funciones puras de `services/horario.service.js` (la hora de Argentina,
validar franjas, abierto o cerrado) se prueban aparte, sin base ni servidor:

```bash
node scripts/prueba-horarios.js
```

> El último bloque agota a propósito el límite de logins fallidos, así que por
> `RATE_LIMIT_VENTANA_MINUTOS` los logins desde esa máquina dan `429`. Reiniciar el servidor
> lo resetea: los contadores viven en memoria.

**Postman.** `postman/ATuPuerta.postman_collection.json` es una colección importable con
todos los endpoints, agrupados por módulo. Los requests de login guardan el token solos en
las variables de la colección (`{{token_maria}}`, `{{token_admin}}`...), así que alcanza con
correr primero la carpeta "00 · Sesiones".

Además están las guías de `postman/`. Cada guía explica, caso por caso,
qué request mandar, qué tiene que contestar y por qué el endpoint hace lo que hace.

Para las semanas 8, 9 y 10 hay además `postman/lista-semanas-8-10.js`: las tres guías
resumidas en una sola lista ordenada, para ir tildando mientras se prueba. Sirve como
checklist de regresión antes de entregar; el detalle sigue estando en las guías largas.
`postman/lista-semanas-11-14.js` hace lo mismo con los pendientes de las semanas 3 y 7 y
con las semanas 11 a 14.

La parte de tiempo real de la semana 10 es la única que no se corre con Postman: necesita
un cliente de Socket.IO, y para eso está `scripts/cliente-seguimiento.js`.

Los casos se corren **en orden** y cada uno deja la base como la necesita el siguiente, así
que conviene reimportar `scripts/aTuPuerta.sql` antes de empezar cada guía.

---

## Endpoints

### Formato de respuesta uniforme

```json
{
  "codigo": 200,
  "estado": "exito",
  "datos": { "mensaje": "texto para mostrarle al usuario" }
}
```

`estado` es siempre `"exito"` o `"error"`, nunca un mensaje: el cliente decide con eso qué
rama tomar y saca el texto de `datos.mensaje`. Vale también para los errores de
`verificarToken`, `verificarRol` y el `404` de ruta desconocida.

### Autenticación y registro

| Método | Ruta | Descripción |
|---|---|---|
| `POST` | `/api/registro` | Primer paso del alta de un cliente: guarda el registro pendiente y manda un código de 6 dígitos al correo (`202`). Con `EMAIL_MODO=off` crea la cuenta directo (`201`). Contraseña de 8 a 72 caracteres |
| `POST` | `/api/registro/verificar` | Segundo paso: con el código correcto crea el usuario y su perfil de cliente (`201`). Body: `{ email, contrasena, codigo }` |
| `POST` | `/api/registro/reenviar` | Manda un código nuevo para un registro pendiente. Body: `{ email, contrasena }` |
| `POST` | `/api/inicioSesion` | Login de cliente. Devuelve JWT. Con un registro sin verificar, `403` con `verificacion_pendiente: true` |
| `POST` | `/api/recuperarContrasena` | Pide un código para cambiar la contraseña de una cuenta activa: lo manda al correo y contesta siempre el mismo `202`, haya o no cuenta. Body: `{ email }`. El código no viaja en la respuesta: ver [Recuperar la contraseña](#recuperar-la-contraseña) |
| `POST` | `/api/recuperarContrasena/confirmar` | Con el código correcto cambia la contraseña. Body: `{ email, codigo, contrasena_nueva }`. No inicia sesión |
| `POST` | `/api/registroComercio` | Alta del perfil de comercio para un usuario ya registrado (pide su contraseña). El CUIT se valida con el dígito verificador: ver [Validación del CUIT, el DNI y la licencia](#validación-del-cuit-el-dni-y-la-licencia). Acepta JSON o `multipart/form-data` con el logo, opcional, en el campo `imagen`: ver [Imágenes](#imágenes--logo-del-comercio-y-fotos-de-los-productos) |
| `POST` | `/api/inicioSesionComercio` | Login de comercio (email + contraseña + CUIL) |
| `POST` | `/api/cerrarSesionComercio` | Cierra la sesión de comercio |
| `POST` | `/api/registroRepartidor` | Alta del perfil de repartidor para un usuario ya registrado (pide su contraseña). DNI de 7 u 8 dígitos y, salvo con bicicleta, licencia igual al DNI |
| `POST` | `/api/inicioSesionRepartidor` | Login de repartidor. Body: `{ email, contrasena }` |
| `POST` | `/api/cerrarSesionRepartidor` | Cierra la sesión de repartidor |
| `POST` | `/api/inicioSesionAdministrador` | Login de administrador. Body: `{ email, contrasena }` |

Los dos logins firman el mismo payload: `{ id, rol, comercioId }` (el `comercioId`
solo aparece si el usuario es un comercio). El login de repartidor firma
`{ id, rol: 'repartidor', repartidorId }` y el de administrador
`{ id, rol: 'administrador', administradorId }`.

No hay registro público de administradores: si lo hubiera, cualquiera podría darse
permisos. El primero viene en la semilla y los demás los da de alta otro administrador
(`POST /api/admin/usuarios` con `rol: 'administrador'`).

Los nueve endpoints que verifican una contraseña (los cuatro logins, los tres registros
—los de comercio y repartidor comparan la contraseña de una cuenta que ya existe— y los
dos del código de verificación, que comparan la del registro pendiente) tienen límite de
intentos fallidos: ver [Seguridad](#seguridad--semana-14). Confirmar la recuperación de la
contraseña, donde se prueban esos códigos, también, pero con un contador aparte.

#### Verificación del correo al registrarse

Flujo: `POST /api/registro` guarda los datos del formulario en `registros_pendientes` y
manda un código de 6 dígitos → la persona lo ingresa → `POST /api/registro/verificar` crea
la cuenta (`usuarios` + `clientes`) y borra el pendiente → inicia sesión con
`POST /api/inicioSesion`, como siempre.

| Endpoint | Respuestas |
|---|---|
| `POST /api/registro` | `202` `{ mensaje, verificacion_pendiente: true, email, minutos_vigencia, segundos_reenvio }`, más `codigo_mock` solo con `EMAIL_MODO=mock` (con `consola` y `smtp` no viaja). `400` validaciones y "Usuario ya registrado". `429` con `segundos_restantes` si a ese correo ya se le mandó un código hace menos de un minuto. `503` si el correo no salió. Con `EMAIL_MODO=off`, `201` y la cuenta creada |
| `POST /api/registro/verificar` | `201` cuenta creada. `400` código incorrecto (con `intentos_restantes`) o vencido. `401` "Email o contraseña incorrectos" si no hay un registro pendiente o la contraseña no es la de ese registro. `429` intentos agotados: hay que pedir otro código |
| `POST /api/registro/reenviar` | `200` con los mismos datos del `202` del registro. `401` genérico. `429` con `segundos_restantes` si no pasó el minuto. `503` si el correo no salió |
| `POST /api/inicioSesion` | Sin cuenta pero con un registro pendiente y esa contraseña: `403` con `verificacion_pendiente: true`, para que el front muestre el paso del código. Todo lo demás, igual que antes |

- **La cuenta se crea recién cuando el código es correcto.** Mientras tanto el registro
  espera en una tabla aparte, en vez de crear el usuario con una columna
  `email_verificado` en falso. Así `usuarios` solo tiene cuentas verificadas, y los cuatro
  logins, `validarSesion`, el panel de administración y la semilla no tuvieron que
  cambiar. Tampoco los registros de comercio y de repartidor: agregan un perfil a una
  cuenta que ya existe, así que la única puerta por la que entra un correo nuevo es esta.
- **`202` en el registro y `201` al verificar**: el pedido se aceptó, pero la cuenta
  todavía no existe. El `201` lo contesta quien la crea.
- **Un correo mal escrito no queda tomado.** Un registro que nadie verifica no ocupa la
  dirección: registrarse de nuevo con el mismo correo reemplaza al pendiente entero,
  contraseña incluida. Los que nadie terminó se borran solos un día después de vencer, en
  el siguiente registro (el backend no tiene tareas programadas).
- **El código**: 6 dígitos de `crypto.randomInt` (no `Math.random`, que es predecible).
  En la base se guarda su HMAC-SHA256 con `JWT_SECRET`, nunca el código: con solo un
  millón de valores posibles, un hash sin clave se revierte probándolos todos. Se compara
  con `crypto.timingSafeEqual`. Vale 15 minutos, admite 5 intentos fallidos, y a un mismo
  correo se le manda uno nuevo cada 60 segundos como mucho; al emitirlo, el anterior deja
  de servir y los intentos vuelven a 0. Con los intentos agotados no sirve ni el código
  correcto.
- **Verificar y reenviar piden también la contraseña.** El código prueba que la persona
  lee ese correo; la contraseña, que el registro que confirma es el suyo. Sin eso habría
  una forma de quedarse con la cuenta de otro: registrarse con el correo de la víctima y
  una contraseña propia justo cuando ella se está registrando. A ella le llega un código
  más, lo ingresa creyendo que es el suyo y deja verificada una cuenta que abre la
  contraseña del atacante. Con la contraseña en el medio, ese código no confirma nada.
- **No delata qué correos están a medio registrar**: verificar y reenviar contestan el
  mismo `401` genérico de los logins si no hay registro pendiente que si la contraseña no
  coincide, y el `403` del login se da recién después de comprobar la contraseña (igual
  que "Usuario inactivo").
- **El correo no repite nada de lo que la persona escribió** en el formulario, ni el
  nombre. Todavía no se sabe si esa casilla es suya: si lo repitiera, registrarse con la
  dirección de otro serviría para mandarle un texto propio desde la cuenta de ATuPuerta.
  Por lo mismo, el destinatario se le pasa a Nodemailer como objeto (`{ address }`) y no
  como texto: a un texto lo parsea como una lista de `Nombre <dirección>`, y un "correo"
  como `GANASTE<otra@direccion.com>` —que la validación deja pasar— le llegaría a esa
  otra dirección con `GANASTE` de nombre.
- **Concurrencia**, con las mismas convenciones del resto del backend. Guardar el
  pendiente y pedir otro código son `UPDATE` condicionales que "reservan el turno": de
  dos pedidos simultáneos solo uno afecta la fila y manda el correo, y el otro recibe el
  `429`. Verificar es una transacción con `SELECT ... FOR UPDATE` sobre el pendiente: dos
  pedidos con el mismo código no crean dos cuentas ni cuelan intentos de más. Un código
  incorrecto hace `commit`, no `rollback`: el intento tiene que quedar contado.
- **Las llamadas de red van fuera de toda transacción**: la geocodificación de la
  dirección se hace al registrarse (las coordenadas esperan en el pendiente) y el envío
  del correo, después de guardar. A diferencia del push, el correo no es "si sale, sale":
  sin él la persona no puede seguir, así que se espera la respuesta. Si falla, contesta
  `503` y libera la espera entre códigos para poder reintentar enseguida.
- **Las fechas del código son `DATETIME`, no `TIMESTAMP`**, y todas las cuentas de tiempo
  se hacen en SQL con `NOW()`: en MariaDB la primera columna `TIMESTAMP NOT NULL` de una
  tabla se actualiza sola en cada `UPDATE`, y el vencimiento se pisaría al contar un
  intento fallido.
- `services/email.service.js` es el único archivo que sabe que los correos salen con
  Nodemailer por SMTP, igual que `maps.service.js` con Mapbox.
- **Lo que no se verifica**: las cuentas que da de alta un administrador
  (`POST /api/admin/usuarios`) y los cambios de correo que hace desde el panel: ahí
  responde el administrador. Las cuentas que ya existían tampoco tienen que verificar
  nada. Pedir un código en cada inicio de sesión quedó afuera. Recuperar la contraseña
  por correo reusa este mismo adaptador: ver [Recuperar la contraseña](#recuperar-la-contraseña).

Los casos de prueba están en `postman/backend-registro.js`.

#### Recuperar la contraseña

Flujo: la persona escribe el correo de su cuenta → `POST /api/recuperarContrasena` manda
un código de 6 dígitos a ese correo → lo ingresa junto con la contraseña nueva →
`POST /api/recuperarContrasena/confirmar` la cambia. Después inicia sesión con la nueva,
como siempre. Funciona con cualquier cuenta activa (cliente, comercio, repartidor o
administrador): la contraseña es una sola por cuenta. Es el mismo esquema que la
verificación del correo de arriba, con otra tabla (`recuperaciones_contrasena`) y otro
controller (`recuperacion.controller.js`).

| Endpoint | Respuestas |
|---|---|
| `POST /api/recuperarContrasena` | `202` siempre igual: `{ mensaje, email, minutos_vigencia, segundos_reenvio, modo_prueba }`, haya o no una cuenta con ese correo y esté o no en la espera entre códigos. `400` si el correo falta o está mal escrito. `503` con `EMAIL_MODO=off` o si el correo no salió |
| `POST /api/recuperarContrasena/confirmar` | `200` la contraseña cambió. `400` con el código incorrecto (con `intentos_restantes`) y con las validaciones de formato; "El código no es correcto o venció" si no hay un código pedido, ya venció o no hay cuenta activa con ese correo. `429` con los 5 intentos agotados: hay que pedir otro código. `503` con `EMAIL_MODO=off` |

- **El código nunca viaja en la respuesta, tampoco con `EMAIL_MODO=mock`.** A diferencia
  del registro (`codigo_mock`), con `mock` y con `consola` sale solo por la terminal del
  backend (`[email mock] Código para recuperar la contraseña de ...: 482913`), y con `smtp`
  por correo. Acá no se crea una cuenta nueva sino que se cambia la de otra persona: con el
  código en la respuesta, cualquiera que llegara a la API le cambiaría la contraseña a
  cualquier cuenta con solo saber su correo. `modo_prueba` vale `true` solo con `mock` y el
  front lo usa para avisar que el código está en la terminal del backend; depende del modo,
  no de la cuenta.
- **Contesta lo mismo exista o no la cuenta**: también cuando está suspendida o dada de
  baja, cuando el correo solo está a medio registrar (`registros_pendientes`) o cuando
  todavía no pasó el minuto desde el último código. Así el pedido no sirve para averiguar
  qué correos tienen cuenta. No es una garantía total (`POST /api/registro` sí dice
  "Usuario ya registrado"): solo evita regalar un dato más. Por lo mismo no hay un "esperá
  N segundos": dentro del minuto no se manda nada y el código anterior sigue valiendo. El
  `503` por un correo que no salió sí delata que la cuenta existe; se aceptó, porque sin
  él la persona esperaría un correo que nunca va a llegar.
- **El código va al correo de la cuenta, no al que se escribió.** MySQL compara los correos
  sin distinguir mayúsculas ni tildes (`utf8mb4_unicode_ci`), así que `ana@gmáil.com`
  encuentra la cuenta de `ana@gmail.com`: mandarlo a lo escrito le entregaría la cuenta a
  quien tipeó una dirección parecida que sí es suya.
- **El código**: 6 dígitos de `crypto.randomInt`, guardados como HMAC-SHA256 con
  `JWT_SECRET` y con un prefijo propio (`services/verificacion.service.js`, parámetro
  `proposito`): un código del registro no sirve acá, ni al revés. Se compara con
  `timingSafeEqual`, vale 15 minutos, admite 5 intentos y a una cuenta se le manda uno por
  minuto como mucho. Cada cuenta tiene una sola fila (`UNIQUE usuario_id`) y pedir otro
  código reemplaza al anterior. La fila se borra con la cuenta (`ON DELETE CASCADE`) y al
  cambiar la contraseña, así que el código no sirve dos veces.
- **Límite de intentos propio** (`limitadorRecuperacion`, con el mismo
  `RATE_LIMIT_LOGIN_MAX`): cuenta solo las respuestas de error, pero en un contador aparte
  del de los logins. Quien se olvidó la contraseña suele venir de fallar varios logins, y con
  un contador compartido quedaría bloqueado justo cuando necesita recuperarla. El pedido
  del código lleva `limitadorEnvioCodigos`, igual que el registro.
- **No cierra las sesiones abiertas**, igual que cambiarla desde el perfil
  (`PATCH /api/perfil/contrasena`): los tokens ya emitidos siguen valiendo hasta que vencen.
- **Concurrencia**, con las mismas convenciones del registro. Pedir el código es un
  `UPDATE` condicional que "reserva el turno", con un `INSERT` que el `UNIQUE` rechaza si
  ya hay una fila en la espera: de dos pedidos simultáneos solo uno manda el correo.
  Confirmar es una transacción con `SELECT ... FOR UPDATE` sobre la fila del código (no
  sobre `usuarios`, para no cruzarse con la baja de la cuenta): dos pedidos con el mismo
  código no cambian la contraseña dos veces ni cuelan intentos. Un código incorrecto hace
  `commit`, no `rollback`. El hash bcrypt de la contraseña nueva se calcula antes de buscar
  la cuenta, para que el tiempo de respuesta no delate cuáles existen, y el envío del
  correo va fuera de toda transacción.
- **Con `EMAIL_MODO=off`** los dos endpoints contestan `503`: sin forma de mandar el
  código, mejor decirlo que fingir que salió.
- **Migración**: una base que ya tiene datos corre
  `scripts/migraciones/20261128_recuperaciones_contrasena.sql`, que solo agrega la tabla.
  Sin ella los dos endpoints contestan `500` y el backend lo explica en su consola.

**Probarlo a mano.** Con `EMAIL_MODO=mock`: pedir el código con `POST /api/recuperarContrasena`,
leerlo en la terminal del backend (el renglón que empieza con `[email mock] Código para
recuperar la contraseña de`) y mandarlo a `POST /api/recuperarContrasena/confirmar`. Los
casos están en `postman/backend-registro.js`. `scripts/prueba-flujos.js` prueba todo lo que
se ve desde afuera, y no puede completar el cambio porque no tiene cómo leer ese código.

`usuarios.rol` funciona como "qué sesión tenés abierta", una sola a la vez: cada login
la escribe y cerrar sesión de comercio o de repartidor vuelve a dejarla en `cliente`.
Por eso `resolverComercio` y `resolverRepartidor` filtran por `usuarios.rol` y no por el
rol que viene adentro del token.

> **Cerrar sesión invalida el token en todas las rutas (semana 14).** Hasta la semana 13
> el token de una sesión cerrada dejaba de servir solo donde pasaba `resolverComercio` o
> `resolverRepartidor`, y en el resto (por ejemplo `GET /api/notificaciones`) valía hasta
> que expiraba. Ahora `verificarToken` compara el rol del token con `usuarios.rol` en cada
> request y contesta `401` · "La sesión ya no es válida: iniciá sesión de nuevo". Por la
> misma consulta, una cuenta suspendida o dada de baja queda afuera al instante (`403`).
>
> Consecuencia del modelo de una sesión por cuenta: si alguien es cliente y repartidor y
> entra como cliente, su token de repartidor deja de servir. Y `registroComercio` /
> `registroRepartidor` dejan la cuenta en la sesión nueva, así que el token de cliente que
> tenía hasta ese momento también: hay que volver a iniciar sesión.

#### Validación del CUIT, el DNI y la licencia

Los registros de comercio y de repartidor revisan los documentos con lo que se puede
comprobar sin consultarle a nadie. No prueban que el documento exista ni que sea de quien
lo carga (eso lo saben ARCA y el RENAPER, y los dos piden convenio), pero descartan los
errores de tipeo y los números inventados.

| Dato | Regla | Dónde | Si no cumple |
|---|---|---|---|
| CUIT/CUIL | 11 dígitos, un prefijo que exista (20, 23, 24, 25, 26 y 27 son personas; 30, 33 y 34, empresas) y el dígito verificador correcto | `POST /api/registroComercio` | `400` · "El CUIL/CUIT no es válido: revisá que esté bien escrito" |
| DNI | 7 u 8 dígitos, sin ceros adelante | `POST /api/registroRepartidor` | `400` · "El DNI debe tener 7 u 8 dígitos, sin ceros adelante" |
| Licencia | Igual al DNI, salvo con bicicleta | `POST /api/registroRepartidor` y `PATCH /api/repartidor/perfil` | `400` · "El número de licencia tiene que ser el de tu DNI: en la Licencia Nacional de Conducir es el mismo número. Solo la bicicleta no lleva licencia" |

- **El dígito verificador** (`esCuitValido`, en `utils/validacion.js`): los 10 primeros
  dígitos se multiplican por 5, 4, 3, 2, 7, 6, 5, 4, 3, 2 y se suman. Si el resto de
  dividir por 11 es 0, el verificador es 0; si es 1, daría 10, y ese número no existe (a
  esa persona le dan otro prefijo); si no, es 11 menos el resto. Equivocarse en un solo
  dígito ya lo delata.
- **El DNI acepta 7 dígitos**: los menores a 10 millones los tienen. Antes se pedían 8
  justos. Los ceros adelante no, para que cada DNI se escriba de una sola forma.
- **La licencia es el DNI** porque lo dice la ley de tránsito: el número de la licencia
  coincide con el del documento del titular (Ley 24.449, art. 15 inc. a). `otro` también
  lleva licencia: la única excepción es la bicicleta, igual que en el formulario del front
  y en `maps.service.js`, que rutea todo lo demás como vehículo a motor. Si `otro` quedara
  libre, alcanzaría con elegirlo para saltearse la regla. `validarLicencia` está en
  `services/repartidor.service.js` porque la usan el registro y el perfil.
- **En el perfil se revisa cómo va a quedar la fila**: lo guardado más lo que cambia, y
  solo si el pedido trae `tipo_vehiculo` o `numero_licencia`. Pasar de bicicleta a moto
  pide mandar también la licencia. Un `PATCH` que cambia solo la patente no la revisa, así
  un repartidor anterior a la regla no queda trabado. El `409` del pedido en camino tiene
  prioridad.
- **Nunca se valida al iniciar sesión.** El login de comercio busca el CUIL tal cual está
  guardado. Igual que con la contraseña (`esContrasenaValida`), un dato que ya estaba
  tiene que seguir sirviendo para entrar.
- **Los datos de la semilla son inventados y no cumplen estas reglas**: los CUIL
  `20405060708` y `20304050607`, y la licencia `LIC-000111` de Carlos, que va en moto.
  Siguen entrando, porque las reglas se aplican solo al crear o al editar. Para registrar
  un comercio nuevo hace falta un CUIT válido, por ejemplo `20123456786` o `27111222334`.
- `frontend/src/utils/documentos.js` repite las reglas del CUIT y del DNI para avisar antes
  de mandar el formulario. Si cambian acá, hay que cambiarlas allá.

### Catálogo — CU03, CU04 (públicos)

| Método | Ruta | Descripción |
|---|---|---|
| `GET` | `/api/comercios` | Lista comercios activos. Filtros: `categoria`, `buscar`, `orden`, `calificacion_min`, `abiertos`, `pagina`, `limite`. Cada uno trae `calificacion_promedio` y `calificacion_cantidad`, y `abierto_ahora` y `estado_horario` |
| `GET` | `/api/comercios/:id` | Detalle de un comercio, con `calificacion: { promedio, cantidad }`, `abierto_ahora`, `estado_horario` y `horarios` (las franjas de la semana) |
| `GET` | `/api/comercios/:id/calificaciones` | Las opiniones de un comercio (las que traen comentario) y su resumen. Ver [Calificaciones](#calificaciones-rol-cliente) |
| `GET` | `/api/comercios/:id/productos` | Productos de un comercio. Filtros: `categoria`, `buscar` |
| `GET` | `/api/productos` | Búsqueda global. Filtros: `buscar`, `categoria`, `comercioId`, `precioMin`, `precioMax` |
| `GET` | `/api/productos/:id` | Detalle de un producto |

Los comercios traen `logo` y los productos `imagen`: el nombre del archivo, que se sirve en
`/imagenes/<nombre>`, o `null` si no tienen. Ver
[Imágenes](#imágenes--logo-del-comercio-y-fotos-de-los-productos).

**Orden, calificación mínima y abiertos.** `GET /api/comercios` y `GET /api/favoritos` aceptan tres
parámetros más, porque arman la misma consulta (`services/catalogo.service.js`):

- **`orden`**: `recomendados` (el de por defecto) o `nombre`. Cualquier otro valor da `400`
  "orden tiene que ser uno de: recomendados, nombre". El `ORDER BY` sale de un mapa fijo del código
  (`ORDENES_CATALOGO`): del request solo llega la clave, y solo vale si es una de esas dos.
- **`calificacion_min`**: un entero de 1 a 5, escrito de una sola forma (`04` no vale). Deja solo los
  comercios con ese promedio o más, y los que todavía no tienen calificaciones no pasan ningún valor.
  Un valor que no sirve da `400` "calificacion_min tiene que ser un número entero de 1 a 5".
- **"Recomendados" ordena por un promedio ajustado, no por el común:**
  `(suma + 3 × 2) / (cantidad + 2)`, o sea, como si cada comercio arrancara con dos calificaciones de
  3 estrellas (`PRIOR_PUNTAJE` y `PRIOR_PESO`). Con el promedio común, un comercio con una sola
  calificación de 5 le ganaría a uno con 4,8 sobre cincuenta: una calificación sola no dice casi nada.
  Con el ajustado queda en 3,67 contra 4,73, y la duda se paga hasta que hay datos. Un comercio sin
  calificaciones vale 3, así que mientras nadie califique todos empatan y desempata el nombre: el
  orden de siempre. En pantalla se muestra el promedio común, nunca el ajustado.
- **`abiertos`**: solo puede valer `1` ("solo los abiertos ahora"). Cualquier otra cosa da `400`
  "abiertos solo puede valer 1": con `0` o `false` no queda claro si se piden los cerrados, y no se
  adivina. Deja solo los comercios que **tienen horario cargado** y están abiertos: uno sin franjas no
  pasa, porque no se sabe. Es un `EXISTS` dentro del mismo `WHERE` que el resto de los filtros, así que
  `paginacion.total` lo cuenta.
- **`abierto_ahora` y `estado_horario`** vienen en cada comercio (29/11). `abierto_ahora` es `true` si
  alguna franja contiene el momento, `false` si no y `null` si el comercio no cargó franjas: sin franjas
  no es ni abierto ni cerrado, queda "siempre abierto", sin cartel. `estado_horario` es el texto:
  "Abierto · cierra a las 20:00", "Abierto · cierra a la medianoche", "Abre hoy a las 17:00", "Abre
  mañana a las 09:00" o "Abre el lunes a las 09:00" (busca la próxima apertura hasta 7 días hacia
  adelante). `abierto_ahora` sale del SQL (`abiertoAhoraSql`), para poder filtrar y ordenar con él, y el
  texto de `estadoHorario` aplicado a las franjas de los comercios de esa página. Los dos usan **el mismo
  momento**, calculado una vez por request, y el mismo criterio de bordes. Las reglas de las franjas, la
  zona horaria y los límites están en [Horario de atención](#horario-de-atención--2911).
- **"Recomendados" manda al final a los comercios cerrados ahora**: el criterio
  `COALESCE(abierto_ahora, 1) DESC` va antes del promedio ajustado, así que los abiertos y los que no
  tienen horario empatan y después decide el promedio. `orden=nombre` es alfabético y no mira el horario.
- **El filtro compara el promedio de verdad, sin redondear** (`suma >= minimo × cantidad`, sin dividir):
  un comercio con 3,96 se ve como 4,0 pero no pasa "4 o más".
- **El total cuenta lo mismo que la lista**: la lista y su `COUNT(*)` comparten un solo `FROM … WHERE`,
  así que `paginacion.total` es el de los comercios que pasan el filtro, no el de todos. Es el punto de
  tener la consulta en un solo lugar: un filtro nuevo no puede sumarse a la lista y quedarse afuera
  del total.

### Gestión del catálogo — CU13 a CU16 (solo rol `comercio`)

| Método | Ruta | Descripción |
|---|---|---|
| `POST` | `/api/productos` | Alta de producto. JSON, o `multipart/form-data` con la foto, opcional, en el campo `imagen` |
| `PUT` | `/api/productos/:id` | Edición completa |
| `PATCH` | `/api/productos/:id/stock` | Actualiza stock. Body: `{ stock }` o `{ ajuste }` |
| `PATCH` | `/api/productos/:id/precio` | Actualiza precio. Body: `{ precio }` |
| `DELETE` | `/api/productos/:id` | Baja lógica (`activo = FALSE`) |
| `PUT` | `/api/productos/:id/imagen` | Cambia la foto. `multipart/form-data`, campo `imagen` |
| `DELETE` | `/api/productos/:id/imagen` | Quita la foto |
| `GET` | `/api/productos/:id/auditoria` | Historial de cambios del producto |
| `GET` | `/api/comercio/productos` | Los productos propios, **incluidos los dados de baja**, para gestionarlos. Filtros: `buscar`, `categoria`, `activo`, `pagina`, `limite`. Trae también `categorias` |

Cadena de middlewares: `verificarToken` → `verificarRol('comercio')` → `resolverComercio`.

- El token va en el header `Authorization`, pelado o con el prefijo `Bearer ` (este último
  se acepta desde la semana 14).
- El `comercio_id` sale siempre del token, nunca del body: un comercio no puede crear
  ni modificar productos de otro (`403`).
- `GET /api/comercio/productos` es de la integración con el front: el catálogo público
  (`/api/comercios/:id/productos`) muestra solo lo que está a la venta, así que el panel no
  tenía cómo mostrar un producto dado de baja ni reactivarlo (`PUT` con `activo: true`).
- Cada escritura corre dentro de una transacción junto con su fila en
  `auditoria_productos` (`INSERT` / `UPDATE` / `DELETE`, con el `usuario_id` del actor).
  Cambiar o quitar la foto también es un `UPDATE`; el alta con foto es un solo `INSERT`.
- El borrado es lógico porque `items_pedido.producto_id` es `ON DELETE RESTRICT` y
  `auditoria_productos.producto_id` es `ON DELETE CASCADE`.

Los casos de prueba de cada endpoint están en `postman/backend-productos.js`.

### Imágenes — logo del comercio y fotos de los productos

| Método | Ruta | Quién | Descripción |
|---|---|---|---|
| `POST` | `/api/registroComercio` | Público, con la contraseña de la cuenta | El logo es opcional: con `multipart/form-data`, en el campo `imagen` |
| `PUT` / `DELETE` | `/api/comercio/logo` | Comercio | Cambia o quita el logo |
| `POST` | `/api/productos` | Comercio | La foto es opcional: con `multipart/form-data`, en el campo `imagen` |
| `PUT` / `DELETE` | `/api/productos/:id/imagen` | Comercio dueño | Cambia o quita la foto |
| `GET` | `/imagenes/<nombre>` | Público | El archivo. Va fuera de `/api` |

- **Dónde se guardan.** En el disco del backend, en `IMAGENES_CARPETA` (por defecto
  `backend/uploads`, que no se sube al repo). La base guarda solo el nombre del archivo, en
  `comercios.logo` y `productos.imagen`, y las respuestas lo devuelven tal cual. `null` es
  "sin imagen", y el front muestra el ícono del rubro. Se descartaron tres opciones:
  - guardarlas en MySQL como BLOB: el `my.ini` de XAMPP trae `max_allowed_packet=1M`, así
    que una foto de más de 1 MB no entra, y cada imagen pasaría por Node y por la base;
  - Cloudinary: pide una cuenta y depende de internet el día de la presentación;
  - pegar un link: un comercio no tiene sus fotos subidas en ningún lado, y los links se
    rompen.
- **En el alta, el archivo viaja en el mismo pedido.** `POST /api/productos` y
  `POST /api/registroComercio` aceptan `multipart/form-data`: así el producto nace con su
  foto y con una sola fila `INSERT` de auditoría, y el comercio nace con su logo. Siguen
  aceptando JSON, porque multer deja pasar todo lo que no es multipart. Con multipart los
  campos llegan como texto (`precio: "1500"`), y las validaciones ya los aceptaban.
- **El tipo se reconoce por los primeros bytes** del archivo (la firma de JPEG, PNG o
  WebP), no por la extensión ni por el `Content-Type`, que los escribe quien lo manda. Un
  texto renombrado a `.png` da `400`. SVG no se acepta: es texto y puede llevar scripts.
- **Tope de tamaño:** `IMAGENES_MAX_MB` (2 MB). Pasarse da `413`. multer recibe el archivo en
  memoria y no en disco, así que un pedido con datos inválidos no deja nada escrito.
- **Nombre al azar:** `comercio-<uuid>.png`, `producto-<uuid>.webp`. Dos comercios no se
  pisan el `logo.png`, un nombre como `../../src/app.js` no puede escribir fuera de la
  carpeta y, como cambiar la foto cambia la URL, el navegador las guarda con
  `Cache-Control: immutable`.
- **Fuera de `/api`**, por dos motivos: no gastan el `limitadorGeneral` (una grilla de 24
  productos son 24 pedidos), y salen con `Cross-Origin-Resource-Policy: cross-origin`.
  `helmet` lo pone en `same-origin` para toda la API, y con ese valor el navegador no deja
  que el front, que corre en otro puerto, muestre un `<img>` servido por el backend. Va
  también en el 404 de una imagen que no está: con `same-origin`, la consola del navegador
  mostraba un bloqueo de CORP que parecía un error de configuración.
- **El archivo y la fila no se desencuentran.** El archivo nuevo se escribe antes de abrir
  la transacción y, si la transacción no se confirma (contraseña incorrecta, comercio ya
  registrado), el `finally` lo borra. El viejo se borra recién después del commit, y se
  espera: cuando llega la respuesta, la imagen vieja ya no se sirve. Si un archivo no se
  puede borrar, queda suelto en la carpeta, pero la respuesta no falla.
- **Eliminar una cuenta** (`DELETE /api/perfil` o `DELETE /api/admin/usuarios/:id`) también
  borra el logo y las fotos de sus productos, que el `CASCADE` no saca del disco.
- **El front achica la imagen antes de subirla:** lado mayor de 800 px, en WebP. Volver a
  codificarla borra además el EXIF, donde puede estar la ubicación GPS de la foto.
- Las imágenes viven en el disco de cada compu, igual que los datos de la base de cada uno:
  si importás la base de otro integrante, sus productos aparecen con el ícono del rubro. Si
  reimportás `aTuPuerta.sql`, los archivos de `uploads/` quedan sueltos y se pueden borrar.

Los casos de prueba de cada endpoint están en `postman/backend-imagenes.js`.

### Carrito — CU05, CU06 (rol `cliente`)

| Método | Ruta | Descripción |
|---|---|---|
| `POST` | `/api/carrito/agregar` | Suma un producto. Body: `{ id_producto, cantidad }`. Si ya estaba, se suma a lo que había |
| `GET` | `/api/carrito/listar` | El carrito agrupado por comercio, con `subtotal_comercio`, `total_general` y `direccion_entrega_default`. Cada comercio trae `abierto_ahora` y `estado_horario` |
| `PATCH` | `/api/carrito/:id_producto` | Cambia la cantidad de un producto que ya está en el carrito. Body: `{ cantidad }`, la nueva y mayor a 0 |
| `DELETE` | `/api/carrito/:id_producto` | Saca el producto del carrito |
| `POST` | `/api/carrito/envio` | Cuánto cuesta el envío de cada pedido del carrito, antes de confirmar. Body opcional: `{ direccion_entrega }` |
| `POST` | `/api/carrito/confirmar` | Crea un pedido por comercio, descuenta el stock y vacía el carrito. Body opcional: `{ direccion_entrega, metodo_pago, propina }`. `409` si algún comercio está cerrado ahora |

- **Un pedido por comercio.** Cada comercio prepara y despacha lo suyo, así que el carrito se
  parte al confirmar: la respuesta trae `pedidos`, uno por comercio, con su distancia y su
  tiempo estimado. Cada pedido nace en `pago_espera` y se paga por separado.
- **El envío lo paga el cliente** (29/11). `pedidos.costo_envio` es lo que cuesta el viaje del
  comercio a la dirección: `COMISION_BASE + COMISION_POR_KM × distancia_km`, redondeado al peso
  (con efectivo se cobra en mano y no hay cómo dar $0,40 de vuelto). Es lo que gana el
  repartidor (`comision`, que conserva los centavos), y `calcularCostoEnvio` vive aparte en
  `services/pedido.service.js` por si algún día dejan de coincidir. Hay **un envío por comercio**,
  porque cada pedido lo lleva un repartidor. Se guarda como una foto fija al confirmar, igual
  que la comisión.
- **`pedidos.total` sigue siendo solo los productos.** Lo usan las ventas del comercio y las
  estadísticas, y ni el envío ni la propina son plata del comercio. Lo que paga el cliente es
  `total + costo_envio + propina`, y las respuestas de pedidos lo traen ya sumado como
  `total_a_pagar`. La suma la hace la base, donde los `DECIMAL` suman exacto, y está en un solo
  lugar: `totalAPagarSql` (`services/pedido.service.js`), que usan las nueve consultas que
  devuelven ese número. Los pedidos de antes del 29/11 tienen `costo_envio = 0`, y los de antes
  de la propina, `propina = 0`.
- **`POST /carrito/envio` hace la misma cuenta que confirmar** (la fase 1,
  `calcularEnviosDelCarrito`): lo que se ve en el carrito y en el checkout es lo que se cobra.
  Responde `{ envios: [{ comercio_id, distancia_km, tiempo_estimado, costo_envio, origen_datos }],
  total_envio }`. Va aparte de `listar` porque el contador del header lo llama todo el tiempo y,
  con Mapbox real, cada vez serían llamadas de más. `404` sin carrito; `400` con el carrito
  vacío o una dirección inválida.
- **`metodo_pago` en confirmar** es cómo eligió pagar el cliente en el checkout: `mercadopago`
  (por defecto, como antes), `tarjeta_credito` o `efectivo`. Cualquier otro valor da `400` y no
  se crea nada. Vale para todos los pedidos de la confirmación. Cada pedido de la respuesta trae
  `metodo_pago`, `estado`, `total`, `costo_envio`, `propina` y `total_a_pagar`.
- **`propina` en confirmar** (29/11) es lo que el cliente le deja al repartidor: un **entero de
  pesos, de 0 a 10000** (`PROPINA_MAXIMA`) que se le suma a **cada pedido** de la compra, porque
  cada uno lo lleva un repartidor distinto. Sin decirla vale 0. El front ofrece "Sin propina",
  $300, $500 y $1.000, pero el backend acepta cualquier entero del rango. Cualquier otra cosa
  (`-1`, `1.5`, `"500"`, `null`, `true`, un arreglo o más de 10000) da `400` con "propina tiene que
  ser un número entero de pesos, entre 0 y 10000": se valida antes de la fase 1, sin gastar una
  llamada a Mapbox, y no crea nada (el carrito queda como estaba). Se guarda en `pedidos.propina`
  como una foto fija, igual que el envío. **Va entera al repartidor**: no es del comercio ni de la
  plataforma, y no forma parte de su `comision`.
- Para una base que ya tiene datos: `scripts/migraciones/20261129_propina.sql`, que agrega
  `pedidos.propina` (0 en los pedidos de antes). Sin ella, confirmar, pagar y todas las respuestas
  de pedidos dan `500`, porque sus consultas leen esa columna.
- **Un comercio cerrado no recibe pedidos** (29/11). Si algún comercio del carrito tiene horario
  cargado y está cerrado ahora, confirmar contesta `409` "<Nombre> está cerrado ahora (abre mañana a
  las 09:00). Podés dejar sus productos en el carrito y confirmar cuando abra, o sacarlos.", con
  `comercios_cerrados: [{ comercio_id, comercio_nombre, estado_horario }]` (con varios cerrados, el
  mensaje los nombra a todos). Se corta después de la fase 1 y antes de la transacción: no toca el
  stock ni crea nada. El carrito se puede armar igual, y cotizar el envío (`POST /carrito/envio`)
  tampoco se bloquea. Un comercio sin franjas nunca está cerrado, y un pedido que ya existe sigue su
  curso aunque el comercio cierre, también uno en `pago_espera`: se puede pagar. `listar` trae
  `abierto_ahora` y `estado_horario` en cada comercio, que son lo que usa el front. Ver
  [Horario de atención](#horario-de-atención--2911).
- **`direccion_entrega` en confirmar** es para una entrega suelta en otra dirección: se
  geocodifica pero no pisa la del perfil. Sin ella se usa la del perfil del cliente.
- **El stock se valida al agregar, al cambiar la cantidad y al confirmar**, siempre con el
  producto lockeado (`FOR UPDATE`). `listar` marca `disponible: false` lo que ya no se puede
  comprar (producto o comercio dado de baja, o stock que no alcanza): no suma al total, y
  confirmar con algo así contesta `409` con la lista en `datos.errores`.
- **`PATCH` es de la integración con el front.** Agregar suma, así que sin él bajar una
  cantidad obligaba a sacar el producto entero. Cantidad 0 no vale a propósito: sacar un
  producto es `DELETE`, siempre una acción explícita.

### Favoritos (rol `cliente`)

| Método | Ruta | Descripción |
|---|---|---|
| `GET` | `/api/favoritos` | Los comercios guardados, con la misma forma y los mismos filtros que `GET /api/comercios`: `categoria`, `buscar`, `orden`, `calificacion_min`, `pagina`, `limite` |
| `GET` | `/api/favoritos/ids` | Solo los ids de los comercios activos guardados: `{ ids }`. Sirve para pintar los corazones sin traer los comercios |
| `PUT` | `/api/favoritos/:comercioId` | Guarda un comercio. `201` si es nuevo y `200` si ya estaba |
| `DELETE` | `/api/favoritos/:comercioId` | Lo saca. `200` haya estado o no |

Cadena de middlewares: `verificarToken` → `verificarRol('cliente')` → `resolverCliente`. Sin token da
`401`, y con el token de un comercio o de un repartidor, `403`. El cliente sale siempre de
`req.clienteId`, nunca de la URL ni del body: nadie puede leer ni tocar los favoritos de otro.

- **La clave primaria es compuesta** (`cliente_id`, `comercio_id`). Guardar el mismo comercio dos
  veces no puede duplicar la fila, y por eso `PUT` es idempotente sin consultar antes: primero
  comprueba que el comercio exista y esté activo (si no, `404 "Comercio no encontrado"`, igual que
  `GET /api/comercios/:id`) y después hace un `INSERT IGNORE`. `affectedRows` dice si fue nuevo
  (`201`) o ya estaba (`200`).
- **`DELETE` también es idempotente.** A quien lo saca no le importa si ya no estaba: lo que
  importa es que después no está. Un id que no es un número da `400` en los dos.
- **Un comercio dado de baja sale de los favoritos sin que se borre la fila**, y vuelve a aparecer
  si lo reactivan: el listado y `ids` solo traen comercios con `activo = TRUE`. Las dos claves
  foráneas son `ON DELETE CASCADE`, así que si se elimina la cuenta del cliente o el comercio, los
  favoritos se van con ellos.
- **El listado sale de `services/catalogo.service.js`**, el mismo que arma `GET /api/comercios`: los
  dos aceptan los mismos filtros (`leerFiltrosCatalogo`) y la lista y su `COUNT(*)` comparten un
  solo `FROM … WHERE`, así que `paginacion.total` cuenta siempre lo mismo que la lista. Con los
  favoritos suma un `INNER JOIN favoritos` por `cliente_id`. Se ordenan y se filtran por calificación
  igual que el catálogo (ver [Catálogo](#catálogo--cu03-cu04-públicos)).
- **No hay límite de favoritos**, y el corazón es solo para clientes: sin sesión, o con otro rol, el
  front no lo muestra.
- Para una base que ya tiene datos: `scripts/migraciones/20261129_favoritos.sql`, que crea la tabla
  sin borrar nada.

Los casos de prueba de cada endpoint están en `postman/backend-favoritos.js`.

### Pagos — CU07 (rol `cliente`)

| Método | Ruta | Descripción |
|---|---|---|
| `POST` | `/api/pedidos/:id/pagar` | Registra el intento de pago y devuelve la URL de MercadoPago. Un pedido en efectivo no se paga online: `409` |
| `GET` | `/api/pedidos/:id/pago` | Estado del pago del pedido propio |
| `POST` | `/api/pagos/webhook` | Notificación de MercadoPago. **Público** |
| `GET` | `/api/pagos/retorno` | Vuelta del navegador después de pagar (`back_urls`). Con `FRONT_URL` redirige a `FRONT_URL/pedidos/:id?pago=<status>` |
| `POST` | `/api/pagos/simular` | Fuerza un resultado. Solo con `MP_MODO=mock`. Tampoco aplica a un pedido en efectivo: `409` |

Flujo con tarjeta o MercadoPago: `confirmarCarrito` deja el pedido en `pago_espera` → `POST /pedidos/:id/pagar`
crea la preferencia y la fila en `pagos` → el cliente paga en MercadoPago →
la notificación llega al webhook → el pedido avanza o se cancela.

**Tres medios de pago** (`pedidos.metodo_pago`, que el cliente elige en el checkout):

- **`mercadopago` y `tarjeta_credito`** se pagan online, con el flujo de arriba, y `pagos.metodo`
  guarda el que se eligió. La tarjeta usa la misma preferencia de Checkout Pro con
  `payment_methods.excluded_payment_types` (débito, prepaga, ticket, cajero y transferencia). Ojo,
  no es un "solo crédito" estricto: MercadoPago puede seguir ofreciendo el dinero en cuenta a quien
  tenga la sesión iniciada, y un "solo crédito" de verdad pediría Checkout API, o sea un formulario
  de tarjeta propio. **El número de la tarjeta nunca pasa por este backend**: lo carga el cliente en
  la página de MercadoPago. El envío y la propina viajan en la preferencia como ítems más
  ("Envío" y "Propina para el repartidor", una unidad cada uno), porque MercadoPago cobra la suma
  de los ítems; con 0 no se agregan (MercadoPago rechaza los ítems de precio 0). Si la propina no
  viajara, MercadoPago cobraría menos de lo que el webhook espera y el pago se rechazaría por monto
  inválido.
- **`efectivo`** no espera ningún pago online. Al confirmar el carrito, el pedido nace en
  `pago_espera` y en la misma transacción pasa a `por_aceptar` (en la auditoría queda
  `"pago_espera -> por_aceptar: se paga en efectivo al recibirlo"`), con una fila en `pagos`
  (`efectivo`, `pendiente`, monto = el total a pagar). El cliente y el comercio se enteran en ese
  momento, como cuando se aprueba un pago; los repartidores, recién cuando el comercio lo acepta y
  empieza a prepararlo (ver [Ciclo de vida del pedido](#ciclo-de-vida-del-pedido--semana-7)).
  - **Al entregar**, el código que el cliente le dicta al repartidor prueba que se encontraron: el
    pago pasa a `aprobado` con su `fecha_pago`, y la respuesta de `PATCH /pedido/entrega/:id` trae
    `cobrado_en_efectivo: true`.
  - **Si un administrador lo cancela antes de entregarse**, nadie cobró nada: el pago pasa a
    `fallido` ("no se cobró") y `reembolso_manual` es `false`, porque no hay devolución que hacer.
  - **No se paga ni se simula online** (`409`). Sin esa guarda, simular un pago aprobado "cobraba"
    el efectivo sin que el repartidor hubiera entregado nada.
  - **El cliente lo cancela durante los primeros minutos desde que le llegó al comercio**,
    mientras ninguna repartidora lo tome (ver [Ciclo de vida del pedido](#ciclo-de-vida-del-pedido--semana-7)):
    como con el administrador, no se cobró nada, el pago pasa a `fallido` y no hay devolución que
    hacer. Pasado ese plazo, o con una repartidora que ya lo tomó, la vía es un reclamo, igual que
    con un pedido pagado.
  - **Orden de locks**: quien toca el pago de un pedido que ya existe lo bloquea antes que al
    pedido (`bloquearPagoDelPedido`), después del repartidor. Lo hacen la entrega y la
    cancelación, tanto la del administrador como la del cliente.

- **El webhook es la fuente de verdad**, no la respuesta de `/pagar`: cuando se crea la
  preferencia el pago todavía no existe.
- **El webhook no pasa por `verificarToken`** porque MercadoPago no tiene nuestro JWT.
  Lo autentica la firma `x-signature` (HMAC-SHA256), validada con el
  `WebhookSignatureValidator` del SDK. Sin eso, cualquiera que supiera un `pedido_id`
  podría mandar una aprobación falsa.
- **Nunca se le cree al cuerpo de la notificación**: solo trae un id, y el estado y el
  monto reales se consultan contra la API. Si el monto no coincide con lo que había que pagar
  (`total + costo_envio + propina`, comparado al centavo), el pago queda `fallido` y el pedido no se libera.
- **Es idempotente**: MercadoPago reintenta las notificaciones, así que un pago que ya
  está en un estado terminal no vuelve a tocar nada. Sin esa guarda, un aviso repetido
  devolvería el stock dos veces.
- **Un pago rechazado cancela el pedido y devuelve el stock.** El stock se descuenta al
  confirmar el carrito (semana 5), no al pagar, así que si nadie lo devolviera quedaría
  reservado para siempre. Como contrapartida, no se puede reintentar sobre el mismo
  pedido: hay que rearmarlo, y `POST /api/pedidos/:id/repetir` lo hace de un solo paso.
- El cambio de estado del pedido vive en `services/pedido.service.js`, no suelto en el
  controlador, y pasa por la máquina de estados (ver
  [Ciclo de vida del pedido](#ciclo-de-vida-del-pedido--semana-7)). Cada cambio queda en
  `auditoria_pedidos` con la transición en `detalle`.
- **Un pago que llega para un pedido que ya no lo espera** (el cliente o un administrador
  lo cancelaron mientras el pago estaba en curso) se registra tal cual en `pagos` pero no
  mueve el pedido: un cancelado no vuelve atrás. Si se aprobó, queda con el motivo
  "requiere devolución manual" y les llega un aviso a los administradores. Sin esta
  guarda, el webhook contestaría `500` y MercadoPago lo reintentaría para siempre.
- Al cliente le llega una notificación con el resultado (`pago_aprobado` o
  `pago_rechazado`), y al comercio la de pedido nuevo ("aceptalo para empezar a prepararlo"). Los
  repartidores no: el pedido les llega cuando el comercio empieza a prepararlo.
- `pagos` tiene `UNIQUE KEY uq_pagos_pedido`: una sola fila por pedido, así que un
  reintento actualiza la que ya existe.

Los casos de prueba están en `postman/backend-pagos.js`.

### Repartidores — CU19, CU20 (rol `repartidor`)

| Método | Ruta | Descripción |
|---|---|---|
| `GET` | `/api/pedido/listar` | Pedidos disponibles: los que el comercio ya está preparando o ya dejó listos (`en_preparacion` o `preparado`) y sin repartidor, con su `estado`, `metodo_pago`, `propina` y `total_a_pagar`. Un pedido `por_aceptar` o `aceptado` todavía no aparece. Filtros: `pagina`, `limite` |
| `PATCH` | `/api/pedido/asignar/:idPedido` | Acepta el pedido: `repartidor_id`, `en_camino` y código de entrega |
| `PATCH` | `/api/pedido/entrega/:idPedido` | Confirma la entrega. Body: `{ codigoPedido }` y, opcional, `{ latitud, longitud }`. Trae `cobrado_en_efectivo` |
| `PATCH` | `/api/pedido/retiro/:idPedido` | "Ya retiré": el pedido salió del comercio. Body: `{ retirado: true }` (`false` lo deshace). Devuelve `retirado_en` |
| `GET` | `/api/repartidor/disponibilidad` | `{ disponible, pedido_en_curso }` |
| `PATCH` | `/api/repartidor/disponibilidad` | Entrar o salir de servicio. Body: `{ disponible }` |
| `GET` | `/api/repartidor/entregas` | `en_curso` (el pedido en camino con direcciones, cliente, ítems, comisión y `retirado_en`), el historial paginado y `resumen` (entregas, comisión ganada y `propinas` recibidas). Filtros: `estado`, `pagina`, `limite` |

Cadena de middlewares: `verificarToken` → `verificarRol('repartidor')` → `resolverRepartidor`
(busca el repartidor en la base y exige que el usuario siga activo).

Flujo: el pago aprobado (o confirmar en efectivo) deja el pedido en `por_aceptar` → el comercio
lo acepta (`aceptado`) y empieza a prepararlo (`en_preparacion`) → el repartidor disponible lo
ve en `/pedido/listar` y lo acepta, antes o después de que el comercio lo marque `preparado` → el
cliente recibe el código por notificación → el repartidor confirma la entrega con ese código y
vuelve a quedar disponible.

- **Efectivo.** El listado, el pedido que devuelve aceptar y `en_curso` de `/repartidor/entregas`
  traen `metodo_pago`, `costo_envio` y `total_a_pagar`: con `efectivo`, el repartidor ve cuánto
  tiene que cobrarle al cliente antes de tomar el pedido y mientras lo lleva. Al confirmar la
  entrega, ese cobro queda registrado (ver Pagos).
- **Propina** (29/11). Esas mismas tres respuestas y cada entrega del historial traen `propina`, así
  que el repartidor la ve **antes de tomar el pedido**. Va entera para él y no forma parte de su
  `comision`. En efectivo, `total_a_pagar` ya la incluye: es lo que tiene que cobrarle al cliente.
  El `resumen` de `/repartidor/entregas` suma `propinas`: lo que dejaron los pedidos **entregados**.
  La de un pedido que se canceló no cuenta, aunque lo haya tenido en camino.
- **Se puede tomar antes de que esté listo, pero no antes de que el comercio lo prepare.** El
  repartidor acepta pedidos en `en_preparacion` o en `preparado`; el listado le dice cuál es cuál,
  para que decida si le conviene ir ya o esperar. Un pedido `por_aceptar` o `aceptado` (el
  comercio todavía no empezó) no se ve, y tomarlo a mano da `409`. Hasta la semana 13 solo se
  aceptaba `en_preparacion`, y un pedido que el comercio marcaba listo ya no lo podía tomar nadie.
- **Doble asignación.** Aceptar es un único `UPDATE ... WHERE repartidor_id IS NULL AND
  estado IN ('en_preparacion', 'preparado')`: si dos repartidores aceptan a la vez, el
  segundo afecta 0 filas y recibe `409`. Vive en `services/pedido.service.js`.
- **`disponible` = puede tomar un pedido nuevo.** `FALSE` al aceptar, `TRUE` al entregar,
  y además a mano. Sin estar disponible no se ve el listado (`403`) ni se acepta (`409`),
  y con un pedido en camino no se puede volver a estar disponible (`409`).
- **Orden de locks.** Aceptar, entregar y el cambio manual de disponibilidad lockean
  primero la fila en `repartidores` (`bloquearRepartidor` en `services/repartidor.service.js`).
  Así el mismo repartidor no acepta dos pedidos a la vez, y el orden del proyecto queda
  `repartidores → pagos → pedidos → productos`.
- **Código de entrega** de 8 dígitos con `crypto.randomInt`. Le llega al cliente por
  notificación y nunca al repartidor en la respuesta. Al entregar se borra (`codigo = NULL`).
- **Transacción completa.** Asignar, cambiar la disponibilidad, auditar en
  `auditoria_pedidos` (con el `usuario_id` del repartidor) y notificar al cliente se
  confirman juntos o se revierten juntos.
- **`/repartidor/entregas` es de la integración con el front.** La disponibilidad devuelve
  solo el id del pedido en curso y las direcciones venían únicamente en la ruta, que da `409`
  mientras el repartidor no mandó su ubicación: al recargar la página no tenía cómo saber a
  dónde iba. No expone el teléfono ni el email del cliente.
- **El retiro en el comercio se guarda en el pedido** (`pedidos.retirado_en`, también de la
  integración con el front). El pedido pasa a `en_camino` al aceptarlo, antes de retirarlo,
  así que el estado solo no dice si el repartidor todavía tiene que pasar por la tienda.
  Antes ese dato vivía en el navegador del repartidor y viajaba como `?retirado=` en la
  ruta: el seguimiento del cliente no lo conocía y le dibujaba la ruta derecho a su casa
  mientras el repartidor iba a buscar el pedido. No es un estado nuevo: se puede deshacer
  (por si lo marcó sin querer), repetirlo conserva la primera hora y queda en
  `auditoria_pedidos` como "retirado del comercio".
- **Errores precisos en el camino de error.** Cuando el `UPDATE` condicional no afecta
  filas, se consulta el pedido para responder `404` (no existe), `403` (es de otro
  repartidor), `409` (estado que no corresponde) o `400` (código incorrecto). Para la
  entrega, la pertenencia se verifica antes que el código: a quien no tiene el pedido
  nunca se le confirma si un código es correcto.

### Geolocalización — CU21, CU22 (rol `repartidor`)

| Método | Ruta | Descripción |
|---|---|---|
| `POST` | `/api/repartidor/ubicacion` | Registra la posición actual. Body: `{ latitud, longitud }` |
| `GET` | `/api/pedido/ruta/:idPedido` | Ruta optimizada hacia el destino + ETA. Pasa por el comercio hasta que el repartidor marca el retiro (`PATCH /pedido/retiro`). Query opcional: `retirado=true\|false` pide una de las dos rutas a mano |

Misma cadena de middlewares que el resto de repartidores. `resolverRepartidor` deja además
`req.repartidorVehiculo`, que es lo que define el perfil de ruta con el que se le pide la
ruta a Mapbox.

Flujo: el repartidor manda su posición cada tanto → pide la ruta y obtiene el camino
`donde estoy → comercio → domicilio del cliente` con la distancia, la duración y el ETA →
al confirmar la entrega puede mandar la posición final, que cierra el rastro del pedido.

- **El proveedor es Mapbox**: `GET api.mapbox.com/directions/v5/mapbox/{perfil}/{coords}`
  para la ruta y la Geocoding API v6 para convertir direcciones en coordenadas. La semana 9
  se escribió contra Google Maps Platform y se migró a Mapbox porque Google no habilita
  ninguna de sus APIs hasta que el proyecto de Google Cloud tenga una cuenta de facturación
  con tarjeta de crédito real cargada, aunque después el consumo entre en el free tier y no
  cobre nada. Migrar costó reescribir dos funciones de `maps.service.js`: nada afuera del
  adaptador se enteró.
- **Mapbox pide las coordenadas como `{longitud},{latitud}`, al revés que Google.** La
  interfaz interna sigue hablando de `{ latitud, longitud }` y el orden se da vuelta en el
  borde del adaptador, en un solo lugar.
- **El comercio es una parada obligatoria.** Cuando el repartidor acepta, el pedido pasa a
  `en_camino` pero todavía no retiró la mercadería, así que la ruta por defecto pasa por
  el comercio. Con `?retirado=true` va derecho al cliente.
- **Las paradas no se reordenan a propósito.** Reordenarlas sería incorrecto: no se puede
  entregar antes de retirar. "Ruta optimizada" acá significa el mejor camino según el
  tráfico (perfil `driving-traffic`), no cambiar el orden.
- **El perfil de ruta sale de `repartidores.tipo_vehiculo`**: `bicicleta` → `cycling`, todo
  el resto → `driving-traffic`. Mapbox no tiene perfil de moto, así que las motos van por
  el mismo que los autos; a cambio desaparece la restricción de Google, que devolvía `400
  INVALID_ARGUMENT` si se le mandaba la preferencia de tráfico junto con `BICYCLE`.
- **El ETA va adentro de la respuesta de la ruta**, no en un endpoint aparte: sale de la
  misma llamada, así que separarlo significaría pagar dos veces la misma request.
- **La geocodificación es "temporary" mientras `MAPS_GEOCODING_PERMANENT` esté en `false`.**
  Los términos de Mapbox distinguen geocodificación temporary de permanent, y solo la
  segunda habilita a guardar las coordenadas en una base de datos. Como este proyecto las
  guarda, para un despliegue real hay que prender el flag y cargar una tarjeta en la
  cuenta. Para el trabajo de cátedra queda documentado y apagado.
- **La geocodificación solo busca dentro de la zona de reparto.** Con `country=ar` solo,
  "Av. Rivadavia 800, Santo Tomé" caía en el Santo Tomé de Corrientes, a 570 km: hay uno
  en cada provincia. Pedirle a Mapbox resultados cercanos (`proximity`) no lo arregló, y
  además mandó "Mitre 450, Santo Tomé" a Entre Ríos. Lo que sí funciona es el parámetro
  `bbox`: un recuadro de `MAPS_RADIO_ZONA_KM` alrededor de `MAPS_CENTRO_LAT/LNG` fuera del
  cual Mapbox no busca. La contra es que una dirección de otra ciudad termina en la
  coincidencia más parecida de adentro, razonable para un delivery que solo reparte acá.
- **Nada de esto puede tirar abajo un pedido.** Si Mapbox no contesta, expira el timeout o
  falta el access token, `maps.service.js` degrada a un cálculo local con Haversine y lo
  avisa con un `console.error`. El campo `origen_datos` de la respuesta dice de dónde salió
  cada número: `mapbox`, `mock` (modo de prueba) o `estimado` (degradó).
- **Ninguna llamada de red ocurre dentro de una transacción.** `confirmarCarrito` está
  partido en dos fases justamente por eso: la fase 1 calcula las rutas contra el pool y la
  fase 2 abre la transacción, lockea los productos y crea los pedidos.
- **Las coordenadas se completan solas.** `clientes`, `comercios` y `pedidos` tienen
  columnas de latitud/longitud nullables. Se llenan al registrarse o al crear el pedido, y
  las filas viejas se geocodifican la primera vez que hacen falta
  (`asegurarCoordenadas*` en `services/ubicacion.service.js`). No hay script de backfill.
- **Snapshot e histórico.** Cada posición se escribe en los dos lados:
  `ubicaciones_repartidor` guarda el recorrido completo del pedido y
  `repartidores.latitud_actual/longitud_actual` guarda dónde está ahora, que es lo que la
  ruta usa como origen sin tener que ordenar el histórico.

Los casos de prueba están en `postman/backend-geolocalizacion.js`.

### Notificaciones — CU27, semana 11 (cualquier usuario logueado)

| Método | Ruta | Descripción |
|---|---|---|
| `GET` | `/api/notificaciones` | Propias y generales del rol de la sesión, las más recientes primero. Filtros: `no_leidas=true`, `pagina`, `limite`. Devuelve siempre `no_leidas` |
| `PATCH` | `/api/notificaciones/:id/leida` | Marca una como leída. Idempotente; una ajena da `404` |
| `PATCH` | `/api/notificaciones/leidas` | Marca todas como leídas |
| `GET` | `/api/notificaciones/clave-publica` | Clave VAPID pública para suscribirse. **Pública** |
| `POST` | `/api/notificaciones/suscribir` | Guarda la `PushSubscription` del navegador |

Eventos que generan una notificación:

| Evento | A quién |
|---|---|
| Pedido creado (`confirmarCarrito`) | Cliente |
| Pago aprobado, o pedido confirmado en efectivo | Cliente y comercio ("aceptalo para empezar a prepararlo") |
| Pago rechazado o con monto inválido | Cliente |
| Pedido aceptado por el comercio (`pedido_aceptado`) | Cliente |
| Pedido en preparación (`pedido_en_preparacion`): el comercio empezó a prepararlo | Cliente y repartidores (general: "Nuevo pedido disponible") |
| Pedido preparado | Cliente y repartidores (general) |
| Repartidor asignado / en camino, con el código de entrega | Cliente |
| Pedido entregado | Cliente |
| Pedido cancelado por un administrador | Cliente, comercio y repartidor |
| Pedido cancelado por el cliente dentro de su plazo ("no lo prepares") | Comercio |
| Pedido cancelado por el cliente que ya estaba pagado online (`pago_a_devolver`) | Administradores (general) |
| Reclamo nuevo | Administradores (general) |
| Reclamo en revisión, resuelto o rechazado | Quien reclamó |
| Pago aprobado de un pedido ya cancelado | Administradores (general) |

- **Personales y generales.** Una personal tiene `usuario_id`. Una general va a todo un
  rol: una sola fila con `usuario_id` NULL y `destinatario_rol`. Se muestra según el rol de
  la sesión abierta: quien usa la app como cliente no ve los avisos para repartidores
  aunque también lo sea.
- **La lectura de una general va en su propia tabla** (`notificaciones_leidas`, una fila
  por usuario). La columna `leida` sirve para las personales, pero en una general el
  primero que la leyera la marcaría para todos.
- **La fila es la verdad; el push es best-effort.** La fila se guarda aunque el usuario no
  tenga suscripción, el push esté apagado por falta de claves VAPID o el servicio de push
  falle. El push sale después del commit y sin `await`, con la misma regla que las
  emisiones del socket.
- Las notificaciones de asignar y entregar se guardan **dentro** de la transacción que las
  origina (`registrarNotificacion`): si no se puede avisar el código de entrega, el pedido
  no queda asignado con un código que nadie conoce.

### Seguimiento en tiempo real — CU08, CU26

| Método | Ruta | Descripción |
|---|---|---|
| `GET` | `/api/pedidos/:id/seguimiento` | Estado del pedido, posición del repartidor, ETA y ruta. Rol `cliente` |

Y un canal de Socket.IO sobre **el mismo puerto que la API**:

| Dirección | Evento | Payload |
|---|---|---|
| cliente → servidor | `seguir_pedido` | `{ pedidoId }`, con ack `{ codigo, estado, datos }` |
| cliente → servidor | `dejar_pedido` | `{ pedidoId }`, con ack |
| servidor → sala | `ubicacion_actualizada` | `{ pedido_id, ubicacion, eta, ruta, retirado, emitido_en }` |
| servidor → sala | `estado_actualizado` | `{ pedido_id, estado, seguimiento_activo, mensaje, ocurrido_en }` |

Flujo: el cliente abre la pantalla y pide `GET /pedidos/:id/seguimiento` para dibujar el
estado inicial → se conecta al socket y emite `seguir_pedido` → mientras el pedido está
`en_camino`, cada `POST /repartidor/ubicacion` le llega como un evento con la posición
nueva y el ETA recalculado → los cambios de estado (pago aprobado, repartidor asignado,
entregado, cancelado) llegan por el mismo canal.

- **El socket va sobre el mismo servidor HTTP que Express.** `index.js` arma el servidor
  con `http.createServer(app)` en vez de `app.listen()`, que crea uno propio al que
  Socket.IO no se puede enganchar. En puertos separados el front tendría dos orígenes que
  configurar y dos cosas que romper.
- **El token viaja crudo en `auth.token` del handshake**, sin prefijo `Bearer`, igual que
  lo lee `verificarToken`. Por `auth` y no por query string para que no quede en los logs
  del servidor ni en el historial del navegador.
- **Una sala por pedido (`pedido:<id>`).** Entrar se autoriza contra la base: hay que ser
  el cliente del pedido o el repartidor asignado. Ahí la autorización es por pertenencia y
  no por rol, así que el repartidor entra al socket aunque el endpoint REST le dé `403`.
- **No se exige `en_camino` para entrar a la sala.** Si se exigiera, el cliente que abre la
  pantalla mientras el comercio prepara el pedido nunca recibiría el evento que lo lleva a
  `en_camino`, que es justamente el que está esperando.
- **Las emisiones van después del `commit` y sin `await`.** Lo que se anuncia ya tiene que
  estar en la base, y esperar la emisión sería tener una de las 10 conexiones del pool
  tomada durante una llamada a Mapbox de hasta 5 segundos, con un repartidor que pingea
  cada pocos segundos. El canal es best-effort: la fila y la respuesta HTTP son la verdad.
- **El ETA se reescala entre refrescos.** Pedirle la ruta a Mapbox en cada ping sería una
  request de red por ping por repartidor; calcularlo con Haversine crudo ignoraría que la
  calle da vueltas. Se pide la ruta real cada `SEGUIMIENTO_PINGS_REFRESCO` pings y entre
  medio se reescala esa ruta por la fracción de distancia que falta. `ruta` viaja solo en
  el evento donde hubo refresco; en los demás va `null` y el front conserva la anterior.
- **Si nadie mira, no se calcula nada.** `haySeguidores()` corta antes de consultar el
  pedido, calcular el ETA o hablarle a Mapbox. La caché de ETA vive en memoria y es solo
  costo, nunca corrección: si se vacía, el próximo ping paga un refresco.
- **El REST y el socket dan el mismo ETA** porque los dos llaman a la misma función de
  `seguimiento.service.js` y comparten la misma caché. Por eso el negocio está separado
  del transporte: si viviera en el módulo del socket, el controlador REST tendría que
  importar Socket.IO nada más que para sacar un número.
- **El endpoint REST nunca devuelve `409`.** A diferencia de `GET /pedido/ruta/:idPedido`,
  que sí le contesta `409` al repartidor sin ubicación registrada —él puede arreglarlo
  mandando un ping—, el cliente no puede arreglar nada: siempre `200`, con los campos en
  `null` y un `mensaje` que explica qué está pasando.
- **La ruta del cliente pasa por el comercio hasta que el repartidor lo retira**
  (`PATCH /pedido/retiro`), igual que la de CU21, y después va derecho a la puerta. Hasta
  la integración con el front iba siempre derecho, con la idea de que el cliente pregunta
  cuándo le llega y no qué vuelta da el repartidor. Pero mientras el repartidor va a
  buscar el pedido, "cuándo me llega" incluye esa vuelta: el ETA salía corto y el mapa
  dibujaba una línea por la que el repartidor no iba. Marcar o deshacer el retiro fuerza un
  refresco de la ruta en el próximo ping, y `retirado` viaja en la respuesta y en
  `ubicacion_actualizada` para que el mapa deje de mostrar el comercio.
- **El evento de `en_camino` no lleva el código de entrega**, aunque la asignación lo
  genere: en la sala están el cliente y el repartidor.
- **Socket.IO reconecta solo, pero no vuelve a entrar a las salas.** La sala es estado del
  servidor. El cliente tiene que re-emitir `seguir_pedido` en **cada** `connect`, no solo
  en el primero; `scripts/cliente-seguimiento.js` lo hace así.
- **Una sola instancia.** Con dos procesos de Node cada uno tendría sus propias salas y un
  evento emitido en uno no llegaría a los clientes del otro. La solución es
  `@socket.io/redis-adapter`, y queda anotada sin construir.
- **Esta semana no cambia el esquema.** Es la primera. El seguimiento lee
  `ubicaciones_repartidor` con el índice que ya creó la semana 9, y el ETA no se persiste:
  `pedidos.tiempo_estimado` es la foto del checkout, el ETA en vivo caduca con el próximo
  ping.

Para probarlo sin frontend:

```bash
node scripts/cliente-seguimiento.js <token> <pedidoId>
```

Se deja corriendo en una terminal aparte mientras se mandan las requests desde Postman.
**Postman no sirve para el canal**: tiene WebSocket crudo, y Socket.IO es un protocolo
propio por encima.

Los casos de prueba están en `postman/backend-seguimiento.js`.

### Ciclo de vida del pedido — semana 7

```
pago_espera -> por_aceptar -> aceptado -> en_preparacion -> preparado -> en_camino -> entregado
                                                |                            ^
                                                +----------------------------+

y desde cualquier estado no terminal -> cancelado
```

El comercio atiende cada pedido en **tres pasos** (30/11): lo acepta, empieza a prepararlo y lo marca
listo. Antes el pedido entraba solo a `en_preparacion` apenas se pagaba. Recién al empezar a
prepararlo lo ve una repartidora: `por_aceptar` y `aceptado` no están en el listado de
`/pedido/listar`, y tomarlos a mano da `409`.

| Transición | Quién la dispara | Dónde |
|---|---|---|
| `pago_espera` → `por_aceptar` | Pago aprobado, o confirmar el carrito con efectivo (en la misma transacción). El pedido le llega al comercio | `aplicarResultadoPago`, `confirmarCarrito` |
| `por_aceptar` → `aceptado` | El comercio (`PATCH /api/comercios/pedidos/:id/aceptar`) | `aceptarPedido` |
| `aceptado` → `en_preparacion` | El comercio (`PATCH /api/comercios/pedidos/:id/preparar`). Avisa a los repartidores | `prepararPedido` |
| `en_preparacion` → `preparado` | El comercio (`PATCH /api/comercios/pedidos/:id/subir`) | `subirPedido` |
| `en_preparacion` / `preparado` → `en_camino` | Un repartidor lo toma | `asignarPedidoARepartidor` |
| `en_camino` → `entregado` | El repartidor, con el código del cliente | `confirmarEntregaPedido` |
| `pago_espera` → `cancelado` | Pago rechazado, o el cliente antes de pagar | `aplicarResultadoPago`, `cancelarMiPedido` |
| `por_aceptar` / `aceptado` / `en_preparacion` → `cancelado` | El cliente, en los primeros minutos y si ninguna repartidora lo tomó | `cancelarMiPedido` |
| cualquiera no terminal → `cancelado` | Un administrador (CU24) | `cancelarPedidoAdmin` |

- **Los tres pasos del comercio** (`controllers/comercio.controller.js`) comparten un solo ayudante,
  `atenderPedido`: abre una transacción, bloquea el pedido con `FOR UPDATE`, comprueba que sea de
  este comercio (`403`, el comercio sale siempre de `req.comercioId`) y que esté justo en el estado
  de donde sale el paso (`409` si no: preparar sin haber aceptado, aceptar dos veces, marcarlo listo
  sin haber empezado), lo mueve con `cambiarEstadoPedido` (que lo audita) y, después del commit,
  emite por el socket y avisa. Contestan `{ mensaje, pedidoId, estado }` con el estado al que
  llegaron. Solo bloquean el pedido, así que no se cruzan con cancelar (que bloquea pago → pedido) ni
  con asignar. **No hay rechazar**: el comercio solo acepta; si no quiere atender un pedido, el
  cliente lo cancela dentro de su plazo o lo cancela un administrador.
- **Las reglas viven en un solo lugar:** `TRANSICIONES_PEDIDO` en
  `services/pedido.service.js`. `cambiarEstadoPedido` lee el estado con `FOR UPDATE`, valida
  la transición y contesta `409` si no es legal. Asignar y entregar no pasan por ahí
  porque son `UPDATE` condicionales atómicos (la defensa contra la doble asignación), pero
  sus `WHERE` respetan el mismo mapa.
- **Toda transición queda en `auditoria_pedidos`**, con quién la hizo (`usuario_id` y, si fue
  un administrador, `administrador_id`) y qué pasó en `detalle`: `"en_preparacion ->
  preparado"`, o el motivo de una cancelación. El alta del pedido también se audita.
- **Cancelar siempre devuelve el stock** (se descuenta al confirmar el carrito, no al pagar)
  y, si el pedido iba en camino, deja al repartidor disponible otra vez. No toca `pagos`: si
  ya estaba pagado, la devolución del dinero es manual.
- **El cliente cancela su pedido** (`PATCH /api/pedidos/:id/cancelar`, con un `motivo` opcional)
  en dos casos:
  - **Esperando el pago** (`pago_espera`), sin límite de tiempo. Sin esto, un pedido que nunca se
    paga dejaba su stock reservado para siempre.
  - **Ya en manos del comercio (`por_aceptar`, `aceptado` o `en_preparacion`), durante los
    primeros minutos** (29/11), si ninguna repartidora lo tomó y el comercio no lo marcó listo. La
    ventana es `pedidos.cancelable_hasta`, una foto fija que pone `cambiarEstadoPedido` cuando el
    pedido le llega al comercio (`por_aceptar`): por ahí pasan el pago aprobado y la confirmación en
    efectivo, así que ese único lugar cubre los dos caminos. Aceptarlo o empezar a prepararlo **no
    la renueva**: el plazo corre desde que el pedido llega, haga lo que haga el comercio. Dura
    `CANCELACION_MINUTOS` minutos (5 por defecto; un entero mayor que 0, si no vale 5). Es un
    `DATETIME` y se compara siempre con `NOW()` dentro del SQL, así que no depende del reloj ni de
    la zona horaria del backend. Los pedidos de antes de la migración quedan en `NULL`: no tienen
    ventana, y cambiar la variable no toca los que ya tienen la suya.

  Después de eso, o con una repartidora que ya lo tomó, la vía es un reclamo y lo cancela un
  administrador (CU24).
- **Qué se devuelve al cancelar el cliente.** El stock siempre vuelve. Si el pedido ya estaba
  pagado online, el pago sigue `aprobado` y la devolución es manual, igual que cuando cancela un
  administrador: la respuesta trae `reembolso_manual: true` ("Te vamos a devolver $X: lo gestiona
  el equipo de ATuPuerta") y los administradores reciben un aviso `pago_a_devolver` con el monto
  (productos, envío y propina). En efectivo no se cobró nada: el pago pasa a `fallido` y
  `reembolso_manual` es `false`. Al comercio le llega "no lo prepares" si ya lo había recibido, o
  sea desde que se pagó o se confirmó en efectivo: uno cancelado mientras esperaba el pago, para él
  nunca existió.
- **Cuándo da `409`**, siempre con la salida del reclamo: "Un repartidor ya tomó tu pedido" (está en
  camino), "El comercio ya terminó de prepararlo" (preparado), "Pasaron los N minutos que tenías
  para cancelarlo" (venció la ventana, o el pedido no tiene) y un pedido ya entregado o cancelado.
  Otro cliente recibe `403`, como siempre.
- **Orden de locks y carreras.** Primero el pago (`bloquearPagoDelPedido`) y después el pedido con
  `FOR UPDATE`, que ahora se lee con `repartidor_id` y `cancelable_hasta >= NOW()`: el orden del
  proyecto (repartidores → pagos → pedidos → productos), sin repartidora que bloquear porque, si la
  hubiera, el pedido ya no se cancela. Cancelar y que una repartidora lo tome a la vez son dos
  transacciones sobre la misma fila de `pedidos`: la segunda espera, lee el pedido ya cambiado y
  pierde con un `409`. Gana una sola, sin `500` ni deadlocks, y el doble clic sobre "Cancelar" tampoco
  devuelve el stock dos veces. Antes de tomar los locks hay una lectura sin ellos, solo para el
  `404` y el `403`: no hay por qué bloquear el pago de un pedido ajeno.
- Para una base que ya tiene datos: `scripts/migraciones/20261129_cancelacion.sql`, que agrega
  `pedidos.cancelable_hasta`. Sin ella dan `500` confirmar con efectivo, aprobar un pago (los dos
  abren la ventana), el detalle de un pedido y repetirlo o cancelarlo.
- **Los estados `por_aceptar` y `aceptado`** (30/11) los agrega `scripts/migraciones/20261130_aceptar_pedido.sql`,
  un `MODIFY COLUMN` del ENUM de `pedidos.estado` que solo agrega valores: no mueve datos, los pedidos que
  ya estaban en `en_preparacion` siguen su curso como antes, y se puede correr más de una vez. **Correrla
  antes de reiniciar el backend**: XAMPP no usa el modo estricto, así que sin ella MariaDB no da error al
  guardar un estado que el ENUM no conoce, guarda el estado vacío y el pedido queda trabado. Por eso el
  backend **no arranca** si le falta (`estadosQueFaltanEnLaBase` en `services/esquema.service.js`, que
  `src/index.js` llama antes de escuchar) y el mensaje dice qué archivo correr. Si no puede preguntarle a
  la base (está apagada), arranca igual y avisa.

### Perfiles — semana 3 (CU11, CU12, CU18)

| Método | Ruta | Quién | Descripción |
|---|---|---|---|
| `GET` | `/api/perfil` | Cualquier sesión | Cuenta y perfiles que tiene: cliente, comercio, repartidor, administrador |
| `PATCH` | `/api/perfil` | Cualquier sesión | `nombre`, `telefono` y, si es cliente, `direccion_entrega` |
| `PATCH` | `/api/perfil/contrasena` | Cualquier sesión | `{ contrasena_actual, contrasena_nueva }` |
| `DELETE` | `/api/perfil` | Cualquier sesión | Eliminación definitiva de la cuenta, perfiles y pedidos propios. Body: `{ contrasena }` |
| `GET` / `PATCH` | `/api/comercio/perfil` | Comercio | `nombre`, `categoria`, `direccion`, `horario_atencion`. El `GET` trae también `logo` y `calificacion: { promedio, cantidad }` |
| `PUT` | `/api/comercio/logo` | Comercio | Cambia el logo. `multipart/form-data`, campo `imagen` |
| `DELETE` | `/api/comercio/logo` | Comercio | Quita el logo |
| `GET` | `/api/comercio/horarios` | Comercio | Sus franjas y cómo está ahora: `{ franjas: [{ dia, abre, cierra }], estado: { abierto, texto } }` |
| `PUT` | `/api/comercio/horarios` | Comercio | Reemplaza el horario entero. Body: `{ franjas }`. Contesta `{ mensaje: "Guardaste el horario", franjas, estado }`, o `400` con el motivo |
| `GET` / `PATCH` | `/api/repartidor/perfil` | Repartidor | `tipo_vehiculo`, `patente`, `numero_licencia`. El `GET` trae también `calificacion: { promedio, cantidad }`, sobre lo que los clientes le pusieron a él |

- El usuario sale siempre del token: no hay forma de pedir ni de tocar el perfil de otro.
- **El email no se cambia desde el perfil**: es con lo que se inicia sesión, y cambiarlo sin
  verificar la casilla nueva es una forma fácil de quedarse afuera. Lo corrige un
  administrador. Tampoco se editan el CUIT del comercio ni el DNI del repartidor.
- **Cambiar la dirección la vuelve a geocodificar**, fuera de la transacción. Si no se
  puede ubicar, las coordenadas quedan en NULL y se completan solas cuando hagan falta: lo
  que no puede pasar es que queden las de la dirección vieja.
- El repartidor no puede cambiar el vehículo con un pedido en camino: el perfil de ruta de
  Mapbox y el ETA del seguimiento salen de `tipo_vehiculo`.
- **Salvo con bicicleta, la licencia tiene que ser el DNI**, también al editarla o al
  cambiar de vehículo: ver
  [Validación del CUIT, el DNI y la licencia](#validación-del-cuit-el-dni-y-la-licencia).
- **La eliminación pide la contraseña** y no se permite con pedidos pagados en curso, ni si
  es el último administrador activo. Cancela los pedidos que el cliente nunca pagó y devuelve
  su stock; luego elimina sus pedidos e historial, perfiles y cuenta para liberar el email
  y otros identificadores únicos. Los pedidos donde solo participó como repartidor se
  conservan sin la referencia al repartidor. La operación es irreversible
  (ver `eliminarCuentaDefinitivamente` en `services/usuario.service.js`).

### Horario de atención — 29/11

Las franjas son lo que decide si un comercio puede recibir pedidos. El texto libre `horario_atencion`
("Lun a Vie 09:00-19:00") no cambia: es lo que lee el cliente, y el registro lo sigue pidiendo.

- **Una franja es `{ dia, abre, cierra }`**: `dia` va de 1 (lunes) a 7 (domingo) y las horas son
  `HH:MM`. `abre` va de 00:00 a 23:59 y `cierra`, de 00:01 a 24:00, y tiene que cerrar después de abrir.
  La apertura entra y el cierre no: de 09:00 a 13:00 está abierto a las 09:00:00 y cerrado a las 13:00:00.
- **Hasta dos franjas por día** (el horario cortado de la siesta), que pueden tocarse pero no
  superponerse. Cada error de `validarFranjas` trae su propio mensaje en castellano, por ejemplo "El
  martes tiene dos franjas que se superponen", y un `400` no cambia nada.
- **No cruzan la medianoche.** De 20 a 2 se carga como 20:00–24:00 y 00:00–02:00 del día siguiente.
  Es un límite a propósito: así un día es siempre un tramo del mismo día, y no hay que mirar el
  anterior para saber si está abierto. Los feriados y los cierres por vacaciones quedan afuera.
- **Guardar reemplaza.** `PUT` borra las franjas que había y vuelve a insertar, en una transacción que
  primero bloquea la fila del comercio: dos guardados a la vez (el doble clic) se turnan en vez de
  pelearse por los bloqueos del `DELETE` y del `INSERT`. Un arreglo vacío deja al comercio sin horario.
- **Sin franjas, todo queda como siempre**: ni cartel de abierto o cerrado, y se le puede pedir en
  cualquier momento. La semilla no trae franjas a propósito: si las trajera, `prueba-flujos.js`
  fallaría de noche o un domingo, justo cuando la librería estaría cerrada.
- **La hora es la de Argentina**, no la del servidor ni la de la base. `momentoLocal`
  (`services/horario.service.js`) calcula el día y la hora con `Intl.DateTimeFormat` en `ZONA_HORARIA`
  (por defecto `America/Argentina/Buenos_Aires`) y se los pasa a las consultas como parámetros: no usa
  `NOW()`, que es la zona de MySQL (en XAMPP, la de la máquina). Un pedido a las 23:59 y un backend
  corriendo con otro huso siguen usando el día y la hora de Argentina. Una zona que no existe en el
  `.env` avisa por consola y usa la de Argentina.
- **El SQL y el texto deciden lo mismo.** `abierto_ahora` (el catálogo filtra y ordena con él) sale de
  `abiertoAhoraSql` y el texto, de `estadoHorario`; usan el mismo momento y el mismo criterio de bordes.
- **Un comercio cerrado no recibe pedidos**: se puede mirar y armar el carrito, pero confirmar da
  `409` (ver [Carrito](#carrito--cu05-cu06-rol-cliente)). Un pedido que ya existe sigue su curso aunque el comercio
  cierre.
- Para una base que ya tiene datos: `scripts/migraciones/20261129_horarios.sql`, que crea la tabla
  (`CREATE TABLE IF NOT EXISTS`: se puede repetir). Sin ella dan `500` el catálogo, el detalle del
  comercio, el carrito y confirmar.

Las funciones puras se prueban solas en `scripts/prueba-horarios.js` (no necesita servidor), y el resto
en la sección "Horarios" de `prueba-flujos.js`. Los casos a mano están en `postman/backend-horarios.js`.

### Historial y repetición — semana 12 (CU09, CU10, CU17)

| Método | Ruta | Quién | Descripción |
|---|---|---|---|
| `GET` | `/api/pedidos` | Cliente | Historial propio. Filtros: `estado`, `desde`, `hasta` (AAAA-MM-DD), `pagina`, `limite`. Cada pedido trae `calificado` |
| `GET` | `/api/pedidos/:id` | Cliente | Detalle: ítems, comercio, pago, repartidor y, si va en camino, el código de entrega. Trae `calificacion` (`null` si no lo calificó), `se_puede_calificar`, `se_puede_cancelar` y `segundos_para_cancelar` |
| `POST` | `/api/pedidos/:id/repetir` | Cliente | Vuelve a cargar en el carrito los productos de un pedido anterior |
| `PATCH` | `/api/pedidos/:id/cancelar` | Cliente | Cancela su pedido: esperando el pago, o ya en manos del comercio (por aceptar, aceptado o en preparación) durante los primeros minutos si ninguna repartidora lo tomó. Body opcional: `{ motivo }`. Trae `reembolso_manual` |
| `GET` | `/api/comercio/ventas` | Comercio | Pedidos pagados del comercio + `resumen` (cantidad, entregados, cancelados, en curso, total vendido, ticket promedio). Mismos filtros |
| `GET` | `/api/comercio/ventas/:id` | Comercio | Detalle de una venta propia |

- **El detalle dice si se puede cancelar.** `se_puede_cancelar` es verdadero esperando el pago, o ya
  en manos del comercio (`por_aceptar`, `aceptado` o `en_preparacion`) sin repartidora y con tiempo
  todavía. `segundos_para_cancelar` son los que quedan, calculados con el `NOW()` de la base: el front
  cuenta hacia atrás desde ese número y no con el reloj del navegador, que puede estar corrido. Vale
  `null` si el pedido no está en manos del comercio o no tiene ventana (los de antes de la cancelación). Las reglas completas están en
  [Ciclo de vida del pedido](#ciclo-de-vida-del-pedido--semana-7).
- **Repetir suma, no reemplaza**: lo que el cliente ya tenía en el carrito se queda. Usa los
  precios de hoy (el carrito no guarda precio) e informa el anterior y el actual. Un
  producto o comercio dado de baja va a `omitidos`; si el stock no alcanza, se agrega lo
  que hay (descontando lo que ya está en el carrito) y se marca como `parcial`. Si no se
  puede agregar nada, `409` y el carrito queda como estaba. No crea el pedido: el cliente
  revisa el carrito y confirma como siempre.
- **Un pedido sin pagar no es una venta**: `/comercio/ventas` excluye `pago_espera`, que es
  además el momento en que el comercio todavía no se enteró de que el pedido existe. Es también su
  bandeja de trabajo: `?estado=por_aceptar` son los pedidos nuevos, que tiene que aceptar, y
  `?estado=aceptado` o `?estado=en_preparacion` los que tiene que preparar (`PATCH
  /api/comercios/pedidos/:id/aceptar`, `/preparar` y `/subir`: ver
  [Ciclo de vida del pedido](#ciclo-de-vida-del-pedido--semana-7)). `resumen.en_curso` cuenta los
  que el comercio tiene entre manos (`por_aceptar`, `aceptado`, `en_preparacion` y `preparado`) más los
  que van en camino.
- El `resumen` se calcula sobre el filtro completo, no sobre la página.
- `hasta` es inclusivo: "hasta el 31" incluye todo el día 31. Una fecha que no existe
  (`2026-02-31`) da `400`, no un resultado corrido a marzo.
- Van en singular (`/comercio/...`), igual que `/repartidor/...`: en plural chocarían con
  `/comercios/:id`, que es público y se tragaría `/comercios/ventas` con "ventas" como id.

### Calificaciones (rol `cliente`)

| Método | Ruta | Quién | Descripción |
|---|---|---|---|
| `POST` | `/api/pedidos/:id/calificacion` | Cliente | Califica un pedido **entregado**. Body: `{ puntaje_comercio, puntaje_repartidor?, comentario? }` |
| `GET` | `/api/comercios/:id/calificaciones` | Público | Las opiniones de un comercio: `{ resumen, calificaciones, paginacion }`. Filtros: `pagina`, `limite` |

- **Las reglas.** Una calificación por pedido entregado, y no se edita ni se borra. Se puede dejar
  en cualquier momento después de la entrega, y el aviso de "pedido entregado" invita a hacerlo.
  - `puntaje_comercio` es obligatorio: un número entero de 1 a 5. `puntaje_repartidor` es opcional
    (puede faltar o venir en `null`) con la misma regla. Es `typeof number`, igual que las
    coordenadas: el texto `"5"` da `400` en vez de convertirse en silencio.
  - `comentario` es opcional, de hasta 300 caracteres. Se recorta, y uno en blanco se guarda como
    `NULL` (no como `""`: la lista de opiniones trae solo las que tienen comentario).
- **Responde** `201` con `{ mensaje: "¡Gracias por calificar!", calificacion }`. Si ya estaba
  calificado, `409` "Ya calificaste este pedido". Si no se pudo guardar, la causa sale de una
  lectura: `404` "Pedido no encontrado", `403` "Ese pedido no es tuyo" o `409` "Solo se puede calificar
  un pedido entregado". Sin token, `401`, y con el token de un comercio o de un repartidor, `403`.
- **Se guarda con una sola sentencia, `INSERT … SELECT`**: la fila nace de leer el pedido, y su
  `WHERE` exige a la vez que sea de este cliente y que esté `entregado`. No hay un "consultar y
  después escribir" en el que algo se pueda colar entre las dos cosas, y el comercio y el repartidor
  salen del pedido, no del body.
- **`UNIQUE (pedido_id)` frena el doble clic.** De dos envíos a la vez, uno inserta y el otro recibe
  `ER_DUP_ENTRY`, que se contesta `409`: nunca dos filas ni un `500`. Se probó con 24 vueltas de
  cuatro envíos simultáneos (siempre un `201` y tres `409`, sin deadlocks).
- **`comercio_id` y `repartidor_id` se copian del pedido** al calificar, como una foto fija. Así el
  promedio de un comercio o de un repartidor es un `GROUP BY` sobre una sola tabla, sin pasar por
  `pedidos`, y no cambia aunque el pedido se toque después. Si se elimina al repartidor,
  `repartidor_id` queda en `NULL` y la calificación del comercio se conserva.
- **El autor nunca muestra el correo.** `GET /api/comercios/:id/calificaciones` trae, de cada
  calificación con comentario, `{ puntaje, comentario, autor, created_at }`, de las más nuevas a las más
  viejas. El `autor` es el nombre y la inicial del apellido ("María Gómez" → "María G.", y un nombre de
  una sola palabra queda igual). Como `usuarios.nombre` es texto libre, uno que contenga una `@` no se
  publica: sale "Cliente". `resumen` cuenta **todas** las calificaciones del comercio, tengan o no
  comentario, y `paginacion.total` cuenta las que tienen. Un comercio que no existe o está dado de
  baja da `404`.
- **Lo que suman las respuestas que ya existían:**
  - `GET /api/comercios/:id` y `GET /api/comercio/perfil`: `calificacion: { promedio, cantidad }`.
  - `GET /api/comercios` y `GET /api/favoritos`: `calificacion_promedio` y `calificacion_cantidad`
    en cada comercio. Los arma `consultarComercios` con un `LEFT JOIN` a las calificaciones sumadas
    por comercio, así que un comercio sin ninguna sigue en el catálogo.
  - `GET /api/pedidos/:id`: `calificacion` (`null` o lo que se mandó) y `se_puede_calificar`
    (entregado y sin calificación). `GET /api/pedidos`: `calificado` en cada pedido.
  - `GET /api/repartidor/perfil`: `calificacion: { promedio, cantidad }`, calculado sobre
    `puntaje_repartidor`: calificar solo al comercio no le suma ni le resta nada al repartidor.
- **El promedio va con un decimal, o en `null` si todavía no hay calificaciones**: "todavía no tiene"
  no es "tiene cero estrellas". Se redondea en SQL (`ROUND(AVG(...), 1)`), en los dos lugares, para que
  el del detalle y el del catálogo coincidan al decimal. `mysql2` devuelve `AVG` y `SUM` como texto:
  se pasan por `Number()` antes de responder.
- **Queda afuera:** editarlas o borrarlas, que el comercio responda, moderar los comentarios (por ahora
  solo se borran desde phpMyAdmin) y calificar productos.
- Para una base que ya tiene datos: `scripts/migraciones/20261129_calificaciones.sql`, que crea la
  tabla sin borrar nada. La semilla no trae calificaciones.

Los casos de prueba de cada endpoint están en `postman/backend-calificaciones.js`.

### Administración — semana 13 (CU23, CU24)

Todas las rutas `/api/admin/*` pasan por `verificarToken` → `verificarRol('administrador')`
→ `resolverAdministrador`, que resuelve contra la base el id de `administradores` (es lo
que guardan las auditorías y los reclamos).

| Método | Ruta | Descripción |
|---|---|---|
| `GET` | `/api/admin/usuarios` | Filtros: `rol` (según los perfiles que tiene), `activo`, `buscar` (nombre o email) |
| `GET` | `/api/admin/usuarios/:id` | Cuenta, perfiles, conteo de pedidos por rol, pedidos en curso y reclamos |
| `POST` | `/api/admin/usuarios` | Alta de un cliente o de un **administrador** (`rol: 'cliente' \| 'administrador'`) |
| `PATCH` | `/api/admin/usuarios/:id` | `nombre`, `telefono`, `email` |
| `PATCH` | `/api/admin/usuarios/:id/estado` | `{ activo: false }` suspende, `{ activo: true }` reactiva |
| `DELETE` | `/api/admin/usuarios/:id` | Eliminación definitiva de la cuenta y datos propios |
| `PATCH` | `/api/admin/comercios/:id/estado` | Suspende o reactiva solo el comercio |
| `GET` | `/api/admin/estadisticas` | Pedidos del mes y promedio diario, porcentajes de entregados/cancelados y top 5 de comercios, clientes y repartidores |
| `GET` | `/api/admin/pedidos` | Vista global. Filtros: `estado`, `activos`, `comercioId`, `clienteId`, `repartidorId`, `desde`, `hasta`. Incluye `resumen_por_estado` |
| `GET` | `/api/admin/pedidos/:id` | Ítems, pago, los tres actores, última ubicación, auditoría y reclamos |
| `PATCH` | `/api/admin/pedidos/:id/cancelar` | `{ motivo }`. Desde cualquier estado no terminal |
| `GET` | `/api/admin/auditoria/productos` | Filtros: `productoId`, `comercioId`, `usuarioId`, `accion`, `desde`, `hasta` |
| `GET` | `/api/admin/auditoria/pedidos` | Filtros: `pedidoId`, `usuarioId`, `accion`, `desde`, `hasta` |

- El promedio diario del mes usa los pedidos creados desde el primer día del mes hasta hoy
  dividido por los días transcurridos. Las ventas de comercios y los repartos cuentan solo
  pedidos entregados; el ranking de clientes cuenta todos sus pedidos. Los porcentajes de
  entregados y cancelados se calculan sobre el total histórico.

- **Suspender corta el acceso al instante**, porque `verificarToken` consulta
  `usuarios.activo` en cada request: el token que la persona ya tenía deja de servir. Es
  reversible tal cual.
- **Eliminar borra la cuenta y sus perfiles**; cancela y devuelve el stock de los pedidos
  impagos del cliente, y elimina los pedidos, pagos, reclamos e historial asociados. Los
  productos y demás identificadores únicos también se liberan, así que la persona puede
  registrarse otra vez con los mismos datos. En los pedidos de terceros donde solo fue
  repartidor, se conserva el pedido sin su perfil y se eliminan sus datos de seguimiento.
- **Suspensión por rol:** `/admin/comercios/:id/estado` suspende solo el comercio. La persona
  sigue pudiendo comprar como cliente.
- Suspender o eliminar da `409` si hay pedidos pagados que dependen de esa cuenta (el
  repartidor que lleva uno en camino, el comercio que tiene pedidos por preparar, el
  cliente con pedidos en curso), si es la propia cuenta, o si es el último administrador
  activo.
- Comercio y repartidor no se dan de alta desde el panel: se registran desde su propio
  formulario, sobre una cuenta que ya existe, con datos que solo tiene la persona.
- **Cancelar un pedido pagado** avisa en la respuesta (`reembolso_manual: true`) que la
  devolución del dinero se hace a mano: el pago sigue `aprobado` en `pagos`, porque es lo
  que pasó.
- `resumen_por_estado` es global y no respeta los filtros: son los números del tablero.

### Reclamos — semana 13 (CU25)

```
pendiente -> en_revision -> resuelto
                         -> rechazado
```

| Método | Ruta | Quién | Descripción |
|---|---|---|---|
| `POST` | `/api/reclamos` | Cliente, comercio o repartidor | `{ descripcion, pedido_id? }` |
| `GET` | `/api/reclamos` | Cliente, comercio o repartidor | Los propios. Filtro: `estado` |
| `GET` | `/api/reclamos/:id` | Cliente, comercio o repartidor | Uno propio (uno ajeno da `404`) |
| `GET` | `/api/admin/reclamos` | Administrador | Cola de atención: abiertos primero, los más viejos adelante. Filtros: `estado`, `asignado=yo\|ninguno` |
| `GET` | `/api/admin/reclamos/:id` | Administrador | Con el usuario y el pedido |
| `PATCH` | `/api/admin/reclamos/:id/asignar` | Administrador | `{ administrador_id? }`, por defecto quien lo pide. Pasa a `en_revision` |
| `PATCH` | `/api/admin/reclamos/:id/resolver` | Administrador | `{ estado: 'resuelto' \| 'rechazado', resolucion }` |

- Si el reclamo es sobre un pedido, el pedido tiene que ser del usuario: como cliente que lo
  compró, comercio que lo vendió o repartidor que lo llevó. Y no puede tener otro reclamo
  abierto sobre el mismo pedido.
- **Solo lo cierra el administrador asignado.** Sin esa regla, dos administradores podrían
  contestarle cosas distintas a la misma persona. Asignar y resolver son `UPDATE`
  condicionales, igual que la asignación de pedidos.
- Un reclamo cerrado no se reabre: si el problema sigue, se hace uno nuevo.

### Seguridad — semana 14

- **Cabeceras** con `helmet`: `nosniff`, `frameguard`, HSTS, sin `X-Powered-By`, etc.
- **CORS restringido** a `CORS_ORIGEN`. Sin definir queda abierto y el servidor lo avisa.
- **Límites por IP** (`express-rate-limit`, `middlewares/limites.middleware.js`):
  - general para toda la API (`RATE_LIMIT_MAX`), generoso a propósito;
  - de intentos **fallidos** (`RATE_LIMIT_LOGIN_MAX`) en todo lo que verifica una
    contraseña: los cuatro logins, los tres registros, verificar el código del registro y
    pedir otro, cambiar la contraseña y dar de baja la cuenta. Quien entra bien nunca se
    lo cruza. Cada código de verificación incorrecto cuenta como un intento fallido;
  - de intentos **fallidos** al confirmar la recuperación de la contraseña
    (`limitadorRecuperacion`): misma regla y mismo máximo, pero con un contador propio.
    Quien se olvidó la contraseña suele venir de fallar varios logins, y con el contador
    compartido quedaría bloqueado justo cuando necesita recuperarla;
  - de códigos de verificación **enviados** (`RATE_LIMIT_CODIGOS_MAX`) en el registro y en
    el reenvío. Al revés que el anterior, cuenta los pedidos que salen bien, que son los
    que mandan un correo. Cubre lo que la espera de 60 segundos no cubre, porque esa es
    por dirección: un script que cambia de correo en cada pedido, que gastaría el cupo de
    envíos de la cuenta y le llenaría la casilla a gente que nunca se registró. Solo
    corre con `EMAIL_MODO=smtp`: en `mock`, `consola` y `off` no sale ningún correo.
  - Los tres contestan `429` con el formato de siempre.
- **Código de verificación del registro**: guardado como HMAC, con vencimiento, tope de
  intentos y comparación en tiempo constante. Ver
  [Verificación del correo al registrarse](#verificación-del-correo-al-registrarse).
- **Sesión viva contra la base** en cada request (`verificarToken`) y en el handshake del
  socket: cuenta activa y sesión abierta. Ver la nota de
  [Autenticación y registro](#autenticación-y-registro).
- **Rutas protegidas por rol** en todos los routers. El carrito, que solo pedía token,
  ahora exige ser cliente, igual que pagos y seguimiento.
- **Validación de entradas**: largos de cada columna (antes pasarse daba `500` en MySQL
  estricto y un recorte silencioso en XAMPP), formato de teléfono, contraseñas nuevas de 8
  a 72 caracteres (bcrypt solo mira los primeros 72 bytes), fechas que existan, y filtros
  de query string que tienen que ser texto: `?buscar[]=x` llegaba como array y daba `500`.
- **Imágenes**: tipo real por los primeros bytes, tope de tamaño, nombres al azar y sin SVG.
  Ver [Imágenes](#imágenes--logo-del-comercio-y-fotos-de-los-productos).
- **SQL**: todos los valores van con placeholders. Donde el SQL se arma dinámicamente
  (filtros, columnas de un `UPDATE` parcial), los fragmentos salen de listas fijas del
  código, nunca del request.
- **Errores centralizados**: un JSON mal escrito da `400` y un cuerpo de más de 100 kb
  `413`, en vez de `500`. Una promesa rechazada sin manejar se loguea en vez de tirar el
  proceso.
- **Dependencias**: `npm audit` en 0. Se sacó `bcrypt` (el nativo), que no se usaba —el
  proyecto usa `bcryptjs`— y traía una vulnerabilidad crítica a través de `tar`.
- `/health` además dice si la base responde (`503` si no).