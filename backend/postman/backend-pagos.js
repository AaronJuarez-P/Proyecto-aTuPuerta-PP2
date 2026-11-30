//# Guía de pruebas Postman — Pagos (Semana 6)
//
//Cubre CU07 (realizar pago): registro del intento de pago, integración con MercadoPago,
//persistencia en `pagos` y actualización automática del estado del pedido.
//
//Entregable de la semana: **un pedido pagado pasa de `pago_espera` a `por_aceptar` (le llega al comercio,
//que lo tiene que aceptar y preparar; hasta el 29/11 pasaba directo a `en_preparacion`); un pago rechazado
//queda registrado con motivo.**
//
//Base URL local: `http://localhost:4000/api`
//
//Todas las respuestas siguen el formato uniforme del proyecto:
//```json
//{ "codigo": 0, "estado": "", "datos": {} }
//```
//
//---
//
//## Precondición: modo de pago
//
//En el `.env` tiene que estar:
//```
//MP_MODO=mock
//```
//
//Con `mock` el backend no llama a MercadoPago: devuelve una preferencia falsa y habilita
//`POST /api/pagos/simular` para forzar el resultado. Es lo que permite probar aprobado y
//rechazado sin cuenta, sin credenciales y sin ngrok.
//
//Al final de esta guía está cómo correr lo mismo contra el sandbox real.
//
//---
//
//## Cómo obtener el token
//
//Todos los endpoints de pago menos el webhook piden `verificarToken` → `verificarRol('cliente')`.
//
//`POST /api/inicioSesion`
//```json
//{
//  "email": "juan.perez@test.com",
//  "contrasena": "Test1234!"
//}
//```
//
//```
//Authorization: <el token, con o sin la palabra Bearer>
//```
//
//> **Desde la semana 14** `verificarToken` acepta el token pelado y también con el
//> prefijo `Bearer ` (Auth → Bearer Token en Postman). Antes el prefijo daba `401`.
//
//---
//
//## Cómo llegar a un pedido pagable
//
//El pago necesita un pedido en `pago_espera`. Se consigue con el flujo del carrito:
//
//1. `POST /api/carrito/agregar` → `{ "id_producto": 1, "cantidad": 2 }`
//2. `POST /api/carrito/confirmar`
//
//La respuesta del paso 2 trae los pedidos creados. Anotar el `pedidoId`:
//```json
//{ "datos": { "pedidos": [ {
//  "pedidoId": 3, "comercioId": "1", "metodo_pago": "mercadopago", "estado": "pago_espera",
//  "total": 9000, "costo_envio": 612, "total_a_pagar": 9612
//} ] } }
//```
//
//`total` son solo los productos y `total_a_pagar` es lo que se le cobra al cliente: los productos
//más el envío. Todos los montos de esta guía son `total_a_pagar`. Un pedido de antes del 29/11
//tiene `costo_envio` 0 y se paga por su `total`.
//
//> Ojo: el carrito arma **un pedido por comercio**. Si el carrito tiene productos de dos
//> comercios distintos, salen dos pedidos y cada uno se paga por separado (la tabla
//> `pagos` tiene `UNIQUE KEY uq_pagos_pedido`: un pago por pedido).
//
//> El stock se descuenta **acá**, al confirmar el carrito, no al pagar.
//> Anotar el stock antes de empezar: `SELECT stock FROM productos WHERE id = 1;`
//
//---
//---
//
//# CU07 — Realizar pago
//
//## POST /api/pedidos/:id/pagar
//
//### Caso 1 — Iniciar el pago de un pedido propio
//**Precondición:** pedido 3 en `pago_espera`, token de `juan.perez@test.com`.
//**Request:** `POST /api/pedidos/3/pagar` (sin body)
//**Respuesta esperada:** `201 Created`
//```json
//{
//  "codigo": 201,
//  "estado": "exito",
//  "datos": {
//    "mensaje": "Intento de pago registrado",
//    "pago": {
//      "pedido_id": 3,
//      "estado": "pendiente",
//      "monto": 9612,
//      "referencia_externa": "MOCK-3-1757447315123"
//    },
//    "url_pago": "http://localhost:4000/api/pagos/simular",
//    "modo": "mock"
//  }
//}
//```
//**Verificación en base:**
//```sql
//SELECT pedido_id, metodo, estado, monto, referencia_externa FROM pagos WHERE pedido_id = 3;
//-- mercadopago | pendiente | 9612.00 | MOCK-3-...   (9000 de productos + 612 de envío)
//SELECT estado FROM pedidos WHERE id = 3;
//-- pago_espera  (todavía no cambió: el pago recién arranca)
//```
//
//> En `MP_MODO=sandbox` el `url_pago` es el `sandbox_init_point` de MercadoPago y ahí sí
//> hay que abrirlo en el navegador para pagar.
//
//### Caso 2 — Pedido de otro cliente
//**Precondición:** loguearse con otro cliente e intentar pagar el pedido 3.
//**Request:** `POST /api/pedidos/3/pagar`
//**Respuesta esperada:** `403 Forbidden`
//```json
//{ "codigo": 403, "estado": "error", "datos": { "mensaje": "Ese pedido no es tuyo" } }
//```
//
//### Caso 3 — Pedido inexistente
//**Request:** `POST /api/pedidos/999999/pagar`
//**Respuesta esperada:** `404 Not Found` → `"Pedido no encontrado"`
//
//### Caso 4 — Id inválido
//**Request:** `POST /api/pedidos/abc/pagar`
//**Respuesta esperada:** `400 Bad Request` → `"El id del pedido no es válido"`
//
//### Caso 5 — Sin token
//**Request:** `POST /api/pedidos/3/pagar` sin header `Authorization`
//**Respuesta esperada:** `401 Unauthorized` → `"Token no proporcionado"`
//
//### Caso 6 — Con rol equivocado
//**Precondición:** token de `ferreteria.central@test.com` (rol `comercio`).
//**Respuesta esperada:** `403 Forbidden` → `"No tenés permisos para acceder a este recurso"`
//
//---
//
//## POST /api/pagos/simular
//
//Solo existe con `MP_MODO=mock`. Corre exactamente la misma lógica que el webhook real,
//así que lo que se prueba acá es lo que va a correr en serio.
//
//Body:
//```json
//{ "pedido_id": 3, "resultado": "approved" }
//```
//`resultado` acepta `"approved"` o `"rejected"`. Opcionalmente `monto`, para probar la
//validación de importe.
//
//### Caso 7 — ENTREGABLE: pago aprobado
//**Precondición:** pedido 3 con un pago en `pendiente` (Caso 1).
//**Request:** `POST /api/pagos/simular` → `{ "pedido_id": 3, "resultado": "approved" }`
//**Respuesta esperada:** `200 OK`
//```json
//{ "codigo": 200, "estado": "exito", "datos": { "mensaje": "Resultado de pago simulado aplicado", "resultado": "aprobado" } }
//```
//**Verificación en base:**
//```sql
//SELECT p.estado AS pedido, pg.estado AS pago, pg.fecha_pago
//  FROM pedidos p JOIN pagos pg ON pg.pedido_id = p.id WHERE p.id = 3;
//-- por_aceptar | aprobado | 2026-09-09 17:50:29     <- ESTE ES EL ENTREGABLE
//
//SELECT stock FROM productos WHERE id = 1;
//-- igual que antes de pagar: aprobar NO toca el stock, ya se había descontado
//
//SELECT pedido_id, accion, fecha, hora FROM auditoria_pedidos ORDER BY id DESC LIMIT 1;
//-- 3 | UPDATE | ...   <- el cambio de estado queda auditado
//```
//
//### Caso 8 — ENTREGABLE: pago rechazado
//**Precondición:** un pedido nuevo (repetir el flujo del carrito) con pago en `pendiente`.
//Anotar el stock del producto antes.
//**Request:** `POST /api/pagos/simular` → `{ "pedido_id": 4, "resultado": "rejected" }`
//**Respuesta esperada:** `200 OK` con `"resultado": "rechazado"`
//**Verificación en base:**
//```sql
//SELECT estado, motivo_rechazo FROM pagos WHERE pedido_id = 4;
//-- rechazado | cc_rejected_insufficient_amount    <- ESTE ES EL ENTREGABLE
//
//SELECT estado FROM pedidos WHERE id = 4;
//-- cancelado
//
//SELECT stock FROM productos WHERE id = 1;
//-- volvió al valor que tenía ANTES de confirmar el carrito
//```
//
//> El stock vuelve porque se había descontado al confirmar el carrito. Si nadie lo
//> devolviera, un pago rechazado dejaría stock reservado para siempre.
//
//> Como el pedido queda `cancelado`, **no se puede reintentar el pago sobre él**: hay que
//> rearmar el carrito. Es la contrapartida de devolver el stock.
//
//### Caso 9 — Idempotencia: la misma notificación dos veces
//**Precondición:** el pedido 4 ya rechazado (Caso 8).
//**Request:** mandar EXACTAMENTE el mismo `POST /api/pagos/simular` otra vez.
//**Respuesta esperada:** `200 OK`
//```json
//{ "datos": { "resultado": "ya_procesado" } }
//```
//**Verificación en base:**
//```sql
//SELECT stock FROM productos WHERE id = 1;
//-- EL MISMO valor que en el Caso 8: el stock no se devolvió dos veces
//```
//
//> Este caso no es un capricho: MercadoPago reintenta las notificaciones y puede mandar
//> varias por el mismo pago. Sin esta guarda, cada reintento devolvería el stock de nuevo.
//
//### Caso 10 — Monto manipulado
//**Precondición:** un pedido nuevo con pago en `pendiente`. Su total a pagar es, por ejemplo, 9612
//(9000 de productos y 612 de envío).
//**Request:** `POST /api/pagos/simular` → `{ "pedido_id": 5, "resultado": "approved", "monto": 1 }`
//(pagar solo los productos, `"monto": 9000`, tampoco alcanza: falta el envío)
//**Respuesta esperada:** `200 OK` con `"resultado": "monto_invalido"`
//**Verificación en base:**
//```sql
//SELECT estado, motivo_rechazo FROM pagos WHERE pedido_id = 5;
//-- fallido | El monto pagado (1) no coincide con el total del pedido (9612.00)
//SELECT estado FROM pedidos WHERE id = 5;
//-- cancelado   <- el pedido NO se libera pagando de menos
//```
//
//### Caso 11 — Pedido ya pagado
//**Precondición:** pedido 3 aprobado (Caso 7).
//**Request:** `POST /api/pedidos/3/pagar`
//**Respuesta esperada:** `409 Conflict`
//```json
//{ "datos": { "mensaje": "El pedido está en estado \"por_aceptar\" y ya no se puede pagar" } }
//```
//
//### Caso 12 — Resultado inválido
//**Request:** `POST /api/pagos/simular` → `{ "pedido_id": 3, "resultado": "cualquiera" }`
//**Respuesta esperada:** `400 Bad Request` → `resultado debe ser "approved" o "rejected"`
//
//---
//
//## GET /api/pedidos/:id/pago
//
//Hace falta porque el webhook es asincrónico: el cliente no sabe cuándo se acreditó.
//
//### Caso 13 — Consultar un pago propio
//**Request:** `GET /api/pedidos/3/pago`
//**Respuesta esperada:** `200 OK`
//```json
//{
//  "codigo": 200,
//  "estado": "exito",
//  "datos": {
//    "pago": {
//      "pedido_id": 3, "metodo": "mercadopago", "estado": "aprobado",
//      "monto": "9612.00", "referencia_externa": "MOCK-PAY-...",
//      "motivo_rechazo": null, "fecha_pago": "2026-09-09T20:50:29.000Z"
//    },
//    "pedido": {
//      "id": 3, "estado": "por_aceptar", "metodo_pago": "mercadopago",
//      "total": 9000, "costo_envio": 612, "total_a_pagar": 9612
//    }
//  }
//}
//```
//
//### Caso 14 — Pedido sin intento de pago
//**Precondición:** un pedido recién confirmado, al que nunca se le llamó `/pagar`.
//**Respuesta esperada:** `404 Not Found` → `"Todavía no se registró ningún intento de pago para este pedido"`
//
//---
//
//## POST /api/pagos/webhook
//
//Es el endpoint que llama MercadoPago. **Es público**: no pasa por `verificarToken` porque
//MercadoPago no tiene nuestro JWT. Lo autentica la firma `x-signature`.
//
//### Caso 15 — En modo mock
//**Request:** `POST /api/pagos/webhook` con body `{ "type": "payment", "data": { "id": "123" } }`
//**Respuesta esperada:** `200 OK`
//```json
//{ "datos": { "mensaje": "El backend está en MP_MODO=mock. Para simular un resultado usá POST /api/pagos/simular" } }
//```
//
//### Caso 16 — Firma inválida (requiere MP_MODO=sandbox)
//**Precondición:** `MP_MODO=sandbox` y `MP_WEBHOOK_SECRET` cargado.
//**Request:** `POST /api/pagos/webhook?data.id=123` con body `{ "type": "payment", "data": { "id": "123" } }`
//y **sin** header `x-signature` (o con uno inventado).
//**Respuesta esperada:** `401 Unauthorized` → `"Firma de la notificación inválida"`
//
//> Este caso es la prueba de seguridad importante del módulo. Sin la validación de firma,
//> cualquiera que supiera un `pedido_id` podría mandar una aprobación falsa y llevarse un
//> pedido sin pagarlo.
//
//---
//
//## Caso 17 — Error 500 forzado
//
//**Precondición:** apagar MySQL desde el panel de XAMPP.
//**Request:** `POST /api/pedidos/3/pagar`
//**Respuesta esperada:** `500 Internal Server Error`
//```json
//{ "codigo": 500, "estado": "error", "datos": { "mensaje": "Error interno del servidor" } }
//```
//Sirve para verificar que el `catch` hace `rollback` y libera la conexión.
//Volver a prender MySQL antes de seguir.
//
//---
//---
//
//# Medios de pago: tarjeta de crédito y efectivo (29/11)
//
//El cliente elige cómo pagar en el checkout: `POST /api/carrito/confirmar` acepta
//`{ "metodo_pago": "mercadopago" | "tarjeta_credito" | "efectivo" }` (sin decirlo, queda en
//`mercadopago`, como hasta ahora). Vale para todos los pedidos de esa confirmación.
//
//## Tarjeta de crédito
//
//### Caso 18 — Confirmar con tarjeta de crédito
//**Precondición:** un producto en el carrito de María.
//**Request:** `POST /api/carrito/confirmar` → `{ "metodo_pago": "tarjeta_credito" }`
//**Respuesta esperada:** `201 Created`, con `"metodo_pago": "tarjeta_credito"` y `"estado": "pago_espera"`.
//Después se paga igual que siempre (Casos 1 y 7): `POST /pedidos/:id/pagar` y `POST /pagos/simular`.
//**Verificación en base:**
//```sql
//SELECT metodo, estado, monto FROM pagos WHERE pedido_id = 6;
//-- tarjeta_credito | aprobado | 2712.00
//```
//
//> **El número de la tarjeta nunca pasa por este backend.** Con `MP_MODO=sandbox` la preferencia
//> de Checkout Pro lleva `payment_methods.excluded_payment_types` (débito, prepaga, ticket, cajero
//> y transferencia) y el cliente carga la tarjeta en la página de MercadoPago. No es un "solo
//> crédito" estricto: MercadoPago puede seguir ofreciendo el dinero en cuenta.
//
//### Caso 19 — Un medio de pago que no existe
//**Request:** `POST /api/carrito/confirmar` → `{ "metodo_pago": "bitcoin" }`
//**Respuesta esperada:** `400 Bad Request` → `metodo_pago tiene que ser uno de: mercadopago, tarjeta_credito, efectivo`.
//No se creó ningún pedido: el carrito sigue como estaba.
//
//## Efectivo
//
//### Caso 20 — Confirmar en efectivo: el pedido le llega directo al comercio
//**Precondición:** un producto en el carrito de María.
//**Request:** `POST /api/carrito/confirmar` → `{ "metodo_pago": "efectivo" }`
//**Respuesta esperada:** `201 Created`, con `"metodo_pago": "efectivo"`, `"estado": "por_aceptar"` y
//el mensaje `"Pedido confirmado: se paga en efectivo al recibirlo"`.
//**Verificación en base:**
//```sql
//SELECT metodo, estado, monto FROM pagos WHERE pedido_id = 7;
//-- efectivo | pendiente | 2712.00        <- lo que hay que cobrar al entregar
//SELECT detalle FROM auditoria_pedidos WHERE pedido_id = 7 ORDER BY id;
//-- Pedido creado en pago_espera
//-- pago_espera -> por_aceptar: se paga en efectivo al recibirlo
//```
//El cliente y el comercio reciben el aviso en ese momento (al comercio le dice "aceptalo para empezar a
//prepararlo. Se paga en efectivo al recibirlo"). Los repartidores no: se enteran recién cuando el comercio lo
//acepta y empieza a prepararlo (Caso 22b).
//
//### Caso 21 — Un pedido en efectivo no se paga online
//**Request:** `POST /api/pedidos/7/pagar`
//**Respuesta esperada:** `409 Conflict` → `"Este pedido se paga en efectivo cuando te lo entregan: no hay nada que pagar online"`
//**Request:** `POST /api/pagos/simular` → `{ "pedido_id": 7, "resultado": "approved" }` → también `409`.
//**Verificación en base:** el pago sigue en `pendiente`. Sin esta guarda, simular un pago aprobado
//"cobraba" el efectivo sin que nadie hubiera entregado nada.
//
//### Caso 22 — El cliente todavía lo puede cancelar (sin cancelarlo)
//**Request:** `GET /api/pedidos/7`
//**Respuesta esperada:** `"se_puede_cancelar": true` y `"segundos_para_cancelar"` de unos 300: un pedido en
//efectivo recién confirmado está en sus primeros minutos desde que le llegó al comercio. **No lo canceles
//acá**: los casos que siguen lo toman y lo entregan. La cancelación del cliente tiene su propia sección más
//abajo ("Cancelar un pedido en los primeros minutos").
//
//### Caso 22b — El comercio lo acepta y empieza a prepararlo (30/11)
//**Precondición:** el pedido 7 (Caso 20), por aceptar. Token de la librería.
//**Request:** `PATCH /api/comercios/pedidos/7/aceptar` → `200 OK`, `"estado": "aceptado"`.
//**Request:** `PATCH /api/comercios/pedidos/7/preparar` → `200 OK`, `"estado": "en_preparacion"`.
//Hasta acá ninguna repartidora lo ve: `GET /api/pedido/listar` (Lucía) no trae el 7 y
//`PATCH /api/pedido/asignar/7` da `409` (`El pedido está en estado "por_aceptar" y no se puede asignar`). Al
//empezar a preparar, los repartidores reciben el aviso "Nuevo pedido disponible… Se cobra en efectivo." y el
//pedido aparece en su lista. Los pasos fuera de orden dan `409`: preparar sin haber aceptado, aceptar dos
//veces, marcarlo listo (`/subir`) sin haber empezado a prepararlo. **Los casos que siguen dan por hecho este
//paso en cada pedido en efectivo, antes de que Lucía lo tome o de que la librería lo marque listo.**
//
//### Caso 23 — El repartidor ve cuánto cobrar
//**Precondición:** token de Lucía, en servicio, y el pedido 7 ya en preparación (Caso 22b).
//**Request:** `GET /api/pedido/listar`
//**Respuesta esperada:** el pedido 7 viene con `"metodo_pago": "efectivo"` y `"total_a_pagar": 2712`.
//`PATCH /api/pedido/asignar/7` y `GET /api/repartidor/entregas` traen los mismos campos.
//
//### Caso 24 — ENTREGABLE: al entregar, el efectivo se cobra
//**Precondición:** Lucía tomó el pedido 7 y María ve su código de entrega (`GET /api/pedidos/7`).
//**Request:** `PATCH /api/pedido/entrega/7` → `{ "codigoPedido": "<el código>" }`
//**Respuesta esperada:** `200 OK` con `"cobrado_en_efectivo": true`
//**Verificación en base:**
//```sql
//SELECT estado, fecha_pago FROM pagos WHERE pedido_id = 7;
//-- aprobado | 2026-11-29 ...
//```
//Con un pedido pagado online, `cobrado_en_efectivo` es `false` y no cambia nada.
//
//### Caso 25 — Un administrador lo cancela antes de entregarse
//**Precondición:** otro pedido en efectivo (Caso 20), todavía sin entregar. Token de admin.
//**Request:** `PATCH /api/admin/pedidos/8/cancelar` → `{ "motivo": "Prueba" }`
//**Respuesta esperada:** `200 OK` con `"reembolso_manual": false`: nadie cobró nada.
//**Verificación en base:**
//```sql
//SELECT estado, motivo_rechazo FROM pagos WHERE pedido_id = 8;
//-- fallido | El pedido se canceló antes de la entrega: no se cobró
//```
//
//---
//---
//
//# Propina para el repartidor (29/11)
//
//El cliente puede dejarle una propina al repartidor: `POST /api/carrito/confirmar` acepta
//`{ "propina": <entero de pesos, de 0 a 10000> }`. Se le suma a **cada pedido** de la compra (cada
//uno lo lleva un repartidor distinto) y va **entera al repartidor**. Sin decirla vale 0.
//
//**Cómo se calcula lo que se paga:** `total_a_pagar = total + costo_envio + propina`. `total` sigue
//siendo solo los productos (es lo que ve el comercio en sus ventas). **Los montos de los casos de
//arriba no cambian** porque sus pedidos no llevan propina. Con la propina de estos casos, un
//pedido de $2.100 con envío de $612 paga `2100 + 612 + 500 = 3212`.
//
//### Caso 26 — Confirmar con propina y pagar
//**Precondición:** un producto en el carrito de María.
//**Request:** `POST /api/carrito/confirmar` → `{ "metodo_pago": "mercadopago", "propina": 500 }`
//**Respuesta esperada:** `201 Created`, y el pedido trae `"propina": 500` y
//`"total_a_pagar": 3212` (`total` 2100 + `costo_envio` 612 + `propina` 500).
//**Request:** `POST /api/pedidos/:id/pagar` → `"pago": { "monto": 3212, ... }`. Con
//`MP_MODO=sandbox`, la preferencia lleva un ítem más: `Propina para el repartidor`, de una unidad.
//**Verificación en base:**
//```sql
//SELECT total, costo_envio, propina FROM pedidos WHERE id = 9;
//-- 2100.00 | 612.00 | 500.00
//SELECT monto FROM pagos WHERE pedido_id = 9;
//-- 3212.00
//```
//
//### Caso 27 — Pagar sin la propina no alcanza
//**Request:** `POST /api/pagos/simular` → `{ "pedido_id": 9, "resultado": "approved", "monto": 2712 }`
//**Respuesta esperada:** `200 OK` con `"resultado": "monto_invalido"`: el pedido se cancela y el stock
//vuelve. Con `MP_MODO=sandbox` es el mismo control que hace el webhook al consultar el monto real.
//Sin `monto`, el simulador paga lo que corresponde (3212) y se aprueba.
//
//### Caso 28 — Una propina que no vale
//**Precondición:** un producto en el carrito de María.
//**Request:** `POST /api/carrito/confirmar` → `{ "propina": -1 }`; también `1.5`, `"500"`, `null`,
//`true`, `[300]` y `10001`.
//**Respuesta esperada:** `400 Bad Request` → `propina tiene que ser un número entero de pesos, entre 0 y 10000`.
//**Verificación:** `GET /api/carrito/listar` sigue mostrando el producto: no se creó nada, y no se
//gastó una llamada a Mapbox (se valida antes de calcular las rutas). `0` y `10000` sí valen.
//
//### Caso 29 — En efectivo se da en mano, junto con el resto
//**Precondición:** un producto en el carrito de María.
//**Request:** `POST /api/carrito/confirmar` → `{ "metodo_pago": "efectivo", "propina": 300 }`
//**Respuesta esperada:** `201 Created`, `"propina": 300` y `"total_a_pagar": 3012`.
//**Verificación en base:**
//```sql
//SELECT metodo, estado, monto FROM pagos WHERE pedido_id = 10;
//-- efectivo | pendiente | 3012.00        <- incluye la propina
//```
//
//### Caso 30 — El repartidor la ve antes de tomar el pedido, y la cobra al entregar
//**Precondición:** token de Lucía, en servicio, y el pedido 10 ya aceptado y en preparación por la librería (Caso 22b).
//**Request:** `GET /api/pedido/listar`
//**Respuesta esperada:** el pedido 10 viene con `"propina": 300` y `"total_a_pagar": 3012`.
//`PATCH /api/pedido/asignar/10` y el `en_curso` de `GET /api/repartidor/entregas` traen lo mismo.
//Después de entregarlo (Caso 24), `GET /api/repartidor/entregas` suma 300 en `"resumen.propinas"`.
//Un pedido que se canceló **no** suma, aunque la repartidora lo haya tenido en camino.
//
//### Caso 31 — La venta del comercio no incluye ni el envío ni la propina
//**Precondición:** el pedido 10 entregado. Token de la librería.
//**Request:** `GET /api/comercio/ventas/10`
//**Respuesta esperada:** `"venta": { "total": 2100, ... }`: solo los productos.
//
//### Caso 32 — Los pedidos de antes no tienen propina
//**Request:** `GET /api/pedidos/2` (el de la semilla)
//**Respuesta esperada:** `"propina": 0` y `"total_a_pagar"` igual a `"total"`.
//
//---
//---
//
//# Cancelar un pedido en los primeros minutos (29/11)
//
//El cliente cancela su pedido en dos casos: **esperando el pago** (sin límite de tiempo, como siempre) y
//**ya en manos del comercio (por aceptar, aceptado o en preparación), durante los primeros minutos**
//(`CANCELACION_MINUTOS`, 5 por defecto), mientras ninguna repartidora lo tome y el comercio no lo marque
//listo. La ventana es `pedidos.cancelable_hasta`: la pone el backend cuando el pedido le llega al comercio
//(`por_aceptar`), tanto con el pago aprobado como en efectivo; aceptarlo o empezar a prepararlo no la renueva.
//Los pedidos de antes de la migración no tienen ventana (`NULL`).
//
//`GET /api/pedidos/:id` lo dice: `se_puede_cancelar` y `segundos_para_cancelar` (los que quedan, calculados
//por la base; `null` si el pedido no está en manos del comercio o no tiene ventana).
//
//### Caso 33 — Pagado online: se cancela y la devolución es manual
//**Precondición:** un pedido de María pagado y aprobado (Casos 1 y 7), por ejemplo el 12.
//**Request:** `GET /api/pedidos/12` → `"estado": "por_aceptar"`, `"se_puede_cancelar": true` y
//`"segundos_para_cancelar"` entre 1 y 300.
//**Request:** `PATCH /api/pedidos/12/cancelar` (token de María)
//**Respuesta esperada:** `200 OK`
//```json
//{ "mensaje": "Pedido cancelado. Te vamos a devolver $2712: lo gestiona el equipo de ATuPuerta",
//  "pedido": { "id": 12, "estado": "cancelado", "estado_anterior": "por_aceptar" },
//  "reembolso_manual": true }
//```
//**Verificación en base:**
//```sql
//SELECT estado, motivo_cancelacion FROM pedidos WHERE id = 12;
//-- cancelado | Cancelado por el cliente en los primeros 5 minutos
//SELECT estado, monto FROM pagos WHERE pedido_id = 12;
//-- aprobado | 2712.00        <- el pago sigue aprobado: es lo que pasó, y la devolución se hace a mano
//```
//**Avisos:** la librería recibe "El cliente canceló el pedido #12: no lo prepares. Los productos volvieron a
//tu stock." y los administradores, "El cliente canceló el pedido #12, que ya estaba pagado: hay que
//devolverle $2712 por MercadoPago." (`GET /api/notificaciones` con su token). El stock vuelve.
//
//### Caso 34 — En efectivo: nunca se cobró nada
//**Precondición:** un pedido de María en efectivo recién confirmado (Caso 20).
//**Request:** `PATCH /api/pedidos/13/cancelar` → `{ "motivo": "Me equivoqué de dirección" }` (el motivo es opcional)
//**Respuesta esperada:** `200 OK`, `"reembolso_manual": false`.
//**Verificación en base:**
//```sql
//SELECT estado, motivo_rechazo FROM pagos WHERE pedido_id = 13;
//-- fallido | El pedido se canceló antes de la entrega: no se cobró
//SELECT motivo_cancelacion FROM pedidos WHERE id = 13;
//-- Cancelado por el cliente: Me equivoqué de dirección
//```
//Los administradores **no** reciben aviso de devolución: no hay nada que devolver.
//
//### Caso 35 — Esperando el pago: como siempre
//**Precondición:** un pedido de María en `pago_espera`.
//**Request:** `GET /api/pedidos/14` → `"se_puede_cancelar": true` y `"segundos_para_cancelar": null` (no hay cuenta).
//**Request:** `PATCH /api/pedidos/14/cancelar`
//**Respuesta esperada:** `200 OK`, `"mensaje": "Pedido cancelado. Los productos volvieron al catálogo"` y
//`"reembolso_manual": false`. La librería no recibe ningún aviso: para ella el pedido nunca existió.
//
//### Caso 36 — Ya lo tomó una repartidora
//**Precondición:** un pedido en efectivo (Caso 20), que la librería aceptó y empezó a preparar (Caso 22b), y
//Lucía lo tomó (`PATCH /api/pedido/asignar/15`).
//**Request:** `PATCH /api/pedidos/15/cancelar`
//**Respuesta esperada:** `409 Conflict` → `"Un repartidor ya tomó tu pedido: para cancelarlo, hacé un reclamo"`.
//`GET /api/pedidos/15` ya no ofrece cancelar (`"se_puede_cancelar": false`).
//
//### Caso 37 — Ya lo dejó listo el comercio
//**Precondición:** un pedido en efectivo (Caso 20) que la librería aceptó, empezó a preparar (Caso 22b) y marcó
//listo (`PATCH /api/comercios/pedidos/16/subir`).
//**Request:** `PATCH /api/pedidos/16/cancelar`
//**Respuesta esperada:** `409 Conflict` → `El pedido está en estado "preparado". El comercio ya terminó de prepararlo, así que ya no se cancela desde acá: hacé un reclamo`.
//
//### Caso 38 — Pasó el plazo (se prueba a mano)
//Esperar 5 minutos de verdad no es práctico: se adelanta la ventana desde la base.
//**Precondición:** un pedido en efectivo recién confirmado (Caso 20), por ejemplo el 17.
//```sql
//UPDATE pedidos SET cancelable_hasta = NOW() - INTERVAL 1 SECOND WHERE id = 17;
//```
//**Request:** `GET /api/pedidos/17` → `"se_puede_cancelar": false` y `"segundos_para_cancelar": 0`.
//**Request:** `PATCH /api/pedidos/17/cancelar`
//**Respuesta esperada:** `409 Conflict` → `"Pasaron los 5 minutos que tenías para cancelarlo, así que ya no se cancela desde acá. Si tenés un problema, hacé un reclamo"`.
//El pedido sigue en `por_aceptar` y el stock no cambia. Con `CANCELACION_MINUTOS=10` en el `.env` (y el
//backend reiniciado), la ventana de los pedidos nuevos es de 10 minutos y el mensaje dice "Pasaron los 10 minutos".
//
//### Caso 39 — Un pedido de antes de la cancelación no tiene ventana
//**Request:** `PATCH /api/pedidos/3/cancelar` (el 3 de la semilla: pagado, en preparación y sin repartidora, con
//`cancelable_hasta` en `NULL`)
//**Respuesta esperada:** `409 Conflict` → "Pasaron los 5 minutos...". Antes de probarlo, `GET /api/pedidos/3`
//da `"se_puede_cancelar": false` y `"segundos_para_cancelar": null`. Sigue en `en_preparacion`.
//
//### Caso 40 — Cancelar justo cuando una repartidora lo toma (a mano, con dos pestañas)
//**Precondición:** un pedido en efectivo (Caso 20) que la librería ya aceptó y empezó a preparar (Caso 22b),
//Lucía en servicio. (Antes de eso Lucía no lo ve y tomarlo da siempre `409`.)
//Mandar `PATCH /api/pedidos/18/cancelar` (María) y `PATCH /api/pedido/asignar/18` (Lucía) casi a la vez
//(por ejemplo con dos pestañas de Postman o con `Promise.all` en la consola del navegador).
//**Respuesta esperada:** **una sola** da `200 OK` y la otra `409`, nunca `500`. Si gana la cancelación: el pedido
//queda `cancelado`, sin repartidora, Lucía sigue disponible y el stock vuelve. Si gana Lucía: el pedido
//queda `en_camino` y la cancelación dio `409`. `prueba-flujos.js` hace esto cuatro veces en su sección
//"Cancelación del cliente".
//
//### Caso 41 — Cancelar estando aceptado, y cancelar justo cuando el comercio lo acepta (30/11)
//**Precondición:** un pedido en efectivo recién confirmado (Caso 20), con sesión de María y de la librería.
//**Request:** `PATCH /api/comercios/pedidos/19/aceptar` (librería) y después `PATCH /api/pedidos/19/cancelar` (María).
//**Respuesta esperada:** `200 OK` con `"estado_anterior": "aceptado"` y `"reembolso_manual": false`: aceptado también
//se cancela dentro del plazo. La librería recibe "no lo prepares", y desde ahí `PATCH .../19/preparar` da `409`.
//**A la vez:** mandar `PATCH /api/comercios/pedidos/20/aceptar` y `PATCH /api/pedidos/20/cancelar` casi juntos. Nunca
//da `500`: cancelar termina siempre en `200` y aceptar da `200` si llegó primero o `409` si ya estaba cancelado. El
//pedido queda `cancelado` y el stock vuelve. `prueba-flujos.js` lo hace tres veces en su sección "El comercio
//acepta y prepara (30/11)".
//
//---
//---
//
//# Probar contra el sandbox real de MercadoPago
//
//Todo lo anterior corre sin cuenta ni internet. Para probar la integración de verdad:
//
//## 1. Crear la aplicación
//
//1. Crear cuenta en MercadoPago Argentina (una personal sirve).
//2. Panel de desarrolladores → **Tus integraciones** → **Crear aplicación**.
//   - Solución de pago: **pagos online**
//   - Producto: **Checkout Pro**
//3. En la aplicación, sección **Credenciales de prueba**: copiar el access token
//   (empieza con `TEST-`) a `MP_ACCESS_TOKEN`.
//4. Crear **usuarios de prueba** (uno vendedor y uno comprador). Con el comprador se paga.
//
//No cuesta nada: las credenciales de prueba simulan transacciones sin dinero real y no
//piden tarjeta ni activación.
//
//## 2. Exponer el backend
//
//MercadoPago tiene que poder llegar al webhook, y `localhost` no le sirve:
//
//```bash
//ngrok http 4000
//```
//
//La URL que devuelve va en `URL_PUBLICA`. En el plan gratuito **cambia cada vez que
//reiniciás ngrok**, así que hay que actualizar el `.env` y la configuración del webhook
//cada vez.
//
//En la configuración de la aplicación en MercadoPago, registrar la URL de notificaciones:
//```
//<URL_PUBLICA>/api/pagos/webhook
//```
//y copiar la **clave secreta** que genera a `MP_WEBHOOK_SECRET`.
//
//## 3. Cambiar el modo y reiniciar
//
//```
//MP_MODO=sandbox
//```
//Reiniciar el servidor para que tome el `.env`.
//
//## 4. Pagar
//
//`POST /api/pedidos/:id/pagar` ahora devuelve un `url_pago` de MercadoPago
//(el `sandbox_init_point`). Abrirlo en el navegador y pagar con una tarjeta de prueba.
//
//El resultado se fuerza con el **nombre del titular**:
//
//| Titular | Resultado |
//|---|---|
//| `APRO` | aprobado |
//| `FUND` | rechazado por fondos insuficientes |
//| `SECU` | rechazado por código de seguridad inválido |
//| `EXPI` | rechazado por fecha de vencimiento |
//
//Tarjeta Mastercard de prueba: `5031 7557 3453 0604`, cualquier CVV de 3 dígitos y
//vencimiento futuro.
//
//Después de pagar, el webhook llega solo. Verificar en el log de `morgan` que aparezca
//`POST /api/pagos/webhook 200` y correr los mismos `SELECT` de los Casos 7 y 8.
//
//> Si el webhook no llega: revisar que ngrok esté corriendo, que `URL_PUBLICA` coincida
//> con la URL actual de ngrok y que la URL esté registrada en el panel de MercadoPago.
//
//---
//
//## Checklist rápido antes de correr esta guía
//
//- [ ] XAMPP con MySQL prendido
//- [ ] `npm install` corrido (tiene que estar el paquete `mercadopago`)
//- [ ] `.env` con `MP_MODO=mock` para los casos 1 a 15
//- [ ] Servidor levantado con `npm run dev` sin errores
//- [ ] Token de `juan.perez@test.com` en el header `Authorization`, con o sin `Bearer`
//- [ ] Stock del producto anotado antes de empezar, para poder comparar
//- [ ] Para los casos 16 y 17 en adelante: `MP_MODO=sandbox`, ngrok corriendo y
//      credenciales cargadas
