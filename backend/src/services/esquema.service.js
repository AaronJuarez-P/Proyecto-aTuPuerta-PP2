// Verificaciones del esquema de la base al arrancar el backend (30/11).
//
// Una migracion que agrega una columna se nota enseguida: la primera consulta que la usa da un
// error de SQL y la API contesta un 500. Una que agrega un valor a un ENUM, en cambio, NO se nota:
// XAMPP no usa el modo estricto, asi que guardar un valor que el ENUM no tiene no falla, guarda el
// estado vacio ('') y el pedido queda trabado, sin ningun aviso. Por eso el backend mira al arrancar
// si la columna pedidos.estado conoce todos los estados que el codigo puede escribir.
//
// Recibe la conexion (o el pool) como el resto de los services, asi que no depende de la base real.

const { ESTADOS_PEDIDO } = require('./pedido.service');

// Los estados de ESTADOS_PEDIDO que el ENUM de pedidos.estado todavia no tiene. Una lista vacia
// quiere decir que la base esta al dia; si la tabla no existe tambien devuelve vacia: eso se
// resuelve importando el esquema, no con una migracion, y las consultas ya lo van a decir.
const estadosQueFaltanEnLaBase = async (conexion) => {
    const [columnas] = await conexion.query(
        `SELECT COLUMN_TYPE AS tipo
         FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pedidos' AND COLUMN_NAME = 'estado'`
    );

    if (columnas.length === 0) {
        return [];
    }

    // El tipo viene como enum('pago_espera','por_aceptar',...): se busca cada valor entre comillas,
    // tal como esta en la definicion, para no tomar un pedazo de un estado por otro
    const tipo = String(columnas[0].tipo);

    return ESTADOS_PEDIDO.filter((estado) => !tipo.includes(`'${estado}'`));
};

module.exports = { estadosQueFaltanEnLaBase };
