# ATuPuerta — Frontend

React 19 con Vite. Consume la API REST del backend (`backend/`) y su canal de Socket.IO para
el seguimiento en vivo. No guarda datos propios: todo lo que muestra viene de la API.

## Ejecutar

Requiere Node.js 22.22 o más nuevo (lo pide React Router 8); se usó Node 24. El backend
tiene que estar corriendo: ver "Cómo levantar todo" en el README de la raíz.

```sh
cd frontend
npm install
npm run dev
```

Abrir la URL que imprime Vite (`http://localhost:5173`). Para detenerlo: Ctrl+C. En Windows,
si PowerShell bloquea `npm.ps1`, usar `npm.cmd` en lugar de `npm`.

```sh
npm run lint      # revisión estática con Oxlint
npm run build     # compilación de producción en dist/
npm run preview   # sirve dist/ para revisarla; no es un servidor de producción
```

## Variables de entorno

Se copian de `.env.example` a `.env`, que no se sube al repositorio. Vite las lee al
arrancar: si se cambian, hay que reiniciar `npm run dev`.

| Variable | Por defecto | Para qué |
|---|---|---|
| `VITE_API_URL` | `http://localhost:4000/api` | URL base de la API. El socket se conecta al mismo servidor, sin el `/api` |

Del lado del backend, `CORS_ORIGEN` tiene que incluir el origen del front
(`http://localhost:5173`, que es el valor de su `.env.example`).

## Estructura

```text
src/
  api/          una función por endpoint, agrupadas por módulo
    cliente.js    fetch con el token, el sobre { codigo, estado, datos } y los errores. El
                  body puede ser un objeto (JSON) o un FormData (las imágenes)
    tiempoReal.js Socket.IO: seguir un pedido en vivo
  context/      sesión, carrito (contador del header), notificaciones (campanita) y avisos
  hooks/        useCarga (pedir datos con estado de carga y error), useFiltrosUrl
                (filtros de los listados guardados en la URL), useFavoritos (los
                comercios favoritos del cliente y el corazón para guardarlos) y
                useCuentaRegresiva (los segundos que faltan para algo, contando desde
                el número que da el backend)
  assets/       marca/: el isotipo en SVG, el pin y las líneas de velocidad sueltos (los
                usa el CSS como máscara) y el logo original en PNG (solo de referencia, la
                app no lo usa). ilustraciones/: la de la página 404
  components/   Header, Footer, Layout, Marca (isotipo y nombre), RutaProtegida,
                MapaSeguimiento, FormularioReclamo, VerificarCorreo (el paso del código
                al registrarse), SelectorImagen (elegir, cambiar o quitar el logo o una
                foto), BotonFavorito (el corazón de favoritos), Estrellas (las
                estrellas de una calificación y el selector para elegirlas),
                EditorHorario (las franjas de atención del comercio),
                AccionPedidoComercio (el botón del paso que le toca al comercio: aceptar,
                empezar a preparar o marcar listo) y Comunes
                (Cargando, MensajeError, EstadoVacio,
                IlustracionVacia, MiniaturaRubro, IconoRubro, EstadoBadge, Paginacion,
                Modal, Confirmacion)
  utils/        formato (precios y fechas), estados, roles, categorías, notificaciones,
                push, polilínea, documentos (CUIT y DNI, las mismas reglas del backend),
                horarios (los días de la semana y el resumen de las franjas) e
                imagenes (la URL de una imagen, achicarla antes de subirla y el FormData)
  pages/        una carpeta por pantalla, con su .jsx y su .css
public/
  sw.js         service worker de las notificaciones push del navegador
  favicon.svg, icon-192.png, icon-512.png y apple-touch-icon.png: el isotipo sobre el
                fondo oscuro de la marca (los PNG salen de renderizar el SVG)
```

Cada página tiene su propio CSS, con las reglas acotadas a su clase raíz
(`.pedido-page .pedido-card`) para que no choquen entre pantallas. Lo compartido (botones,
tarjetas, formularios, tablas, pestañas, modales y los cartelitos de estado) está en
`components/Comunes/Comunes.css`. Los colores, la tinta y las letras son variables de
`index.css` (`--brand`, `--brand-menta`, `--ink`, `--display`...): no se escriben a mano.

Los íconos son de `lucide-react`, todos con el mismo trazo. Los que dependen de un dato salen
de `utils/categorias.js` (el rubro) y `utils/notificaciones.js` (el tipo de aviso), que guardan
el componente; `EstadoVacio` también recibe el componente (`icono={Package}`). lucide los
oculta para los lectores de pantalla: un botón que solo tiene un ícono lleva `aria-label`.

## Rutas

| Ruta | Pantalla | Quién |
|---|---|---|
| `/` | Landing | Todos |
| `/comercios`, `/comercios/:id` | Catálogo con orden y filtros (`?categoria=`, `?buscar=`, `?orden=nombre`, `?calificacion_min=4` y, para clientes, `?favoritos=1`) y búsqueda de productos; comercio con sus productos y opiniones | Todos |
| `/login`, `/registro`, `/registro/comercio`, `/registro/repartidor` | Login y registros | Todos |
| `/carrito`, `/checkout` | Carrito y confirmación (un pedido por comercio) | Cliente |
| `/pedidos`, `/pedidos/:id` | Historial y detalle: pago, seguimiento en vivo con mapa, código de entrega, calificar, repetir, reclamar | Cliente |
| `/perfil`, `/notificaciones` | Perfil, contraseña, baja de la cuenta y notificaciones | Cualquier sesión |
| `/reclamos`, `/reclamos/:id` | Reclamos propios | Cliente, comercio y repartidor |
| `/comercio`, `/comercio/ventas/:id`, `/comercio/productos` | Pedidos nuevos (para aceptar), pedidos para preparar, en curso y ventas, y gestión de productos | Comercio |
| `/repartidor` | Servicio, pedidos disponibles, entrega en curso e historial | Repartidor |
| `/admin` | Tablero | Administrador |
| `/admin/pedidos`, `/admin/pedidos/:id` | Supervisión y cancelación de pedidos | Administrador |
| `/admin/usuarios`, `/admin/usuarios/:id` | Gestión de cuentas y comercios | Administrador |
| `/admin/reclamos`, `/admin/reclamos/:id` | Cola de reclamos | Administrador |
| `/admin/auditoria` | Auditoría de pedidos y de productos | Administrador |

Las URLs que mandan las notificaciones del backend (`/cliente/pedidos/:id`,
`/comercio/pedidos/:id`, `/repartidor/pedidos`) redirigen a la pantalla que corresponde.
Una ruta protegida sin sesión manda al login y, después de entrar, vuelve a donde estaba.

## Verificación del correo

Registrarse como cliente tiene dos pasos: el formulario y el código de 6 dígitos que llega
al correo. La cuenta se crea recién con el código.

- El paso "Verificá tu correo" **no tiene ruta propia**: es el componente
  `VerificarCorreo`, que `/registro` muestra en lugar del formulario. El backend pide la
  contraseña junto con el código, y así sale de la memoria de la pantalla en vez de
  viajar por la URL o quedar en el historial.
- Quien se registró y cerró la pestaña antes de ingresar el código lo retoma desde
  `/login`: al entrar como cliente con su correo y su contraseña, el backend avisa que
  falta verificar y el login muestra el mismo componente.
- "Reenviar código" se habilita cuando pasa la espera que indica el backend (60 segundos).
  "Usar otro correo" vuelve al formulario con los datos cargados.
- Si el código es correcto pero falla el inicio de sesión que viene después, la cuenta ya
  quedó creada: el botón pasa a reintentar solo el ingreso.
- El front no se configura: si la respuesta del registro no trae `verificacion_pendiente`
  (backend con `EMAIL_MODO=off`), entra directo como antes.

## Imágenes

Cada comercio puede tener un logo y cada producto, una foto. El backend guarda solo el nombre
del archivo (`logo`, `imagen`) y sirve los archivos fuera de `/api`, en el mismo servidor que
el socket: `urlImagen(nombre)` (`utils/imagenes.js`) arma la URL, o devuelve `null`.

- **Mostrarlas.** `MiniaturaRubro` recibe `src={urlImagen(...)}`. Con `logo`, la imagen se ve
  entera sobre blanco; sin `logo` (las fotos) llena el recuadro y se recorta. Si no hay
  imagen, o no carga, muestra el ícono del rubro de siempre. Una imagen que falta no llega
  ni como 404: el backend contesta su 404 en JSON y Chrome lo bloquea antes de dárselo al
  `<img>` (ORB). Igual dispara `onError`, que es lo que cambia al ícono.
- **Elegirlas.** `SelectorImagen` muestra la vista previa, avisa los errores y entrega la
  imagen ya achicada por `prepararImagen`: el lado mayor a 800 px y en WebP. Así una foto
  del celular de varios MB viaja liviana, y volver a codificarla le borra el EXIF.
- **Guardarlas.** El registro del comercio y el alta de un producto mandan la imagen en el
  mismo pedido (multipart), así el comercio o el producto nacen con ella. El perfil sube el
  logo apenas se elige. Al editar un producto, los datos y la foto van cada uno a su endpoint
  y solo si cambiaron: cambiar solo la foto no deja una edición de más en el historial.

## Favoritos

Los clientes pueden guardar comercios con un corazón. Es solo para ellos: sin sesión, o con otro
rol, no aparece ni el corazón ni el chip.

- **El corazón** es `BotonFavorito` (`activo`, `nombre`, `alAlternar`): un botón con el ícono
  `Heart`, relleno si el comercio está guardado, con `aria-pressed` y un `aria-label` que dice qué
  hace ("Guardar X en favoritos" o "Sacar X de favoritos"). Va arriba a la derecha de cada tarjeta
  del catálogo y junto al nombre en la página del comercio; el lugar lo decide el CSS de cada página.
- **`useFavoritos()`** devuelve `{ habilitado, esFavorito(id), alternar(comercio) }`. Trae los ids
  (`GET /favoritos/ids`) solo si la sesión es de un cliente. `alternar` cambia el corazón al
  instante y, si el backend falla, lo vuelve atrás y avisa. Ignora un segundo clic mientras el
  primero sigue en camino, para que un `DELETE` no le gane de mano a su `PUT`.
- **El chip "Favoritos"** va en la fila de filtros del catálogo, debajo de los rubros. Con el chip
  activo (`?favoritos=1` en la URL, como el resto de los filtros) la grilla sale de `GET /favoritos`
  con los mismos filtros; sacar un comercio desde ahí lo hace desaparecer. Si no hay ninguno, el
  catálogo lo dice y, sin sesión de cliente, `?favoritos=1` invita a iniciar sesión.

## Calificaciones

El cliente califica un pedido entregado, y las estrellas se ven en todas partes donde aparece un
comercio o un repartidor. Una calificación se manda una sola vez y no se edita.

- **`Estrellas` (`valor`, `cantidad`)** muestra las cinco estrellas, con relleno fraccionario (un 4,6
  llena 4 estrellas y el 60% de la quinta), el promedio y entre paréntesis cuántas calificaciones
  tiene. Lleva un `aria-label` como "4,6 de 5 estrellas (23 calificaciones)" y las estrellas en sí son
  decorativas. Con `cantidad` 0 (o sin valor) dice "Nuevo", y sin `cantidad` es una calificación suelta
  (las del detalle de un pedido o de una opinión), sin número.
- **`SelectorEstrellas` (`valor`, `alCambiar`, `leyenda`)** sirve para elegir de 1 a 5. Son cinco
  radios de verdad, ocultos, con el ícono `Star`, así que se usa con el teclado (Tab para entrar, las
  flechas para cambiar). Con `alLimpiar` aparece "Quitar", para lo que es opcional: un radio no se
  puede destildar.
- **Calificar** se hace en el detalle del pedido (`Pedido.jsx`): si `se_puede_calificar`, la tarjeta
  "¿Cómo te fue?" pide "Al comercio" (obligatoria) y "Al repartidor" (opcional), con un comentario de
  hasta 300 caracteres. Cuando se envía, el detalle se recarga y la tarjeta pasa a mostrar lo que se
  mandó. En "Mis pedidos", "Calificalo" lleva al detalle de los entregados que todavía no tienen una.
- **Dónde se ven.** Las estrellas del comercio, en cada tarjeta del catálogo y debajo del nombre en su
  página, donde abajo está "Lo que dicen los clientes": las opiniones con comentario, de a 5 y con "Ver
  más", firmadas "María G.". El panel del comercio tiene la tarjeta "Tu calificación" con "Ver opiniones"
  (que lleva a esa sección con `#opiniones`), y el del repartidor, "Tu calificación" en el resumen.
- **Ordenar y filtrar el catálogo** (`Comercios.jsx`). Debajo de los rubros hay una segunda fila: el
  selector "Ordenar por" (`Recomendados`, el de por defecto, o `Nombre (A-Z)`), el chip "4 o más" (con
  una estrella, y "estrellas" solo para el lector de pantalla) y, para clientes, el chip "Favoritos".
  Todo vive en la URL (`?orden=nombre&calificacion_min=4&favoritos=1`), así que el botón "atrás"
  recupera el filtro anterior; el orden por defecto no se escribe. Si un filtro deja la lista vacía, el
  mensaje ofrece "Sacar los filtros", que saca los filtros pero respeta el orden elegido. El corte
  de "4 o más" lo compara el backend con el promedio de verdad, sin redondear (3,96 se ve como 4,0 y
  no pasa), y "Recomendados" ordena por un promedio ajustado: ver `backend/readme.md`.
- **Los selectores del CSS** de cada página que hablan de `span`, `strong` o `p` tienen que ser de hijo
  directo (`> span`) cuando conviven con `Estrellas`: sus estrellas y su número son `span` y `strong`, y
  una regla de descendiente los pintaría como el texto de la página.

## Propina

El cliente puede dejarle una propina al repartidor al confirmar la compra. Va entera para él.

- **En el checkout** (`Checkout.jsx`), una tarjeta "03 · Propina para el repartidor" con cuatro
  radios: "Sin propina" (el que viene elegido), $300, $500 y $1.000. El backend acepta cualquier
  entero de 0 a 10000, pero la pantalla ofrece esas cuatro. Los radios están escondidos (los lee el
  teclado y el lector de pantalla) y el elegido se marca con el borde y el fondo; a 375 px pasan a
  dos columnas.
- **Es por cada pedido.** Una compra con productos de dos comercios son dos pedidos con dos
  repartidores, así que la propina se le suma a cada uno: el resumen dice "Propina (2 pedidos)" con
  el doble, y el "Total a pagar" también. Lo que se manda es el monto de un pedido
  (`confirmar({ direccionEntrega, metodoPago, propina })`).
- **Después de confirmar**, `total_a_pagar` ya viene con la propina sumada, así que no hay que
  calcular nada: la pantalla de éxito ("Pagás $X" en efectivo), el botón "Pagar $X" y el detalle del
  pedido (que suma la línea "Propina para el repartidor") solo muestran lo que dice el backend.
- **El repartidor** la ve antes de tomar el pedido ("Ganás $612 + $500 de propina"), la cobra al
  entregar (el aviso dice "Sumaste $612 + $500 de propina", y en efectivo "Cobraste $X", que ya la
  incluye) y la suma en la tarjeta "Propinas" del resumen. El administrador la ve en la fila
  "Propina" del detalle del pedido.

## Cancelar un pedido

El cliente cancela desde el detalle del pedido (`Pedido.jsx`) en dos casos, y la pantalla se guía por
lo que dice el backend (`se_puede_cancelar` y `segundos_para_cancelar`), sin repetir sus reglas.

- **Esperando el pago**: el botón "Cancelar pedido" está en la tarjeta "Falta el pago", sin límite de
  tiempo.
- **En preparación, los primeros minutos**: aparece la tarjeta "¿Te arrepentiste?" ("Podés cancelarlo
  durante 4:59 más, mientras ningún repartidor lo tome"). Se ve mientras el pedido está en
  preparación, `se_puede_cancelar` es verdadero y la cuenta es mayor que 0. Cuando llega a 0 desaparece
  sola, y si una repartidora lo toma, el cambio de estado llega en vivo, el detalle se recarga y la
  tarjeta también se va.
- **`useCuentaRegresiva(segundos)`** devuelve los que faltan (o `null` si no hay cuenta). Cuenta desde
  el número del backend, que sale del reloj de la base, y no desde la hora del navegador, que puede
  estar corrida; del navegador solo usa `performance.now()` para medir cuánto pasó, y lo hace por
  diferencia y no sumando un segundo por cada tick, porque una pestaña en segundo plano frena los
  intervalos. Vuelve a arrancar con cada número nuevo: es lo que pasa al recargar el detalle.
- **El modal de confirmación cambia según el caso**: esperando el pago, "Todavía no lo pagaste…"; ya
  pagado online, "Ya lo pagaste: te devolvemos $X. La devolución la gestiona el equipo de ATuPuerta."
  (y el aviso de después repite lo mismo); en efectivo, "No se te cobra nada.". Si el plazo se vence
  con el modal abierto, el backend contesta `409`: el aviso explica que pasó el tiempo, el modal se
  cierra y el detalle se recarga ya sin la tarjeta.

## Horario de atención

Un comercio carga franjas por día y, fuera de horario, el cliente lo puede mirar y armar el carrito, pero
no confirmar. Las reglas las aplica el backend (`services/horario.service.js`): el front muestra lo que
dice y no repite ninguna cuenta de horas.

- **`EditorHorario`** es la tarjeta "Horario de atención" del perfil del comercio (`Perfil.jsx`): un
  renglón por día que está "Cerrado" o tiene una o dos franjas (`<input type="time">`), con "Agregar
  franja" y "Guardar horario". Arriba dice cómo está AHORA ("Ahora: Abierto · cierra a las 20:00"), calculado
  por el backend con la hora de Argentina, y abajo aclara que el texto de "Mi comercio" es el que leen los
  clientes y que este horario decide si le pueden pedir. Guardar manda el horario entero (reemplaza), y el
  aviso de un `400` (por ejemplo, dos franjas superpuestas) se muestra tal cual. El botón está desactivado
  mientras no haya cambios.
- **`<input type="time">` no sabe decir 24:00**: el máximo es 23:59 y la medianoche es 00:00. Por eso un
  cierre de 24:00 se muestra como 00:00, y un cierre de 00:00 se manda como 24:00 ("hasta la
  medianoche"). Una franja nunca cierra a las 00:00 del mismo día que abre, así que 00:00 como cierre solo
  puede querer decir medianoche.
- **El catálogo** (`Comercios.jsx`): cada tarjeta de un comercio con horario trae una etiqueta, verde
  ("Abierto · cierra a las 20:00") o gris ("Cerrado · Abre mañana a las 09:00"). Un comercio sin horario no
  trae ninguna. El chip "Abiertos ahora" (`?abiertos=1`, como el resto de los filtros de la URL) deja solo
  los que tienen horario y están abiertos, y "Recomendados" ya manda al final a los cerrados.
- **El comercio** (`Comercio.jsx`): si está cerrado, "Cerrado ahora · abre mañana a las 09:00. Podés armar tu
  carrito y confirmarlo cuando abra.", y la lista de la semana (`resumenDeLaSemana`, en `utils/horarios.js`).
- **El carrito** (`Carrito.jsx`): cada comercio cerrado lleva su aviso, y "Continuar con el pedido" queda
  desactivado con "Sacá los productos de los comercios cerrados o esperá a que abran." Si el comercio cierra
  entre el carrito y el checkout, el `409` del backend aparece en el checkout con su "Revisar el carrito".
- Los datos nuevos (`abierto_ahora`, `estado_horario`, `horarios`) se leen sin suponer que están: con un
  backend que todavía no los manda, las pantallas se ven sin horario en vez de romperse.

## Sesión

- Se guarda en `localStorage` como `sesion = { token, usuario }` y se confirma contra
  `GET /perfil` cada vez que se abre la app.
- El backend admite una sola sesión por cuenta. Si la cuenta entra con otro rol, o un
  administrador la suspende, la próxima respuesta de la API la invalida y el front vuelve al
  login explicando el motivo.
- Al cerrar sesión como comercio o repartidor se le avisa al backend, que la libera.
- En desarrollo (`npm run dev`) el login muestra las cuentas de la semilla para entrar con un
  clic. En el build de producción esa lista no existe.

## Modos de prueba del backend

- **Pago (`MP_MODO=mock`)**: el detalle del pedido muestra un simulador para aprobar o
  rechazar el pago, tanto con tarjeta de crédito como con MercadoPago (se elige en el
  checkout, junto con el efectivo). Con efectivo no hay simulador: el pedido sale directo a
  preparación y se cobra cuando el repartidor entrega. Con `sandbox`, el front redirige a
  MercadoPago, y el backend devuelve al navegador al pedido si tiene `FRONT_URL` en su `.env`.
- **Mapas (`MAPS_MODO=mock`)**: no llega una ruta real y el mapa dibuja una línea recta
  punteada. El panel del repartidor muestra "Simular avance" para la demo sin GPS (también
  aparece siempre en desarrollo). Con `MAPS_MODO=real` el mapa dibuja la ruta de Mapbox y
  "Simular avance" avanza por esas mismas calles.
- **Correo (`EMAIL_MODO=mock`)**: el backend no manda correos y devuelve el código en la
  respuesta, así que el paso "Verificá tu correo" lo muestra en un recuadro de modo de
  prueba. Con `off` ese paso no aparece: el registro entra directo. Con `smtp` el código
  llega por correo y no se muestra. Con `consola` tampoco se muestra: el código sale solo
  por la consola del backend y la pantalla se ve igual que con correo real.
- **Push**: el botón para activar las notificaciones del navegador aparece solo si el backend
  tiene `VAPID_PUBLIC_KEY` y `VAPID_PRIVATE_KEY`. Las ventanas de incógnito no las permiten.
