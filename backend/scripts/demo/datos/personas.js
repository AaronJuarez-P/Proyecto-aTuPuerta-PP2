// Las personas inventadas de la demo: clientes, repartidores y lo que escriben al calificar.
// Todas las cuentas nuevas usan el dominio @demo.test (reservado para pruebas: no pisa ninguna cuenta real)
// y la contrasena Test1234!, como la semilla.

// direccion: calle y altura, sin la ciudad (resolver-direcciones.js le busca las coordenadas)
const clientes = [
    // Santa Fe
    { nombre: 'Valentina Ruiz', email: 'valentina.ruiz@demo.test', ciudad: 'SF', direccion: 'Mendoza 3120' },
    { nombre: 'Mateo Benítez', email: 'mateo.benitez@demo.test', ciudad: 'SF', direccion: 'Salta 2780' },
    { nombre: 'Camila Sosa', email: 'camila.sosa@demo.test', ciudad: 'SF', direccion: 'Urquiza 3010' },
    { nombre: 'Lautaro Ibarra', email: 'lautaro.ibarra@demo.test', ciudad: 'SF', direccion: 'Francia 2980' },
    { nombre: 'Florencia Acosta', email: 'florencia.acosta@demo.test', ciudad: 'SF', direccion: '9 de Julio 3140' },
    { nombre: 'Tomás Giménez', email: 'tomas.gimenez@demo.test', ciudad: 'SF', direccion: 'Bv. Gálvez 1840' },
    { nombre: 'Julieta Romero', email: 'julieta.romero@demo.test', ciudad: 'SF', direccion: 'Av. Freyre 2450' },
    { nombre: 'Franco Medina', email: 'franco.medina@demo.test', ciudad: 'SF', direccion: 'Hipólito Yrigoyen 2980' },
    { nombre: 'Agustina Vera', email: 'agustina.vera@demo.test', ciudad: 'SF', direccion: '25 de Mayo 3050' },
    { nombre: 'Nicolás Cabrera', email: 'nicolas.cabrera@demo.test', ciudad: 'SF', direccion: 'Av. Gral. López 2650' },
    { nombre: 'Micaela Ledesma', email: 'micaela.ledesma@demo.test', ciudad: 'SF', direccion: 'Rivadavia 3010' },
    { nombre: 'Joaquín Peralta', email: 'joaquin.peralta@demo.test', ciudad: 'SF', direccion: 'Lisandro de la Torre 3300' },
    // Santo Tomé
    { nombre: 'Sofía Aguirre', email: 'sofia.aguirre@demo.test', ciudad: 'ST', direccion: 'Sarmiento 2040' },
    { nombre: 'Bruno Escobar', email: 'bruno.escobar@demo.test', ciudad: 'ST', direccion: 'Belgrano 1560' },
    { nombre: 'Luciana Domínguez', email: 'luciana.dominguez@demo.test', ciudad: 'ST', direccion: 'San Martín 2520' },
    { nombre: 'Facundo Rojas', email: 'facundo.rojas@demo.test', ciudad: 'ST', direccion: 'Av. 7 de Marzo 2040' },
    { nombre: 'Martina Herrera', email: 'martina.herrera@demo.test', ciudad: 'ST', direccion: 'Rivadavia 2300' },
    { nombre: 'Ignacio Paz', email: 'ignacio.paz@demo.test', ciudad: 'ST', direccion: 'Alberdi 2040' },
    { nombre: 'Rocío Villalba', email: 'rocio.villalba@demo.test', ciudad: 'ST', direccion: 'Lisandro de la Torre 2040' },
    { nombre: 'Gonzalo Funes', email: 'gonzalo.funes@demo.test', ciudad: 'ST', direccion: 'Entre Ríos 2040' },
    { nombre: 'Antonella Barrios', email: 'antonella.barrios@demo.test', ciudad: 'ST', direccion: 'Libertad 2040' },
    { nombre: 'Emiliano Cardozo', email: 'emiliano.cardozo@demo.test', ciudad: 'ST', direccion: 'Mariano Moreno 2040' },
    { nombre: 'Candela Molina', email: 'candela.molina@demo.test', ciudad: 'ST', direccion: 'Córdoba 2040' },
    { nombre: 'Ramiro Quiroga', email: 'ramiro.quiroga@demo.test', ciudad: 'ST', direccion: 'Hipólito Yrigoyen 2540' },
    { nombre: 'Abril Coria', email: 'abril.coria@demo.test', ciudad: 'ST', direccion: 'Castelli 2800' }
];

// DNI de 7 u 8 digitos sin ceros adelante. La licencia es el mismo numero (salvo con bicicleta, que no
// lleva): es lo que exigen validarLicencia y esDniValido. Disponible = FALSE: en la demo la unica
// repartidora que trabaja es la que se prende a mano (Lucia, de la semilla).
const repartidores = [
    { nombre: 'Diego Barrionuevo', email: 'diego.barrionuevo@demo.test', dni: '33456789', vehiculo: 'moto', patente: 'A482KDF' },
    { nombre: 'Federico Luna', email: 'federico.luna@demo.test', dni: '35120987', vehiculo: 'moto', patente: 'A915RTP' },
    { nombre: 'Paula Giordano', email: 'paula.giordano@demo.test', dni: '38765432', vehiculo: 'bicicleta', patente: 'SINPATD1' },
    { nombre: 'Sergio Maidana', email: 'sergio.maidana@demo.test', dni: '29876543', vehiculo: 'auto', patente: 'AC331NB' }
];

// ---------------------------------------------------------------------------
// Lo que escriben al calificar (los comentarios publicos, hasta 300 caracteres)
// ---------------------------------------------------------------------------

// Segun las estrellas que le puso al comercio
const COMENTARIOS_POR_PUNTAJE = {
    5: [
        'Todo perfecto, llegó rápido y bien embalado.',
        'Excelente atención, lo recomiendo.',
        'Muy buena calidad y llegó antes de lo previsto.',
        'Siempre piden bien y llega todo en orden. Gracias.',
        'Impecable. Volvería a pedir sin dudarlo.',
        'Atención de diez y el repartidor muy amable.',
        'Todo como en el pedido y a precio justo.',
        'Rápido, prolijo y cordial.'
    ],
    4: [
        'Todo bien, tardó un poquito más de lo esperado.',
        'Buen servicio, el pedido llegó completo.',
        'Muy bueno, solo mejoraría un poco el embalaje.',
        'Recomendable, buena relación precio-calidad.',
        'Llegó todo bien, la próxima vuelvo a pedir.'
    ],
    3: [
        'Cumplió, pero tardó bastante en llegar.',
        'Correcto, nada del otro mundo.',
        'El pedido llegó bien pero con un pequeño faltante.'
    ],
    2: [
        'Demoró mucho más de lo que decía la app.',
        'Faltaba un producto y no me avisaron.'
    ],
    1: [
        'No llegó como lo pedí, muy decepcionante.',
        'Mala experiencia, tardaron muchísimo.'
    ]
};

// Segun el rubro del comercio: se mezclan con los de arriba cuando el puntaje es de 4 o 5
const COMENTARIOS_POR_RUBRO = {
    'Supermercado': ['Trajeron todo lo de la lista, cada cosa bien separada.', 'Buenos precios y rapidísimos.', 'Los productos llegaron bien elegidos y en buen estado.'],
    'Almacén': ['Atención de barrio, siempre amables.', 'Tenían todo lo que necesitaba para el finde.'],
    'Verdulería': ['Verduras fresquísimas, se nota que las eligen.', 'La fruta llegó en su punto.', 'Todo bien seleccionado, voy a repetir.'],
    'Panadería': ['El pan llegó calentito y las medialunas riquísimas.', 'Las facturas estaban frescas, súper recomendable.', 'Pan crocante, como tiene que ser.'],
    'Kiosco': ['Me salvaron la noche, llegó en quince minutos.', 'Rápido y con todo lo que pedí.'],
    'Bebidas': ['Entrega puntual y la caja bien cargada.', 'Muy cómodo para pedir los packs pesados.'],
    'Farmacia': ['Muy buena atención, me asesoraron por teléfono.', 'Rápidos con lo urgente, gracias.', 'Todo bien embalado y con el ticket.'],
    'Perfumería': ['Los productos llegaron originales y bien cuidados.', 'Hermoso packaging, ideal para regalar.'],
    'Librería': ['Conseguí todo lo de la lista de útiles.', 'Útiles de calidad y muy buena atención.'],
    'Ferretería': ['Tenían todo lo que necesitaba para la obra.', 'Me asesoraron bien con los materiales.'],
    'Indumentaria': ['El talle me quedó perfecto y la tela es de buena calidad.', 'Linda ropa y buena atención.'],
    'Calzado': ['Muy cómodas y llegaron en su caja, perfectas.', 'El calzado es de buena calidad.'],
    'Mascotas': ['A mi perro le encantó el alimento.', 'Llegó justo cuando se estaba terminando, gracias.'],
    'Electrónica': ['Producto original y bien embalado.', 'Funciona perfecto y la entrega fue rápida.'],
    'Juguetería': ['A mi hija le encantó el regalo.', 'Llegó justo para el cumpleaños.']
};

module.exports = { clientes, repartidores, COMENTARIOS_POR_PUNTAJE, COMENTARIOS_POR_RUBRO };
