//# Guía de pruebas Postman — Comercios favoritos
//
//Cubre guardar y sacar comercios de favoritos y listarlos. En la colección están en la carpeta
//"16 · Favoritos", que usa el token de María (`{{token_maria}}`) y la deja sin favoritos al terminar.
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
//- **Solo clientes.** Cadena de middlewares: `verificarToken` → `verificarRol('cliente')` →
//  `resolverCliente`. Sin token da `401`, y con el token de un comercio, un repartidor o un
//  administrador, `403`.
//- **El cliente sale de la sesión**, nunca de la URL ni del body: no hay forma de leer ni de tocar
//  los favoritos de otro.
//- **Cuentas de la semilla:** María es el cliente 2 (`maria.gomez@test.com`) y Juan el cliente 1.
//  Los comercios son la ferretería (id 1) y la librería (id 2). Todas con la contraseña `Test1234!`.
//- **Un comercio dado de baja** sale de los favoritos sin que se borre la fila, y vuelve si lo
//  reactivan.
//
//---
//---
//
//# Guardar y sacar
//
//## PUT /api/favoritos/:comercioId
//
//Idempotente: guardar un comercio que ya estaba también anda.
//
//### Caso 1 — Guardar la librería
//**Request:** `PUT /api/favoritos/2`, con `Authorization: {{token_maria}}`.
//**Respuesta esperada:** `201 Created`, con `"Guardaste Librería del Sur en tus favoritos"` y
//`comercio_id: 2`.
//**Verificación en base:** `SELECT * FROM favoritos WHERE cliente_id = 2;` trae una sola fila,
//con `comercio_id = 2`.
//
//### Caso 2 — Guardarla otra vez
//**Request:** el mismo del caso 1.
//**Respuesta esperada:** `200 OK`, con `"Librería del Sur ya estaba en tus favoritos"`.
//> La clave primaria es `(cliente_id, comercio_id)`: el `INSERT IGNORE` no inserta nada si el par ya
//> estaba, y por eso la respuesta es `200` y no `201`. En la base sigue habiendo una sola fila.
//
//### Caso 3 — Un comercio que no existe
//**Request:** `PUT /api/favoritos/999999`.
//**Respuesta esperada:** `404 Not Found`, `"Comercio no encontrado"`.
//
//### Caso 4 — Un id que no es un número
//**Request:** `PUT /api/favoritos/abc`.
//**Respuesta esperada:** `400 Bad Request`, `"El id del comercio debe ser un número válido"`.
//
//### Caso 5 — Un comercio dado de baja no se puede guardar
//**Precondición:** el administrador suspendió la ferretería:
//`PATCH /api/admin/comercios/1/estado` con `{ "activo": false }` y `{{token_admin}}`.
//(La librería no sirve para esto: tiene el pedido 3 en preparación y suspenderla da `409`.)
//**Request:** `PUT /api/favoritos/1`.
//**Respuesta esperada:** `404 Not Found`, `"Comercio no encontrado"`: se contesta igual que
//`GET /api/comercios/:id`. Para seguir, reactivarla con `{ "activo": true }`.
//
//## DELETE /api/favoritos/:comercioId
//
//### Caso 6 — Sacar la librería
//**Request:** `DELETE /api/favoritos/2`.
//**Respuesta esperada:** `200 OK`, `"Sacaste el comercio de tus favoritos"`.
//**Verificación en base:** ya no hay fila con `cliente_id = 2` y `comercio_id = 2`.
//
//### Caso 7 — Sacarla otra vez
//**Request:** el mismo del caso 6.
//**Respuesta esperada:** `200 OK`, igual que si hubiera estado. A quien lo saca no le importa si
//ya no estaba: lo que importa es que después no está.
//
//---
//---
//
//# Listar
//
//## GET /api/favoritos
//
//Los comercios guardados, con la misma forma y los mismos filtros que `GET /api/comercios`
//(`categoria`, `buscar`, `orden`, `calificacion_min`, `pagina`, `limite`). Los dos salen de la misma
//consulta (`services/catalogo.service.js`), así que `paginacion.total` cuenta lo mismo que la lista.
//
//### Caso 8 — Mis favoritos
//**Precondición:** el caso 1 hecho (la librería guardada).
//**Request:** `GET /api/favoritos`.
//**Respuesta esperada:** `200 OK`, `datos.comercios` con la librería (`id`, `nombre`, `categoria`,
//`direccion`, `horario_atencion`, `logo`) y `datos.paginacion = { pagina: 1, limite: 20, total: 1 }`.
//
//### Caso 9 — Filtrar
//**Request:** `GET /api/favoritos?buscar=zzz`.
//**Respuesta esperada:** `200 OK`, `comercios: []` y `paginacion.total = 0`.
//**Request:** `GET /api/favoritos?buscar=libr` trae la librería (la búsqueda es por nombre).
//**Request:** `GET /api/favoritos?buscar[]=x` da `400`, igual que el catálogo: el filtro tiene que
//ser texto.
//
//### Caso 10 — Orden y paginación
//**Precondición:** María guarda también la ferretería (`PUT /api/favoritos/1`).
//**Request:** `GET /api/favoritos`.
//**Respuesta esperada:** primero la ferretería y después la librería, con `total: 2`. Van por nombre
//porque nadie las calificó: el orden por defecto es `recomendados` (los mejor calificados primero) y los
//que empatan se desempatan por nombre.
//**Request:** `GET /api/favoritos?orden=nombre` es siempre alfabético, y `GET /api/favoritos?calificacion_min=4`
//deja solo los favoritos con 4 estrellas o más. Los detalles están en el Caso 5 de
//`backend-productos.js`.
//**Request:** `GET /api/favoritos?limite=1&pagina=2`.
//**Respuesta esperada:** la librería sola, y `total` sigue siendo `2`: cuenta los favoritos, no la
//página.
//
//### Caso 11 — Un comercio suspendido sale de la lista
//**Precondición:** la ferretería guardada y suspendida (caso 5, pero con la ferretería ya guardada).
//**Request:** `GET /api/favoritos`.
//**Respuesta esperada:** solo la librería, con `total: 1`. La fila de la ferretería sigue en la
//base. Al reactivarla (`{ "activo": true }`), vuelve a aparecer.
//
//## GET /api/favoritos/ids
//
//### Caso 12 — Solo los ids
//**Request:** `GET /api/favoritos/ids`.
//**Respuesta esperada:** `200 OK`, `{ "ids": [2] }`. Son los comercios **activos** que guardó, y es
//lo que usa el front para pintar los corazones sin traer los comercios enteros. Sin favoritos,
//`ids` es `[]`.
//
//---
//---
//
//# Quién puede
//
//### Caso 13 — Sin token
//**Request:** `GET /api/favoritos` sin `Authorization`.
//**Respuesta esperada:** `401 Unauthorized`, `"Token no proporcionado"`.
//
//### Caso 14 — Con el token de un comercio
//**Request:** `GET /api/favoritos` con `{{token_libreria}}`. También `PUT /api/favoritos/1`.
//**Respuesta esperada:** `403 Forbidden`. Un comercio no tiene favoritos.
//
//### Caso 15 — Cada cliente tiene los suyos
//**Precondición:** María tiene guardada la librería.
//**Request:** `GET /api/favoritos/ids` con `{{token_juan}}`.
//**Respuesta esperada:** `200 OK`, `{ "ids": [] }`: Juan no ve los de María.
//
//---
//
//## Para dejar la base como estaba
//
//`DELETE /api/favoritos/2` y `DELETE /api/favoritos/1` con `{{token_maria}}`, y reactivar la
//ferretería si quedó suspendida. La carpeta "16 · Favoritos" de la colección ya termina sacando
//la librería.
//
//Si querés partir de cero, reimportar `scripts/aTuPuerta.sql` (o, para una base que ya tiene
//datos, correr `scripts/migraciones/20261129_favoritos.sql`, que crea la tabla sin borrar nada).
