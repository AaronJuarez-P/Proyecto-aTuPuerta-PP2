// Las dos ciudades de la demo.
//   georef    como las conoce Georef (localidad censal), para resolver-direcciones.js
//   nombre    como se escribe al final de la direccion
//   recuadro  [lat min, lat max, lon min, lon max]: lo que queda fuera no es de la ciudad
module.exports = {
    SF: { georef: 'Santa Fe', nombre: 'Santa Fe', recuadro: [-31.69, -31.58, -60.75, -60.64] },
    ST: { georef: 'Santo Tome', nombre: 'Santo Tomé', recuadro: [-31.71, -31.63, -60.80, -60.74] }
};
