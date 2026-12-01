// Funciones puras que comparten los scripts de la demo (cargar-demo.js, generar-imagenes.js y
// resolver-direcciones.js). No tocan la base ni la red: se prueban con prueba-demo.js.

const fs = require('fs');
const path = require('path');

// ---------------------------------------------------------------------------
// Azar con semilla
//
// Todo lo que el cargador "inventa" (que productos tiene cada comercio, cuando se hizo cada pedido,
// quien lo calificó) sale de aca. Con la misma semilla da siempre lo mismo: correr el script dos
// veces deja la base igual, y una prueba puede esperar numeros concretos.
// ---------------------------------------------------------------------------

// FNV-1a de 32 bits para pasar el texto de la semilla a un numero, y mulberry32 para el flujo.
// Ninguno es criptografico ni tiene que serlo.
const crearAzar = (semilla) => {
    let h = 2166136261;
    const texto = String(semilla);

    for (let i = 0; i < texto.length; i++) {
        h ^= texto.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }

    let estado = h >>> 0;

    const siguiente = () => {
        estado = (estado + 0x6D2B79F5) >>> 0;
        let t = estado;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

    // Entero entre min y max, los dos incluidos
    const entero = (min, max) => min + Math.floor(siguiente() * (max - min + 1));

    const elegir = (lista) => lista[Math.floor(siguiente() * lista.length)];

    // Fisher-Yates sobre una copia: el original no se toca
    const barajar = (lista) => {
        const copia = [...lista];

        for (let i = copia.length - 1; i > 0; i--) {
            const j = Math.floor(siguiente() * (i + 1));
            [copia[i], copia[j]] = [copia[j], copia[i]];
        }

        return copia;
    };

    // Elige un elemento con probabilidad proporcional a su peso. Un peso 0 no sale nunca.
    const pesado = (lista, pesoDe) => {
        const pesos = lista.map(pesoDe);
        let restante = siguiente() * pesos.reduce((suma, peso) => suma + peso, 0);

        for (let i = 0; i < lista.length; i++) {
            restante -= pesos[i];

            if (restante < 0) {
                return lista[i];
            }
        }

        // Solo por un redondeo de coma flotante: el ultimo que tenga peso
        return lista[pesos.map((peso) => peso > 0).lastIndexOf(true)];
    };

    // Campana de Gauss (Box-Muller)
    const normal = (media, desvio) => {
        const u = Math.max(siguiente(), 1e-12);
        const v = siguiente();
        return media + desvio * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    };

    return { siguiente, entero, elegir, barajar, pesado, normal };
};

// ---------------------------------------------------------------------------
// Horarios en notacion compacta
//
// "L-V 08:30-13:00,16:30-21:00; S 09:00-13:00" es lunes a viernes de 8:30 a 13 y de 16:30 a 21, y
// sabados de 9 a 13. Las letras son L M X J V S D (lunes a domingo; X es el miercoles). De ahi salen
// las franjas de horarios_comercio ({ dia, abre, cierra }, con el dia de 1 a 7 como en
// services/horario.service.js) y el texto de comercios.horario_atencion, asi los dos dicen siempre
// lo mismo.
// ---------------------------------------------------------------------------

const DIA_DE_LA_LETRA = { L: 1, M: 2, X: 3, J: 4, V: 5, S: 6, D: 7 };
const ABREVIATURAS_DIA = ['', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

const parsearDias = (texto) => {
    const dias = new Set();

    for (const parte of texto.split(',')) {
        const coincidencia = parte.match(/^([LMXJVSD])(?:-([LMXJVSD]))?$/);

        if (!coincidencia) {
            throw new Error(`Día no válido en el horario: "${parte}"`);
        }

        const desde = DIA_DE_LA_LETRA[coincidencia[1]];
        const hasta = coincidencia[2] ? DIA_DE_LA_LETRA[coincidencia[2]] : desde;

        if (hasta < desde) {
            throw new Error(`Rango de días al revés en el horario: "${parte}"`);
        }

        for (let dia = desde; dia <= hasta; dia++) {
            dias.add(dia);
        }
    }

    return [...dias];
};

const dosDigitos = (numero) => String(numero).padStart(2, '0');

const parsearTramo = (texto) => {
    const coincidencia = texto.match(/^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})$/);

    if (!coincidencia) {
        throw new Error(`Tramo horario no válido: "${texto}" (tiene que ser HH:MM-HH:MM)`);
    }

    return {
        abre: `${dosDigitos(coincidencia[1])}:${coincidencia[2]}`,
        cierra: `${dosDigitos(coincidencia[3])}:${coincidencia[4]}`
    };
};

const parsearHorario = (texto) => {
    const franjas = [];

    for (const grupo of String(texto).split(';').map((parte) => parte.trim()).filter(Boolean)) {
        const coincidencia = grupo.match(/^(\S+)\s+(\S+)$/);

        if (!coincidencia) {
            throw new Error(`Grupo de horario no válido: "${grupo}" (tiene que ser "DIAS HH:MM-HH:MM")`);
        }

        const dias = parsearDias(coincidencia[1]);
        const tramos = coincidencia[2].split(',').map(parsearTramo);

        for (const dia of dias) {
            for (const tramo of tramos) {
                franjas.push({ dia, ...tramo });
            }
        }
    }

    return franjas.sort((a, b) => a.dia - b.dia || a.abre.localeCompare(b.abre));
};

// Corridas de dias seguidos: [1,2,3,5] -> [[1,2,3],[5]]
const corridas = (dias) => {
    const grupos = [];

    for (const dia of dias) {
        const ultimo = grupos[grupos.length - 1];

        if (ultimo && ultimo[ultimo.length - 1] === dia - 1) {
            ultimo.push(dia);
        } else {
            grupos.push([dia]);
        }
    }

    return grupos;
};

// "Lun a Vie", "Lun y Mar", "Lun, Mié y Vie", "Mar y Jue a Sáb"
const textoDeDias = (dias) => {
    if (dias.length === 7) {
        return 'Todos los días';
    }

    const partes = corridas(dias).map((corrida) => {
        if (corrida.length >= 3) {
            return `${ABREVIATURAS_DIA[corrida[0]]} a ${ABREVIATURAS_DIA[corrida[corrida.length - 1]]}`;
        }

        return corrida.map((dia) => ABREVIATURAS_DIA[dia]).join(' y ');
    });

    return partes.length === 1
        ? partes[0]
        : `${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1]}`;
};

// El texto que lee el cliente (comercios.horario_atencion, hasta 100 caracteres): los dias con el
// mismo horario van juntos y los grupos se separan con un punto medio.
const textoHorario = (franjas) => {
    const grupos = new Map();

    for (const { dia, abre, cierra } of franjas) {
        if (!grupos.has(dia)) {
            grupos.set(dia, []);
        }

        grupos.get(dia).push(`${abre}-${cierra}`);
    }

    // Dias con exactamente las mismas franjas, juntos
    const porHorario = new Map();

    for (const [dia, tramos] of grupos) {
        const clave = tramos.join(' y ');

        if (!porHorario.has(clave)) {
            porHorario.set(clave, []);
        }

        porHorario.get(clave).push(dia);
    }

    const textos = [];

    for (const [horas, dias] of porHorario) {
        dias.sort((a, b) => a - b);

        if (dias.length === 7 && horas === '00:00-24:00') {
            return 'Todos los días, las 24 h';
        }

        textos.push({ primero: dias[0], texto: `${textoDeDias(dias)} ${horas}` });
    }

    return textos.sort((a, b) => a.primero - b.primero).map((grupo) => grupo.texto).join(' · ');
};

// ---------------------------------------------------------------------------
// CUIT
// ---------------------------------------------------------------------------

const PESOS_CUIT = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];

// Un CUIT con el digito verificador bien calculado (el mismo calculo que valida
// esCuitValido en utils/validacion.js). prefijo: 20, 23, 24, 25, 26, 27 (personas) o 30, 33, 34
// (empresas). Los numeros son al azar: pueden coincidir con uno real, como cualquier CUIT
// inventado que pase la validacion.
const generarCuit = (azar, prefijo = '30') => {
    for (;;) {
        const cuerpo = prefijo + String(azar.entero(10000000, 99999999));
        const suma = PESOS_CUIT.reduce((total, peso, posicion) => total + peso * Number(cuerpo[posicion]), 0);
        const resto = suma % 11;

        // Con resto 1 el verificador seria 10, que no entra en un digito: ese numero no existe
        if (resto === 1) {
            continue;
        }

        return cuerpo + (resto === 0 ? 0 : 11 - resto);
    }
};

// Un CUIT para cada comercio. Los de la semilla (Libreria del Sur y Ferreteria Central) ya traen el
// suyo, que es con el que entran desde los botones de prueba del login; a los demas se les genera uno
// valido, con una semilla fija: el mismo comercio tiene siempre el mismo CUIT.
const asignarCuits = (comercios) => {
    const azar = crearAzar('cuit-demo');
    const usados = new Set(comercios.filter((comercio) => comercio.cuit).map((comercio) => comercio.cuit));

    return comercios.map((comercio) => {
        if (comercio.cuit) {
            return comercio.cuit;
        }

        for (;;) {
            const cuit = generarCuit(azar, azar.elegir(['30', '30', '33', '20', '27']));

            if (!usados.has(cuit)) {
                usados.add(cuit);
                return cuit;
            }
        }
    });
};

// ---------------------------------------------------------------------------
// Nombres
// ---------------------------------------------------------------------------

const sinTildes = (texto) => String(texto).normalize('NFD').replace(/[̀-ͯ]/g, '');

// "Panadería La Espiga" -> "panaderia-la-espiga"
const slug = (texto) => sinTildes(texto).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

const CONECTORES = new Set(['de', 'del', 'y', 'e']);
const ARTICULOS = new Set(['el', 'la', 'los', 'las']);

// Palabras que dicen el rubro y no el nombre del comercio: no sirven para la sigla del logo
const GENERICAS = new Set([
    'supermercado', 'super', 'almacen', 'verduleria', 'fruteria', 'panaderia', 'confiteria', 'kiosco',
    'maxikiosco', 'distribuidora', 'bebidas', 'farmacia', 'perfumeria', 'libreria', 'ferreteria', 'tienda',
    'indumentaria', 'calzados', 'calzado', 'pet', 'shop', 'jugueteria'
]);

// El correo con el que entra cada comercio: el de la semilla si lo trae, y si no uno armado con su nombre
// ("Panadería La Espiga" -> panaderia.la.espiga@demo.test). Los dos de la semilla siguen en @test.com
// porque el login de desarrollo los conoce de memoria.
const emailDeComercio = (comercio) =>
    comercio.email ?? `${slug(comercio.nombre).replace(/-/g, '.')}@demo.test`;

// Las dos letras del logo: "Panadería La Espiga" -> "LE". Sin las palabras genericas del rubro, los
// conectores, los numeros ni las letras sueltas. Los articulos se descartan solo si quedan dos
// palabras sin ellos; con una sola palabra util se usan sus dos primeras letras ("Tienda Alma" -> "AL").
const siglaDe = (nombre) => {
    const palabras = String(nombre)
        .split(/\s+/)
        .filter((palabra) => palabra.length > 1 && !/^\d+$/.test(palabra))
        .filter((palabra) => !CONECTORES.has(sinTildes(palabra).toLowerCase()));

    const clave = (palabra) => sinTildes(palabra).toLowerCase();
    let utiles = palabras.filter((palabra) => !GENERICAS.has(clave(palabra)));
    const sinArticulos = utiles.filter((palabra) => !ARTICULOS.has(clave(palabra)));

    if (sinArticulos.length >= 2) {
        utiles = sinArticulos;
    }

    if (utiles.length === 0) {
        utiles = palabras;
    }

    if (utiles.length >= 2) {
        return (sinTildes(utiles[0])[0] + sinTildes(utiles[1])[0]).toUpperCase();
    }

    return sinTildes(utiles[0] ?? nombre).slice(0, 2).toUpperCase();
};

// ---------------------------------------------------------------------------
// Imagenes (backend/scripts/demo/imagenes)
//
// El logo es uno por comercio. La imagen de un producto es una por producto del CATALOGO (no una por
// comercio): los comercios de un mismo rubro que venden lo mismo comparten el dibujo, y al cargar cada
// producto se copia con su propio nombre. origen dice de que catalogo sale: "rubros/<rubro>" (el del
// rubro), "propios/<clave>" o "extras/<clave>".
// ---------------------------------------------------------------------------

const rutaLogo = (comercio) => `logos/${slug(comercio.nombre)}.webp`;

const rutaImagenProducto = (origen, producto) => `productos/${origen}/${slug(producto.nombre)}.webp`;

// Escribe en la carpeta de uploads un archivo por cada logo y por cada producto del plan (con el nombre al
// azar que arma guardarImagen, de services/imagen.service.js) y devuelve los nombres: por ruta para los
// logos y por "comercio:producto" para los productos.
//
// Va ANTES de la transaccion, como el registro de un comercio: si la carga falla, quien llama borra lo que
// se escribio. Por eso cada nombre se anota en "escritas" apenas se guarda y no al final: si algo falla a
// mitad de camino (el disco se llena, falta un archivo de origen), lo escrito hasta ahi tiene que poder
// borrarse igual.
const copiarImagenes = async (plan, { carpetaOrigen, guardarImagen, escritas }) => {
    const buffers = new Map();
    const leer = (ruta) => {
        if (!buffers.has(ruta)) {
            buffers.set(ruta, fs.readFileSync(path.join(carpetaOrigen, ruta)));
        }

        return buffers.get(ruta);
    };

    const guardar = async (ruta, prefijo) => {
        const nombre = await guardarImagen({ buffer: leer(ruta) }, prefijo);
        escritas.push(nombre);
        return nombre;
    };

    const nombres = new Map();

    for (const comercio of plan.comercios) {
        nombres.set(comercio.rutaLogo, await guardar(comercio.rutaLogo, 'comercio'));

        for (const producto of comercio.productos) {
            nombres.set(`${comercio.id}:${producto.id}`, await guardar(producto.rutaImagen, 'producto'));
        }
    }

    return nombres;
};

// ---------------------------------------------------------------------------
// Precios
// ---------------------------------------------------------------------------

// Redondea como se pone un precio en una vitrina: a 10 pesos por debajo de $1.000, a 50 por debajo de
// $10.000, a 100 por debajo de $100.000 y a 500 de ahi para arriba.
const redondearPrecio = (precio) => {
    const paso = precio < 1000 ? 10 : precio < 10000 ? 50 : precio < 100000 ? 100 : 500;
    return Math.round(precio / paso) * paso;
};

// ---------------------------------------------------------------------------
// Fechas
//
// Todo el historial se arma con el reloj de pared de Argentina, que no tiene horario de verano: un
// Date en UTC que se usa como "fecha y hora sin zona" (la hora que se ve en el reloj). Asi no depende de
// la zona de la maquina que corra el script. Se escriben a MySQL como 'AAAA-MM-DD HH:MM:SS', que la
// base interpreta en su propia zona (la misma, en la compu donde se presenta).
// ---------------------------------------------------------------------------

const fecha = (anio, mes, dia, hora = 0, minuto = 0, segundo = 0) =>
    new Date(Date.UTC(anio, mes - 1, dia, hora, minuto, segundo));

// 1 = lunes ... 7 = domingo, como horarios_comercio.dia_semana
const diaSemana = (momento) => momento.getUTCDay() === 0 ? 7 : momento.getUTCDay();

const sumarMinutos = (momento, minutos) => new Date(momento.getTime() + Math.round(minutos * 60000));

const aSql = (momento) => momento.toISOString().slice(0, 19).replace('T', ' ');

const soloFecha = (momento) => momento.toISOString().slice(0, 10);

const soloHora = (momento) => momento.toISOString().slice(11, 19);

const segundosDelDia = (momento) =>
    momento.getUTCHours() * 3600 + momento.getUTCMinutes() * 60 + momento.getUTCSeconds();

// "HH:MM" o "HH:MM:SS" -> segundos desde la medianoche ("24:00" vale 86400)
const aSegundos = (hora) => {
    const [h, m, s] = String(hora).split(':').map(Number);
    return h * 3600 + m * 60 + (s || 0);
};

// ---------------------------------------------------------------------------
// Productos de un comercio
// ---------------------------------------------------------------------------

// Elige "cantidad" productos del catalogo del rubro: primero uno de cada una de "minimoCategorias"
// categorias (para que el comercio tenga filtros por categoria en su pagina) y despues completa al
// azar. Devuelve los elegidos en el orden del catalogo, que ya viene agrupado por categoria.
const seleccionarProductos = (azar, catalogo, cantidad, minimoCategorias = 3) => {
    const porCategoria = new Map();

    for (const producto of azar.barajar(catalogo)) {
        if (!porCategoria.has(producto.categoria)) {
            porCategoria.set(producto.categoria, []);
        }

        porCategoria.get(producto.categoria).push(producto);
    }

    const categorias = azar.barajar([...porCategoria.keys()]);
    const elegidos = [];

    for (const categoria of categorias.slice(0, Math.min(minimoCategorias, categorias.length, cantidad))) {
        elegidos.push(porCategoria.get(categoria).shift());
    }

    for (const producto of azar.barajar(categorias.flatMap((categoria) => porCategoria.get(categoria)))) {
        if (elegidos.length >= cantidad) {
            break;
        }

        elegidos.push(producto);
    }

    return elegidos.sort((a, b) => catalogo.indexOf(a) - catalogo.indexOf(b));
};

module.exports = {
    crearAzar,
    parsearHorario,
    textoHorario,
    generarCuit,
    asignarCuits,
    sinTildes,
    slug,
    emailDeComercio,
    siglaDe,
    rutaLogo,
    rutaImagenProducto,
    copiarImagenes,
    redondearPrecio,
    fecha,
    diaSemana,
    sumarMinutos,
    aSql,
    soloFecha,
    soloHora,
    segundosDelDia,
    aSegundos,
    seleccionarProductos
};
