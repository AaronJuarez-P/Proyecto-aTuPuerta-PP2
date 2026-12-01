// Dibuja las imagenes de la demo: un logo por comercio y un dibujo por cada producto de los catalogos
// (datos/catalogos.js). Las deja en scripts/demo/imagenes, que es de donde las toma cargar-demo.js.
//
// No usa internet ni servicios externos: arma cada imagen con HTML y CSS (un emoji sobre un degradado, y el
// logo como una insignia con las iniciales del comercio) y le saca una captura al Chrome de esta compu.
//
//   * Logo: 360 x 360, circular y con fondo transparente (el front lo muestra entero sobre blanco).
//   * Producto: 480 x 480, el emoji sobre el degradado del rubro (el front lo recorta para llenar el recuadro).
//   * Los dos en WebP, unos pocos KB cada uno.
//
// puppeteer-core NO esta entre las dependencias del backend: es una herramienta de una sola vez. Se le
// indica donde esta con la variable PUPPETEER_CORE (la ruta a su carpeta), y el Chrome con CHROME.
//
// Uso (desde backend/):
//   PUPPETEER_CORE=<ruta a puppeteer-core> node scripts/demo/generar-imagenes.js           las que faltan
//   PUPPETEER_CORE=<ruta a puppeteer-core> node scripts/demo/generar-imagenes.js --forzar  todas de nuevo

const fs = require('fs');
const os = require('os');
const path = require('path');
const { cargarDatos, listarImagenes, CARPETA_IMAGENES } = require('./datos');
const { crearAzar, siglaDe } = require('./lib');

const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';

const mezclar = (hex, otro, t) => {
    const canales = (color) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
    const [a, b] = [canales(hex), canales(otro)];
    return '#' + a.map((canal, i) => Math.round(canal + (b[i] - canal) * t).toString(16).padStart(2, '0')).join('');
};

const PAGINA = `<!doctype html>
<meta charset="utf-8">
<style>
    html, body { margin: 0; padding: 0; background: transparent; }
    #raiz { position: relative; overflow: hidden; font-family: "Segoe UI Emoji", "Segoe UI", sans-serif; }

    .producto { position: absolute; inset: 0; display: grid; place-items: center; }
    .producto .halo { position: absolute; width: 430px; height: 430px; border-radius: 50%;
        background: radial-gradient(circle, rgba(255, 255, 255, .9) 0%, rgba(255, 255, 255, 0) 68%); }
    .producto .emoji { position: relative; font-size: 250px; line-height: 1;
        filter: drop-shadow(0 12px 12px rgba(0, 0, 0, .2)); }

    .logo { position: absolute; left: 16px; top: 16px; width: 328px; height: 328px; border-radius: 50%;
        background: linear-gradient(145deg, var(--c1), var(--c2) 55%, var(--c3));
        box-shadow: 0 8px 18px rgba(0, 0, 0, .28), inset 0 0 0 10px rgba(255, 255, 255, .94); }
    .logo .sigla { position: absolute; inset: 0 0 30px 0; display: grid; place-items: center; color: #fff;
        font: 800 132px/1 "Segoe UI", Arial, sans-serif; letter-spacing: 2px; text-shadow: 0 4px 8px rgba(0, 0, 0, .28); }
    .logo .insignia { position: absolute; right: 22px; bottom: 22px; width: 104px; height: 104px; border-radius: 50%;
        background: #fff; display: grid; place-items: center; font-size: 62px; line-height: 1;
        box-shadow: 0 4px 10px rgba(0, 0, 0, .28); }
</style>
<div id="raiz"></div>`;

// El HTML de cada imagen. Lo que varia entre productos (el angulo del degradado y lo que se inclina el
// emoji) sale de la ruta, asi dos productos con el mismo emoji no quedan idénticos y la misma ruta da
// siempre la misma imagen.
const htmlDeProducto = ({ ruta, producto, rubro }, estilos) => {
    const azar = crearAzar(ruta);
    const [claro, oscuro] = estilos[rubro].fondo;
    const angulo = azar.entero(140, 210);
    const giro = azar.entero(-7, 7);
    const escala = (azar.entero(94, 106) / 100).toFixed(2);

    return {
        ancho: 480,
        alto: 480,
        html: `<div class="producto" style="background: linear-gradient(${angulo}deg, ${claro}, ${oscuro})">
            <div class="halo"></div>
            <div class="emoji" style="transform: rotate(${giro}deg) scale(${escala})">${producto.emoji}</div>
        </div>`
    };
};

const htmlDeLogo = ({ comercio, rubro }, estilos) => ({
    ancho: 360,
    alto: 360,
    html: `<div class="logo" style="--c1: ${mezclar(comercio.color, '#ffffff', 0.22)}; --c2: ${comercio.color}; --c3: ${mezclar(comercio.color, '#000000', 0.3)}">
        <div class="sigla">${siglaDe(comercio.nombre)}</div>
        <div class="insignia">${estilos[rubro].emoji}</div>
    </div>`
});

const main = async () => {
    const puppeteer = require(process.env.PUPPETEER_CORE ?? 'puppeteer-core');
    const forzar = process.argv.includes('--forzar');
    const datos = cargarDatos();
    const imagenes = listarImagenes(datos);
    const pendientes = imagenes.filter(({ ruta }) => forzar || !fs.existsSync(path.join(CARPETA_IMAGENES, ruta)));

    console.log(`${imagenes.length} imágenes en total, ${pendientes.length} para dibujar`);

    if (pendientes.length === 0) {
        return;
    }

    const perfil = fs.mkdtempSync(path.join(os.tmpdir(), 'demo-imagenes-'));
    const navegador = await puppeteer.launch({ executablePath: CHROME, headless: true, userDataDir: perfil });

    try {
        const pagina = await navegador.newPage();
        await pagina.setContent(PAGINA);

        let hechas = 0;
        let bytes = 0;

        for (const imagen of pendientes) {
            const { ancho, alto, html } = imagen.tipo === 'logo'
                ? htmlDeLogo(imagen, datos.ESTILO_RUBRO)
                : htmlDeProducto(imagen, datos.ESTILO_RUBRO);

            await pagina.setViewport({ width: ancho, height: alto, deviceScaleFactor: 1 });
            await pagina.evaluate((contenido, w, h) => {
                const raiz = document.getElementById('raiz');
                raiz.style.width = `${w}px`;
                raiz.style.height = `${h}px`;
                raiz.innerHTML = contenido;
            }, html, ancho, alto);

            const captura = await pagina.screenshot({
                type: 'webp',
                quality: 82,
                omitBackground: true,
                clip: { x: 0, y: 0, width: ancho, height: alto }
            });

            const archivo = path.join(CARPETA_IMAGENES, imagen.ruta);
            fs.mkdirSync(path.dirname(archivo), { recursive: true });
            fs.writeFileSync(archivo, captura);

            hechas++;
            bytes += captura.length;

            if (hechas % 50 === 0) {
                console.log(`  ${hechas}/${pendientes.length}`);
            }
        }

        console.log(`${hechas} imágenes dibujadas, ${(bytes / 1024 / 1024).toFixed(1)} MB en ${CARPETA_IMAGENES}`);
    } finally {
        await navegador.close();
        fs.rmSync(perfil, { recursive: true, force: true });
    }
};

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
