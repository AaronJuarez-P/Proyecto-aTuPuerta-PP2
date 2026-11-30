# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Qué es

ATuPuerta es una app de delivery de productos variados (Práctica Profesionalizante 2, IES Santa Fe, 2026), con cuatro roles: cliente, comercio, repartidor y administrador.

- `backend/`: API REST en Node + Express + MySQL (CommonJS), con Socket.IO en el mismo puerto.
- `frontend/`: React 19 + Vite + React Router 8 (paquete `react-router`, no `react-router-dom`).
- `backend/rag/`: El Portero, el asistente de ayuda (RAG). Es un paquete aparte y opcional.

Todo está en español rioplatense: código, comentarios, documentación y mensajes al usuario ("Copiá…", "No tenés permisos…"). Los comentarios explican el porqué y suelen citar la semana o el caso de uso (CU) en que se decidió algo.

Documentación de referencia: `README.md` (cómo levantar todo, cuentas de prueba, El Portero), `backend/readme.md` (cada endpoint con sus decisiones de diseño), `frontend/README.md` (estructura, rutas, sesión) y `backend/rag/DECISIONES.md`.

## Comandos

Hace falta Node 22.22 o más nuevo. En Windows, si PowerShell bloquea `npm`, usar `npm.cmd`.

```sh
# Base: MySQL/MariaDB (XAMPP). Importar backend/scripts/aTuPuerta.sql en phpMyAdmin.
# El script arranca con DROP DATABASE: reimportarlo borra los datos locales.

cd backend  && npm install && npm run dev    # API en http://localhost:4000. Sin recarga automática: reiniciar a mano
cd frontend && npm install && npm run dev    # http://localhost:5173
cd frontend && npm run lint                  # Oxlint
cd frontend && npm run build
```

El backend necesita `backend/.env` (copiar `.env.example`). Sin `JWT_SECRET` o `DB_NAME` no arranca. El front funciona sin `.env`.

### Pruebas

No hay framework de tests (ni Jest ni Vitest), así que no se puede correr un test suelto.

- **Prueba de punta a punta:** `node scripts/prueba-flujos.js` desde `backend/`, con el servidor levantado. Termina con código distinto de 0 si algo falla. Necesita la base **recién importada** (espera los ids de la semilla), `MP_MODO=mock`, `MAPS_MODO=mock` y `EMAIL_MODO=mock` u `off` (con `smtp` o `consola` no puede leer el código de verificación). El último bloque agota a propósito el límite de logins fallidos: después los logins dan `429` hasta reiniciar el backend. Para otra URL: `BASE_URL=http://localhost:4100/api`.
- **Horarios sin servidor:** `node scripts/prueba-horarios.js` desde `backend/` prueba las funciones puras de `services/horario.service.js` (la hora de Argentina, validar franjas, abierto o cerrado). No necesita servidor ni base. `prueba-flujos.js` además espera `CANCELACION_MINUTOS` sin definir (vale 5).
- **Postman:** `backend/postman/ATuPuerta.postman_collection.json` tiene todos los endpoints (correr primero "00 · Sesiones", que guarda los tokens). Las guías `backend/postman/backend-<módulo>.js` explican caso por caso y asumen la base recién importada.
- **Tiempo real:** `node scripts/cliente-seguimiento.js <token> <pedidoId>`. Postman no habla Socket.IO.

Cuentas de la semilla, todas con contraseña `Test1234!`: `maria.gomez@test.com` (cliente), `libreria.sur@test.com` con CUIL `20405060708` (comercio), `lucia.repartidor@test.com` (repartidor) y `admin@test.com`. Hay una sola sesión por cuenta: para probar varios roles a la vez, usar navegadores distintos o incógnito.

## Backend

`src/index.js` arma `http.createServer(app)` para que Socket.IO use el mismo puerto, y `src/app.js` monta todos los routers bajo `/api`. Capas: `routes/` (rutas y cadena de middlewares) → `controllers/` (validación y respuesta HTTP) → `services/` (reglas de negocio compartidas y adaptadores de servicios externos). El pool de `mysql2/promise` está en `src/database/database.js`.

**Sobre de respuesta.** Todas las respuestas, incluidos los errores de los middlewares y el 404, tienen la forma `{ codigo, estado: "exito" | "error", datos: { mensaje, ... } }`. El front la desarma en `frontend/src/api/cliente.js`.

**Sesión.**
- El JWT va en el header `Authorization`, crudo o con `Bearer `.
- `verificarToken` (`middlewares/autenticacion.middleware.js`) consulta la base en cada request: la cuenta tiene que estar activa y el rol del token tiene que coincidir con `usuarios.rol`.
- `usuarios.rol` es la sesión abierta, no lo que el usuario es: cada login la escribe y cerrar sesión de comercio o repartidor la vuelve a `'cliente'`. El handshake del socket usa la misma `validarSesion`.
- Las rutas protegidas encadenan `verificarToken → verificarRol('<rol>') → resolverCliente / resolverComercio / resolverRepartidor / resolverAdministrador`. Esos resolvers dejan el id del perfil en `req` (`req.comercioId`, `req.repartidorId`, ...). El dueño de un recurso sale siempre de ahí, nunca del body.
- **Acoplamiento:** el front detecta una sesión vencida comparando el texto del error con `MENSAJES_SESION_INVALIDA` en `frontend/src/api/cliente.js`. Si cambia un mensaje de `validarSesion`, hay que cambiarlo en los dos lados.

**Transacciones y concurrencia.**
- Patrón: `database.getConnection()` → `beginTransaction` → `commit` / `rollback` → `release()` en el `finally`.
- Ninguna llamada de red (Mapbox, MercadoPago) va dentro de una transacción: se hace antes. Por eso `confirmarCarrito` tiene dos fases.
- Orden de locks, para evitar deadlocks: `repartidores → pagos → pedidos → productos`.
- Las carreras se resuelven con `UPDATE` condicionales atómicos, no con "consultar y después escribir". Ejemplo: asignar un pedido es `WHERE repartidor_id IS NULL AND estado IN (...)`, y si afecta 0 filas responde `409`.
- Las emisiones del socket y el push van después del `commit` y sin `await` (son best-effort): la fila en la base es la verdad. Lo que tiene que ser atómico, como la notificación con el código de entrega, se guarda dentro de la transacción.

**Pedidos.**
- La máquina de estados es `TRANSICIONES_PEDIDO` en `services/pedido.service.js`: `pago_espera → por_aceptar → aceptado → en_preparacion → preparado → en_camino → entregado`, más `cancelado`.
- **El comercio atiende el pedido en tres pasos** (`aceptar`, `preparar` y `subir`, tres `PATCH /comercios/pedidos/:id/...` que comparten `atenderPedido` en `controllers/comercio.controller.js`): el pago aprobado o el efectivo lo dejan en `por_aceptar`, y recién en `en_preparacion` lo ve una repartidora (`ESTADOS_PARA_REPARTIR` no incluye los dos estados nuevos). El comercio no rechaza: solo acepta.
- Toda transición se audita en `auditoria_pedidos`. Cada escritura sobre productos se audita en `auditoria_productos`, dentro de la misma transacción.
- Cancelar devuelve el stock, porque se descuenta al confirmar el carrito y no al pagar.
- **Cancelar en los primeros minutos.** El cliente cancela su pedido esperando el pago (sin límite de tiempo) o ya en manos del comercio (`por_aceptar`, `aceptado` o `en_preparacion`) durante `CANCELACION_MINUTOS` (5 por defecto), si ninguna repartidora lo tomó y el comercio no lo marcó listo (`ESTADOS_CON_PLAZO_PARA_CANCELAR`). La ventana es `pedidos.cancelable_hasta` y la abre `cambiarEstadoPedido` al entrar a `por_aceptar` (por ahí pasan el pago aprobado y la confirmación en efectivo): no se escribe en otro lado, y aceptar o preparar no la renuevan. Se compara siempre con `NOW()` dentro del SQL, nunca con la hora del backend, y `GET /pedidos/:id` trae `se_puede_cancelar` y `segundos_para_cancelar`. Si estaba pagado online, la devolución es manual (`reembolso_manual`) y se avisa a los administradores; `cancelarMiPedido` respeta el orden de locks (bloquea el pago antes que el pedido).
- **Medio de pago y envío.** `pedidos.metodo_pago` (`mercadopago`, `tarjeta_credito` o `efectivo`) lo elige el cliente en el checkout. `pedidos.total` son solo los productos (lo usan las ventas del comercio y las estadísticas): lo que se cobra es `total_a_pagar = total + costo_envio + propina`, que las respuestas de pedidos ya traen sumado y que las consultas arman con `totalAPagarSql` (`services/pedido.service.js`): no se suma a mano. El envío lo paga el cliente: es la comisión del repartidor redondeada al peso, y `POST /carrito/envio` lo cotiza con la misma cuenta que confirmar. La propina (`propina` en `POST /carrito/confirmar`, un entero de 0 a 10000 que se le suma a cada pedido de la compra) va entera al repartidor: no es plata del comercio ni parte de su `comision`, y viaja a MercadoPago como un ítem más. Con `efectivo` el pedido sale directo a `por_aceptar` al confirmar (le llega al comercio), no se paga ni se simula online (`409`), y su pago pasa a `aprobado` cuando el repartidor entrega, o a `fallido` si un administrador lo cancela antes. Quien toca esa fila de `pagos` la bloquea antes que el pedido (`bloquearPagoDelPedido`). El número de la tarjeta nunca pasa por el backend: la carga el cliente en MercadoPago.
- Los services tiran errores con `codigoHttp` (ver `crearErrorPedido`) y el controller los devuelve tal cual.

**Servicios externos detrás de adaptadores.** Con el `.env.example` tal cual no hace falta ninguna cuenta:

| Adaptador | Variable | Sin cuenta |
|---|---|---|
| `services/pago.service.js` (MercadoPago) | `MP_MODO=mock\|sandbox` | `POST /api/pagos/simular` aprueba o rechaza |
| `services/maps.service.js` (Mapbox) | `MAPS_MODO=mock\|real` | Geocodifica de forma determinística y mide con Haversine |
| `services/email.service.js` (Nodemailer) | `EMAIL_MODO=off\|mock\|consola\|smtp` | `mock` por defecto: no manda correos, el código de verificación viaja en la respuesta (`codigo_mock`) y sale por consola. `consola`: igual, pero el código sale solo por la consola y no viaja en la respuesta (sirve para exponer sin cuenta de correo). `off` saltea la verificación |
| `config/webPush.js` | `VAPID_*` | Sin claves el push se apaga; las notificaciones se ven igual en la campanita |
| `services/ayuda.service.js` (El Portero) | `AYUDA_MODO=off\|faq\|rag` | `off` por defecto: no carga nada de `backend/rag` |

- `maps.service.js` es el único archivo que sabe que el proveedor es Mapbox. Mapbox pide `{longitud},{latitud}`, y el orden se da vuelta solo adentro del adaptador. Si Mapbox falla, degrada a un cálculo local y lo indica en `origen_datos`.
- En los pagos, el webhook es la fuente de verdad: se autentica por firma (no por JWT) y es idempotente.

**Registro de clientes en dos pasos (verificación del correo).**
- `POST /api/registro` no crea la cuenta: guarda los datos en `registros_pendientes` y manda un código de 6 dígitos (`202`). La cuenta (`usuarios` + `clientes`) se crea en `POST /api/registro/verificar`. Con `EMAIL_MODO=off` el registro la crea directo (`201`).
- `usuarios` solo tiene cuentas verificadas: los logins, `validarSesion` y el panel no saben nada de la verificación. Es la única puerta de entrada de un correo nuevo, porque los registros de comercio y repartidor agregan un perfil a una cuenta que ya existe.
- Verificar y reenviar piden email **y contraseña** además del código, y contestan el mismo `401` genérico de los logins. El código se guarda como HMAC (`services/verificacion.service.js`), nunca en texto plano.
- Lo que registre un cliente por la API (una prueba, una guía) tiene que hacer los dos pasos o correr con `EMAIL_MODO=off`.
- **Recuperar la contraseña** (`POST /api/recuperarContrasena` y `/confirmar`, `recuperacion.controller.js`) reusa el mismo esquema con la tabla `recuperaciones_contrasena`. A diferencia del registro, el código **nunca** viaja en la respuesta, tampoco con `mock`: sale por la terminal del backend o por correo. El pedido contesta siempre el mismo `202`, exista o no la cuenta, y el código va al email guardado (la base no distingue tildes ni mayúsculas). Confirmar tiene su propio limitador (`limitadorRecuperacion`) y con `EMAIL_MODO=off` ambos contestan `503`. No cierra las sesiones abiertas.

**Tiempo real.** `services/tiemporeal.service.js` es el transporte (handshake, salas `pedido:<id>`, emisión) y `services/seguimiento.service.js` es el negocio (autorización, ETA y su caché), compartido con el endpoint REST. Funciona con una sola instancia, porque las salas viven en memoria.

**Detalles que muerden.**
- Las rutas del actor autenticado van en singular (`/comercio/...`, `/repartidor/...`). En plural chocarían con las públicas `/comercios/:id`.
- `mysql2` devuelve los `DECIMAL` como string.
- **Horario de atención.** Un comercio con franjas (`horarios_comercio`) que está cerrado ahora se puede mirar y se puede armar el carrito, pero confirmar da `409`. El "ahora" sale de `momentoLocal` (`services/horario.service.js`), en `ZONA_HORARIA` (Argentina por defecto), y **nunca de `NOW()` ni de la zona de la máquina**: el día y la hora van a las consultas como parámetros. Un comercio **sin franjas está siempre abierto** (`abierto_ahora` en `null`), y `abiertos=1` solo trae los que tienen horario y están abiertos. Las franjas no cruzan la medianoche (de 20 a 2 son dos: hasta las 24:00 y desde las 00:00), y `abierto_ahora` (SQL, `abiertoAhoraSql`) y `estadoHorario` (JS) tienen que decidir lo mismo: si cambia una, cambia la otra. La semilla no trae franjas a propósito.
- Los contadores de rate limit (`middlewares/limites.middleware.js`) viven en memoria: reiniciar el backend los resetea.
- **Un valor nuevo en un ENUM pide migración antes de reiniciar el backend.** XAMPP no usa el modo estricto: guardar un valor que el ENUM no tiene no da error, guarda `''` y el pedido queda trabado. Por eso `src/index.js` no arranca si a `pedidos.estado` le falta algún valor de `ESTADOS_PEDIDO` (`estadosQueFaltanEnLaBase`, en `services/esquema.service.js`) y el mensaje dice qué migración correr. Un estado nuevo va en `ESTADOS_PEDIDO`, en `TRANSICIONES_PEDIDO`, en `aTuPuerta.sql`, en una migración y en `frontend/src/utils/estados.js`.
- CUIT (dígito verificador), DNI (7 u 8 dígitos) y licencia (igual al DNI salvo con bicicleta) se validan al registrar y al editar el vehículo, nunca al iniciar sesión. Los CUIL y las licencias de la semilla son inventados y no pasan esas reglas. Las reglas del CUIT y el DNI están repetidas en `frontend/src/utils/documentos.js`.
- En el SQL, los valores van siempre con placeholders. Los fragmentos dinámicos (filtros, columnas de un `UPDATE` parcial) salen de listas fijas del código, nunca del request.
- Imágenes (logo del comercio y foto de cada producto): los archivos van a `IMAGENES_CARPETA` (`backend/uploads`, fuera del repo) y la base guarda solo el nombre (`comercios.logo`, `productos.imagen`). `services/imagen.service.js` es el único que sabe dónde y con qué nombre. Se sirven en `/imagenes/<nombre>`, fuera de `/api` (no gastan el limitador) y con `Cross-Origin-Resource-Policy: cross-origin`, también en el 404: con el `same-origin` de helmet, el front, que está en otro puerto, no las puede mostrar. El archivo viaja como multipart en el campo `imagen` (`recibirImagen`); multer deja pasar los JSON, así que las altas aceptan los dos.

**Base de datos.** `backend/scripts/aTuPuerta.sql` tiene el esquema completo y la semilla. Un cambio de esquema va ahí y además como migración en `backend/scripts/migraciones/AAAAMMDD_descripcion.sql`, para las bases que ya tienen datos. Cada migración lleva un encabezado que explica qué hace.

**Documentación.** Cada módulo tiene su sección en `backend/readme.md` (tabla de endpoints y decisiones de diseño) y su guía en `backend/postman/`, y la colección de Postman tiene todos los endpoints. Cuando se agrega o cambia un endpoint, hay que mantener al día los tres.

## Frontend

- Todas las llamadas pasan por `pedir()` de `src/api/cliente.js`, que devuelve `datos` o tira `ErrorApi`. En `src/api/<módulo>.js` hay una función por endpoint. Con `token: undefined` usa la sesión guardada; con `token: null` no manda ninguno (logins y registros, donde un 401 no significa sesión vencida).
- La sesión se guarda en `localStorage` como `sesion = { token, usuario }` y se confirma con `GET /perfil` al abrir la app. `SesionProvider` escucha `EVENTO_SESION_VENCIDA` y manda al login. Orden de los proveedores en `App.jsx`: Sesión > Avisos > Carrito > Notificaciones.
- El paso del código al registrarse (`components/VerificarCorreo`) no tiene ruta propia: lo muestran `Registro` y `Login`, que ya tienen la contraseña en memoria. Así no viaja por la URL.
- `<RutaProtegida roles={[...]} />` protege por rol. Las pantallas con mapa o socket y las de administración se cargan con `lazy`, y el `Suspense` está en `Layout`.
- Las notificaciones del backend traen URLs propias (`/cliente/pedidos/:id`, ...) que `App.jsx` redirige con `Redirigir`. Si cambian en el backend, hay que cambiarlas también acá.
- Cada página tiene su CSS, acotado a su clase raíz (`.pedido-page ...`). Lo compartido está en `components/Comunes/Comunes.css`. Colores y tipografías son variables de `index.css` (`--brand`, `--ink`, ...), no valores escritos a mano.
- Los íconos son de `lucide-react`. Un botón que solo tiene un ícono lleva `aria-label`.
- `VITE_API_URL` vale por defecto `http://localhost:4000/api`, y el socket usa el mismo servidor sin el `/api`. El `CORS_ORIGEN` del backend tiene que incluir el origen del front.
- Las imágenes se muestran con `MiniaturaRubro src={urlImagen(nombre)}` (`utils/imagenes.js`), que vuelve al ícono del rubro si no hay imagen o no carga, y se eligen con `components/SelectorImagen`, que las achica con `prepararImagen` antes de subirlas. `pedir()` acepta un `FormData` como body y no le pone `Content-Type`.

## El Portero (`backend/rag`)

Es el RAG de la materia Desarrollo con IA. Paquete aparte: ESM (`.mjs`), con su propio `package.json` y su propio `.env`. Usa Postgres con pgvector en Docker (contenedor `rag-db`, puerto 5433), embeddings con Ollama (`bge-m3`) y respuestas con Gemini.

- `services/ayuda.service.js` es el único archivo del backend que conoce el RAG: lo carga con `import()` dinámico recién con la primera pregunta. El front muestra el botón solo si `GET /api/ayuda/estado` dice que está activo.
- Los scripts se corren parados en `backend/rag`, con `node --env-file=.env <script>.mjs`: `crear-tabla`, `indexar`, `preguntar "…" [--sin-modelo | --faq]`, `distribucion` y `evaluar`.
- El corpus está en `corpus/*.md`. Cada pregunta arranca con `## ¿…?` en un renglón propio, que es lo que reconoce `marca.mjs`.
- Reindexar no obliga a reiniciar el backend. Cambiar `backend/rag/.env` o `prompt.txt`, sí.
- **Regla del grupo:** si cambia una regla de la app, se actualiza el corpus y se vuelve a indexar.
- Los nombres de archivos, funciones y de la tabla vienen del código de la clase 8: se respetan, y cada cambio se anota en `DECISIONES.md`.
- `backend/rag/.env` tiene una clave de Google: no leerlo ni imprimirlo. Para probar con otros valores, pasar las variables por la terminal (`process.loadEnvFile` no pisa las que ya existen).

## Git

**Las operaciones de Git las hace cada integrante, no Claude.** Claude no corre `git add`, `commit`, `push`, `pull`, `merge` ni `rebase`, no cambia de rama y no abre ni mergea PRs. Al terminar, deja los cambios sin commitear, muestra `git status` y `git diff --stat`, y sugiere un mensaje de commit en español con el estilo del historial (por ejemplo, "Colores de la marca en variables"). Sí puede leer el estado del repo (`git status`, `git diff`, `git log`).

`main` es la única rama de integración. Cada integrante trabaja en su rama personal y abre un PR a `main`. Los PRs se mergean con "Create a merge commit", nunca con squash ni rebase.

Las dos reglas tienen el mismo motivo: cada uno controla qué entra en sus commits, y la cátedra evalúa los commits y la autoría de cada integrante.
