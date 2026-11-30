# El comercio acepta el pedido antes de prepararlo

> Plan aprobado por Santiago el 2026-11-30. Se ejecuta en una sola sesión, sin subagentes y **sin tocar Git**: los commits los hace cada integrante (ver CLAUDE.md). Mensaje de commit sugerido al final: "El comercio acepta el pedido antes de prepararlo".

## Contexto

Hoy, apenas el cliente paga (o confirma en efectivo), el pedido pasa solo a `en_preparacion`: el comercio no hace nada y los repartidores ya lo ven para tomarlo. Falta el paso del comercio: primero **acepta** el pedido, después toca **"Empezar a preparar"** y, cuando está listo, **"Está listo para retirar"** (esto último ya existe). Así el flujo de la presentación del martes 2026-12-01 es el de una app real.

## Decisiones

**De Santiago (2026-11-30):**
- Dos botones: "Aceptar pedido" y después "Empezar a preparar".
- El repartidor ve y toma el pedido desde "En preparación", como hoy: `ESTADOS_PARA_REPARTIR` no cambia.
- El comercio no rechaza pedidos: solo los acepta.

**Mías (las puede revertir):**
- Estados nuevos `por_aceptar` ("Por aceptar") y `aceptado` ("Aceptado"). El botón dice "Aceptar pedido" y no "Tomar pedido", porque "Tomar pedido" ya es el botón del repartidor.
- Endpoints junto al de "listo": `PATCH /api/comercios/pedidos/:id/aceptar` y `/preparar`.
- La ventana para que el cliente cancele (`cancelable_hasta`) se abre al entrar a `por_aceptar` y vale en `por_aceptar`, `aceptado` y `en_preparacion`. Para el cliente la regla no cambia.
- Los pedidos que ya están en `en_preparacion` se quedan ahí: la migración no mueve datos.

## Máquina de estados

    pago_espera -> por_aceptar -> aceptado -> en_preparacion -> preparado -> en_camino -> entregado
                                                    |                           ^
                                                    +---------------------------+
    y desde cualquier estado no terminal -> cancelado

- `pago_espera -> por_aceptar`: pago aprobado, o confirmar el carrito en efectivo (`aplicarResultadoPago`, `confirmarCarrito`).
- `por_aceptar -> aceptado`: el comercio, `PATCH /comercios/pedidos/:id/aceptar`.
- `aceptado -> en_preparacion`: el comercio, `PATCH /comercios/pedidos/:id/preparar`.
- `en_preparacion -> preparado`: el comercio, `PATCH /comercios/pedidos/:id/subir` (sin cambios).
- Constantes nuevas en `pedido.service.js`: `ESTADOS_CON_PLAZO_PARA_CANCELAR = ['por_aceptar', 'aceptado', 'en_preparacion']` y `ESTADOS_EN_EL_COMERCIO = ['por_aceptar', 'aceptado', 'en_preparacion', 'preparado']`.

### Task 1: Backend, con las pruebas primero

**Archivos:** `backend/scripts/prueba-flujos.js`, `backend/scripts/aTuPuerta.sql`, `backend/scripts/migraciones/20261130_aceptar_pedido.sql` (nuevo), `backend/src/services/pedido.service.js`, `backend/src/controllers/{comercio,pago,carrito,pedidoCliente,administrador}.controller.js`, `backend/src/routes/comercio.routes.js`, `backend/src/services/{seguimiento,usuario}.service.js`.

- [ ] **Paso 1 (RED).** En `prueba-flujos.js`: un ayudante `aceptarYPreparar`; todos los tramos que hoy esperan `en_preparacion` apenas se paga o se confirma en efectivo pasan a esperar `por_aceptar` y a aceptar y preparar antes de que Lucía lo tome o el comercio lo marque listo (la auditoría del pedido 5 pasa de 6 a 8 entradas); y una sección nueva "El comercio acepta y prepara (30/11)". Correr la prueba contra el código de hoy. Expected: falla en los tramos nuevos y no da 500.
- [ ] **Paso 2 (GREEN).** Base: el ENUM de `pedidos.estado` con `por_aceptar` y `aceptado` en `aTuPuerta.sql` y la migración `20261130_aceptar_pedido.sql` (un `MODIFY COLUMN` que solo agrega valores, se puede repetir; el encabezado avisa que sin ella XAMPP guarda el estado vacío). Máquina de estados: `ESTADOS_PEDIDO`, `TRANSICIONES_PEDIDO` (`pago_espera -> [por_aceptar, cancelado]`, `por_aceptar -> [aceptado, cancelado]`, `aceptado -> [en_preparacion, cancelado]`), la ventana en `cambiarEstadoPedido` al entrar a `por_aceptar` y las dos constantes.
- [ ] **Paso 3.** `comercio.controller.js`: un ayudante compartido (transacción, `FOR UPDATE`, 400/404/403, `409` si el pedido no está en el estado de partida, `cambiarEstadoPedido`, commit) y `aceptarPedido`, `prepararPedido`, `subirPedido` sobre él, con la ruta en `comercio.routes.js`. `ESTADOS_VENTA` suma los dos estados y `en_curso` los cuenta.
- [ ] **Paso 4.** Avisos (después del commit y sin `await`, como siempre): al pagar o confirmar en efectivo, el cliente y el comercio ("aceptalo") y **ya no los repartidores**; al aceptar, `pedido_aceptado` al cliente; al empezar a preparar, `pedido_en_preparacion` al cliente y "Nuevo pedido disponible" a los repartidores (con "Se cobra en efectivo" si corresponde). Cada cambio llama a `emitirEstadoDePedido`.
- [ ] **Paso 5.** `pedidoCliente.controller.js`: `segundos_para_cancelar`, `se_puede_cancelar` y `cancelarMiPedido` usan `ESTADOS_CON_PLAZO_PARA_CANCELAR`, y `explicarCancelacionRechazada` no dice "ya lo está preparando" cuando todavía no empezó. `seguimiento.service.js`: mensajes de los dos estados nuevos. `usuario.service.js` y `administrador.controller.js` (suspender un comercio) usan `ESTADOS_EN_EL_COMERCIO`.
- [ ] **Paso 6 (verificación de la tarea).** Con el backend en el 4100 y una base aparte: `prueba-flujos.js` entera. Expected: `N/N verificaciones OK`, código 0, y la base real con los mismos `COUNT(*)`. También `node scripts/prueba-horarios.js`.

### Task 2: Frontend

**Archivos:** `frontend/src/utils/estados.js`, `utils/notificaciones.js`, `api/comercio.js`, `pages/Pedido/{Pedido.jsx,Pedido.css}`, `pages/Checkout/Checkout.jsx`, `pages/ComercioAdmin/ComercioAdmin.jsx`, `pages/ComercioVenta/ComercioVenta.jsx`, `components/AccionPedidoComercio/` (nuevo).

- [ ] **Paso 1 (RED).** Una prueba con Chrome sin ventana (puppeteer-core) y el front en el 5174 contra el backend de prueba: el cliente paga y ve "Por aceptar"; el comercio, en la pestaña "Nuevos", acepta; en "Para preparar" empieza a preparar y marca listo; la línea de tiempo del cliente avanza en vivo; la repartidora ve el pedido recién cuando se empieza a preparar. Correrla contra el front de hoy. Expected: falla.
- [ ] **Paso 2 (GREEN).** `estados.js` con `por_aceptar` (tono `espera`) y `aceptado` (tono `proceso`) en `ESTADOS_PEDIDO` y `RECORRIDO_PEDIDO`; `api/comercio.js` con `aceptarPedido` y `empezarAPreparar`; `utils/notificaciones.js` con `ClipboardCheck` (`pedido_aceptado`) y `ChefHat` (`pedido_en_preparacion`).
- [ ] **Paso 3.** `components/AccionPedidoComercio`: el botón que corresponde a cada estado ("Aceptar pedido", "Empezar a preparar" o "Está listo para retirar"), con su aviso y sus errores; lo usan `ComercioAdmin` y `ComercioVenta`. `ComercioAdmin`: pestañas **Nuevos** (entrada), **Para preparar** (aceptados y en preparación), **En curso** y **Ventas**, con contadores; la tarjeta muestra la hora del pedido con `created_at`.
- [ ] **Paso 4.** `Pedido.jsx` y `Pedido.css`: la línea de tiempo pasa a 7 pasos (6 en efectivo) con columnas automáticas; "¿Te arrepentiste?" en los tres estados con plazo; `CON_SEGUIMIENTO` suma los dos estados; textos que decían que el comercio ya lo estaba preparando. `Checkout.jsx`: sus tres textos.
- [ ] **Paso 5 (verificación de la tarea).** `npm run lint` y `npm run build` sin errores, y la prueba de Chrome en verde con capturas de la línea de tiempo en escritorio y en celular.

### Task 3: Documentación, Postman y El Portero

- [ ] **Paso 1.** `backend/readme.md` (endpoints del comercio, "Ciclo de vida del pedido", cancelación y efectivo), `CLAUDE.md` (máquina de estados, cancelación y efectivo), `frontend/README.md` (la fila de `/comercio`).
- [ ] **Paso 2.** Postman: la colección con las dos requests nuevas y los tests que esperan `en_preparacion` al confirmar en efectivo; las guías de `backend/postman/` que nombran esos estados.
- [ ] **Paso 3.** El Portero: `ayuda-clientes.md`, `ayuda-comercios.md`, `ayuda-repartidores.md` y `politicas-y-cuenta.md`, y una nota en `backend/rag/DECISIONES.md`. Reindexar solo si Docker y Ollama están levantados; si no, dejarlo anotado.
- [ ] **Paso 4 (verificación de la tarea).** `node scripts/lineas.js` sobre todo lo tocado: nada con LF sueltos.

### Task 4: Verificación final

- [ ] La migración: el esquema de `aTuPuerta.sql` nuevo queda idéntico al de HEAD más `20261130_aceptar_pedido.sql`, y correrla dos veces no falla.
- [ ] newman: las carpetas del comercio y de pagos.
- [ ] `prueba-flujos.js` entera una última vez, `prueba-horarios.js`, `npm run lint` y `npm run build`.
- [ ] Los `COUNT(*)` de usuarios y pedidos de la base real, iguales que al empezar; todos los archivos en CRLF; `git status` y `git diff --stat` para Santiago.

## Lo que le queda a Santiago

- Correr `20261130_aceptar_pedido.sql` en su base `aTuPuerta` (phpMyAdmin → Importar) **antes de la presentación**, reiniciar el backend y avisarles a sus compañeros que también la corran. Sin la migración, XAMPP guarda los pedidos con el estado vacío.
- Commitear.
- Los pedidos que en su base ya están "En preparación" siguen el flujo de antes.
