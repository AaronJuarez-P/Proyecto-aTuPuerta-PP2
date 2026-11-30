//# Guía de pruebas Postman — Horario de atención
//
//Cubre las franjas de atención de un comercio (`GET` y `PUT /api/comercio/horarios`) y lo que cambia
//con ellas: el catálogo (`abierto_ahora`, `estado_horario`, el filtro `abiertos` y el orden), el detalle
//del comercio y el carrito (un comercio cerrado no recibe pedidos). En la colección están en
//"02 · Perfil" (el `GET` y el `PUT` del horario) y en "03 · Catálogo" (los filtros).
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
//- **El horario lo carga el comercio.** `GET` y `PUT /api/comercio/horarios` pasan por
//  `verificarToken` → `verificarRol('comercio')` → `resolverComercio`: sin token da `401`, y con el de un
//  cliente, un repartidor o un administrador, `403`. El comercio sale de la sesión, nunca del body.
//- **Una franja es `{ "dia": 1, "abre": "09:00", "cierra": "13:00" }`**: `dia` de 1 (lunes) a 7 (domingo),
//  horas `HH:MM`. `abre` va de 00:00 a 23:59 y `cierra`, de 00:01 a 24:00. La apertura entra y el cierre
//  no: de 09:00 a 13:00 está abierto a las 09:00:00 y cerrado a las 13:00:00.
//- **Hasta dos franjas por día**, que pueden tocarse pero no superponerse. **No cruzan la medianoche**:
//  de 20 a 2 se carga como 20:00–24:00 y 00:00–02:00 del día siguiente.
//- **Sin franjas, el comercio queda como siempre**: `abierto_ahora` y `estado_horario` valen `null`, sin
//  cartel, y se le puede pedir en cualquier momento. **La semilla no trae franjas.**
//- **La hora es la de Argentina** (`ZONA_HORARIA`, por defecto `America/Argentina/Buenos_Aires`), no la del
//  servidor ni la de la base.
//- **Cuentas de la semilla** (todas con `Test1234!`): la librería (comercio 2, `{{token_libreria}}`), la
//  ferretería (comercio 1, `{{token_ferreteria}}`) y María (cliente, `{{token_maria}}`).
//- **Al terminar, dejá a los dos comercios sin horario** (Caso 17): con franjas cargadas, el resto de las
//  guías (y `prueba-flujos.js`) fallaría según el día y la hora.
//
//---
//---
//
//# Cargar el horario
//
//## GET y PUT /api/comercio/horarios
//
//### Caso 1 — Sin franjas
//**Request:** `GET /api/comercio/horarios`, con `{{token_libreria}}`.
//**Respuesta esperada:** `200 OK`
//```json
//{ "franjas": [], "estado": { "abierto": null, "texto": null } }
//```
//
//### Caso 2 — "Siempre abierta": los siete días de 00:00 a 24:00
//**Request:** `PUT /api/comercio/horarios`
//```json
//{ "franjas": [
//  { "dia": 1, "abre": "00:00", "cierra": "24:00" }, { "dia": 2, "abre": "00:00", "cierra": "24:00" },
//  { "dia": 3, "abre": "00:00", "cierra": "24:00" }, { "dia": 4, "abre": "00:00", "cierra": "24:00" },
//  { "dia": 5, "abre": "00:00", "cierra": "24:00" }, { "dia": 6, "abre": "00:00", "cierra": "24:00" },
//  { "dia": 7, "abre": "00:00", "cierra": "24:00" }
//] }
//```
//**Respuesta esperada:** `200 OK`, `"mensaje": "Guardaste el horario"`, las siete franjas y
//`"estado": { "abierto": true, "texto": "Abierto · cierra a la medianoche" }`.
//**Verificación en base:**
//```sql
//SELECT dia_semana, abre, cierra FROM horarios_comercio WHERE comercio_id = 2 ORDER BY dia_semana;
//-- 7 filas: 1..7, 00:00:00, 24:00:00
//```
//
//### Caso 3 — "Cerrada hoy": una sola franja, dentro de tres días
//**Precondición:** averiguar el día de hoy en Argentina (1 = lunes ... 7 = domingo) y sumarle 3, dando la
//vuelta a la semana (si hoy es 5, viernes, la franja es del día 1, lunes).
//**Request:** `PUT /api/comercio/horarios` con `{ "franjas": [{ "dia": <hoy + 3>, "abre": "10:00", "cierra": "12:00" }] }`
//**Respuesta esperada:** `200 OK`, **una sola** franja (guardar **reemplaza** lo de antes, no suma) y
//`"estado": { "abierto": false, "texto": "Abre el jueves a las 10:00" }` (el día de la semana que corresponda).
//
//### Caso 4 — Un horario cortado (la siesta)
//**Request:** `PUT /api/comercio/horarios`, lunes a viernes de 09:00 a 13:00 y de 17:00 a 21:00.
//**Respuesta esperada:** `200 OK`. Según la hora de ahora, `estado.texto` es "Abierto · cierra a las 13:00",
//"Abre hoy a las 17:00", "Abierto · cierra a las 21:00", "Abre mañana a las 09:00" o "Abre el lunes a las 09:00".
//
//### Caso 5 — Franjas que se tocan y cierre a la medianoche
//**Request:** `PUT /api/comercio/horarios` con `[{ "dia": 3, "abre": "09:00", "cierra": "13:00" }, { "dia": 3, "abre": "13:00", "cierra": "24:00" }]`
//**Respuesta esperada:** `200 OK`: se tocan a las 13:00 pero no se superponen, y no hay hueco: a las 13:00:00 está
//abierto. Un miércoles a las 23:59:59 todavía está abierto, y el jueves a las 00:00:00 ya no (las franjas
//no cruzan la medianoche).
//
//### Caso 6 — Dejar al comercio sin horario
//**Request:** `PUT /api/comercio/horarios` con `{ "franjas": [] }`
//**Respuesta esperada:** `200 OK`, `"franjas": []` y `"estado": { "abierto": null, "texto": null }`.
//
//---
//
//# Lo que no vale (siempre `400`, y no cambia nada)
//
//### Caso 7 — Datos que no sirven
//**Request:** `PUT /api/comercio/horarios` con cada uno de estos cuerpos:
//
//| Cuerpo | Mensaje |
//|---|---|
//| `{}` o `{ "franjas": "lunes de 9 a 13" }` | "franjas tiene que ser una lista de franjas (puede estar vacía)" |
//| una franja con `"dia": 0` o `8`, `1.5` o `"1"` | "La franja 1 tiene un día que no existe: tiene que ser un número del 1 (lunes) al 7 (domingo)" |
//| `"abre": "25:00"`, `"24:00"`, `"9:00"` o `"09:00:00"` | "La franja del lunes tiene una hora de apertura que no vale: tiene que ser HH:MM, de 00:00 a 23:59" |
//| `"cierra": "24:30"`, `"25:00"` o `"00:00"` | "La franja del lunes tiene una hora de cierre que no vale: tiene que ser HH:MM, de 00:01 a 24:00" |
//| `"abre": "20:00"` y `"cierra": "02:00"` (o iguales) | "La franja del lunes abre a las 20:00 y cierra a las 02:00: tiene que cerrar después de abrir. Si atendés hasta pasada la medianoche, cargala en dos partes: ..." |
//| dos franjas del mismo día que se pisan | "El martes tiene dos franjas que se superponen" |
//| tres franjas el mismo día | "El jueves tiene más de dos franjas: el máximo son dos por día" |
//
//**Verificación:** `GET /api/comercio/horarios` sigue devolviendo lo que había antes del `PUT`.
//
//---
//---
//
//# Lo que ven los clientes
//
//### Caso 8 — El detalle del comercio
//**Request:** `GET /api/comercios/2` (con la librería "cerrada hoy", Caso 3).
//**Respuesta esperada:** `200 OK`, y `comercio` trae `"abierto_ahora": false`, `"estado_horario": "Abre el jueves a las 10:00"` y
//`"horarios": [{ "dia": 4, "abre": "10:00", "cierra": "12:00" }]`. `horario_atencion` (el texto libre) sigue ahí.
//Con el horario del Caso 2, `abierto_ahora` es `true`; sin franjas (Caso 6), `null` y `horarios` vacío.
//
//### Caso 9 — El catálogo: la cerrada al final
//**Precondición:** la librería "cerrada hoy" (Caso 3) y la ferretería "siempre abierta" (el mismo cuerpo del Caso 2,
//con `{{token_ferreteria}}`).
//**Request:** `GET /api/comercios`
//**Respuesta esperada:** primero la ferretería y después la librería, **aunque la librería esté mejor calificada**:
//`recomendados` manda al final a los cerrados ahora. Cada uno trae `abierto_ahora` y `estado_horario`.
//**Request:** `GET /api/comercios?orden=nombre` → alfabético, sin mirar el horario.
//
//### Caso 10 — `abiertos=1`
//**Request:** `GET /api/comercios?abiertos=1`
//**Respuesta esperada:** solo la ferretería, con `"paginacion": { "total": 1 }`. Un comercio **sin horario no pasa**
//este filtro: no se sabe si está abierto.
//Combinado con la paginación, el total cuenta lo mismo que la lista: `?abiertos=1&limite=1&pagina=2` da una lista
//vacía y `total: 1`. También anda con `GET /api/favoritos?abiertos=1` y con los demás filtros (`categoria`, `buscar`,
//`calificacion_min`).
//**Request:** `GET /api/comercios?abiertos=0` (también `2`, `true`, `si`)
//**Respuesta esperada:** `400 Bad Request` → `"abiertos solo puede valer 1"`.
//
//---
//---
//
//# El carrito con un comercio cerrado
//
//### Caso 11 — Se puede armar el carrito, y avisa
//**Precondición:** la librería "cerrada hoy" (Caso 3).
//**Request:** `POST /api/carrito/agregar` → `{ "id_producto": 4, "cantidad": 1 }` (con `{{token_maria}}`)
//**Respuesta esperada:** `201 Created`: un comercio cerrado se puede mirar y se puede dejar su pedido armado.
//**Request:** `GET /api/carrito/listar` → el grupo de la librería trae `"abierto_ahora": false` y
//`"estado_horario": "Abre el jueves a las 10:00"`.
//**Request:** `POST /api/carrito/envio` → `200 OK`: cotizar el envío no se bloquea.
//
//### Caso 12 — Confirmar da 409
//**Request:** `POST /api/carrito/confirmar`
//**Respuesta esperada:** `409 Conflict`
//```json
//{ "mensaje": "Librería del Sur está cerrado ahora (abre el jueves a las 10:00). Podés dejar sus productos en el carrito y confirmar cuando abra, o sacarlos.",
//  "comercios_cerrados": [{ "comercio_id": 2, "comercio_nombre": "Librería del Sur", "estado_horario": "Abre el jueves a las 10:00" }] }
//```
//**Verificación:** no se creó ningún pedido y el stock no cambió (se corta antes de la transacción): `GET /api/carrito/listar` sigue
//teniendo el producto, y `SELECT COUNT(*) FROM pedidos WHERE cliente_id = 2;` da lo mismo que antes. Pasa igual con
//`{ "metodo_pago": "efectivo", "propina": 500 }`. Con dos comercios cerrados, el mensaje nombra a los dos.
//
//### Caso 13 — Un comercio sin franjas nunca está cerrado
//**Precondición:** la librería sin horario (Caso 6).
//**Request:** `POST /api/carrito/confirmar` → `201 Created`.
//
//### Caso 14 — Un pedido que ya existe sigue su curso aunque el comercio cierre
//**Precondición:** la librería "siempre abierta" (Caso 2) y un pedido de María confirmado y esperando el pago.
//Después, la librería carga "cerrada hoy" (Caso 3).
//**Request:** `POST /api/pedidos/:id/pagar` → `201`, y `POST /api/pagos/simular` con `"approved"` → `200`, `"resultado": "aprobado"`.
//El pedido le llega al comercio (`por_aceptar`) aunque esté cerrado: el horario solo mira al **confirmar** el carrito.
//
//---
//---
//
//# La zona horaria
//
//### Caso 15 — Siempre con la hora de Argentina (a mano)
//El día y la hora de "ahora" los calcula el backend con `Intl` en `ZONA_HORARIA`, no con `NOW()` de la base ni con la
//zona de la máquina. Para comprobarlo:
//
//1. Con la librería con una franja que contiene la hora de ahora en Argentina (por ejemplo, de una hora antes a una
//   hora después, el día de hoy), `GET /api/comercios/2` da `"abierto_ahora": true`.
//2. Reiniciar el backend con otra zona de proceso, por ejemplo `TZ=Pacific/Kiritimati` (en PowerShell:
//   `$env:TZ = "Pacific/Kiritimati"; npm run dev`). El resultado **no cambia**: sigue abierto.
//3. Poner `ZONA_HORARIA=Asia/Tokyo` en el `.env` y reiniciar: ahora "ahora" es la hora de Tokio, y la misma franja
//   da `"abierto_ahora": false`. Un valor que no es una zona (`Marte/Olimpo`) avisa por la consola del backend y usa la de
//   Argentina.
//
//`scripts/prueba-horarios.js` prueba lo mismo con instantes fijos cerca de la medianoche: el domingo a las 23:30 en
//Argentina ya es lunes a las 02:30 en UTC, y el backend tiene que decir domingo.
//
//---
//
//### Caso 16 — Guardar dos veces a la vez
//Dos `PUT` casi simultáneos del mismo comercio (por ejemplo, desde dos pestañas) no pueden dar `500` ni dejar filas
//mezcladas: el segundo espera al primero (el backend bloquea la fila del comercio) y gana el último. Después,
//`SELECT * FROM horarios_comercio WHERE comercio_id = 2;` tiene **exactamente** las franjas de uno de los dos.
//
//### Caso 17 — Dejar todo limpio
//**Request:** `PUT /api/comercio/horarios` con `{ "franjas": [] }`, una vez con `{{token_libreria}}` y otra con
//`{{token_ferreteria}}`. Si quedó un producto de la librería en el carrito de María: `DELETE /api/carrito/4`.
