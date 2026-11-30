// Prueba de las funciones puras de services/horario.service.js (semana 15, horario de atencion).
// No necesita servidor ni base: solo requiere el servicio. Lo que depende de la base (el filtro
// "abiertos ahora", el orden del catalogo, el carrito con un comercio cerrado) lo prueba la seccion
// "Horarios" de prueba-flujos.js.
//
// Uso (desde backend/):
//   node scripts/prueba-horarios.js
//
// Sale con codigo distinto de 0 si algo falla.
//
// Los "momentos" son { dia, hora } como los devuelve momentoLocal: dia de 1 (lunes) a 7 (domingo)
// y la hora como HH:MM:SS. Se arman a mano para no depender de la hora a la que se corra.

let pasos = 0;
let fallos = 0;

const verificar = (descripcion, condicion, detalle) => {
    pasos++;

    if (condicion) {
        console.log(`  [OK]    ${descripcion}`);
    } else {
        fallos++;
        console.log(`  [FALLO] ${descripcion}`);
        if (detalle !== undefined) {
            console.log(`          ${detalle}`);
        }
    }
};

// Corre una verificacion que puede explotar (porque la funcion no existe todavia): en vez de cortar
// el script, la cuenta como FALLO y sigue
const intentar = (descripcion, fn) => {
    try {
        const { condicion, detalle } = fn();
        verificar(descripcion, condicion, detalle);
    } catch (error) {
        verificar(descripcion, false, `se cortó: ${error.message}`);
    }
};

const seccion = (titulo) => console.log(`\n== ${titulo} ==`);

let servicio;

try {
    servicio = require('../src/services/horario.service');
} catch (error) {
    verificar('existe services/horario.service.js', false, error.message);
    console.log(`\n${pasos - fallos}/${pasos} verificaciones OK - ${fallos} FALLARON`);
    process.exit(1);
}

const { momentoLocal, validarFranjas, estadoHorario } = servicio;

const mismo = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---------------------------------------------------------------------------
seccion("momentoLocal: la hora de Argentina, venga de donde venga el reloj");
// ---------------------------------------------------------------------------
// Argentina es UTC-3 todo el año. Un instante cerca de la medianoche es donde se nota un
// backend que usa la zona horaria de la maquina en vez de la de Argentina.
for (const [instante, esperado, descripcion] of [
    ['2026-11-30T02:30:00Z', { dia: 7, hora: '23:30:00' }, 'domingo a la noche en Argentina (ya es lunes en UTC)'],
    ['2026-11-30T15:00:00Z', { dia: 1, hora: '12:00:00' }, 'lunes a mediodía'],
    ['2026-11-30T03:00:00Z', { dia: 1, hora: '00:00:00' }, 'la medianoche es 00:00:00, no 24:00:00'],
    ['2026-11-30T02:59:59Z', { dia: 7, hora: '23:59:59' }, 'un segundo antes de la medianoche'],
    ['2026-12-06T02:59:59Z', { dia: 6, hora: '23:59:59' }, 'sábado a la noche'],
    ['2026-12-01T12:05:09Z', { dia: 2, hora: '09:05:09' }, 'martes, con minutos y segundos de una cifra']
]) {
    intentar(`${instante} -> día ${esperado.dia}, ${esperado.hora} (${descripcion})`, () => {
        const obtenido = momentoLocal(new Date(instante));
        return { condicion: mismo(obtenido, esperado), detalle: `obtuvo ${JSON.stringify(obtenido)}` };
    });
}

intentar('los siete días de la semana, de lunes (1) a domingo (7)', () => {
    // 2026-11-30 es lunes. A las 15:00Z son las 12:00 en Argentina: el mismo día en los dos husos
    const dias = [0, 1, 2, 3, 4, 5, 6].map((n) => momentoLocal(new Date(Date.UTC(2026, 10, 30 + n, 15, 0, 0))).dia);
    return { condicion: mismo(dias, [1, 2, 3, 4, 5, 6, 7]), detalle: dias.join(',') };
});

intentar('sin argumento usa el momento de ahora, con la forma de siempre', () => {
    const ahora = momentoLocal();
    return {
        condicion: Number.isInteger(ahora.dia) && ahora.dia >= 1 && ahora.dia <= 7 && /^\d\d:\d\d:\d\d$/.test(ahora.hora),
        detalle: JSON.stringify(ahora)
    };
});

intentar('no cambia con la zona horaria del proceso (se prueba con tres)', () => {
    const anterior = process.env.TZ;
    const resultados = [];

    try {
        for (const zona of ['Pacific/Kiritimati', 'America/Los_Angeles', 'Asia/Tokyo']) {
            process.env.TZ = zona;
            resultados.push(JSON.stringify(momentoLocal(new Date('2026-11-30T02:30:00Z'))));
        }
    } finally {
        if (anterior === undefined) {
            delete process.env.TZ;
        } else {
            process.env.TZ = anterior;
        }
    }

    const esperado = JSON.stringify({ dia: 7, hora: '23:30:00' });
    return { condicion: resultados.every((r) => r === esperado), detalle: resultados.join(' | ') };
});

// ---------------------------------------------------------------------------
seccion("validarFranjas: lo que vale y lo que no");
// ---------------------------------------------------------------------------
const franja = (dia, abre, cierra) => ({ dia, abre, cierra });

intentar('un arreglo vacío es válido: deja al comercio sin horario', () => {
    const resultado = validarFranjas([]);
    return { condicion: mismo(resultado, { franjas: [] }), detalle: JSON.stringify(resultado) };
});

for (const [descripcion, entrada] of [
    ['una franja', [franja(1, '09:00', '13:00')]],
    ['dos franjas el mismo día (horario cortado)', [franja(2, '09:00', '13:00'), franja(2, '17:00', '21:00')]],
    ['dos franjas pegadas, que se tocan sin superponerse', [franja(3, '09:00', '13:00'), franja(3, '13:00', '17:00')]],
    ['de 00:00 a 24:00', [franja(4, '00:00', '24:00')]],
    ['la franja más corta, de un minuto', [franja(5, '00:00', '00:01')]],
    ['hasta las 23:59 y desde las 00:00 del día siguiente (como se carga lo que cruza la medianoche)', [franja(5, '20:00', '24:00'), franja(6, '00:00', '02:00')]],
    ['lo mismo en todos los días', [1, 2, 3, 4, 5, 6, 7].map((dia) => franja(dia, '00:00', '24:00'))],
    ['dos franjas por día, los siete días', [1, 2, 3, 4, 5, 6, 7].flatMap((dia) => [franja(dia, '08:00', '12:00'), franja(dia, '16:00', '20:00')])]
]) {
    intentar(`vale: ${descripcion}`, () => {
        const resultado = validarFranjas(entrada);
        return { condicion: Array.isArray(resultado.franjas) && resultado.error === undefined, detalle: JSON.stringify(resultado) };
    });
}

intentar('devuelve las franjas ordenadas por día y por hora de apertura, sin campos de más', () => {
    const resultado = validarFranjas([
        { dia: 3, abre: '17:00', cierra: '21:00', id: 99, otro: 'x' },
        franja(1, '09:00', '13:00'),
        franja(3, '09:00', '13:00')
    ]);
    const esperado = [franja(1, '09:00', '13:00'), franja(3, '09:00', '13:00'), franja(3, '17:00', '21:00')];
    return { condicion: mismo(resultado.franjas, esperado), detalle: JSON.stringify(resultado) };
});

intentar('no modifica lo que recibe', () => {
    const entrada = [franja(3, '17:00', '21:00'), franja(1, '09:00', '13:00')];
    const copia = JSON.stringify(entrada);
    validarFranjas(entrada);
    return { condicion: JSON.stringify(entrada) === copia };
});

// Cada uno de estos da { error: "<un texto en castellano>" } y no { franjas }
const casosInvalidos = [
    // La lista en si
    ['algo que no es un arreglo: undefined', undefined],
    ['algo que no es un arreglo: null', null],
    ['algo que no es un arreglo: un texto', 'lunes de 9 a 13'],
    ['algo que no es un arreglo: un objeto', { franjas: [] }],
    ['algo que no es un arreglo: un número', 5],
    // Cada franja
    ['una franja que es null', [null]],
    ['una franja que es un texto', ['09:00-13:00']],
    ['una franja que es un arreglo', [[1, '09:00', '13:00']]],
    // El día
    ['día 0', [franja(0, '09:00', '13:00')]],
    ['día 8', [franja(8, '09:00', '13:00')]],
    ['día -1', [franja(-1, '09:00', '13:00')]],
    ['día con decimales', [franja(1.5, '09:00', '13:00')]],
    ['día como texto', [franja('1', '09:00', '13:00')]],
    ['día null', [franja(null, '09:00', '13:00')]],
    ['sin día', [{ abre: '09:00', cierra: '13:00' }]],
    // La apertura
    ['abre 25:00', [franja(1, '25:00', '26:00')]],
    ['abre 24:00 (la apertura llega hasta 23:59)', [franja(1, '24:00', '24:00')]],
    ['abre con minutos de más (09:60)', [franja(1, '09:60', '13:00')]],
    ['abre sin el cero de adelante (9:00)', [franja(1, '9:00', '13:00')]],
    ['abre con segundos (09:00:00)', [franja(1, '09:00:00', '13:00')]],
    ['abre como número', [franja(1, 900, '13:00')]],
    ['abre un texto cualquiera', [franja(1, 'temprano', '13:00')]],
    ['sin hora de apertura', [{ dia: 1, cierra: '13:00' }]],
    // El cierre
    ['cierra 24:30', [franja(1, '09:00', '24:30')]],
    ['cierra 24:01', [franja(1, '09:00', '24:01')]],
    ['cierra 25:00', [franja(1, '09:00', '25:00')]],
    ['cierra 00:00 (el cierre empieza en 00:01)', [franja(1, '00:00', '00:00')]],
    ['cierra null', [franja(1, '09:00', null)]],
    ['sin hora de cierre', [{ dia: 1, abre: '09:00' }]],
    // La relacion entre las dos
    ['abre y cierra a la misma hora', [franja(1, '09:00', '09:00')]],
    ['cierra antes de abrir', [franja(1, '20:00', '02:00')]],
    // Las franjas de un mismo dia
    ['dos franjas que se superponen', [franja(2, '09:00', '13:00'), franja(2, '12:00', '15:00')]],
    ['una franja adentro de otra', [franja(2, '09:00', '17:00'), franja(2, '10:00', '12:00')]],
    ['la misma franja dos veces', [franja(2, '09:00', '13:00'), franja(2, '09:00', '13:00')]],
    ['superpuestas, cargadas en desorden', [franja(2, '12:00', '15:00'), franja(2, '09:00', '13:00')]],
    ['tres franjas el mismo día', [franja(4, '08:00', '10:00'), franja(4, '12:00', '14:00'), franja(4, '18:00', '20:00')]]
];

for (const [descripcion, entrada] of casosInvalidos) {
    intentar(`no vale: ${descripcion}`, () => {
        const resultado = validarFranjas(entrada);
        return {
            condicion: typeof resultado?.error === 'string' && resultado.error.length > 0 && resultado.franjas === undefined,
            detalle: JSON.stringify(resultado)
        };
    });
}

// Cada error se explica en castellano, con el día cuando hace falta
intentar('el error de dos franjas superpuestas nombra el día: "El martes tiene dos franjas que se superponen"', () => {
    const resultado = validarFranjas([franja(2, '09:00', '13:00'), franja(2, '12:00', '15:00')]);
    return { condicion: resultado.error === 'El martes tiene dos franjas que se superponen', detalle: JSON.stringify(resultado) };
});

intentar('el de tres franjas dice que el máximo es dos por día', () => {
    const resultado = validarFranjas([franja(4, '08:00', '10:00'), franja(4, '12:00', '14:00'), franja(4, '18:00', '20:00')]);
    return { condicion: /jueves/.test(resultado.error) && /dos/.test(resultado.error), detalle: JSON.stringify(resultado) };
});

intentar('los errores no son todos el mismo texto: cada caso tiene el suyo', () => {
    const mensajes = new Set(casosInvalidos.map(([, entrada]) => validarFranjas(entrada).error));
    // Hay más de 8 clases de error distintas (la lista, la franja, el día, la apertura, el cierre,
    // el orden, la superposición y el máximo por día)
    return { condicion: mensajes.size >= 8, detalle: `${mensajes.size} mensajes distintos: ${[...mensajes].join(' | ')}` };
});

intentar('un día sin franjas conflictivas no se ve afectado por los demás: lunes y martes iguales valen', () => {
    const resultado = validarFranjas([franja(1, '09:00', '13:00'), franja(2, '09:00', '13:00')]);
    return { condicion: Array.isArray(resultado.franjas) && resultado.franjas.length === 2, detalle: JSON.stringify(resultado) };
});

// ---------------------------------------------------------------------------
seccion("estadoHorario: abierto o cerrado, y qué decirle al cliente");
// ---------------------------------------------------------------------------
const momento = (dia, hora) => ({ dia, hora });
const jornada = [1, 2, 3, 4, 5].flatMap((dia) => [franja(dia, '09:00', '13:00'), franja(dia, '17:00', '21:00')]);

// Lunes a viernes de 09:00 a 13:00 y de 17:00 a 21:00
for (const [dia, hora, abierto, texto] of [
    [1, '10:00:00', true, 'Abierto · cierra a las 13:00'],
    [1, '09:00:00', true, 'Abierto · cierra a las 13:00'],
    [1, '12:59:59', true, 'Abierto · cierra a las 13:00'],
    [1, '13:00:00', false, 'Abre hoy a las 17:00'],
    [1, '14:00:00', false, 'Abre hoy a las 17:00'],
    [1, '08:59:59', false, 'Abre hoy a las 09:00'],
    [1, '00:00:00', false, 'Abre hoy a las 09:00'],
    [1, '17:00:00', true, 'Abierto · cierra a las 21:00'],
    [1, '20:59:59', true, 'Abierto · cierra a las 21:00'],
    [1, '21:00:00', false, 'Abre mañana a las 09:00'],
    [1, '23:59:59', false, 'Abre mañana a las 09:00'],
    [4, '21:30:00', false, 'Abre mañana a las 09:00'],
    [5, '22:00:00', false, 'Abre el lunes a las 09:00'],
    [5, '21:00:00', false, 'Abre el lunes a las 09:00'],
    [6, '12:00:00', false, 'Abre el lunes a las 09:00'],
    [7, '23:30:00', false, 'Abre mañana a las 09:00']
]) {
    intentar(`lunes a viernes 9-13 y 17-21, día ${dia} a las ${hora}: ${texto}`, () => {
        const resultado = estadoHorario(jornada, momento(dia, hora));
        return { condicion: resultado.abierto === abierto && resultado.texto === texto, detalle: JSON.stringify(resultado) };
    });
}

// De 00:00 a 24:00
const siempre = [1, 2, 3, 4, 5, 6, 7].map((dia) => franja(dia, '00:00', '24:00'));

for (const [dia, hora] of [[1, '00:00:00'], [3, '12:00:00'], [7, '23:59:59']]) {
    intentar(`de 00:00 a 24:00, día ${dia} a las ${hora}: abierto, y cierra a la medianoche`, () => {
        const resultado = estadoHorario(siempre, momento(dia, hora));
        return { condicion: resultado.abierto === true && resultado.texto === 'Abierto · cierra a la medianoche', detalle: JSON.stringify(resultado) };
    });
}

intentar('una franja que termina a las 24:00 dice "cierra a la medianoche"; una que termina a las 20:30, "cierra a las 20:30"', () => {
    const de24 = estadoHorario([franja(3, '20:00', '24:00')], momento(3, '21:00:00'));
    const de2030 = estadoHorario([franja(3, '18:00', '20:30')], momento(3, '19:00:00'));
    return {
        condicion: de24.texto === 'Abierto · cierra a la medianoche' && de2030.texto === 'Abierto · cierra a las 20:30',
        detalle: `${de24.texto} | ${de2030.texto}`
    };
});

intentar('con dos franjas el mismo día, el cierre que dice es el de la franja en la que está', () => {
    const franjas = [franja(3, '06:00', '08:00'), franja(3, '20:00', '24:00')];
    const temprano = estadoHorario(franjas, momento(3, '07:00:00'));
    const tarde = estadoHorario(franjas, momento(3, '21:00:00'));
    const siesta = estadoHorario(franjas, momento(3, '12:00:00'));
    return {
        condicion: temprano.texto === 'Abierto · cierra a las 08:00' && tarde.texto === 'Abierto · cierra a la medianoche' && siesta.texto === 'Abre hoy a las 20:00',
        detalle: `${temprano.texto} | ${tarde.texto} | ${siesta.texto}`
    };
});

// Sin franjas: ni abierto ni cerrado
for (const [descripcion, franjas] of [['un arreglo vacío', []], ['null', null], ['undefined', undefined]]) {
    intentar(`sin franjas (${descripcion}): abierto y texto en null`, () => {
        const resultado = estadoHorario(franjas, momento(1, '10:00:00'));
        return { condicion: resultado.abierto === null && resultado.texto === null, detalle: JSON.stringify(resultado) };
    });
}

// La busqueda de la proxima apertura recorre hasta 7 dias hacia adelante
const soloElMiercoles = [franja(3, '10:00', '12:00')];

for (const [dia, hora, texto] of [
    [3, '09:00:00', 'Abre hoy a las 10:00'],
    [3, '12:00:00', 'Abre el miércoles a las 10:00'],
    [3, '15:00:00', 'Abre el miércoles a las 10:00'],
    [4, '09:00:00', 'Abre el miércoles a las 10:00'],
    [2, '09:00:00', 'Abre mañana a las 10:00'],
    [1, '12:00:00', 'Abre el miércoles a las 10:00']
]) {
    intentar(`solo abre los miércoles de 10 a 12, día ${dia} a las ${hora}: ${texto}`, () => {
        const resultado = estadoHorario(soloElMiercoles, momento(dia, hora));
        return { condicion: resultado.abierto === false && resultado.texto === texto, detalle: JSON.stringify(resultado) };
    });
}

intentar('si la única franja de la semana es la de hoy y ya pasó, dice el día de la semana que viene', () => {
    const resultado = estadoHorario([franja(3, '10:00', '12:00')], momento(3, '18:00:00'));
    return { condicion: resultado.abierto === false && resultado.texto === 'Abre el miércoles a las 10:00', detalle: JSON.stringify(resultado) };
});

for (const [dia, nombre] of [[1, 'lunes'], [2, 'martes'], [3, 'miércoles'], [4, 'jueves'], [5, 'viernes'], [6, 'sábado'], [7, 'domingo']]) {
    intentar(`el nombre del día ${dia} es "${nombre}"`, () => {
        // Abre solo ese día, y se pregunta dos días antes de que abra (para que no diga "hoy" ni "mañana")
        const antes = ((dia - 3 + 7) % 7) + 1;
        const resultado = estadoHorario([franja(dia, '10:00', '12:00')], momento(antes, '15:00:00'));
        return { condicion: resultado.texto === `Abre el ${nombre} a las 10:00`, detalle: `pregunta el día ${antes}: ${JSON.stringify(resultado)}` };
    });
}

console.log(`\n${pasos - fallos}/${pasos} verificaciones OK${fallos > 0 ? ` - ${fallos} FALLARON` : ''}`);
process.exit(fallos > 0 ? 1 : 0);
