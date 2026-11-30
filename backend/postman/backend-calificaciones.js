//# Guía de pruebas Postman — Calificaciones de los pedidos
//
//Cubre calificar un pedido entregado y todo lo que se ve después: el detalle del pedido, el
//catálogo, las opiniones de un comercio y los perfiles del comercio y del repartidor. En la
//colección está en la carpeta "17 · Calificaciones" (14 requests), que arma su propio pedido,
//lo entrega y lo califica.
//
//Base URL local: `http://localhost:4000/api`.
//
//Las respuestas siguen el formato uniforme del proyecto:
//```json
//{ "codigo": 0, "estado": "", "datos": {} }
//```
//
//---
//
//## Reglas que valen para todos
//
//- **Solo califica un cliente, y solo un pedido ENTREGADO.** Cadena de middlewares:
//  `verificarToken` → `verificarRol('cliente')` → `resolverCliente`.
//- **Una calificación por pedido, y no se edita ni se borra.** Se puede dejar en cualquier momento
//  después de la entrega: el aviso de "pedido entregado" invita a hacerlo.
//- **Los puntajes** son números enteros de 1 a 5, y tienen que ser `number` en el JSON: `"5"` (texto)
//  da `400`. `puntaje_comercio` es obligatorio; `puntaje_repartidor` es opcional (puede faltar o venir
//  en `null`).
//- **El comentario** es opcional, de hasta 300 caracteres. Se recorta, y uno en blanco se guarda como
//  `NULL`. Es público y se firma con el nombre y la inicial del apellido ("María G."), nunca con el
//  correo.
//- **Cuentas de la semilla:** María es la cliente 2, Lucía la repartidora 2 y la librería el comercio
//  2. Todas con la contraseña `Test1234!`.
//
//---
//---
//
//# Armar un pedido entregado
//
//Los pasos 1 a 5 y el 7 de la carpeta. No se prueba nada nuevo: solo dejan un pedido de la librería,
//en efectivo, en camino con su código (pasos 1 a 5) y entregado (paso 7).
//
//**Precondición:** Lucía sin ningún pedido en curso. Con la base recién importada es así. Si venís de
//las carpetas 08 y 09 con un pedido a medias, entregalo antes o reimportá `scripts/aTuPuerta.sql`;
//si no, el paso 4 da `409` y los siguientes también.
//
//| Paso | Request | Qué hace |
//|---|---|---|
//| 1 | `POST /api/carrito/agregar` `{ "id_producto": 4, "cantidad": 1 }` (María) | Un cuaderno de la librería |
//| 2 | `POST /api/carrito/confirmar` `{ "metodo_pago": "efectivo" }` (María) | Con efectivo el pedido sale directo a preparación. Guarda el id en `{{pedido_calificar}}` |
//| 3 | `PATCH /api/repartidor/disponibilidad` `{ "disponible": true }` (Lucía) | Entra en servicio |
//| 4 | `PATCH /api/pedido/asignar/{{pedido_calificar}}` (Lucía) | Toma el pedido |
//| 5 | `GET /api/pedidos/{{pedido_calificar}}` (María) | Lee el código de entrega y lo guarda en `{{codigo_calificar}}` |
//| 7 | `PATCH /api/pedido/entrega/{{pedido_calificar}}` `{ "codigoPedido": "{{codigo_calificar}}" }` (Lucía) | Lo entrega |
//
//---
//---
//
//# Calificar
//
//## POST /api/pedidos/:id/calificacion
//
//Body: `{ "puntaje_comercio": 5, "puntaje_repartidor": 4, "comentario": "Llegó rapidísimo" }`
//
//### Caso 1 — Antes de la entrega (paso 6)
//**Precondición:** el pedido en camino (después del paso 5 y antes del 7).
//**Request:** `POST /api/pedidos/{{pedido_calificar}}/calificacion` con `{ "puntaje_comercio": 5 }`.
//**Respuesta esperada:** `409 Conflict`, `"Solo se puede calificar un pedido entregado"`.
//En `GET /api/pedidos/{{pedido_calificar}}`, `se_puede_calificar` es `false` y `calificacion` es `null`.
//
//### Caso 2 — Datos inválidos (paso 8)
//**Precondición:** el pedido ya entregado (paso 7).
//**Respuesta esperada:** `400 Bad Request` con cada uno de estos bodies, y no se guarda nada:
//
//| Body | Por qué |
//|---|---|
//| `{}` o `{ "puntaje_comercio": null }` | `puntaje_comercio` es obligatorio |
//| `{ "puntaje_comercio": 0 }` o `6` | Fuera del rango de 1 a 5 |
//| `{ "puntaje_comercio": 4.5 }` | Tiene que ser entero |
//| `{ "puntaje_comercio": "5" }` | Tiene que ser un número, no un texto |
//| `{ "puntaje_comercio": 5, "puntaje_repartidor": 7 }` | El del repartidor es opcional, pero si viene, vale igual |
//| `{ "puntaje_comercio": 5, "comentario": "<301 caracteres>" }` | El comentario no pasa de 300 |
//| `{ "puntaje_comercio": 5, "comentario": 123 }` | El comentario es un texto |
//
//El pedido sigue sin calificación: se puede probar el caso 3 después.
//
//### Caso 3 — Calificar (paso 9)
//**Request:** `{ "puntaje_comercio": 5, "puntaje_repartidor": 4, "comentario": "Llegó rapidísimo" }`.
//**Respuesta esperada:** `201 Created`, con `"¡Gracias por calificar!"` y
//`calificacion: { id, pedido_id, puntaje_comercio: 5, puntaje_repartidor: 4, comentario, created_at }`.
//**Verificación en base:** `SELECT * FROM calificaciones WHERE pedido_id = <id>;` trae una sola fila, con
//`cliente_id = 2`, `comercio_id = 2` y `repartidor_id = 2`: el comercio y el repartidor se copiaron del
//pedido, no vinieron en el body.
//
//Variantes que también dan `201`: solo `{ "puntaje_comercio": 3 }` (sin repartidor ni comentario: quedan
//en `NULL`), y un comentario con espacios de más (`"  Muy bien  "` se guarda como `"Muy bien"`). Con
//`"comentario": "   "` se guarda `NULL`, no un texto vacío.
//
//### Caso 4 — Calificarlo otra vez (paso 10)
//**Request:** el mismo del caso 3, o con otros puntajes.
//**Respuesta esperada:** `409 Conflict`, `"Ya calificaste este pedido"`.
//
//> Es lo mismo que pasa con un doble clic. La tabla tiene `UNIQUE (pedido_id)` y la calificación se
//> guarda con un solo `INSERT … SELECT`: de dos envíos a la vez, uno inserta y el otro recibe
//> `ER_DUP_ENTRY`, que se contesta `409`. Nunca hay dos filas ni un `500`. Desde Postman no se puede
//> mandar dos pedidos exactamente a la vez; `prueba-flujos.js` lo prueba con `Promise.all`.
//
//### Caso 5 — Quién puede
//| Request | Respuesta |
//|---|---|
//| Sin `Authorization` | `401`, `"Token no proporcionado"` |
//| Con `{{token_libreria}}` o `{{token_lucia}}` | `403`: solo un cliente califica |
//| Con `{{token_juan}}` sobre el pedido de María | `403`, `"Ese pedido no es tuyo"` |
//| `POST /api/pedidos/999999/calificacion` | `404`, `"Pedido no encontrado"` |
//| `POST /api/pedidos/abc/calificacion` | `400`, `"El id del pedido no es válido"` |
//
//---
//---
//
//# Lo que se ve después
//
//### Caso 6 — El detalle y el historial del pedido (paso 11)
//**Request:** `GET /api/pedidos/{{pedido_calificar}}` con `{{token_maria}}`.
//**Respuesta esperada:** `datos.pedido.calificacion` trae `puntaje_comercio`, `puntaje_repartidor`,
//`comentario` y `created_at`, y `se_puede_calificar` es `false`. Antes de calificar, `calificacion` es
//`null` y `se_puede_calificar`, `true` (solo en un pedido entregado).
//**Request:** `GET /api/pedidos`. Cada pedido trae `calificado`: `true` o `false`.
//
//### Caso 7 — Las estrellas del comercio
//**Request:** `GET /api/comercios/2` (público).
//**Respuesta esperada:** `datos.comercio.calificacion = { promedio, cantidad }`. Con la calificación del
//caso 3, `{ promedio: 5, cantidad: 1 }`. El promedio va con un decimal, y sin calificaciones es
//`null` (no `0`): la ferretería, que no tiene ninguna, da `{ promedio: null, cantidad: 0 }`.
//**Request:** `GET /api/comercios` y `GET /api/favoritos` (con `{{token_maria}}`).
//**Respuesta esperada:** cada comercio trae `calificacion_promedio` y `calificacion_cantidad`.
//
//### Caso 8 — Las opiniones de un comercio (paso 12)
//**Request:** `GET /api/comercios/2/calificaciones?pagina=1&limite=5` (público: sin token).
//**Respuesta esperada:** `200 OK`:
//```json
//{
//  "resumen": { "promedio": 5, "cantidad": 1 },
//  "calificaciones": [
//    { "puntaje": 5, "comentario": "Llegó rapidísimo", "autor": "María G.", "created_at": "..." }
//  ],
//  "paginacion": { "pagina": 1, "limite": 5, "total": 1 }
//}
//```
//- Trae **solo las que tienen comentario**, las más nuevas primero. `resumen` cuenta todas, y
//  `paginacion.total` cuenta las del listado.
//- **El autor es el nombre y la inicial del apellido**: "María Gómez" → "María G.". En ninguna parte de
//  la respuesta aparece un correo. Un nombre con `@` (alguien que escribió su correo en el campo del
//  nombre) sale como `"Cliente"`.
//- `GET /api/comercios/999999/calificaciones` da `404`, `"Comercio no encontrado"` (también uno dado de
//  baja), y `/api/comercios/abc/calificaciones`, `400`.
//
//### Caso 9 — El comercio y la repartidora ven la suya (pasos 13 y 14)
//**Request:** `GET /api/comercio/perfil` con `{{token_libreria}}`.
//**Respuesta esperada:** `datos.comercio.calificacion = { promedio, cantidad }`.
//**Request:** `GET /api/repartidor/perfil` con `{{token_lucia}}`.
//**Respuesta esperada:** `datos.repartidor.calificacion = { promedio, cantidad }`, calculado solo sobre
//`puntaje_repartidor`. Con el caso 3, `{ promedio: 4, cantidad: 1 }`. Calificar solo al comercio (sin
//`puntaje_repartidor`) no le suma ni le resta nada a ella.
//
//---
//
//## Para dejar la base como estaba
//
//Las calificaciones no se pueden borrar por la API. Para volver a probar desde cero, reimportar
//`scripts/aTuPuerta.sql` o, desde phpMyAdmin, `DELETE FROM calificaciones;`. Para una base que ya tiene
//datos, `scripts/migraciones/20261129_calificaciones.sql` crea la tabla sin borrar nada.
