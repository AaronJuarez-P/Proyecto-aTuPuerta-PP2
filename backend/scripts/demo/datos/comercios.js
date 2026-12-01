// Los 50 comercios de la demo. Cada uno dice quien es, donde queda, cuando abre y cuanto se lo va a
// calificar; los productos salen del catalogo de su rubro (datos/catalogos.js) con una seleccion al azar
// pero fija (ver cargar-demo.js).
//
//   rubro     es la categoria del comercio, escrita como la reconoce el front (utils/categorias.js)
//             para elegir el icono y el tono: "Panadería", "Farmacia", etc.
//   ciudad    SF = Santa Fe, ST = Santo Tomé
//   direccion calle y altura, sin la ciudad. De las coordenadas se encarga resolver-direcciones.js
//             (datos/direcciones.json), que las consulta una sola vez a Georef.
//   horario   notacion compacta de lib.js. Sin horario, el comercio siempre se puede pedir.
//   color     el color de su logo
//   pop       que tan concurrido es, de 1 a 5. 0 = recien llegado: sin pedidos ni calificaciones.
//   rating    el promedio de estrellas que apunta a tener (sale con ruido, no clavado)
//   extras    productos propios, ademas de los del catalogo del rubro
//   propios   catalogo propio que reemplaza al del rubro (una dietetica no vende lo de un almacen)
//   incluir   productos del catalogo que el comercio tiene que mostrar si o si (los de la semilla)
//   horarioPedidos  solo los comercios sin franjas (los de la semilla): en que horario se arman sus pedidos
//             viejos, para que no caigan de noche aunque el comercio "siempre se pueda pedir"

const SEMILLA = true;

module.exports = [
    // ---------------------------------------------------------------- Supermercado
    { nombre: 'Súper El Puente', rubro: 'Supermercado', ciudad: 'SF', direccion: 'Bv. Gálvez 1560',
        horario: 'L-S 08:00-21:00; D 08:30-14:00', color: '#1f7a4d', pop: 5, rating: 4.4 },
    { nombre: 'Mercado Don Aurelio', rubro: 'Supermercado', ciudad: 'SF', direccion: 'Av. Freyre 2210',
        horario: 'L-S 08:30-20:30; D 09:00-13:00', color: '#c2410c', pop: 3, rating: 4.0 },
    { nombre: 'Supermercado Las Rosas', rubro: 'Supermercado', ciudad: 'ST', direccion: 'Av. 7 de Marzo 1800',
        horario: 'L-D 08:00-21:30', color: '#be123c', pop: 4, rating: 4.1 },
    { nombre: 'Súper Pueblo Nuevo', rubro: 'Supermercado', ciudad: 'ST', direccion: 'Sarmiento 2300',
        horario: 'L-S 08:00-21:00; D 09:00-13:00', color: '#2563eb', pop: 3, rating: 3.8 },

    // ---------------------------------------------------------------- Almacén
    { nombre: 'Almacén Natural Raíces', rubro: 'Almacén', ciudad: 'SF', direccion: 'Hipólito Yrigoyen 2650',
        horario: 'L-S 09:00-20:00', color: '#65a30d', pop: 2, rating: 4.8, propios: 'naturalRaices' },
    { nombre: 'Almacén Don Tito', rubro: 'Almacén', ciudad: 'ST', direccion: 'Belgrano 2300',
        horario: 'L-S 07:30-13:00,16:30-21:00', color: '#78350f', pop: 2, rating: 4.6 },
    { nombre: 'Almacén Doña Rosa', rubro: 'Almacén', ciudad: 'ST', direccion: 'Hipólito Yrigoyen 2300',
        horario: 'L-S 07:30-21:00; D 08:00-13:00', color: '#a21caf', pop: 2, rating: 4.3 },

    // ---------------------------------------------------------------- Verdulería
    { nombre: 'Verdulería La Huerta de Ana', rubro: 'Verdulería', ciudad: 'SF', direccion: 'Av. Aristóbulo del Valle 7240',
        horario: 'L-S 08:00-20:00; D 08:00-13:00', color: '#3f8f3f', pop: 4, rating: 4.7 },
    { nombre: 'Verdulería Don Pascual', rubro: 'Verdulería', ciudad: 'SF', direccion: 'Salta 3410',
        horario: 'L-S 07:30-20:30; D 08:00-13:00', color: '#a16207', pop: 3, rating: 4.2 },
    { nombre: 'Frutería El Naranjo', rubro: 'Verdulería', ciudad: 'ST', direccion: 'Av. 7 de Marzo 2300',
        horario: 'L-S 08:00-20:30', color: '#f59e0b', pop: 3, rating: 4.5 },
    { nombre: 'Verdulería Quinta Don Mateo', rubro: 'Verdulería', ciudad: 'ST', direccion: 'Rivadavia 1800',
        horario: 'L-S 08:00-20:00', color: '#4d7c0f', pop: 0, rating: null },

    // ---------------------------------------------------------------- Panadería
    { nombre: 'Panadería La Espiga', rubro: 'Panadería', ciudad: 'SF', direccion: 'Rivadavia 2780',
        horario: 'L-S 07:00-21:00; D 07:30-14:00', color: '#d69a00', pop: 5, rating: 4.7 },
    { nombre: 'Confitería del Centro', rubro: 'Panadería', ciudad: 'SF', direccion: '25 de Mayo 2455',
        horario: 'L-S 07:30-21:30; D 09:00-14:00', color: '#8b1e3f', pop: 3, rating: 4.3, extras: 'confiteriaDelCentro' },
    { nombre: 'Panadería El Trigal', rubro: 'Panadería', ciudad: 'ST', direccion: 'San Martín 2300',
        horario: 'L-S 06:30-20:30; D 07:00-13:00', color: '#b45309', pop: 4, rating: 4.5 },
    { nombre: 'Panificados Doña María', rubro: 'Panadería', ciudad: 'ST', direccion: 'Libertad 1800',
        horario: 'L-S 07:00-20:00', color: '#9a3412', pop: 2, rating: 3.9 },

    // ---------------------------------------------------------------- Kiosco
    { nombre: 'Maxikiosco 24', rubro: 'Kiosco', ciudad: 'SF', direccion: 'Bv. Pellegrini 2850',
        horario: 'L-D 00:00-24:00', color: '#e11d48', pop: 4, rating: 4.2 },
    { nombre: 'Kiosco El Estudiante', rubro: 'Kiosco', ciudad: 'SF', direccion: 'Mendoza 2660',
        horario: 'L-V 07:00-22:00; S 09:00-20:00', color: '#4338ca', pop: 3, rating: 4.4 },
    { nombre: 'Kiosco La Parada', rubro: 'Kiosco', ciudad: 'ST', direccion: 'Mariano Moreno 1800',
        horario: 'L-D 06:30-23:00', color: '#eab308', pop: 3, rating: 4.0 },
    { nombre: 'Maxikiosco Las Palmeras', rubro: 'Kiosco', ciudad: 'ST', direccion: 'Alvear 2300',
        horario: 'L-D 00:00-24:00', color: '#0e7490', pop: 3, rating: 4.1 },

    // ---------------------------------------------------------------- Bebidas
    { nombre: 'Distribuidora La Fresca', rubro: 'Bebidas', ciudad: 'SF', direccion: 'Av. Gral. López 2980',
        horario: 'L,X-S 08:00-19:00', color: '#0284c7', pop: 3, rating: 4.5 },
    { nombre: 'Aguas y Jugos del Litoral', rubro: 'Bebidas', ciudad: 'SF', direccion: 'Urquiza 2650',
        horario: 'L-S 08:00-20:00', color: '#0f766e', pop: 2, rating: 3.8 },
    { nombre: 'Bebidas El Sifón', rubro: 'Bebidas', ciudad: 'ST', direccion: 'Falucho 2300',
        horario: 'L-S 08:30-20:00; D 09:00-13:00', color: '#0369a1', pop: 2, rating: 4.1 },

    // ---------------------------------------------------------------- Farmacia
    { nombre: 'Farmacia Candioti 24 h', rubro: 'Farmacia', ciudad: 'SF', direccion: 'Bv. Gálvez 2100',
        horario: 'L-D 00:00-24:00', color: '#059669', pop: 4, rating: 4.3 },
    { nombre: 'Farmacia Santa Rita', rubro: 'Farmacia', ciudad: 'SF', direccion: 'Av. Peñaloza 5150',
        horario: 'L-S 08:30-21:00; D 09:00-13:00', color: '#7c3aed', pop: 3, rating: 4.4 },
    { nombre: 'Farmacia del Pueblo', rubro: 'Farmacia', ciudad: 'ST', direccion: 'San Martín 1800',
        horario: 'L-S 08:00-21:00; D 09:00-13:00', color: '#0d9488', pop: 5, rating: 4.6 },
    { nombre: 'Farmacia Mitre', rubro: 'Farmacia', ciudad: 'ST', direccion: 'Entre Ríos 1800',
        horario: 'L-V 08:00-20:30; S 09:00-13:00', color: '#1e40af', pop: 3, rating: 4.0 },

    // ---------------------------------------------------------------- Perfumería
    { nombre: 'Perfumería Aroma', rubro: 'Perfumería', ciudad: 'SF', direccion: 'San Martín 2550',
        horario: 'L-V 09:00-13:00,16:30-20:30; S 09:00-13:00', color: '#be185d', pop: 2, rating: 4.5 },
    { nombre: 'Perfumería Esencia', rubro: 'Perfumería', ciudad: 'ST', direccion: 'Avellaneda 1800',
        horario: 'L-S 09:00-20:00', color: '#db2777', pop: 2, rating: 4.1 },

    // ---------------------------------------------------------------- Librería
    // Las dos primeras cuentas de la semilla (botones de prueba del login): mismo email y CUIL de siempre,
    // y las coordenadas de la semilla. Sin horario, siempre se les puede pedir.
    { nombre: 'Librería del Sur', rubro: 'Librería', ciudad: 'ST', direccion: 'Mitre 450', semilla: SEMILLA,
        email: 'libreria.sur@test.com', cuit: '20405060708', lat: -31.6698, lon: -60.7648,
        horario: null, horarioTexto: 'Lun a Vie 09:00-19:00', horarioPedidos: 'L-V 09:00-19:00',
        incluir: ['Cuaderno A4 tapa dura', 'Cartuchera triple'], color: '#1d4ed8', pop: 5, rating: 4.5 },
    { nombre: 'Librería Rayuela', rubro: 'Librería', ciudad: 'SF', direccion: '9 de Julio 2540',
        horario: 'L-V 08:30-12:30,16:30-20:30; S 09:00-13:00', color: '#6d28d9', pop: 3, rating: 4.8 },
    { nombre: 'Papelería El Lápiz', rubro: 'Librería', ciudad: 'SF', direccion: 'Bv. Gálvez 2390',
        horario: 'L-V 08:00-19:30; S 09:00-13:00', color: '#ea580c', pop: 3, rating: 4.2 },
    { nombre: 'Librería Tinta y Papel', rubro: 'Librería', ciudad: 'ST', direccion: 'Sarmiento 1800',
        horario: 'L-S 08:30-20:00', color: '#3730a3', pop: 2, rating: 3.9 },

    // ---------------------------------------------------------------- Ferretería
    { nombre: 'Ferretería Central', rubro: 'Ferretería', ciudad: 'ST', direccion: 'Av. Rivadavia 800', semilla: SEMILLA,
        email: 'ferreteria.central@test.com', cuit: '20304050607', lat: -31.6642, lon: -60.7712,
        horario: null, horarioTexto: 'Lun a Sáb 08:00-20:00', horarioPedidos: 'L-S 08:00-20:00',
        incluir: ['Martillo carpintero', 'Taladro percutor 650W', 'Caja de tornillos (100u)'], color: '#d97706', pop: 5, rating: 4.3 },
    { nombre: 'Ferretería El Tornillo', rubro: 'Ferretería', ciudad: 'SF', direccion: 'Av. Gral. López 3250',
        horario: 'L-V 08:00-12:30,15:30-19:30; S 08:00-13:00', color: '#475569', pop: 3, rating: 4.6 },
    { nombre: 'Ferretería La Llave', rubro: 'Ferretería', ciudad: 'SF', direccion: 'Av. Freyre 2680',
        horario: 'L-V 08:00-19:00; S 08:00-13:00', color: '#b91c1c', pop: 3, rating: 4.1 },
    { nombre: 'Ferretería San José', rubro: 'Ferretería', ciudad: 'ST', direccion: '7 de Marzo 2800',
        horario: 'L-S 08:00-19:30', color: '#92400e', pop: 2, rating: 3.7 },

    // ---------------------------------------------------------------- Indumentaria
    { nombre: 'Tienda Alma', rubro: 'Indumentaria', ciudad: 'SF', direccion: 'San Martín 2610',
        horario: 'L-S 09:30-20:30', color: '#c026d3', pop: 4, rating: 4.6 },
    { nombre: 'Moda Litoral', rubro: 'Indumentaria', ciudad: 'SF', direccion: '25 de Mayo 2680',
        horario: 'L-S 09:00-21:00', color: '#1e3a8a', pop: 3, rating: 4.0 },
    { nombre: 'Mundo Bebé', rubro: 'Indumentaria', ciudad: 'ST', direccion: 'Belgrano 1800',
        horario: 'L-S 09:00-13:00,16:30-20:30', color: '#ec4899', pop: 2, rating: 4.7 },
    { nombre: 'Urbano Jeans & Co.', rubro: 'Indumentaria', ciudad: 'ST', direccion: 'Lisandro de la Torre 1800',
        horario: 'L-S 09:30-20:30', color: '#334155', pop: 2, rating: 3.8 },

    // ---------------------------------------------------------------- Calzado
    { nombre: 'Calzados Paso Firme', rubro: 'Calzado', ciudad: 'SF', direccion: 'Mendoza 2790',
        horario: 'L-S 09:30-20:30', color: '#8b5a2b', pop: 2, rating: 4.4 },
    { nombre: 'Calzados La Suela', rubro: 'Calzado', ciudad: 'ST', direccion: 'Córdoba 1800',
        horario: 'L-S 09:00-20:00', color: '#57534e', pop: 2, rating: 4.4 },

    // ---------------------------------------------------------------- Mascotas
    { nombre: 'Pet Shop Huellitas', rubro: 'Mascotas', ciudad: 'SF', direccion: 'Av. Aristóbulo del Valle 7580',
        horario: 'L-S 09:00-20:00; D 10:00-13:00', color: '#ca8a04', pop: 4, rating: 4.8 },
    { nombre: 'Pelusa Alimentos para Mascotas', rubro: 'Mascotas', ciudad: 'SF', direccion: 'Salta 2950',
        horario: 'L-V 08:30-19:30; S 09:00-13:00', color: '#e8574a', pop: 2, rating: 4.1 },
    { nombre: 'Mascotas El Rancho', rubro: 'Mascotas', ciudad: 'ST', direccion: 'Alberdi 1800',
        horario: 'L-S 09:00-20:00', color: '#84cc16', pop: 3, rating: 4.4 },

    // ---------------------------------------------------------------- Electrónica
    { nombre: 'Tecno Store', rubro: 'Electrónica', ciudad: 'SF', direccion: 'San Martín 2490',
        horario: 'L-S 09:30-20:30', color: '#4f46e5', pop: 4, rating: 4.3 },
    { nombre: 'Conecta Móvil', rubro: 'Electrónica', ciudad: 'SF', direccion: '9 de Julio 2860',
        horario: 'L-S 09:00-20:30', color: '#0891b2', pop: 0, rating: null },
    { nombre: 'Computación Bit', rubro: 'Electrónica', ciudad: 'ST', direccion: 'Castelli 1800',
        horario: 'L-V 09:00-19:30; S 09:00-13:00', color: '#3b82f6', pop: 3, rating: 4.6 },

    // ---------------------------------------------------------------- Juguetería
    { nombre: 'Juguetería El Mundo de Lolo', rubro: 'Juguetería', ciudad: 'SF', direccion: 'Francia 2410',
        horario: 'L,X-S 09:30-20:00; D 10:00-14:00', color: '#f97316', pop: 3, rating: 4.7 },
    { nombre: 'Juguetería Arco Iris', rubro: 'Juguetería', ciudad: 'ST', direccion: 'Urquiza 2300',
        horario: 'L-S 09:30-20:00', color: '#d946ef', pop: 2, rating: 4.2 }
];
