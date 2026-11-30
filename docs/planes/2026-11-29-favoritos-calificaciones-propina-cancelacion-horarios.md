# Plan: favoritos, calificaciones, propina, cancelación y horarios

> **Para quien lo ejecute:** seguí las etapas en orden con `superpowers:executing-plans`, en la misma sesión y sin subagentes (como el plan de medios de pago), o a mano paso por paso. Las casillas (`- [ ]`) marcan el avance. Claude no commitea: al final de cada etapa los cambios quedan sin commitear y **Santiago commitea esa etapa**. Así, si la siguiente sale mal, se descarta sin perder las anteriores.

> **Estado (29/11):** etapas 0 a 3 hechas y probadas en una base aparte (404 verificaciones, Chrome, Postman y migraciones), todavía **sin commitear**. Falta importar las migraciones `20261129_favoritos.sql` y `20261129_calificaciones.sql` en tu base, reiniciar el backend y reindexar El Portero (Docker y Ollama estaban apagados). Las etapas 4, 5 y 6 no se tocaron.

**Objetivo:** sumar cinco funciones que tienen las apps de delivery y ATuPuerta no:
- comercios favoritos;
- calificaciones, que además ordenan y filtran el catálogo;
- propina para el repartidor;
- cancelar un pedido en los primeros minutos;
- horario de atención con "abierto" y "cerrado".

**Arquitectura:** cada función es una etapa independiente, con su migración, su sección en `prueba-flujos.js`, su documentación y su parte del corpus del Portero.
- El catálogo (`GET /comercios`) pasa a armarse en un solo lugar, `backend/src/services/catalogo.service.js`. Lo van ampliando tres etapas (favoritos, calificaciones y horarios), y la lista y su `COUNT(*)` tienen que usar siempre las mismas condiciones.
- Lo que paga el cliente sigue siendo `total_a_pagar`, que ahora se arma con una sola expresión SQL compartida.

**Stack:** el de siempre. Node + Express + mysql2 (CommonJS), React 19 + Vite + react-router 8 y `lucide-react`. No hay dependencias nuevas.

**Especificación:** no hay un documento de diseño aparte. La especificación es el pedido de Santiago del 29/11 más las decisiones de este archivo, que se pueden corregir antes de arrancar cada etapa.

## Cómo está organizado

| Etapa | Nivel | Qué ve el usuario | Tiempo aprox. | Depende de | Migración |
|---|---|---|---|---|---|
| 0. Preparación | — | Nada | 15 min | — | — |
| 1. Favoritos | Fácil | Un corazón en cada comercio y el filtro "Favoritos" | 1 a 1,5 h | — | `AAAAMMDD_favoritos.sql` |
| 2. Calificaciones | Medio | Calificar un pedido entregado; las estrellas en el comercio, en el catálogo y en el panel del repartidor | 2 a 3 h | — | `AAAAMMDD_calificaciones.sql` |
| 3. Catálogo por calificación | Medio | "Recomendados" (los mejor calificados primero) y el filtro "★ 4 o más" | 1 a 1,5 h | 2 | — |
| 4. Propina | Difícil (toca la plata) | Elegir la propina en el checkout; el repartidor la ve y la cobra | 2 a 3 h | — | `AAAAMMDD_propina.sql` |
| 5. Cancelar en los primeros minutos | Difícil (concurrencia y devolución) | Cancelar un pedido ya pagado, o en efectivo, durante 5 minutos | 2 a 3 h | — | `AAAAMMDD_cancelacion.sql` |
| 6. Horario de atención | La más difícil | "Abierto · cierra a las 20:00", el filtro "Abiertos ahora", y un carrito con un comercio cerrado no se confirma | 3 a 4 h | 3 (para el orden "Recomendados") | `AAAAMMDD_horarios.sql` |

- **Los tiempos incluyen las pruebas y la documentación**, no solo el código. Todo junto suma entre 11 y 16 horas, así que no entra cómodo entre hoy y mañana con la presentación el martes.
- **Sugerencia:** hoy, de la 0 a la 3; mañana, la 4 y la 5; la 6, solo si sobra tiempo.
- **Cada etapa deja la app andando, así que se puede cortar después de cualquiera.** No conviene arrancar una etapa difícil tarde el lunes a la noche: una etapa de la plata a medio hacer es peor que no tenerla.
- **Cada migración lleva la fecha del día en que se hace** (`AAAAMMDD`), con el formato de encabezado de `20261129_medios_de_pago_y_envio.sql`.

## Decisiones

### Las que conviene que confirmes (cambian lo que se construye)

1. **Calificación:** una por pedido entregado, y no se edita ni se borra.
   - Al comercio, de 1 a 5 estrellas, obligatoria.
   - Al repartidor, de 1 a 5, opcional.
   - Un comentario opcional de hasta 300 caracteres. Es público y se firma con el nombre y la inicial del apellido ("María G."), nunca con el correo.
2. **"Recomendados" ordena con un promedio ajustado:** `(suma + 2 × 3) / (cantidad + 2)`. Es como si cada comercio arrancara con dos calificaciones de 3 estrellas. Así, un comercio con una sola calificación de 5 no le gana a uno con 4,8 sobre cincuenta. En pantalla se muestra siempre el promedio común.
3. **Propina:** el cliente la elige en el checkout entre "Sin propina", $300, $500 y $1.000.
   - Vale para cada pedido de la compra, porque cada uno lo lleva un repartidor distinto.
   - Va entera al repartidor, que la ve antes de tomar el pedido.
   - Se suma al total con cualquier medio de pago. En efectivo, se la das en mano.
4. **Cancelar:** el cliente puede hacerlo durante los 5 minutos que siguen a que el pedido pasa a "En preparación", si ningún repartidor lo tomó y el comercio no lo marcó listo.
   - Si ya estaba pagado online, la devolución es manual, igual que cuando cancela un administrador. El cliente ve "Te vamos a devolver $X" y los administradores reciben un aviso.
5. **Horario:** el comercio carga franjas por día, hasta dos por día para el horario cortado de la siesta.
   - Un comercio sin franjas queda como hoy: sin cartel, y se le puede pedir siempre.
   - Con franjas, fuera de horario se puede mirar el comercio y armar el carrito, pero no confirmar.

### Las demás (mías, se pueden corregir)

- **Favoritos:**
  - Son solo para clientes con sesión: sin sesión, o con otro rol, el corazón no aparece.
  - No tienen límite.
  - Un comercio dado de baja desaparece de los favoritos sin que se borre la fila, y vuelve si lo reactivan.
- **Calificaciones:**
  - Se pueden dejar en cualquier momento después de la entrega.
  - `comercio_id` y `repartidor_id` se copian del pedido, como una foto fija, para sumarlas sin pasar por `pedidos`.
  - El aviso de "pedido entregado" invita a calificar.
  - No hay respuesta del comercio ni moderación (ver "Queda afuera").
- **Catálogo:**
  - `orden` puede ser `recomendados`, que es el valor por defecto, o `nombre`.
  - `calificacion_min` es un entero de 1 a 5 y se compara con el promedio común. Los comercios sin calificaciones no pasan ese filtro.
  - En la etapa 6, "Recomendados" manda al final los comercios cerrados.
- **Propina:**
  - Es un entero en pesos, entre 0 y $10.000 por pedido. El backend acepta cualquier entero de ese rango y el front ofrece las cuatro opciones.
  - `pedidos.total` sigue siendo solo los productos, y `total_a_pagar = total + costo_envio + propina`.
  - MercadoPago la recibe como un ítem más, "Propina para el repartidor".
  - Si el pedido se cancela, se devuelve con el resto.
- **Cancelar:**
  - La ventana es `pedidos.cancelable_hasta`, una foto fija que pone `cambiarEstadoPedido` cuando el pedido entra a `en_preparacion`. Cubre los dos caminos que llegan ahí: el pago aprobado y la confirmación en efectivo.
  - Los pedidos de antes de la migración no tienen ventana.
  - En "Esperando pago" se sigue cancelando como hoy, sin límite de tiempo.
  - Los minutos salen de `CANCELACION_MINUTOS`, que vale 5 por defecto.
  - El front cuenta hacia atrás desde los segundos que le da el backend, no con el reloj del navegador.
- **Horario:**
  - El texto libre `horario_atencion` queda como está: el registro lo sigue pidiendo y se sigue mostrando.
  - Los días van de 1 (lunes) a 7 (domingo).
  - **Las franjas:**
    - Se escriben `HH:MM`, con `abre < cierra`, y `cierra` puede ser `24:00`.
    - No pueden superponerse.
    - No cruzan la medianoche: de 20 a 2 se carga como 20:00–24:00 y 00:00–02:00 del día siguiente.
  - La zona horaria es fija, `ZONA_HORARIA` (por defecto `America/Argentina/Buenos_Aires`), y la hora se calcula en el backend.
  - Un pedido ya confirmado sigue su curso aunque el comercio cierre, también uno en "Esperando pago".
  - "Abiertos ahora" muestra solo los comercios que tienen horario cargado y están abiertos.

## Restricciones globales

- **Respuestas:** todas tienen la forma `{ codigo, estado, datos }`, también los errores.
- **SQL:**
  - Siempre con placeholders. Los fragmentos dinámicos (el orden, los filtros) salen de listas fijas del código.
  - Orden de los locks: `repartidores → pagos → pedidos → productos`.
  - Ninguna llamada de red va dentro de una transacción.
  - Las carreras se resuelven con `UPDATE` o `INSERT` condicionales atómicos.
  - `mysql2` devuelve `DECIMAL`, `SUM` y `AVG` como texto: hay que pasarlos por `Number()` antes de responder.
- **Base de datos:** cada cambio de esquema va en `backend/scripts/aTuPuerta.sql` y además en su migración, con un encabezado que explica qué hace.
- **Documentación:** si se agrega o cambia un endpoint, se actualizan tres cosas: `backend/readme.md`, la colección de Postman y su guía en `backend/postman/`.
- **Front:**
  - Cada llamada pasa por `pedir()`, con una función por endpoint en `src/api/`.
  - El CSS va acotado a la clase raíz de cada página, y lo compartido va en `components/Comunes/Comunes.css`.
  - Los colores salen de las variables de `index.css`.
  - Los íconos son de `lucide-react`, y un botón que solo tiene un ícono lleva `aria-label`.
- **Idioma:** todo en español rioplatense: el código, los comentarios y los mensajes. Los comentarios explican el porqué.
- **El Portero:**
  - Si cambia una regla de la app, se actualiza el corpus.
  - Lo que ya existe se reescribe dentro de su párrafo, sin correr renglones: "¿Cómo pago mi pedido?" sigue en el 25. Las preguntas nuevas van al final de su archivo.
  - Se reindexa con Docker y Ollama prendidos, y se anota en `DECISIONES.md`.
  - Nunca se lee ni se imprime `backend/rag/.env`.
- **Pruebas:**
  - Nunca se corren contra la base de Santiago. `prueba-flujos.js` espera la semilla recién importada, y reimportar `aTuPuerta.sql` borra los datos de la demo.
  - Claude prueba en una base aparte, con el backend en el puerto 4100 y el front en el 5174, sin tocar los procesos de Santiago (puertos 4000 y 5173).
  - Las secciones nuevas de `prueba-flujos.js` van al final, antes de "Semana 14 - Limite de intentos", para no correr los ids de las de arriba.
  - La semilla no suma pedidos, por la misma razón.
- **Archivos nuevos escritos enteros:** se pasan a CRLF, como el resto del repo.
- **Git:** Claude no corre ninguna operación que escriba en el repo. Al final de cada etapa muestra `git status` y `git diff --stat`, y sugiere el mensaje del commit.

## Puntos a revisar con cuidado

Cada uno tiene su prueba en la etapa indicada.

1. **La hora de Argentina, también cerca de la medianoche.** Si el backend corre con otra zona horaria, o el pedido se hace a las 23:59, igual se usan el día y la hora de Argentina. Por ejemplo, `momentoLocal` de `2026-11-30T02:30:00Z` tiene que dar domingo a las 23:30 (etapa 6).
2. **El doble clic al calificar.** Dos envíos simultáneos dan un 201 y un 409: nunca un 500 ni dos filas (etapa 2).
3. **Cancelar justo cuando un repartidor toma el pedido.** Gana uno solo, el estado queda coherente y no hay ningún 500 (etapa 5).
4. **Los filtros combinados con la paginación.** El total que informa `paginacion` cuenta lo mismo que la lista, porque el `COUNT(*)` usa las mismas condiciones (etapas 3 y 6).
5. **Una propina con un valor raro.** `-1`, `1.5`, `"500"`, `null` y `10001` dan 400 y no crean nada: el carrito queda como estaba (etapa 4).

---

### Etapa 0: preparación (15 min)

**La hace Santiago:**
- [x] Commitear lo que quedó pendiente de medios de pago y envío: ya está (`b699457`, "Pago en efectivo, tarjeta de crédito y costo de envío").
- [x] Si todavía no lo hizo, importar `20261129_medios_de_pago_y_envio.sql` en su base: phpMyAdmin → `aTuPuerta` → Importar.
- [ ] Prender el MySQL de XAMPP. Para reindexar el Portero, prender también Docker (`rag-db`) y Ollama. *(29/11: MySQL estaba prendido; Docker y Ollama no, así que no se pudo reindexar.)*

**La hace quien ejecute:**
- [x] Correr `prueba-flujos.js` en la base aparte y anotar el punto de partida: 288 de 288.
- [x] Correr `npm.cmd run lint` y `npm.cmd run build` en `frontend/`: tienen que salir limpios.

---

### Etapa 1: Favoritos (fácil)

**Archivos:**
- **Nuevos:**
  - `backend/scripts/migraciones/AAAAMMDD_favoritos.sql`;
  - `backend/src/services/catalogo.service.js`;
  - `backend/src/controllers/favorito.controller.js`;
  - `backend/src/routes/favorito.routes.js`;
  - `backend/postman/backend-favoritos.js`;
  - `frontend/src/api/favoritos.js`;
  - `frontend/src/hooks/useFavoritos.js`;
  - `frontend/src/components/BotonFavorito/BotonFavorito.jsx` y su `.css`.
- **A modificar:**
  - `aTuPuerta.sql`;
  - `backend/src/app.js` (montar el router);
  - `comercio.controller.js` (`listarComercios` pasa a usar el servicio);
  - `prueba-flujos.js`;
  - `Comercios.jsx` y `Comercio.jsx`, con su CSS;
  - la documentación y el corpus.

**Esquema.** En `aTuPuerta.sql` va después de `recuperaciones_contrasena` y antes de los datos de prueba. Va igual en la migración:
```sql
CREATE TABLE favoritos (
  cliente_id   INT NOT NULL,
  comercio_id  INT NOT NULL,
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (cliente_id, comercio_id),
  KEY idx_favoritos_comercio (comercio_id),
  CONSTRAINT fk_favoritos_cliente FOREIGN KEY (cliente_id)
    REFERENCES clientes(id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_favoritos_comercio FOREIGN KEY (comercio_id)
    REFERENCES comercios(id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;
```
La clave primaria compuesta hace que guardar el mismo favorito dos veces no duplique nada.

**Interfaces que produce:**
- **`consultarComercios(conexion, { categoria = '', buscar = '', favoritosDe = null, limite, offset }) → { comercios, total }`**, en `catalogo.service.js`:
  - **La consulta:** arma un solo `FROM comercios c … WHERE c.activo = TRUE …`, que comparten el `SELECT` y el `COUNT(*)`. Con `favoritosDe` (un `cliente_id`) suma `INNER JOIN favoritos f ON f.comercio_id = c.id AND f.cliente_id = ?`.
  - **Lo que devuelve:** los mismos campos que hoy (`id, nombre, categoria, direccion, horario_atencion, logo`), ordenados por nombre.
  - **Después:** las etapas 2, 3 y 6 lo amplían.
- **`GET /api/comercios`** no cambia por fuera: `listarComercios` pasa a llamar a `consultarComercios`.
- **Rutas nuevas, todas con `soloCliente`** (`verificarToken → verificarRol('cliente') → resolverCliente`):
  - **`GET /api/favoritos?categoria=&buscar=&pagina=&limite=`** → 200 `{ comercios, paginacion }`, con la misma forma que `/comercios`.
  - **`GET /api/favoritos/ids`** → 200 `{ ids }`, con los comercios activos. Sirve para pintar los corazones.
  - **`PUT /api/favoritos/:comercioId`:**
    - Primero comprueba que el comercio exista y esté activo. Si no, contesta 404 "Comercio no encontrado".
    - Después hace un `INSERT IGNORE`, que es lo que lo vuelve idempotente.
    - Contesta 201 `{ mensaje: "Guardaste <nombre> en tus favoritos", comercio_id }` si es nuevo, 200 si ya estaba, y 400 si el id no es válido.
  - **`DELETE /api/favoritos/:comercioId`** → 200 `{ mensaje: "Sacaste el comercio de tus favoritos" }`, haya estado o no. Da 400 si el id no es válido.
- **Front:**
  - **`api/favoritos.js`:** `listarFavoritos(filtros)`, `obtenerIdsFavoritos()`, `agregarFavorito(id)` y `quitarFavorito(id)`.
  - **`useFavoritos() → { habilitado, esFavorito(id), alternar(comercio) }`:**
    - Solo carga los ids si la sesión es de un cliente.
    - `alternar` cambia el corazón al instante. Si la llamada falla, lo vuelve atrás y muestra un aviso.
  - **`<BotonFavorito activo nombre alAlternar />`:** usa el ícono `Heart` y `aria-pressed`. El `aria-label` es "Guardar <nombre> en favoritos" o "Sacar <nombre> de favoritos".

**Pasos:**
- [x] **Escribir primero la prueba**, en una sección nueva, `seccion("Favoritos")`. María vuelve a iniciar sesión al principio, como en "Medios de pago". Los casos son con ella salvo que se diga otra cosa:
  1. `GET /favoritos/ids` → 200, con `ids` vacío.
  2. `PUT /favoritos/2` → 201. Otra vez → 200. `GET /favoritos/ids` → `[2]`.
  3. `PUT /favoritos/999999` → 404. `PUT /favoritos/abc` → 400.
  4. `GET /favoritos` → `comercios.length === 1`, `comercios[0].id === 2` y `paginacion.total === 1`. Con `?buscar=zzz`, el total es 0.
  5. Sin token, `GET /favoritos` → 401. Con el token de la librería → 403.
  6. Juan, con la sesión iniciada de nuevo: `GET /favoritos/ids` → vacío. Cada cliente tiene sus favoritos.
  7. `PUT /favoritos/<viveroId>`, el comercio de la sección "Imágenes", que no tiene pedidos. Cuando el administrador lo suspende (`PATCH /admin/comercios/<viveroId>/estado`, con `{ activo: false }` → 200), `GET /favoritos` ya no lo trae. Cuando lo reactiva, vuelve.
  8. `DELETE /favoritos/2` → 200, y otra vez → 200. `GET /favoritos/ids` → `[<viveroId>]`.
- [x] **Correrla y ver que falla** en el caso 1, con `404 Ruta no encontrada`.
- [x] **Implementar el backend:**
  - la migración y `aTuPuerta.sql`;
  - `catalogo.service.js`, y `listarComercios` pasa a usarlo;
  - el controlador y las rutas, montadas en `app.js`.
- [x] **Correr la prueba:** tiene que dar "N/N verificaciones OK", sin ningún `[FALLO]`, y "La base real quedó igual".
- [x] **Front:**
  - **Catálogo (`Comercios.jsx`):**
    - El corazón, arriba a la derecha de cada tarjeta.
    - **El chip "Favoritos":** lleva el ícono `Heart` y va junto a los rubros. Solo se muestra a los clientes.
    - **Con el chip activo** (`?favoritos=1` en la URL), la grilla sale de `listarFavoritos` con los mismos filtros. Si no hay ninguno: "Todavía no guardaste comercios. Tocá el corazón de uno para tenerlo a mano."
    - **Sin sesión de cliente,** `?favoritos=1` muestra "Iniciá sesión como cliente para ver tus favoritos".
  - **Página del comercio (`Comercio.jsx`):** el corazón, junto al nombre.
- [x] **Chrome (lo prueba Claude, en el scratchpad):**
  - María guarda un comercio desde la tarjeta, el chip lo muestra y después lo saca desde la página del comercio.
  - Sin sesión no aparece ningún corazón.
  - A 375 px no hay scroll horizontal.
  - El lint y el build salen limpios.
- [x] **Documentación:**
  - `backend/readme.md`: sección "Favoritos (rol `cliente`)", después de "Carrito", con la tabla de endpoints y el porqué de la clave compuesta.
  - Postman: carpeta "16 · Favoritos", con los cuatro pedidos.
  - La guía nueva `backend-favoritos.js`, con el formato de las demás.
  - `frontend/README.md`: el chip y el componente.
- [x] **Corpus:** al final de `ayuda-clientes.md`, la pregunta "## ¿Cómo guardo un comercio en favoritos?".
- [ ] **Cierre:** `git status` y `git diff --stat`. Commit sugerido: "Comercios favoritos". Santiago importa la migración en su base.

---

### Etapa 2: Calificaciones (medio)

**Archivos:**
- **Nuevos:**
  - la migración `AAAAMMDD_calificaciones.sql`;
  - `backend/src/services/calificacion.service.js`;
  - `backend/src/controllers/calificacion.controller.js`;
  - `backend/src/routes/calificacion.routes.js`;
  - `backend/postman/backend-calificaciones.js`;
  - `frontend/src/api/calificaciones.js`;
  - `frontend/src/components/Estrellas/Estrellas.jsx` y su `.css`.
- **A modificar:**
  - el esquema y el arranque: `aTuPuerta.sql` y `app.js`;
  - los servicios y controladores del backend: `catalogo.service.js`, `comercio.controller.js` (`obtenerComercio` y el perfil del comercio), `pedidoCliente.controller.js` (el detalle y el historial), `repartidor.controller.js` (el perfil) y `pedido.controller.js` (el aviso de la entrega);
  - `prueba-flujos.js`;
  - las páginas del front: `Pedido.jsx` y su `.css`, `Pedidos.jsx`, `Comercio.jsx` y su `.css`, `Comercios.jsx`, `RepartidorAdmin.jsx` y `ComercioAdmin.jsx`;
  - la documentación y el corpus.

**Esquema:**
```sql
CREATE TABLE calificaciones (
  id                  INT AUTO_INCREMENT PRIMARY KEY,
  pedido_id           INT NOT NULL,
  cliente_id          INT NOT NULL,
  comercio_id         INT NOT NULL,
  repartidor_id       INT NULL,
  puntaje_comercio    TINYINT UNSIGNED NOT NULL,
  puntaje_repartidor  TINYINT UNSIGNED NULL,
  comentario          VARCHAR(300) NULL,
  created_at          TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_calificaciones_pedido (pedido_id),
  KEY idx_calificaciones_comercio_fecha (comercio_id, created_at),
  KEY idx_calificaciones_repartidor (repartidor_id),
  CONSTRAINT fk_calificaciones_pedido FOREIGN KEY (pedido_id)
    REFERENCES pedidos(id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_calificaciones_cliente FOREIGN KEY (cliente_id)
    REFERENCES clientes(id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_calificaciones_comercio FOREIGN KEY (comercio_id)
    REFERENCES comercios(id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_calificaciones_repartidor FOREIGN KEY (repartidor_id)
    REFERENCES repartidores(id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB;
```
El `UNIQUE (pedido_id)` es la defensa contra el doble clic.

**Interfaces que produce:**
- **`POST /api/pedidos/:id/calificacion`** (con `soloCliente`), con el body `{ puntaje_comercio, puntaje_repartidor?, comentario? }`:
  - **Validación:**
    - Los puntajes son enteros de tipo número, de 1 a 5. `puntaje_repartidor` puede faltar o venir en `null`.
    - El comentario se recorta. Si queda vacío, vale `null`, y si pasa los 300 caracteres da 400.
  - **Cómo se guarda:** con una sola sentencia, `INSERT INTO calificaciones (...) SELECT pe.id, pe.cliente_id, pe.comercio_id, pe.repartidor_id, ?, ?, ? FROM pedidos pe WHERE pe.id = ? AND pe.cliente_id = ? AND pe.estado = 'entregado'`.
  - **Respuestas:**
    - Si se guardó: 201 `{ mensaje: "¡Gracias por calificar!", calificacion }`.
    - Si ya estaba calificado (`ER_DUP_ENTRY`): 409 "Ya calificaste este pedido".
    - Si no se insertó nada, una lectura averigua por qué: 404 "Pedido no encontrado", 403 "Ese pedido no es tuyo" o 409 "Solo se puede calificar un pedido entregado".
- **`GET /api/comercios/:id/calificaciones?pagina=&limite=`** (pública):
  - Contesta 200 `{ resumen: { promedio, cantidad }, calificaciones: [{ puntaje, comentario, autor, created_at }], paginacion }`. Trae solo las que tienen comentario, las más nuevas primero.
  - Si el comercio no existe o está dado de baja, da 404.
  - `autor` sale de `formatearAutor(nombre)`: "María Gómez" pasa a "María G.", y un nombre de una sola palabra queda igual.
- **En `calificacion.service.js`:** `resumenComercio(conexion, comercioId)` y `resumenRepartidor(conexion, repartidorId)`. Las dos devuelven `{ promedio, cantidad }`. El promedio va con un decimal, o en `null` si todavía no hay calificaciones.
- **Lo que suman las respuestas que ya existen:**
  - **`GET /comercios/:id`** y **`GET /comercio/perfil`:** `calificacion: { promedio, cantidad }`.
  - **`GET /comercios`** y **`GET /favoritos`:** `calificacion_promedio` y `calificacion_cantidad` en cada comercio. Para eso, `consultarComercios` suma `LEFT JOIN (SELECT comercio_id, COUNT(*) AS cantidad, SUM(puntaje_comercio) AS suma FROM calificaciones GROUP BY comercio_id) ca ON ca.comercio_id = c.id`.
  - **`GET /pedidos/:id`:** `calificacion`, que es `null` o un objeto, y `se_puede_calificar`, que es verdadero si el pedido está entregado y todavía no tiene calificación.
  - **`GET /pedidos`:** `calificado` en cada pedido.
  - **`GET /repartidor/perfil`:** `calificacion: { promedio, cantidad }`, calculado sobre `puntaje_repartidor`.
- **El aviso que recibe el cliente al entregarse el pedido** (`mensajeCliente` en `pedido.controller.js`): "Tu pedido #N de X fue entregado. Contanos cómo te fue: calificalo desde el detalle del pedido."
- **Front:**
  - **`api/calificaciones.js`:** `calificarPedido(id, { puntajeComercio, puntajeRepartidor, comentario })` y `listarCalificacionesDeComercio(id, filtros)`.
  - **`<Estrellas valor cantidad />` muestra las estrellas.** Lleva `aria-label` "4,6 de 5 estrellas (23 calificaciones)", y si no hay calificaciones dice "Nuevo".
  - **`<SelectorEstrellas valor alCambiar leyenda />` sirve para elegirlas.** Son cinco radios de verdad, ocultos, con el ícono `Star`, así que se puede usar con el teclado.

**Pasos:**
- [x] **Escribir primero la prueba**, en `seccion("Calificaciones")`.
  - **Antes de los casos:** María y Lucía (con la sesión iniciada de nuevo y disponible) arman dos pedidos de la librería, `E1` y `E2`, y los dejan entregados. Para cada uno: María agrega el producto 4 y confirma en efectivo, Lucía lo toma, María lee el código y Lucía entrega.
  - **Antes de entregar `E1`:** calificarlo da 409.

  Los casos:
  1. **Datos inválidos sobre `E1`:** cada uno de estos da 400:
     - `puntaje_comercio` igual a 0, 6, 4.5 o `"5"`, o ausente;
     - `puntaje_repartidor` igual a 7;
     - un comentario de 301 caracteres.
  2. Juan califica `E1` → 403.
  3. `{ puntaje_comercio: 5, puntaje_repartidor: 4, comentario: "Llegó rapidísimo" }` → 201. Otra vez → 409, con "Ya calificaste".
  4. **Doble clic:** dos `POST` simultáneos sobre `E2`, con `{ puntaje_comercio: 3 }`. Ordenados, dan `[201, 409]`, y nunca un 500.
  5. `GET /pedidos/E1` → `calificacion.puntaje_comercio === 5` y `se_puede_calificar === false`. `GET /pedidos` → `E1` tiene `calificado === true`.
  6. `GET /comercios/2` → `calificacion.promedio === 4` y `calificacion.cantidad === 2`.
  7. `GET /comercios/2/calificaciones` → trae una sola, con el autor "María G." y el comentario "Llegó rapidísimo". El JSON completo no tiene ninguna "@".
  8. Lucía, `GET /repartidor/perfil` → `calificacion.promedio === 4` y `calificacion.cantidad === 1`.
  9. `GET /comercios` → la librería tiene `calificacion_cantidad === 2`, y la ferretería, `0`, con el promedio en `null`.
- [x] **Correrla y ver que falla:** el primer `POST` da 404.
- [x] **Implementar el backend** y correr la prueba hasta que esté todo OK y la base real siga igual.
- [x] **Front:**
  - **`Pedido.jsx`:**
    - con `se_puede_calificar`, la tarjeta "¿Cómo te fue?" pide "Al comercio" (obligatoria) y "Al repartidor" (opcional), tiene el comentario y el botón "Enviar calificación";
    - si ya está calificado, la tarjeta muestra lo que se mandó.
  - **`Pedidos.jsx`:** "Calificalo" en los pedidos entregados que todavía no tienen calificación.
  - **`Comercio.jsx`:** las estrellas debajo del nombre, y abajo la sección "Opiniones", con las últimas 5 y "Ver más".
  - **`Comercios.jsx`:** las estrellas en cada tarjeta.
  - **`RepartidorAdmin.jsx`:** "Tu calificación", en el resumen.
  - **`ComercioAdmin.jsx`:** la tarjeta "Tu calificación", con un enlace a "Ver opiniones" en la página pública.
- [x] **Chrome:**
  - María califica un pedido entregado desde el detalle, y la tarjeta pasa a mostrar lo que mandó.
  - El comercio muestra el promedio y la opinión, y el catálogo, las estrellas.
  - La repartidora ve su calificación.
  - Lo de siempre: a 375 px no hay scroll horizontal, la consola sin errores, y el lint y el build limpios.
- [x] **Documentación:**
  - `backend/readme.md`: la sección "Calificaciones". Explica por qué el `INSERT … SELECT` es atómico, por qué se copian el comercio y el repartidor del pedido, y que el autor nunca muestra el correo.
  - Postman: la carpeta "17 · Calificaciones".
  - La guía `backend-calificaciones.js`.
- [x] **Corpus:**
  - al final de `ayuda-clientes.md`, "## ¿Cómo califico un pedido?";
  - al final de `ayuda-comercios.md`, "## ¿Dónde veo las opiniones de mis clientes?";
  - al final de `ayuda-repartidores.md`, "## ¿Dónde veo mi calificación?".
- [ ] **Cierre:** commit sugerido: "Calificaciones de los pedidos". Santiago importa la migración.

---

### Etapa 3: Catálogo ordenado y filtrado por calificación (medio)

**Archivos:** `catalogo.service.js`, `comercio.controller.js`, `favorito.controller.js`, `prueba-flujos.js`, `api/catalogo.js` (el comentario de los filtros), `Comercios.jsx` y su `.css`, `backend/readme.md`, Postman ("03 · Catálogo" y "16 · Favoritos") y el corpus. Esta etapa no lleva migración.

**Interfaces:**
- **`consultarComercios`** suma dos parámetros: `orden = 'recomendados'` y `calificacionMin = null`.
  - El orden sale de un mapa fijo, `ORDENES_CATALOGO`, con dos claves:
    - **`recomendados`:** `ajustado DESC, c.nombre ASC`, con `ajustado = (COALESCE(ca.suma, 0) + PRIOR_PUNTAJE * PRIOR_PESO) / (COALESCE(ca.cantidad, 0) + PRIOR_PESO)`, `PRIOR_PUNTAJE = 3` y `PRIOR_PESO = 2`.
    - **`nombre`:** `c.nombre ASC`.
  - Con `calificacionMin`, al `WHERE` que comparten la lista y el `COUNT(*)` se suma `ca.cantidad > 0 AND ca.suma >= ? * ca.cantidad`. La cuenta no divide, así que un promedio de 3,999 no pasa el filtro por un redondeo.
- **`GET /comercios`** y **`GET /favoritos`** aceptan `orden` (`recomendados` o `nombre`) y `calificacion_min` (un entero de 1 a 5). Si vienen mal, contestan 400:
  - "orden tiene que ser uno de: recomendados, nombre";
  - "calificacion_min tiene que ser un número entero de 1 a 5".
- **El orden por defecto pasa de alfabético a `recomendados`.** Mientras no haya calificaciones el resultado es el mismo de hoy, porque todos los comercios empatan en 3 y desempata el nombre.

**Pasos:**
- [x] **Escribir primero la prueba**, en `seccion("Catálogo por calificación")`. Va después de "Calificaciones", porque usa a la librería que quedó con promedio 4 sobre dos calificaciones.
  1. `GET /comercios` → `comercios[0].id === 2`. El ajustado de la librería es 3,5, y el de los comercios sin calificaciones, 3.
  2. `GET /comercios?orden=nombre` → la ferretería (id 1) aparece antes que la librería (id 2).
  3. `GET /comercios?calificacion_min=4` → solo la 2, con `paginacion.total === 1`. Con `calificacion_min=5` → total 0.
  4. `calificacion_min` igual a `0`, `6` o `abc` → 400. `orden=precio` → 400.
  5. María: `PUT /favoritos/2` y después `GET /favoritos?calificacion_min=4` → total 1. Así se comprueba que las dos rutas arman la consulta en el mismo lugar.
- [x] **Correrla y ver que falla** en el caso 1: hoy el primero es la ferretería, por el orden alfabético.
- [x] **Implementar** y correr la prueba entera.
- [x] **Front:** en `Comercios.jsx`, debajo de los rubros, una fila de filtros que también se guarda en la URL:
  - el selector "Ordenar por", con "Recomendados" y "Nombre (A-Z)";
  - el chip "★ 4 o más" (`calificacion_min=4`);
  - el chip "Favoritos" de la etapa 1.

  Si un filtro deja la lista vacía, el mensaje ofrece "Sacar los filtros".
- [x] **Chrome:**
  - "★ 4 o más" deja solo los comercios con un promedio de 4 o más.
  - "Nombre (A-Z)" los ordena alfabéticamente.
  - Al volver atrás en el navegador, se recupera el filtro anterior.
- [x] **Documentación y corpus:**
  - `backend/readme.md`, en "Catálogo": los parámetros nuevos y el porqué del promedio ajustado.
  - "¿Qué comercios y rubros hay?" (`ayuda-clientes.md`, renglón 74): dentro de su párrafo, que se pueden ordenar por calificación y filtrar con "★ 4 o más".
- [ ] **Cierre:** commit sugerido: "Catálogo ordenado y filtrado por calificación".

---

### Etapa 4: Propina para el repartidor (difícil: toca la plata)

**Archivos:**
- **Base:** la migración `AAAAMMDD_propina.sql` y `aTuPuerta.sql`.
- **Backend:** `pedido.service.js`, `pago.service.js` y los controladores `carrito`, `pago`, `pedido`, `pedidoCliente`, `repartidor` y `supervision`.
- **Pruebas:** `prueba-flujos.js`.
- **Front:** `api/carrito.js`, `CarritoProvider.jsx`, `Checkout.jsx` y su `.css`, `Pedido.jsx`, `RepartidorAdmin.jsx` y `AdminPedido.jsx`.
- **Además:** la documentación, `CLAUDE.md` y el corpus.

**Esquema:** `ALTER TABLE pedidos ADD COLUMN propina DECIMAL(10,2) NOT NULL DEFAULT 0 AFTER costo_envio;`. En `aTuPuerta.sql` va en el `ALTER TABLE pedidos` de las líneas 189-195. Lleva un comentario: va entera al repartidor, es una foto fija del checkout y vale 0 en los pedidos de antes.

**Interfaces:**
- **En `pedido.service.js`:**
  - `PROPINA_MAXIMA = 10000`.
  - `validarPropina(valor) → number | null`. Si falta, devuelve 0; si es un entero de tipo número entre 0 y `PROPINA_MAXIMA`, devuelve ese valor; en cualquier otro caso, `null`.
  - `totalAPagarSql(alias = null) → string`. Devuelve `(pe.total + pe.costo_envio + pe.propina)`, o la misma suma sin alias. El alias es fijo y sale del código.
- **Las nueve consultas que hoy calculan `total_a_pagar` pasan a usar `totalAPagarSql`.** Se encuentran con `grep -n "AS total_a_pagar" backend/src`; hoy están en `pago.controller.js` (2), `pedido.controller.js` (2), `pedidoCliente.controller.js` (2), `repartidor.controller.js` (1) y `supervision.controller.js` (2). Las sumas que se hacen en JS también tienen que sumar la propina: se encuentran con `grep -n costo_envio backend/src`.
- **`POST /carrito/confirmar`** acepta `propina`, el monto en pesos que se le suma a cada pedido:
  - Se valida antes de la fase 1. Si no es válida, contesta 400 "propina tiene que ser un número entero de pesos, entre 0 y 10000".
  - Se guarda en el `INSERT`, y cada pedido de la respuesta trae `propina`.
  - En efectivo, el monto a cobrar ya la incluye, porque sale de `total_a_pagar`.
- **`armarCuerpoPreferencia({ pedidoId, items, costoEnvio, propina = 0, metodo })`:** si la propina es mayor que 0, suma el ítem `{ id: 'propina', title: 'Propina para el repartidor', quantity: 1, unit_price: Number(propina), currency_id: MONEDA }`.
- **`propina` en las respuestas:** `GET /pedidos`, `GET /pedidos/:id`, `GET /pedidos/:id/pago`, `GET /pedido/listar`, `PATCH /pedido/asignar/:id`, `GET /repartidor/entregas`, `GET /admin/pedidos` y `GET /admin/pedidos/:id`. Además, el resumen de `/repartidor/entregas` suma `propinas`: lo que dejaron de propina los pedidos entregados.
- **Front:**
  - `confirmar({ direccionEntrega, metodoPago, propina })`.
  - En el checkout, una tarjeta nueva, "03 · Propina para el repartidor", con los radios "Sin propina", "$300", "$500" y "$1.000". "Sin propina" viene elegido. El texto dice: "Va entera para quien te lleva el pedido. Si tu compra tiene varios pedidos, es por cada uno."

**Pasos:**
- [ ] **Escribir primero la prueba**, en `seccion("Propina")`:
  1. Con el producto 4 en el carrito, confirmar con `propina` igual a -1, 1.5, `"500"`, `null` o 10001 da 400. `GET /carrito/listar` sigue teniendo un comercio.
  2. `confirmar { metodo_pago: "mercadopago", propina: 500 }` → 201. Es el pedido `A`: `propina === 500` y `mismoMonto(total_a_pagar, total + costo_envio + 500)`.
  3. `POST /pedidos/A/pagar` → `mismoMonto(pago.monto, A.total_a_pagar)`.
  4. Simular un pago aprobado sin la propina (`monto: A.total_a_pagar - 500`) → `resultado === "monto_invalido"`.
  5. **En efectivo con 300 de propina** (el pedido `B`):
     - El pago queda `pendiente` y su monto es `B.total_a_pagar`.
     - Lucía ve `propina === 300` en `GET /pedido/listar`, después lo toma y lo entrega.
     - `propinas` sube 300 en el resumen de `/repartidor/entregas`.
  6. La librería, `GET /comercio/ventas/B` → `mismoMonto(venta.total, B.total)`. La venta no suma ni el envío ni la propina.
  7. `GET /pedidos/2`, el de la semilla → `propina === 0` y `total_a_pagar === total`.
- [ ] **Verificar la preferencia** con un script en el scratchpad, porque es una función pura. Con 500 de propina, `armarCuerpoPreferencia` incluye el ítem `propina`, y con 0 no.
- [ ] **Correrla y ver que falla:** hoy el caso 1 da 201 en lugar de 400.
- [ ] **Implementar** y correr `prueba-flujos.js` entera, no solo esta sección, porque la etapa toca todas las consultas de montos.
- [ ] **Front:**
  - **Checkout:**
    - la tarjeta de la propina;
    - en el resumen, la línea "Propina", con "(N pedidos)" si son varios;
    - el "Total a pagar", con la propina sumada;
    - en efectivo, la pantalla de éxito dice "Pagás $X", con la propina incluida.
  - **`Pedido.jsx`:** si es mayor que 0, la línea "Propina para el repartidor", entre el envío y el total.
  - **`RepartidorAdmin.jsx`:**
    - "Ganás" muestra la comisión y "+ $Y de propina";
    - al entregar, el aviso dice "Sumaste $comisión + $propina de propina";
    - en el resumen, la tarjeta "Propinas".
  - **`AdminPedido.jsx`:** la fila "Propina".
- [ ] **Chrome:**
  - En el checkout, con "$500" y efectivo, el total y la pantalla de éxito suman la propina.
  - La repartidora ve "+ $500 de propina" antes de tomar el pedido, y la cobra al entregarlo.
  - Con tarjeta, el botón "Pagar $X" también la incluye.
- [ ] **Documentación:**
  - `backend/readme.md`:
    - en "Carrito", el body con `propina`;
    - en "Pagos", el ítem de la preferencia y cómo se calcula `total_a_pagar`;
    - en "Repartidores", `propina` y `propinas`.
  - Postman: un ejemplo de confirmar con propina.
  - `backend-pagos.js`: los montos.
  - `CLAUDE.md`, en la viñeta "Medio de pago y envío": `total_a_pagar = total + costo_envio + propina`, que se arma con `totalAPagarSql`.
- [ ] **Corpus:**
  - en "¿Cómo pago mi pedido?", dentro de los mismos dos párrafos, "(los productos más el envío)" pasa a ser "(los productos, el envío y la propina, si dejaste)";
  - en "¿Cuánto gano por cada entrega?" (`ayuda-repartidores.md`), sumar la propina;
  - al final de `ayuda-clientes.md`, "## ¿Puedo dejarle propina al repartidor?".
- [ ] **Cierre:** commit sugerido: "Propina para el repartidor". Santiago importa la migración.

---

### Etapa 5: Cancelar en los primeros minutos (difícil: concurrencia y devolución)

**Archivos:**
- La migración `AAAAMMDD_cancelacion.sql` y `aTuPuerta.sql`.
- El backend: `pedido.service.js`, `pedidoCliente.controller.js` y `backend/.env.example`.
- `prueba-flujos.js`, incluido el caso que hoy está en la línea 882.
- El front:
  - `api/pedidos.js` (el comentario);
  - `frontend/src/hooks/useCuentaRegresiva.js` (nuevo);
  - `Pedido.jsx` y su `.css`.
- La documentación, `CLAUDE.md` y el corpus.

**Esquema:** `ALTER TABLE pedidos ADD COLUMN cancelable_hasta DATETIME NULL AFTER motivo_cancelacion;`.
- Es `DATETIME` y se compara siempre con `NOW()` en el SQL, por el mismo motivo que en `registros_pendientes`: así no depende del reloj ni de la zona horaria del backend.
- `NULL` quiere decir que el pedido no tiene ventana para cancelarse: es el caso de los pedidos de antes de la migración y de los que nunca entraron en preparación.

**Interfaces:**
- **`pedido.service.js`** define `MINUTOS_PARA_CANCELAR`, que sale de `CANCELACION_MINUTOS`. Tiene que ser un entero mayor que 0; si no, vale 5.
  - Cuando el estado nuevo es `en_preparacion`, `cambiarEstadoPedido` hace en la misma transacción `UPDATE pedidos SET cancelable_hasta = NOW() + INTERVAL ? MINUTE WHERE id = ?`.
  - Lleva un comentario: es la acción de entrada al estado, y por ahí pasan el pago aprobado y la confirmación en efectivo.
- **`PATCH /api/pedidos/:id/cancelar`** cambia su regla:
  - **Locks:** primero va `bloquearPagoDelPedido`, porque los pagos se bloquean antes que los pedidos. Después, `buscarPedidoPropio` con bloqueo, que ahora también trae `repartidor_id` y `cancelable_hasta >= NOW() AS en_plazo`.
  - **Cuándo se cancela:**
    - En `pago_espera`, como hoy.
    - En `en_preparacion`, sin repartidor y en plazo. El motivo es "Cancelado por el cliente en los primeros N minutos", o el que mande el cliente.
  - **Cuándo da 409:**
    - Si un repartidor ya lo tomó: "Un repartidor ya tomó tu pedido: para cancelarlo, hacé un reclamo".
    - Si se venció el plazo: "Pasaron los N minutos para cancelarlo y el comercio ya lo está preparando. Si tenés un problema, hacé un reclamo".
    - En `preparado` o `en_camino`: el texto de hoy, adaptado.
  - **Cómo se cancela:**
    - **Antes del `commit`:** `cancelarPedido` y `anularCobroEfectivo`. Se lee si el pago estaba `aprobado` y el `total_a_pagar`.
    - **Después del `commit`:** la emisión del socket y los avisos:
      - al comercio, si ya lo había recibido: "El cliente canceló el pedido #N: no lo prepares. Los productos volvieron a tu stock.";
      - a los administradores, si estaba pagado, con `enviarNotificacionRol('administrador', …)`: "El cliente canceló el pedido #N, que ya estaba pagado: hay que devolverle $X por MercadoPago."
  - **Respuesta:** 200 `{ mensaje, pedido: { id, estado: 'cancelado', estado_anterior }, reembolso_manual }`. Si estaba pagado, el mensaje es "Pedido cancelado. Te vamos a devolver $X: lo gestiona el equipo de ATuPuerta".
- **`GET /pedidos/:id`** suma dos campos:
  - `segundos_para_cancelar`: `GREATEST(TIMESTAMPDIFF(SECOND, NOW(), pe.cancelable_hasta), 0)`, calculado en el SQL, o `null`;
  - `se_puede_cancelar`: verdadero en `pago_espera`, o en `en_preparacion` sin repartidor y con más de 0 segundos.
- **Front:** `useCuentaRegresiva(segundos) → segundosRestantes`, con un `setInterval` de 1 segundo. Vuelve a arrancar cada vez que se recarga el detalle.

**Pasos:**
- [ ] **Primero, corregir la prueba que ya existe.**
  - **Qué hace hoy:** "el cliente no lo cancela solo" (línea 882) espera un 409 para `L`, el pedido en efectivo recién confirmado.
  - **Por qué se rompe:** con la regla nueva, `L` se puede cancelar, y cancelarlo rompería los pasos siguientes.
  - **Cómo queda:** pasa a comprobar `GET /pedidos/${idL}` → `se_puede_cancelar === true`, sin cancelarlo.
- [ ] **Escribir la prueba nueva**, en `seccion("Cancelación del cliente")`, con María y la librería:
  1. **Pagado online:**
     - Antes de cancelar: confirmar, pagar y simular un pago aprobado. `GET` da `se_puede_cancelar === true` y `0 < segundos_para_cancelar <= 300`.
     - Al cancelar: `PATCH` → 200, con `reembolso_manual === true` y "devolver" en el mensaje.
     - Después:
       - el pedido queda `cancelado` y el pago sigue `aprobado`;
       - el stock del producto 4 vuelve;
       - a la librería le llega un aviso con "#N" y "no lo prepares", y al administrador, uno con "#N" y "devolver".
  2. **En efectivo, en plazo** → 200, con `reembolso_manual === false`. El pago queda `fallido`, con "no se cobró".
  3. **Ya tomado:** Lucía toma un pedido en efectivo, y cancelarlo da 409 con "repartidor". Después se entrega, para que Lucía quede libre.
  4. **Ya preparado:** la librería lo marca listo (`PATCH /comercios/pedidos/N/subir`) y cancelarlo da 409. Después lo cancela el administrador, para limpiar.
  5. **Sin ventana:** el pedido 3 de la semilla está en preparación, sin repartidor y con `cancelable_hasta` en `NULL`. Cancelarlo da 409, con "Pasaron". Antes, comprobar que siga en `en_preparacion`.
  6. **Carrera, cuatro vueltas:**
     - En cada vuelta: un pedido en efectivo con Lucía disponible, y a la vez `PATCH /pedidos/N/cancelar` (María) y `PATCH /pedido/asignar/N` (Lucía).
     - Exactamente uno da 200 y ninguno da 500.
     - Termina de una de dos formas: o queda cancelado sin repartidor y con Lucía disponible, o queda en camino y la cancelación da 409. Si ganó Lucía, se entrega el pedido antes de la vuelta siguiente.
- [ ] **Correrla y ver que falla:** el caso 1 da 409, porque hoy solo se cancela en `pago_espera`.
- [ ] **Implementar** y correr `prueba-flujos.js` entera.
- [ ] **Concurrencia (Claude, en el scratchpad):** una variante de `pagos-b-concurrencia.js` que enfrenta cancelar contra tomar, en 24 vueltas.
  - **Cómo arrancan:** la mitad sale a la vez, y la otra mitad con la toma retrasada de 1 a 12 ms.
  - **Qué tiene que pasar:** que gane alguna vez cada uno, y que el log no tenga ningún deadlock.
- [ ] **Front, en `Pedido.jsx`:**
  - **La tarjeta "¿Te arrepentiste?":**
    - Aparece con `se_puede_cancelar` y el pedido en `en_preparacion`.
    - Dice "Podés cancelarlo durante m:ss más, mientras ningún repartidor lo tome.", con el botón "Cancelar pedido".
    - Cuando la cuenta llega a 0, desaparece.
  - **El modal de confirmación cambia según el caso:**
    - pagado: "Ya lo pagaste: te devolvemos {total_a_pagar}. La devolución la gestiona el equipo de ATuPuerta.";
    - en efectivo: "No se te cobra nada.";
    - en `pago_espera`: el texto de hoy.
- [ ] **Chrome:** María paga un pedido, ve la cuenta regresiva, lo cancela y ve el aviso de la devolución. En un pedido que ya tomó la repartidora, el botón no aparece.
- [ ] **Documentación:**
  - `backend/readme.md`: "Ciclo de vida del pedido" e "Historial y repetición", con la regla nueva, los 409 y el orden de los locks.
  - Postman: la descripción de "Cancelar mi pedido".
  - `.env.example`: `CANCELACION_MINUTOS=5`.
  - `CLAUDE.md`, en "Pedidos": la ventana, y que la abre `cambiarEstadoPedido`.
- [ ] **Corpus (`politicas-y-cuenta.md`):** reescribir, adentro de sus párrafos, "¿Puedo cancelar un pedido?" (ya no dice que un pedido en efectivo no se cancela) y "¿Me devuelven la plata si se cancela un pedido que ya pagué?".
- [ ] **Cierre:** commit sugerido: "Cancelar el pedido en los primeros minutos". Santiago importa la migración.

---

### Etapa 6: Horario de atención, abierto y cerrado (la más difícil)

**Archivos:**
- **Nuevos:**
  - la migración `AAAAMMDD_horarios.sql`;
  - `backend/src/services/horario.service.js`;
  - `backend/scripts/prueba-horarios.js`, que prueba las funciones puras y no necesita el servidor;
  - `frontend/src/components/EditorHorario/EditorHorario.jsx` y su `.css`;
  - `backend/postman/backend-horarios.js`.
- **A modificar:**
  - el backend: `aTuPuerta.sql`, `catalogo.service.js`, `comercio.controller.js`, `comercio.routes.js` (`GET` y `PUT /comercio/horarios`), `carrito.controller.js` (el listado y confirmar), `.env.example` y `prueba-flujos.js`;
  - el front: `api/comercio.js`, `Perfil.jsx`, `Comercios.jsx`, `Comercio.jsx` y `Carrito.jsx`, cada uno con su CSS;
  - la documentación, `CLAUDE.md` y el corpus.

**Esquema:**
```sql
CREATE TABLE horarios_comercio (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  comercio_id  INT NOT NULL,
  dia_semana   TINYINT UNSIGNED NOT NULL COMMENT '1 = lunes ... 7 = domingo',
  abre         TIME NOT NULL,
  cierra       TIME NOT NULL COMMENT 'puede ser 24:00:00',
  KEY idx_horarios_comercio_dia (comercio_id, dia_semana),
  CONSTRAINT fk_horarios_comercio FOREIGN KEY (comercio_id)
    REFERENCES comercios(id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;
```
La semilla no trae franjas a propósito. Si las trajera, `prueba-flujos.js` fallaría de noche o un domingo, porque la librería estaría cerrada justo cuando la prueba confirma un pedido.

**Interfaces de `horario.service.js`:**
- **`ZONA_HORARIA`:** `process.env.ZONA_HORARIA || 'America/Argentina/Buenos_Aires'`.
- **`momentoLocal(fecha = new Date()) → { dia: 1..7, hora: 'HH:MM:SS' }`.** Usa `Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts`, y pasa el día de la semana a número con `{ Mon: 1, …, Sun: 7 }`.
- **`validarFranjas(valor) → { franjas } | { error }`.** Cada franja es `{ dia, abre, cierra }`:
  - `dia` es un entero de 1 a 7.
  - `abre` es un `HH:MM` de 00:00 a 23:59, y `cierra`, de 00:01 a 24:00, con `abre < cierra`.
  - Puede haber hasta dos franjas por día, sin superponerse.
  - Un arreglo vacío es válido: deja al comercio sin horario.
  - Cada error tiene su propio mensaje en castellano, como "El martes tiene dos franjas que se superponen".
- **`estadoHorario(franjas, momento) → { abierto: true | false | null, texto: string | null }`.** Sin franjas, los dos valen `null`.
  - **Si está abierto:** "Abierto · cierra a las 20:00", o "Abierto · cierra a la medianoche".
  - **Si está cerrado,** la próxima apertura: "Abre hoy a las 17:00", "Abre mañana a las 09:00" o "Abre el lunes a las 09:00".
  - **La búsqueda de la próxima apertura** recorre hasta 7 días hacia adelante. Si la única franja de la semana es la de hoy y ya pasó, dice "el <día>" de la semana que viene.
- **`cargarHorarios(conexion, comercioIds) → Map<comercioId, franjas[]>`.**

**Interfaces del resto:**
- **Rutas del comercio (`soloComercio`):**
  - `GET /api/comercio/horarios` → `{ franjas, estado }`.
  - `PUT /api/comercio/horarios`, con `{ franjas }`: en una transacción borra las franjas y las vuelve a insertar. Contesta 200 `{ mensaje: "Guardaste el horario", franjas, estado }`, o 400 con el error de `validarFranjas`.
- **Cada comercio de `GET /comercios`, `GET /favoritos` y `GET /comercios/:id`** suma dos campos:
  - `abierto_ahora` (`true`, `false` o `null`) sale del SQL, para poder filtrar y ordenar con él. Vale `NULL` si el comercio no tiene franjas, `1` si alguna contiene el día y la hora de ahora, y `0` si no.
  - `estado_horario` es el texto, y sale de `estadoHorario` aplicado a las franjas de los comercios de esa página.

  `/comercios/:id` suma además `horarios`.
- **`consultarComercios`** suma dos cosas:
  - el filtro `soloAbiertos`, un `EXISTS` dentro del `WHERE` compartido;
  - en `recomendados`, el criterio `COALESCE(abierto_ahora, 1) DESC` antes del ajustado. Los cerrados van al final, y los abiertos y los que no tienen horario empatan.

  Los parámetros van en el mismo orden en que aparecen los `?` en el texto, y los del `SELECT` van antes que los del `WHERE`.
- **`GET /comercios`** acepta `abiertos=1`.
- **`GET /carrito/listar`** suma `abierto_ahora` y `estado_horario` en cada grupo de comercio.
- **`POST /carrito/confirmar`,** después de la fase 1 y antes de la transacción, contesta 409 si algún comercio del carrito está cerrado: "<Nombre> está cerrado ahora (abre mañana a las 09:00). Podés dejar sus productos en el carrito y confirmar cuando abra, o sacarlos." La cotización del envío no se bloquea.

**Pasos:**
- [ ] **Escribir primero `scripts/prueba-horarios.js`:**
  - **`momentoLocal`:**
    - `new Date('2026-11-30T02:30:00Z')` → `{ dia: 7, hora: '23:30:00' }` (domingo a la noche en Argentina);
    - `new Date('2026-11-30T15:00:00Z')` → lunes a las 12:00.
  - **`validarFranjas` da `{ error }` con:**
    - `dia` igual a 0 u 8;
    - `"25:00"`, `"24:30"` o `abre === cierra`;
    - dos franjas superpuestas, o tres en el mismo día;
    - algo que no es un arreglo.

    `[]` es válido.
  - **`estadoHorario`,** con lunes a viernes de 09:00 a 13:00 y de 17:00 a 21:00:
    - lunes 10:00 → "Abierto · cierra a las 13:00";
    - lunes 14:00 → "Abre hoy a las 17:00";
    - viernes 22:00 → "Abre el lunes a las 09:00";
    - domingo 23:30 → "Abre mañana a las 09:00".

    Con 00:00 a 24:00, dice "cierra a la medianoche".
- [ ] **Escribir la `seccion("Horarios")` de `prueba-flujos.js`.** No depende de la hora a la que se corra: "hoy" es `momentoLocal().dia`, calculado igual en la prueba.
  1. La librería: `GET /comercio/horarios` → `franjas` vacío. Un `PUT` inválido → 400.
  2. **"Siempre abierta":** los 7 días de 00:00 a 24:00 → 200, y `GET /comercios/2` → `abierto_ahora === true`.
  3. **"Cerrada hoy":** una sola franja, el día `((hoy + 2) % 7) + 1`, es decir, dentro de tres días → `abierto_ahora === false`, y `estado_horario` empieza con "Abre".
  4. **El carrito con la librería cerrada:**
     - María agrega el producto 4 → 201.
     - `GET /carrito/listar` → el grupo tiene `abierto_ahora === false`.
     - `POST /carrito/confirmar` → 409, con "Librería del Sur" y "cerrad".
     - La cantidad de pedidos de María no cambia.
  5. **La ferretería "siempre abierta":**
     - `GET /comercios?abiertos=1` → solo la 1, con `paginacion.total === 1`.
     - `GET /comercios` → la librería sale después de la ferretería, aunque está mejor calificada.
  6. **Al terminar:** `PUT { franjas: [] }` en los dos comercios (`abierto_ahora` vuelve a `null`), y María saca el producto del carrito, para que el resto de las pruebas no cambie.
- [ ] **Correr las dos pruebas y ver que fallan:** `prueba-horarios.js` porque el servicio no existe, y `prueba-flujos.js` porque `GET /comercio/horarios` da 404.
- [ ] **Implementar el backend** y correr las dos pruebas hasta que pasen.
- [ ] **Front:**
  - **`Perfil.jsx` (comercio):** la tarjeta "Horario de atención", con `EditorHorario`:
    - un renglón por día, que está "Cerrado" o tiene una o dos franjas (`<input type="time">`);
    - "Agregar franja" y "Guardar horario";
    - arriba, el estado: "Ahora: Abierto · cierra a las 20:00";
    - la nota: "El texto de 'Mi comercio' es el que leen los clientes; este horario decide si te pueden pedir."
  - **`Comercios.jsx`:**
    - en cada tarjeta con horario, la etiqueta "Abierto · …" en verde o "Cerrado · …" en gris;
    - el chip "Abiertos ahora" (`abiertos=1`).
  - **`Comercio.jsx`:**
    - si está cerrado, el aviso "Cerrado ahora · abre mañana a las 09:00. Podés armar tu carrito y confirmarlo cuando abra.";
    - la lista de franjas de la semana.
  - **`Carrito.jsx`:**
    - en cada comercio cerrado, el aviso;
    - el botón para seguir, desactivado, con "Sacá los productos de los comercios cerrados o esperá a que abran".
- [ ] **Chrome,** con la librería "cerrada hoy":
  - el catálogo la muestra al final, con la etiqueta gris;
  - el carrito no deja seguir;
  - el comercio carga y guarda su horario desde el perfil.

  Y lo de siempre: a 375 px no hay scroll horizontal, y el lint y el build salen limpios.
- [ ] **Documentación:**
  - `backend/readme.md`: los horarios en "Perfiles" y en "Catálogo", con la zona horaria y los límites (la medianoche, dos franjas por día).
  - Postman: `GET` y `PUT /comercio/horarios` en "02 · Perfil", y `abiertos` en "03 · Catálogo".
  - La guía `backend-horarios.js`.
  - `.env.example`: `ZONA_HORARIA`.
  - `CLAUDE.md`, en "Detalles que muerden": la hora sale de `momentoLocal` y no de `NOW()`, y un comercio sin franjas está siempre abierto.
- [ ] **Corpus:**
  - reescribir, dentro de su párrafo, "¿Cómo cambio el horario de atención o los datos de mi comercio?" (`ayuda-comercios.md`, renglón 43);
  - al final de `ayuda-clientes.md`, agregar "## ¿Puedo pedirle a un comercio que está cerrado?".
- [ ] **Cierre:** commit sugerido: "Horario de atención: abierto y cerrado". Santiago importa la migración.

---

### Al final de cada día: El Portero

- [ ] **Reindexar** una sola vez, con todo el corpus del día. Parado en `backend/rag`: `node --env-file=.env indexar.mjs`. Tiene que dar los fragmentos de antes más las preguntas nuevas.
- [ ] **Probar cada pregunta nueva** sin gastar Gemini, con `preguntar.mjs "<pregunta>" --sin-modelo`. El primer fragmento que trae tiene que ser el de esa pregunta.
- [ ] **Correr `evaluar.mjs`** y compararlo con la medición del 29/11 que está en `DECISIONES.md`. El umbral no se toca sin el OK de Santiago.
- [ ] **En `DECISIONES.md`,** una sección con la fecha: qué preguntas cambiaron, cuáles son nuevas, y los resultados.

## Lo que hacés vos

- **En cada etapa:**
  - importar su migración una sola vez en tu base (phpMyAdmin → `aTuPuerta` → Importar);
  - reiniciar el backend;
  - probarla en la app;
  - commitear.

  Tus compañeros importan las mismas migraciones, en el mismo orden.
- **No corras `prueba-flujos.js` contra tu base.** Espera la semilla recién importada, y reimportar `aTuPuerta.sql` borra los datos de la demo.

## Para la demo del martes

- **Calificaciones:** para que el orden se note, hacé y calificá antes tres o cuatro pedidos de comercios distintos, con puntajes distintos.
- **Horarios:**
  - Cargá franjas que cubran la hora de la presentación, o dejá sin horario los comercios a los que vas a pedir.
  - Para mostrar el bloqueo, dejá un comercio cerrado a propósito.
- **Cancelación:** se muestra con un pedido recién pagado. Tenés 5 minutos, y si una repartidora lo toma, el botón desaparece.
- **El Portero:** Docker y Ollama prendidos, y el backend con `AYUDA_MODO=rag`.

## Queda afuera

- **Calificaciones:**
  - editarlas o borrarlas;
  - que el comercio responda;
  - que un administrador modere los comentarios (por ahora solo se borran desde phpMyAdmin);
  - calificar productos.
- **Catálogo:** ordenar la búsqueda de productos por la calificación del comercio.
- **Propina:** dejarla después de la entrega, poner un monto distinto de los cuatro, o que cada pedido tenga una diferente.
- **Devoluciones:** la devolución automática por la API de MercadoPago. Sigue siendo manual, igual que cuando cancela un administrador.
- **Horarios:** una sola franja que cruce la medianoche, los feriados y los cierres por vacaciones.
- **Favoritos:** avisarle al cliente cuando abre un comercio que tiene en favoritos.
