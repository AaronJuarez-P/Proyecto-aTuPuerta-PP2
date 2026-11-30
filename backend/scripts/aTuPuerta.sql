-- =====================================================================
-- ATuPuerta — Script de base de datos completo
-- Motor: MySQL 8+ / InnoDB / utf8mb4
-- Coincide con el DER, diagrama de tablas y arquitectura del proyecto
-- Incluye usuarios de prueba de los 4 roles para probar con Postman
-- =====================================================================

-- Este archivo esta guardado en UTF-8 y SET NAMES le avisa al servidor que los bytes
-- que va a recibir son UTF-8. Sin esta linea, importar desde la linea de comandos en
-- Windows rompe todos los acentos: mysql.exe usa por defecto la codepage de la consola
-- (cp850), asi que "Libreria del Sur" se guarda doble-codificado y queda ilegible.
-- phpMyAdmin no tiene el problema porque fija el charset por su cuenta.
SET NAMES utf8mb4;

DROP DATABASE IF EXISTS aTuPuerta;
CREATE DATABASE aTuPuerta CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE aTuPuerta;

SET FOREIGN_KEY_CHECKS = 0;

-- =====================================================================
-- 1. USUARIOS (tabla base para los 4 roles)
-- =====================================================================
CREATE TABLE usuarios (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  nombre      VARCHAR(100) NOT NULL,
  email       VARCHAR(150) NOT NULL,
  contrasena  VARCHAR(255) NOT NULL,
  telefono    VARCHAR(20)  NOT NULL,
  activo      BOOLEAN DEFAULT TRUE,
  created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_usuarios_email (email)
) ENGINE=InnoDB;

ALTER TABLE usuarios
  ADD COLUMN rol ENUM('cliente','comercio','repartidor','administrador')
  NOT NULL DEFAULT 'cliente';

-- =====================================================================
-- 2. CLIENTES
-- =====================================================================
CREATE TABLE clientes (
  id                 INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id         INT NOT NULL,
  direccion_entrega  VARCHAR(200) NOT NULL,
  UNIQUE KEY uq_clientes_usuario (usuario_id),
  CONSTRAINT fk_clientes_usuario FOREIGN KEY (usuario_id)
    REFERENCES usuarios(id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- =====================================================================
-- 3. COMERCIOS
-- =====================================================================
CREATE TABLE comercios (
  id                INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id        INT NOT NULL,
  nombre            VARCHAR(100) NOT NULL,
  cuit_cuil         CHAR(11) NOT NULL,
  categoria         VARCHAR(50) NOT NULL,
  direccion         VARCHAR(200) NOT NULL,
  horario_atencion  VARCHAR(100) NOT NULL,
  activo            BOOLEAN DEFAULT TRUE,
  UNIQUE KEY uq_comercios_usuario (usuario_id),
  UNIQUE KEY uq_comercios_cuit (cuit_cuil),
  CONSTRAINT fk_comercios_usuario FOREIGN KEY (usuario_id)
    REFERENCES usuarios(id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- =====================================================================
-- 4. REPARTIDORES
-- =====================================================================
CREATE TABLE repartidores (
  id                INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id        INT NOT NULL,
  dni               VARCHAR(8) NOT NULL,
  tipo_vehiculo     ENUM('moto','bicicleta','auto','otro') NOT NULL,
  patente           VARCHAR(10) NOT NULL,
  numero_licencia   VARCHAR(30) NOT NULL,
  disponible        BOOLEAN DEFAULT TRUE,
  latitud_actual    DECIMAL(10,7),
  longitud_actual   DECIMAL(10,7),
  UNIQUE KEY uq_repartidores_usuario (usuario_id),
  UNIQUE KEY uq_repartidores_patente (patente),
  CONSTRAINT fk_repartidores_usuario FOREIGN KEY (usuario_id)
    REFERENCES usuarios(id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- =====================================================================
-- 5. ADMINISTRADORES
-- =====================================================================
CREATE TABLE administradores (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id  INT NOT NULL,
  created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_administradores_usuario (usuario_id),
  CONSTRAINT fk_administradores_usuario FOREIGN KEY (usuario_id)
    REFERENCES usuarios(id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- =====================================================================
-- 6. PRODUCTOS
-- =====================================================================
CREATE TABLE productos (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  comercio_id  INT NOT NULL,
  nombre       VARCHAR(100) NOT NULL,
  descripcion  TEXT,
  categoria    VARCHAR(50) NOT NULL,
  precio       DECIMAL(10,2) NOT NULL,
  stock        INT NOT NULL DEFAULT 0,
  activo       BOOLEAN DEFAULT TRUE,
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_productos_comercio FOREIGN KEY (comercio_id)
    REFERENCES comercios(id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- =====================================================================
-- 7. CARRITOS
-- Carrito general: 1 por cliente, sin comercio_id, porque puede acumular
-- productos de varios comercios distintos antes de confirmar.
-- =====================================================================
CREATE TABLE carritos (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  cliente_id  INT NOT NULL,
  created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_carritos_cliente (cliente_id),
  CONSTRAINT fk_carritos_cliente FOREIGN KEY (cliente_id)
    REFERENCES clientes(id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- =====================================================================
-- 8. ITEMS_CARRITO
-- Sin comercio_id: cada item lo trae de por sí a través de producto_id.
-- =====================================================================
CREATE TABLE items_carrito (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  carrito_id   INT NOT NULL,
  producto_id  INT NOT NULL,
  cantidad     INT NOT NULL,
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_items_carrito (carrito_id, producto_id),
  CONSTRAINT fk_items_carrito_carrito FOREIGN KEY (carrito_id)
    REFERENCES carritos(id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_items_carrito_producto FOREIGN KEY (producto_id)
    REFERENCES productos(id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- =====================================================================
-- 9. PEDIDOS
-- Ya NO incluye estado 'carrito': el carrito vive en su propia tabla,
-- separada del ciclo de vida operativo. Un pedido nace directamente
-- en 'pago_espera' cuando se confirma el carrito, y sigue siendo
-- 1 pedido = 1 comercio (necesario para repartidor/estado/pago).
-- =====================================================================
CREATE TABLE pedidos (
  id                 INT AUTO_INCREMENT PRIMARY KEY,
  cliente_id         INT NOT NULL,
  comercio_id        INT NOT NULL,
  repartidor_id      INT NULL,
  estado             ENUM('pago_espera','por_aceptar','aceptado','en_preparacion','preparado','en_camino','entregado','cancelado')
                       NOT NULL DEFAULT 'pago_espera',
  direccion_entrega  VARCHAR(200) NOT NULL,
  total              DECIMAL(10,2) NOT NULL,
  codigo             VARCHAR(8) NULL,
  created_at         TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at         TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_pedidos_cliente FOREIGN KEY (cliente_id)
    REFERENCES clientes(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_pedidos_comercio FOREIGN KEY (comercio_id)
    REFERENCES comercios(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_pedidos_repartidor FOREIGN KEY (repartidor_id)
    REFERENCES repartidores(id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB;

-- distancia_km, tiempo_estimado y comision se calculan al CREAR el pedido
-- (comercio -> cliente, vía Mapbox desde la semana 9), NO al aceptar. Se guardan
-- como una "foto fija" del momento del cálculo, no se recalculan después,
-- para que el repartidor pueda ver y decidir con estos datos antes de
-- tomar el pedido, y para que el pago no cambie según cuándo se consulte.
-- (codigo NO se agrega acá: ya viene en el CREATE TABLE de arriba.)
--
-- costo_envio es lo que paga el cliente por el viaje, y metodo_pago cómo eligió
-- pagar en el checkout. costo_envio también es una foto fija del momento de
-- confirmar. pedidos.total sigue siendo solo los productos (lo usan las ventas del
-- comercio y las estadísticas): lo que paga el cliente es total + costo_envio + propina.
-- Los pedidos de antes del 29/11 no pagaron envío, así que valen 0.
--
-- propina es lo que el cliente le deja al repartidor en el checkout: un entero de
-- pesos, de 0 a 10000, que se le suma a cada pedido de la compra (cada uno lo lleva
-- un repartidor distinto). Va ENTERA al repartidor: no es del comercio ni de la
-- plataforma. Es una foto fija del momento de confirmar, igual que costo_envio, y
-- vale 0 en los pedidos de antes y en los que se confirmaron sin elegirla.
ALTER TABLE pedidos
  ADD COLUMN distancia_km     DECIMAL(4,1) NOT NULL,
  ADD COLUMN tiempo_estimado  INT NOT NULL COMMENT 'minutos',
  ADD COLUMN comision         DECIMAL(10,2) NOT NULL,
  ADD COLUMN costo_envio      DECIMAL(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN propina          DECIMAL(10,2) NOT NULL DEFAULT 0 AFTER costo_envio,
  ADD COLUMN metodo_pago      ENUM('mercadopago','tarjeta_credito','efectivo')
                                NOT NULL DEFAULT 'mercadopago';

-- =====================================================================
-- 10. ITEMS_PEDIDO
-- =====================================================================
CREATE TABLE items_pedido (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  pedido_id     INT NOT NULL,
  producto_id   INT NOT NULL,
  cantidad      INT NOT NULL,
  precio_unit   DECIMAL(10,2) NOT NULL,
  subtotal      DECIMAL(10,2) NOT NULL,
  CONSTRAINT fk_items_pedido_pedido FOREIGN KEY (pedido_id)
    REFERENCES pedidos(id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_items_pedido_producto FOREIGN KEY (producto_id)
    REFERENCES productos(id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

-- =====================================================================
-- 11. PAGOS
-- =====================================================================
CREATE TABLE pagos (
  id                  INT AUTO_INCREMENT PRIMARY KEY,
  pedido_id           INT NOT NULL,
  metodo              ENUM('tarjeta_credito','tarjeta_debito','mercadopago','efectivo') NOT NULL,
  estado              ENUM('pendiente','aprobado','rechazado','fallido') NOT NULL DEFAULT 'pendiente',
  monto               DECIMAL(10,2) NOT NULL,
  referencia_externa  VARCHAR(100),
  motivo_rechazo      VARCHAR(255),
  fecha_pago          TIMESTAMP NULL,
  UNIQUE KEY uq_pagos_pedido (pedido_id),
  CONSTRAINT fk_pagos_pedido FOREIGN KEY (pedido_id)
    REFERENCES pedidos(id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- =====================================================================
-- 12. UBICACIONES_REPARTIDOR
-- =====================================================================
CREATE TABLE ubicaciones_repartidor (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  repartidor_id  INT NOT NULL,
  pedido_id      INT NOT NULL,
  latitud        DECIMAL(10,7) NOT NULL,
  longitud       DECIMAL(10,7) NOT NULL,
  registrado_en  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_ubicaciones_repartidor FOREIGN KEY (repartidor_id)
    REFERENCES repartidores(id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_ubicaciones_pedido FOREIGN KEY (pedido_id)
    REFERENCES pedidos(id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- =====================================================================
-- 13. RECLAMOS
-- =====================================================================
CREATE TABLE reclamos (
  id                  INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id          INT NOT NULL,
  pedido_id           INT NULL,
  descripcion         TEXT NOT NULL,
  estado              ENUM('pendiente','en_revision','resuelto','rechazado') NOT NULL DEFAULT 'pendiente',
  admin_asignado_id   INT NULL,
  resolucion          TEXT,
  created_at          TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at          TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_reclamos_usuario FOREIGN KEY (usuario_id)
    REFERENCES usuarios(id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_reclamos_pedido FOREIGN KEY (pedido_id)
    REFERENCES pedidos(id) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_reclamos_admin FOREIGN KEY (admin_asignado_id)
    REFERENCES administradores(id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB;

-- =====================================================================
-- 14. AUDITORIA_PRODUCTOS
-- =====================================================================
CREATE TABLE auditoria_productos (
  id                INT AUTO_INCREMENT PRIMARY KEY,
  producto_id       INT NOT NULL,
  administrador_id  INT NULL,
  accion            ENUM('INSERT','UPDATE','DELETE') NOT NULL,
  fecha             DATE NOT NULL,
  hora              TIME NOT NULL,
  CONSTRAINT fk_auditoria_productos_producto FOREIGN KEY (producto_id)
    REFERENCES productos(id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_auditoria_productos_admin FOREIGN KEY (administrador_id)
    REFERENCES administradores(id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB;

-- Los productos los gestiona el propio comercio (CU13-CU16), no solo un administrador.
-- administrador_id se conserva para el panel de administracion (semana 13); usuario_id
-- guarda al actor real de cada cambio, sea comercio o administrador.
ALTER TABLE auditoria_productos
  ADD COLUMN usuario_id INT NULL AFTER producto_id,
  ADD CONSTRAINT fk_auditoria_productos_usuario FOREIGN KEY (usuario_id)
    REFERENCES usuarios(id) ON DELETE SET NULL ON UPDATE CASCADE;

-- =====================================================================
-- 15. AUDITORIA_PEDIDOS
-- =====================================================================
CREATE TABLE auditoria_pedidos (
  id                INT AUTO_INCREMENT PRIMARY KEY,
  pedido_id         INT NOT NULL,
  administrador_id  INT NULL,
  accion            ENUM('INSERT','UPDATE','DELETE') NOT NULL,
  fecha             DATE NOT NULL,
  hora              TIME NOT NULL,
  CONSTRAINT fk_auditoria_pedidos_pedido FOREIGN KEY (pedido_id)
    REFERENCES pedidos(id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_auditoria_pedidos_admin FOREIGN KEY (administrador_id)
    REFERENCES administradores(id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB;

-- =====================================================================
-- 16. NOTIFICACIONES
-- Historial in-app por usuario o general para un rol, independiente de
-- si el push llegó o no al navegador.
-- =====================================================================
CREATE TABLE notificaciones (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id  INT NULL,
  destinatario_rol ENUM('cliente','comercio','repartidor','administrador') NULL,
  tipo        VARCHAR(50) NOT NULL,
  mensaje     TEXT NOT NULL,
  leida       BOOLEAN DEFAULT FALSE,
  created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  KEY idx_notificaciones_rol_fecha (destinatario_rol, created_at),
  CONSTRAINT fk_notificaciones_usuario FOREIGN KEY (usuario_id)
    REFERENCES usuarios(id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- =====================================================================
-- SEMANA 8 - REPARTIDORES Y ASIGNACIÓN DE PEDIDOS (CU19, CU20)
-- Este archivo arranca con DROP DATABASE: para tener estos cambios hay que
-- volver a importarlo entero.
-- =====================================================================

-- Los pedidos también los mueve el repartidor (CU20), no solo un administrador.
-- Mismo criterio que auditoria_productos: administrador_id se conserva para el panel
-- de administración (semana 13) y usuario_id guarda al actor real de cada cambio.
ALTER TABLE auditoria_pedidos
  ADD COLUMN usuario_id INT NULL AFTER pedido_id,
  ADD CONSTRAINT fk_auditoria_pedidos_usuario FOREIGN KEY (usuario_id)
    REFERENCES usuarios(id) ON DELETE SET NULL ON UPDATE CASCADE;

-- CU19 busca siempre los pedidos en_preparacion que todavía no tienen repartidor.
ALTER TABLE pedidos
  ADD INDEX idx_pedidos_disponibles (estado, repartidor_id);

-- =====================================================================
-- SEMANA 9 - GEOLOCALIZACIÓN E INTEGRACIÓN CON GOOGLE MAPS (CU21, CU22)
-- Este archivo arranca con DROP DATABASE: para tener estos cambios hay que
-- volver a importarlo entero.
-- =====================================================================

-- Coordenadas de comercios y clientes, para no tener que geocodificar la misma
-- dirección de texto en cada pedido. NULL a propósito: las filas que ya existen
-- se crearon sin coordenadas y se completan solas la primera vez que un flujo
-- las necesita (geocodificación perezosa), no con una migración masiva.
-- NULL significa literalmente "todavía no la geocodifiqué". Un default de 0,0
-- sería peor: es el Golfo de Guinea, indistinguible de un dato real.
ALTER TABLE comercios
  ADD COLUMN latitud  DECIMAL(10,7) NULL AFTER direccion,
  ADD COLUMN longitud DECIMAL(10,7) NULL AFTER latitud;

ALTER TABLE clientes
  ADD COLUMN latitud  DECIMAL(10,7) NULL AFTER direccion_entrega,
  ADD COLUMN longitud DECIMAL(10,7) NULL AFTER latitud;

-- Foto fija del destino, mismo criterio que distancia_km / tiempo_estimado /
-- comision: el pedido apunta a donde se pidió, aunque después el cliente cambie
-- la dirección de su perfil o mande un domicilio distinto en otro pedido.
ALTER TABLE pedidos
  ADD COLUMN destino_latitud  DECIMAL(10,7) NULL AFTER direccion_entrega,
  ADD COLUMN destino_longitud DECIMAL(10,7) NULL AFTER destino_latitud;

-- distancia_km era DECIMAL(4,1): tope 999.9 km y una sola decimal. Ahora sale de
-- una ruta real y la comisión se calcula sobre ella, así que redondear a 100
-- metros se notaba en plata. Y peor: una dirección mal geocodificada a 3000 km
-- hacía que MySQL en modo estricto tirara "Out of range value" y rompiera la
-- confirmación del carrito con un 500. DECIMAL(6,2) da 9999.99 km con
-- resolución de 10 metros.
ALTER TABLE pedidos
  MODIFY COLUMN distancia_km DECIMAL(6,2) NOT NULL;

-- CU21 lee la última posición registrada para un pedido, y la semana 10 va a leer
-- el recorrido completo. Sin el índice las dos consultas son un full scan de una
-- tabla que crece con cada ping del repartidor.
ALTER TABLE ubicaciones_repartidor
  ADD INDEX idx_ubicaciones_pedido (pedido_id, registrado_en);

-- =====================================================================
-- 17. SUSCRIPCIONES_PUSH
-- Guarda las suscripciones que genera el navegador (Web Push API) para
-- poder enviar notificaciones push a cada usuario. Es distinta de la
-- tabla NOTIFICACIONES: esa guarda el historial de mensajes in-app,
-- esta guarda el "canal" técnico para poder enviarlos por push.
-- Un mismo usuario puede tener varias filas (una por dispositivo/navegador).
-- =====================================================================
CREATE TABLE suscripciones_push (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id  INT NOT NULL,
  endpoint    VARCHAR(500) NOT NULL,
  p256dh      VARCHAR(255) NOT NULL,
  auth        VARCHAR(255) NOT NULL,
  created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_suscripciones_push_endpoint (endpoint),
  CONSTRAINT fk_suscripciones_push_usuario FOREIGN KEY (usuario_id)
    REFERENCES usuarios(id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

SET FOREIGN_KEY_CHECKS = 1;

-- =====================================================================
-- SEMANA 10 - SEGUIMIENTO EN TIEMPO REAL (CU08, CU26)
--
-- SIN CAMBIOS DE ESQUEMA. Es la primera semana que no toca la base, y la
-- decisión se evaluó, no se pasó por alto:
--
--   * El seguimiento lee ubicaciones_repartidor con idx_ubicaciones_pedido,
--     que la semana 9 ya creó justamente para esto (ver el comentario de
--     arriba). El resto de las consultas nuevas van por pedidos.id o por
--     claves foráneas que ya están indexadas.
--
--   * Se evaluó pasar registrado_en a TIMESTAMP(3), porque con precisión de
--     segundos dos pings del mismo segundo quedan empatados. No hizo falta:
--     las consultas ya desempatan con ORDER BY registrado_en DESC, id DESC, y
--     los eventos del socket viajan con el id de la ubicación, que es
--     autoincremental y por lo tanto monótono. Cambiar la columna obligaría a
--     reimportar esta base entera —el script arranca con DROP DATABASE— y las
--     guías de prueba de las semanas 8 y 9 dependen del estado semilla.
--
--   * El ETA no se persiste. pedidos.tiempo_estimado es la foto del checkout;
--     el ETA en vivo es efímero, caduca con el próximo ping y vive en memoria.
--
-- Por eso esta semana NO hace falta reimportar la base.
-- =====================================================================

-- =====================================================================
-- SEMANAS 11 A 14 - NOTIFICACIONES, HISTORIAL, ADMINISTRACIÓN Y CIERRE
-- Este archivo arranca con DROP DATABASE: para tener estos cambios hay que
-- volver a importarlo entero. Para una base que ya tiene datos está
-- scripts/migraciones/20260929_semanas_11_a_14.sql, que hace lo mismo sin
-- borrar nada.
-- =====================================================================

-- Semana 11. Lecturas de las notificaciones GENERALES (las que van a todo un
-- rol, con usuario_id NULL y destinatario_rol cargado). notificaciones.leida
-- sirve para las personales, pero una general es una sola fila para todos los
-- repartidores: si el primero que la lee la marcara, desaparecería para el
-- resto. Por eso la lectura de una general se guarda aparte, por usuario.
CREATE TABLE notificaciones_leidas (
  notificacion_id  INT NOT NULL,
  usuario_id       INT NOT NULL,
  leida_en         TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (notificacion_id, usuario_id),
  KEY idx_notificaciones_leidas_usuario (usuario_id),
  CONSTRAINT fk_notificaciones_leidas_notificacion FOREIGN KEY (notificacion_id)
    REFERENCES notificaciones(id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_notificaciones_leidas_usuario FOREIGN KEY (usuario_id)
    REFERENCES usuarios(id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- Semana 13 (CU24). Por qué se canceló un pedido: lo escribe quien lo cancela
-- (el cliente antes de pagar, o un administrador). NULL en los pedidos que no
-- se cancelaron y en los que canceló un pago rechazado, que ya tienen el motivo
-- en pagos.motivo_rechazo.
ALTER TABLE pedidos
  ADD COLUMN motivo_cancelacion VARCHAR(255) NULL AFTER estado;

-- Hasta cuándo puede el cliente cancelar un pedido que ya le llegó al comercio
-- (PATCH /api/pedidos/:id/cancelar). Lo escribe cambiarEstadoPedido cuando el pedido
-- entra a 'por_aceptar' (NOW() + CANCELACION_MINUTOS, 5 por defecto): por ahí pasan
-- el pago aprobado y la confirmación en efectivo. Es una foto fija de ese momento, y
-- vale mientras el pedido esté en 'por_aceptar', 'aceptado' o 'en_preparacion'.
-- NULL = el pedido no tiene ventana para cancelarse: es el caso de los pedidos de antes
-- de esta columna (la semilla incluida) y de los que nunca le llegaron al comercio.
-- Es DATETIME y no TIMESTAMP, y se compara siempre con NOW() dentro del SQL, por la
-- misma razón que en registros_pendientes: así no depende del reloj ni de la zona
-- horaria de quien corre el backend.
ALTER TABLE pedidos
  ADD COLUMN cancelable_hasta DATETIME NULL AFTER motivo_cancelacion;

-- Semanas 7 y 13. accion solo dice INSERT / UPDATE / DELETE, y para la
-- trazabilidad eso no alcanza: "UPDATE a las 10:15" no dice si el pedido pasó
-- a en_camino o si lo canceló un administrador. detalle guarda la transición
-- ("en_preparacion -> preparado") o el motivo.
ALTER TABLE auditoria_pedidos
  ADD COLUMN detalle VARCHAR(255) NULL AFTER accion;

-- Semana 12 (CU09, CU17). Los dos historiales filtran por dueño y ordenan por
-- fecha. Los índices de las FK ya existen, pero solo cubren el WHERE: sin la
-- fecha en el índice, cada página del historial ordena en memoria todos los
-- pedidos del cliente o del comercio.
ALTER TABLE pedidos
  ADD INDEX idx_pedidos_cliente_fecha (cliente_id, created_at),
  ADD INDEX idx_pedidos_comercio_fecha (comercio_id, created_at);

-- Integración del front. Cuándo retiró el repartidor el pedido del comercio
-- (PATCH /api/pedido/retiro). El pedido pasa a en_camino al aceptarlo, antes de
-- retirarlo, así que el estado solo no dice si todavía tiene que pasar por la
-- tienda. Hasta que lo retira, la ruta del repartidor y la del seguimiento del
-- cliente pasan por el comercio. NULL = todavía no lo retiró.
ALTER TABLE pedidos
  ADD COLUMN retirado_en TIMESTAMP NULL AFTER repartidor_id;

-- Logo del comercio y foto del producto. Guardan solo el nombre del archivo (por
-- ejemplo producto-<uuid>.webp): el archivo vive en la carpeta IMAGENES_CARPETA del
-- backend (backend/uploads, que no se sube al repo) y se sirve en /imagenes/<nombre>.
-- NULL = sin imagen, y el front muestra el ícono del rubro. La semilla no trae
-- imágenes: se suben desde la app.
ALTER TABLE comercios
  ADD COLUMN logo VARCHAR(100) NULL AFTER horario_atencion;

ALTER TABLE productos
  ADD COLUMN imagen VARCHAR(100) NULL AFTER descripcion;

-- =====================================================================
-- VERIFICACIÓN DEL CORREO AL REGISTRARSE
-- Para una base que ya tiene datos está
-- scripts/migraciones/20261111_registros_pendientes.sql, que crea esta misma
-- tabla sin borrar nada.
--
-- POST /api/registro ya no crea la cuenta: guarda acá los datos del formulario
-- y manda un código de 6 dígitos al correo. La fila de usuarios (y la de
-- clientes) se crea recién cuando la persona ingresa el código, y esta se
-- borra. Por eso usuarios solo tiene cuentas con el correo verificado, y esta
-- tabla no tiene claves foráneas: un registro pendiente todavía no es un usuario.
--
--   * Un pendiente por correo (UNIQUE). Registrarse otra vez lo reemplaza: un
--     correo mal escrito o un registro abandonado no dejan el correo tomado.
--   * contrasena es el hash bcrypt, igual que usuarios.contrasena.
--   * codigo_hash es un HMAC-SHA256 del código (64 caracteres en hexadecimal).
--     El código en texto plano no se guarda nunca.
--   * intentos_fallidos cuenta los códigos incorrectos contra el código vigente
--     y vuelve a 0 con cada código nuevo.
--   * ultimo_envio_en sirve para no mandar más de un código por minuto al mismo
--     correo. NULL = el envío falló y se puede reintentar enseguida.
--   * codigo_expira_en y ultimo_envio_en son DATETIME y no TIMESTAMP a
--     propósito: en MariaDB (XAMPP) la primera columna TIMESTAMP NOT NULL de una
--     tabla se actualiza sola con cada UPDATE, y contar un intento fallido
--     pisaría el vencimiento. Las cuentas de tiempo se hacen siempre con NOW()
--     en el SQL, así que no dependen del reloj ni de la zona horaria del backend.
-- =====================================================================
CREATE TABLE registros_pendientes (
  id                 INT AUTO_INCREMENT PRIMARY KEY,
  email              VARCHAR(150) NOT NULL,
  nombre             VARCHAR(100) NOT NULL,
  contrasena         VARCHAR(255) NOT NULL,
  telefono           VARCHAR(20)  NOT NULL,
  direccion_entrega  VARCHAR(200) NOT NULL,
  latitud            DECIMAL(10,7) NULL,
  longitud           DECIMAL(10,7) NULL,
  codigo_hash        CHAR(64)     NOT NULL,
  codigo_expira_en   DATETIME     NOT NULL,
  intentos_fallidos  TINYINT UNSIGNED NOT NULL DEFAULT 0,
  ultimo_envio_en    DATETIME     NULL,
  created_at         TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_registros_pendientes_email (email)
) ENGINE=InnoDB;

-- =====================================================================
-- RECUPERACIONES_CONTRASENA (recuperar la contraseña con un código por correo)
--
-- POST /api/recuperarContrasena guarda acá el código de 6 dígitos que manda al
-- correo de una cuenta activa, y POST /api/recuperarContrasena/confirmar lo
-- compara y, si coincide, cambia usuarios.contrasena y borra la fila. Es el mismo
-- esquema que registros_pendientes, pero acá la persona ya tiene cuenta.
--
--   * Una fila por cuenta (UNIQUE): pedir otro código reemplaza el anterior.
--   * usuario_id tiene clave foránea con ON DELETE CASCADE: darle de baja a la
--     cuenta se lleva el código pendiente. Sin el CASCADE, eliminar una cuenta
--     con una recuperación a medias fallaría.
--   * codigo_hash es un HMAC-SHA256 del código (64 caracteres en hexadecimal),
--     con un prefijo propio: un código de verificación del registro no sirve acá.
--     El código en texto plano no se guarda nunca.
--   * intentos_fallidos, ultimo_envio_en, codigo_expira_en: igual que en
--     registros_pendientes (5 intentos por código, un código por minuto, 15 min).
--     DATETIME y no TIMESTAMP por la misma razón que allá.
-- =====================================================================
CREATE TABLE recuperaciones_contrasena (
  id                 INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id         INT NOT NULL,
  codigo_hash        CHAR(64)     NOT NULL,
  codigo_expira_en   DATETIME     NOT NULL,
  intentos_fallidos  TINYINT UNSIGNED NOT NULL DEFAULT 0,
  ultimo_envio_en    DATETIME     NULL,
  created_at         TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_recuperaciones_contrasena_usuario (usuario_id),
  CONSTRAINT fk_recuperaciones_contrasena_usuario FOREIGN KEY (usuario_id)
    REFERENCES usuarios(id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- =====================================================================
-- FAVORITOS (los comercios que cada cliente guardó con el corazón)
-- Para una base que ya tiene datos está scripts/migraciones/20261129_favoritos.sql,
-- que crea esta misma tabla sin borrar nada.
--
--   * Una fila por par (cliente, comercio): la clave primaria compuesta hace que
--     guardar el mismo favorito dos veces no duplique nada, y es lo que vuelve
--     idempotente a PUT /api/favoritos/:comercioId (INSERT IGNORE).
--   * Las dos claves foráneas son ON DELETE CASCADE: si se elimina la cuenta de un
--     cliente, o un comercio, sus favoritos se van con ellos. Un comercio dado de
--     baja (activo = FALSE) NO borra la fila: solo deja de aparecer en la lista, y
--     vuelve si lo reactivan.
--   * idx_favoritos_comercio sirve a la clave foránea del comercio (la clave
--     primaria ya cubre las búsquedas por cliente).
-- =====================================================================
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

-- =====================================================================
-- CALIFICACIONES (lo que el cliente opina de un pedido entregado)
-- Para una base que ya tiene datos está scripts/migraciones/20261129_calificaciones.sql,
-- que crea esta misma tabla sin borrar nada.
--
--   * De 1 a 5 estrellas al comercio (obligatoria), de 1 a 5 al repartidor (opcional)
--     y un comentario de hasta 300 caracteres (opcional y público).
--   * UNIQUE (pedido_id): una calificación por pedido. Es lo que frena el doble clic:
--     dos envíos a la vez dan un INSERT y un ER_DUP_ENTRY (409), nunca dos filas. No se
--     edita ni se borra.
--   * comercio_id y repartidor_id se COPIAN del pedido al calificar, como una foto fija:
--     así el promedio de un comercio o de un repartidor se suma sin pasar por pedidos.
--     repartidor_id es ON DELETE SET NULL, igual que en pedidos: si se elimina al
--     repartidor, la calificación del comercio no se pierde.
--   * idx_calificaciones_comercio_fecha sirve a "las opiniones de un comercio, las más
--     nuevas primero"; idx_calificaciones_repartidor, al promedio del repartidor.
--   * La semilla no trae calificaciones: si las trajera, cambiarían el orden del catálogo
--     y los promedios que verifica prueba-flujos.js.
-- =====================================================================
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

-- =====================================================================
-- HORARIOS_COMERCIO (las franjas en las que un comercio atiende)
-- Para una base que ya tiene datos está scripts/migraciones/20261129_horarios.sql,
-- que crea esta misma tabla sin borrar nada.
--
--   * Una fila es una franja: un día de la semana (1 = lunes ... 7 = domingo) y de
--     qué hora a qué hora atiende. Un comercio puede tener hasta dos por día, para el
--     horario cortado de la siesta (lo valida el backend, en validarFranjas).
--   * cierra puede ser 24:00:00 (TIME lo admite) para decir "hasta la medianoche". Las
--     franjas no cruzan la medianoche: "de 20 a 2" se carga como 20:00-24:00 y
--     00:00-02:00 del día siguiente. Abre incluido, cierra excluido: de 09:00 a 13:00
--     está abierto a las 09:00:00 y cerrado a las 13:00:00.
--   * Un comercio SIN franjas queda como antes: sin cartel de abierto o cerrado, y se le
--     puede pedir siempre. Esta tabla no reemplaza a comercios.horario_atencion: ese
--     texto libre sigue siendo lo que lee el cliente, y las franjas son lo que decide si
--     le pueden pedir.
--   * El día y la hora de "ahora" NO salen de NOW() de la base ni de la zona horaria de
--     quien corra el backend: el backend los calcula en la zona de ZONA_HORARIA (por
--     defecto, la de Argentina) y se los pasa a las consultas.
--   * ON DELETE CASCADE: si se elimina el comercio, sus franjas se van con él.
--   * La semilla no trae franjas: si las trajera, prueba-flujos.js fallaría de noche o
--     un domingo, porque la librería estaría cerrada justo cuando la prueba confirma un
--     pedido.
-- =====================================================================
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

-- =====================================================================
-- DATOS DE PRUEBA
-- Contraseña en texto plano para TODOS los usuarios de prueba: Test1234!
-- El valor almacenado es el hash bcrypt (costo 10) de esa contraseña, para que
-- bcrypt.compare funcione y se pueda obtener un token con los datos semilla.
-- Para regenerarlo: node -e "console.log(require('bcryptjs').hashSync('Test1234!', 10))"
-- =====================================================================

-- ---------- USUARIOS (uno o más de cada rol) ----------
INSERT INTO usuarios (id, nombre, email, contrasena, telefono, rol, activo) VALUES
(1, 'Juan Pérez',              'juan.perez@test.com',        '$2b$10$PhAKBbYVLxzWp1Uad8EMiOepg81e9rV1WSb7aQM8cS69BgfbXQSXm', '3421000001', 'cliente',       TRUE),
(2, 'María Gómez',             'maria.gomez@test.com',       '$2b$10$PhAKBbYVLxzWp1Uad8EMiOepg81e9rV1WSb7aQM8cS69BgfbXQSXm', '3421000002', 'cliente',       TRUE),
(3, 'Ferretería Central',      'ferreteria.central@test.com','$2b$10$PhAKBbYVLxzWp1Uad8EMiOepg81e9rV1WSb7aQM8cS69BgfbXQSXm', '3421000003', 'comercio',      TRUE),
(4, 'Librería del Sur',        'libreria.sur@test.com',      '$2b$10$PhAKBbYVLxzWp1Uad8EMiOepg81e9rV1WSb7aQM8cS69BgfbXQSXm', '3421000004', 'comercio',      TRUE),
(5, 'Carlos Rodríguez',        'carlos.repartidor@test.com', '$2b$10$PhAKBbYVLxzWp1Uad8EMiOepg81e9rV1WSb7aQM8cS69BgfbXQSXm', '3421000005', 'repartidor',    TRUE),
(6, 'Lucía Fernández',         'lucia.repartidor@test.com',  '$2b$10$PhAKBbYVLxzWp1Uad8EMiOepg81e9rV1WSb7aQM8cS69BgfbXQSXm', '3421000006', 'repartidor',    TRUE),
(7, 'Admin ATuPuerta',         'admin@test.com',             '$2b$10$PhAKBbYVLxzWp1Uad8EMiOepg81e9rV1WSb7aQM8cS69BgfbXQSXm', '3421000007', 'administrador', TRUE);

-- ---------- CLIENTES ----------
INSERT INTO clientes (id, usuario_id, direccion_entrega) VALUES
(1, 1, 'San Martín 1234, Santo Tomé, Santa Fe'),
(2, 2, 'Belgrano 567, Santo Tomé, Santa Fe');

-- ---------- COMERCIOS ----------
INSERT INTO comercios (id, usuario_id, nombre, cuit_cuil, categoria, direccion, horario_atencion, activo) VALUES
(1, 3, 'Ferretería Central', '20304050607', 'Ferretería', 'Av. Rivadavia 800, Santo Tomé', 'Lun a Sáb 08:00-20:00', TRUE),
(2, 4, 'Librería del Sur',   '20405060708', 'Librería',   'Mitre 450, Santo Tomé',        'Lun a Vie 09:00-19:00', TRUE);

-- ---------- REPARTIDORES ----------
-- disponible = puede tomar un pedido nuevo. Carlos arranca en FALSE porque tiene el
-- pedido 1 en camino; Lucía está libre pero fuera de servicio.
INSERT INTO repartidores (id, usuario_id, dni, tipo_vehiculo, patente, numero_licencia, disponible, latitud_actual, longitud_actual) VALUES
(1, 5, '35123456', 'moto',    'A123BCD', 'LIC-000111', FALSE, -31.6730, -60.7830),
(2, 6, '36987654', 'bicicleta','SINPAT1', 'LIC-000222', FALSE, -31.6710, -60.7810);

-- ---------- ADMINISTRADORES (semana 13) ----------
-- Es el primer administrador y la única forma de tener uno: el alta de
-- administradores (POST /api/admin/usuarios con rol 'administrador') la hace
-- otro administrador, nunca un registro público. Es una cuenta de staff, sin
-- perfil de cliente, así que entra solo por POST /api/inicioSesionAdministrador.
INSERT INTO administradores (id, usuario_id) VALUES
(1, 7);

-- ---------- PRODUCTOS ----------
INSERT INTO productos (id, comercio_id, nombre, descripcion, categoria, precio, stock, activo) VALUES
(1, 1, 'Martillo carpintero',        'Martillo de acero, mango de fibra de vidrio', 'Herramientas', 4500.00, 25, TRUE),
(2, 1, 'Taladro percutor 650W',      'Taladro percutor con maletín y accesorios',   'Herramientas', 32000.00, 10, TRUE),
(3, 1, 'Caja de tornillos (100u)',   'Tornillos autorroscantes 3/4 pulgada',        'Ferretería',   1200.00, 60, TRUE),
(4, 2, 'Cuaderno A4 tapa dura',      'Cuaderno rayado 100 hojas',                   'Papelería',    2100.00, 40, TRUE),
(5, 2, 'Cartuchera triple',         'Cartuchera de tela con 3 compartimentos',      'Papelería',    5300.00, 15, TRUE);

-- Nota: no se insertan carritos/items_carrito de prueba a propósito.
-- Son datos transitorios (se crean y se borran en el uso normal de la app),
-- no tiene sentido dejarlos precargados como al resto de las tablas.

-- ---------- PEDIDOS ----------
-- Pedido 1: cliente 1 le compra a la ferretería, ya asignado a un repartidor, en camino
-- distancia_km/tiempo_estimado/comision quedan fijados desde que se creó el pedido
-- codigo: el que el cliente le dicta al repartidor para confirmar la entrega (CU20).
-- Fijo para poder probar PATCH /api/pedido/entrega/1 sin buscarlo en notificaciones.
INSERT INTO pedidos (id, cliente_id, comercio_id, repartidor_id, estado, direccion_entrega, total, codigo, distancia_km, tiempo_estimado, comision) VALUES
(1, 1, 1, 1, 'en_camino', 'San Martín 1234, Santo Tomé, Santa Fe', 36500.00, '12345678', 1.2, 8, 800.00);

-- Pedido 2: cliente 2 le compra a la librería, recién creado, esperando el pago
INSERT INTO pedidos (id, cliente_id, comercio_id, repartidor_id, estado, direccion_entrega, total, distancia_km, tiempo_estimado, comision, metodo_pago) VALUES
(2, 2, 2, NULL, 'pago_espera', 'Belgrano 567, Santo Tomé, Santa Fe', 5300.00, 0.8, 6, 700.00, 'tarjeta_credito');

-- Pedido 3: cliente 2 le compra a la librería, ya pagado, en preparación y sin repartidor.
-- Es el que aparece en GET /api/pedido/listar para probar CU19 y CU20.
INSERT INTO pedidos (id, cliente_id, comercio_id, repartidor_id, estado, direccion_entrega, total, distancia_km, tiempo_estimado, comision) VALUES
(3, 2, 2, NULL, 'en_preparacion', 'Belgrano 567, Santo Tomé, Santa Fe', 4200.00, 0.8, 6, 700.00);

-- ---------- ITEMS_PEDIDO ----------
INSERT INTO items_pedido (id, pedido_id, producto_id, cantidad, precio_unit, subtotal) VALUES
(1, 1, 1, 1, 4500.00,  4500.00),
(2, 1, 2, 1, 32000.00, 32000.00),
(3, 2, 5, 1, 5300.00,  5300.00),
(4, 3, 4, 2, 2100.00,  4200.00);

-- ---------- PAGOS ----------
INSERT INTO pagos (id, pedido_id, metodo, estado, monto, referencia_externa, motivo_rechazo, fecha_pago) VALUES
(1, 1, 'mercadopago',     'aprobado',  36500.00, 'MP-REF-000123', NULL, '2026-08-27 10:15:00'),
(2, 2, 'tarjeta_credito', 'pendiente', 5300.00,  NULL,            NULL, NULL),
(3, 3, 'mercadopago',     'aprobado',  4200.00,  'MP-REF-000124', NULL, '2026-08-28 11:30:00');

-- ---------- UBICACIONES_REPARTIDOR ----------
INSERT INTO ubicaciones_repartidor (id, repartidor_id, pedido_id, latitud, longitud) VALUES
(1, 1, 1, -31.6725, -60.7825),
(2, 1, 1, -31.6720, -60.7818);

-- ---------- RECLAMOS ----------
-- Arranca en 'pendiente' y sin administrador: 'en_revision' significa que alguien
-- lo tomó, y un reclamo en revisión sin nadie asignado no lo podría resolver nadie
-- (PATCH /api/admin/reclamos/:id/resolver exige ser el asignado).
INSERT INTO reclamos (id, usuario_id, pedido_id, descripcion, estado, admin_asignado_id, resolucion) VALUES
(1, 2, 2, 'El pedido figura como pendiente de pago pero ya se descontó dinero de la tarjeta.', 'pendiente', NULL, NULL);

-- ---------- NOTIFICACIONES ----------
INSERT INTO notificaciones (id, usuario_id, tipo, mensaje, leida) VALUES
(1, 1, 'pedido_en_camino', 'Tu pedido #1 salió de Ferretería Central y está en camino.', FALSE),
(2, 1, 'pago_aprobado',    'Tu pago del pedido #1 fue aprobado.',                        TRUE),
(3, 2, 'pedido_creado',    'Creaste el pedido #2, falta confirmar el pago.',            FALSE);

-- ---------- COORDENADAS (SEMANA 9) ----------
-- Van como UPDATE y no dentro de los INSERT de arriba para no tocar los datos de
-- prueba que ya venían de las semanas anteriores.
--
-- Son puntos aproximados de Santo Tomé, Santa Fe. Alcanza con que sean plausibles
-- y distintos entre sí: con MAPS_MODO=mock la distancia de cada pedido sale de
-- estas coordenadas, así que el flujo completo anda apenas se importa el script.
UPDATE comercios SET latitud = -31.6642000, longitud = -60.7712000 WHERE id = 1; -- Av. Rivadavia 800
UPDATE comercios SET latitud = -31.6698000, longitud = -60.7648000 WHERE id = 2; -- Mitre 450

UPDATE clientes SET latitud = -31.6715000, longitud = -60.7690000 WHERE id = 1; -- San Martín 1234
UPDATE clientes SET latitud = -31.6760000, longitud = -60.7735000 WHERE id = 2; -- Belgrano 567

-- Foto fija del destino de los pedidos ya cargados. Este mismo UPDATE sirve para
-- rellenar una base que venía de antes de la semana 9.
UPDATE pedidos p
  INNER JOIN clientes c ON c.id = p.cliente_id
  SET p.destino_latitud = c.latitud, p.destino_longitud = c.longitud
  WHERE p.destino_latitud IS NULL;

-- Nota: no se insertan suscripciones_push de prueba a propósito. Son datos
-- que genera el navegador real (endpoint/keys únicos por dispositivo), no
-- tiene sentido simularlos a mano como al resto de las tablas.
