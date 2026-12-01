// Busca las coordenadas de las direcciones de la demo (comercios y clientes) y las guarda en
// datos/direcciones.json. Se corre UNA vez, con internet: despues cargar-demo.js lee el JSON y no
// necesita red.
//
// Usa Georef (https://apis.datos.gob.ar/georef), el servicio publico del Estado para normalizar
// direcciones: ubica "calle altura" dentro de una localidad censal, interpolando la altura sobre la
// cuadra. Solo se le manda la calle, la altura y la ciudad. Si la altura no existe prueba con otras
// cercanas, y el JSON guarda la que SI se resolvio, asi la direccion que se carga en la base es la
// que de verdad tiene coordenadas.
//
// Uso (desde backend/):
//   node scripts/demo/resolver-direcciones.js            resuelve las que faltan en el JSON
//   node scripts/demo/resolver-direcciones.js --forzar   las vuelve a resolver todas
//
// Sale con codigo distinto de 0 si alguna no se pudo resolver.

const fs = require('fs');
const path = require('path');
const { sinTildes } = require('./lib');
const comercios = require('./datos/comercios');
const { clientes } = require('./datos/personas');

const ARCHIVO = path.join(__dirname, 'datos', 'direcciones.json');

// El nombre con que Georef conoce a cada localidad censal, el que se ve en la direccion y un recuadro
// para descartar resultados que caen fuera de la ciudad
const CIUDADES = require('./datos/ciudades');

// Alturas que se prueban, en orden, si la pedida no tiene resultado
const DESPLAZAMIENTOS = [0, 10, -10, 20, -20, 50, -50, 100, -100, 150, -150, 200, -200];

const dormir = (ms) => new Promise((resolver) => setTimeout(resolver, ms));

const partirDireccion = (direccion) => {
    const coincidencia = direccion.match(/^(.*\D)\s+(\d+)$/);

    if (!coincidencia) {
        throw new Error(`La dirección "${direccion}" tiene que terminar con la altura`);
    }

    return { calle: coincidencia[1].trim(), altura: Number(coincidencia[2]) };
};

// Palabras de la calle que tienen que aparecer en lo que devuelve Georef. Las abreviaturas ("Gral.",
// "Av.") no sirven para comparar: Georef escribe "AV GRL LOPEZ". Por eso solo cuentan las palabras de
// mas de 4 letras (y los numeros, como el "9" de "9 de Julio").
const palabrasClave = (calle) =>
    sinTildes(calle).toLowerCase().split(/[^a-z0-9]+/).filter((palabra) => palabra.length > 4 || /^\d+$/.test(palabra));

const consultar = async ({ calle, altura, ciudad }) => {
    const url = 'https://apis.datos.gob.ar/georef/api/direcciones?' + new URLSearchParams({
        direccion: `${sinTildes(calle)} ${altura}`,
        provincia: '82',
        localidad_censal: CIUDADES[ciudad].georef,
        max: '1',
        campos: 'nomenclatura,ubicacion,localidad_censal.nombre'
    });

    const respuesta = await fetch(url, { signal: AbortSignal.timeout(20000) });

    if (!respuesta.ok) {
        throw new Error(`Georef contestó ${respuesta.status}`);
    }

    return (await respuesta.json()).direcciones?.[0] ?? null;
};

const resolver = async ({ direccion, ciudad }) => {
    const { calle, altura } = partirDireccion(direccion);
    const [latMin, latMax, lonMin, lonMax] = CIUDADES[ciudad].recuadro;
    const clave = palabrasClave(calle);

    for (const desplazamiento of DESPLAZAMIENTOS) {
        const alturaProbada = altura + desplazamiento;

        if (alturaProbada < 1) {
            continue;
        }

        const resultado = await consultar({ calle, altura: alturaProbada, ciudad });
        await dormir(250);

        if (!resultado) {
            continue;
        }

        const { lat, lon } = resultado.ubicacion;
        const devuelta = sinTildes(resultado.nomenclatura).toLowerCase();
        const mismaCalle = clave.every((palabra) => devuelta.includes(palabra));
        const dentro = lat >= latMin && lat <= latMax && lon >= lonMin && lon <= lonMax;

        if (mismaCalle && dentro) {
            return {
                direccion: `${calle} ${alturaProbada}, ${CIUDADES[ciudad].nombre}`,
                lat: Number(lat.toFixed(7)),
                lon: Number(lon.toFixed(7)),
                georef: resultado.nomenclatura
            };
        }
    }

    return null;
};

const main = async () => {
    const forzar = process.argv.includes('--forzar');
    const guardadas = fs.existsSync(ARCHIVO) && !forzar ? JSON.parse(fs.readFileSync(ARCHIVO, 'utf8')) : {};

    // Los comercios de la semilla ya traen sus coordenadas: no se consultan
    const pedidas = [
        ...comercios.filter((comercio) => !comercio.semilla),
        ...clientes
    ].map(({ direccion, ciudad }) => ({ direccion, ciudad, clave: `${direccion}|${ciudad}` }));

    let fallas = 0;

    for (const pedida of pedidas) {
        if (guardadas[pedida.clave]) {
            continue;
        }

        let encontrada = null;

        try {
            encontrada = await resolver(pedida);
        } catch (error) {
            console.log(`  [ERROR] ${pedida.clave}: ${error.message}`);
        }

        if (encontrada) {
            guardadas[pedida.clave] = encontrada;
            console.log(`  [OK]    ${pedida.clave.padEnd(46)} -> ${encontrada.direccion.padEnd(46)} ${encontrada.lat}, ${encontrada.lon}`);
        } else {
            fallas++;
            console.log(`  [FALLA] ${pedida.clave}: Georef no la ubicó dentro de la ciudad`);
        }

        // Se guarda despues de cada una: si se corta, no se pierde lo que ya se resolvio
        fs.writeFileSync(ARCHIVO, JSON.stringify(guardadas, null, 2) + '\n');
    }

    console.log(`\n${pedidas.length - fallas}/${pedidas.length} direcciones resueltas (${ARCHIVO})`);
    process.exit(fallas > 0 ? 1 : 0);
};

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
