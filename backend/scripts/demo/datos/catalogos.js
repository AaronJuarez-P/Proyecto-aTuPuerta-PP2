// Los productos de cada rubro. Cada comercio muestra una seleccion de su catalogo (entre 9 y 13 productos),
// con su propio factor de precio: asi los comercios de un mismo rubro se parecen pero no son iguales, como
// pasa en la vida real.
//
// Cada producto es { nombre, categoria, precio, stock, emoji, descripcion }. El emoji es lo que se dibuja en
// su imagen (generar-imagenes.js). Los precios estan en la escala de la semilla (un cuaderno A4 cuesta
// $2.100). No hay marcas ni bebidas alcoholicas, a proposito: asi nadie pregunta por ellas en la presentacion.

const grupo = (categoria, filas) =>
    filas.map(([nombre, precio, stock, emoji, descripcion]) => ({ nombre, categoria, precio, stock, emoji, descripcion }));

const catalogo = (...grupos) => grupos.flat();

const CATALOGOS = {
    // ------------------------------------------------------------------ Supermercado
    'Supermercado': catalogo(
        grupo('Almacén', [
            ['Arroz largo fino 1 kg', 1850, 80, '🍚', 'Grano suelto, ideal para guarniciones.'],
            ['Fideos tirabuzón 500 g', 1350, 90, '🍝', 'Pasta seca de sémola, lista en 9 minutos.'],
            ['Aceite de girasol 900 ml', 3400, 60, '🌻', 'Aceite refinado para cocinar y freír.'],
            ['Azúcar común 1 kg', 1500, 70, '🍬', 'Azúcar blanca, paquete cerrado.'],
            ['Yerba mate 1 kg', 6200, 50, '🧉', 'Con palo, de sabor equilibrado.'],
            ['Harina 000 1 kg', 1100, 70, '🌾', 'Para pan, pizza y tortas.'],
            ['Tomate triturado 520 g', 1250, 70, '🍅', 'Listo para salsas y guisos.'],
            ['Atún al natural 170 g', 2600, 60, '🐟', 'Lomitos de atún en agua.'],
            ['Café molido 250 g', 4800, 40, '☕', 'Tostado medio, aroma intenso.'],
            ['Mermelada de durazno 454 g', 2300, 45, '🍑', 'Con trozos de fruta.'],
            ['Dulce de leche 400 g', 3100, 55, '🍯', 'Clásico, para untar y rellenar.'],
            ['Galletitas de agua x 3', 2100, 80, '🥨', 'Crocantes, paquete triple.'],
            ['Galletitas dulces surtidas', 1900, 70, '🍪', 'Variedad de sabores para el mate.']
        ]),
        grupo('Lácteos y fiambres', [
            ['Leche entera larga vida 1 L', 1600, 120, '🥛', 'Sachet de un litro.'],
            ['Queso cremoso 500 g', 5200, 25, '🧀', 'Ideal para pizzas y tostados.'],
            ['Yogur firme de frutilla 1 kg', 2400, 50, '🍓', 'Con trozos de fruta.'],
            ['Manteca 200 g', 2700, 60, '🧈', 'Para la tostada y la cocina.'],
            ['Jamón cocido 200 g', 3900, 30, '🍖', 'Feteado fino.'],
            ['Huevos x 12', 3200, 60, '🥚', 'Docena de huevos blancos grandes.']
        ]),
        grupo('Bebidas', [
            ['Gaseosa cola 2,25 L', 3200, 90, '🥤', 'Botella familiar para compartir.'],
            ['Agua mineral sin gas 2 L', 1100, 100, '💧', 'Botella de dos litros.'],
            ['Jugo de naranja 1 L', 2600, 40, '🍊', 'Listo para tomar.'],
            ['Soda 2 L', 1000, 100, '🫧', 'Botella de dos litros.']
        ]),
        grupo('Limpieza', [
            ['Detergente lavavajillas 750 ml', 2100, 70, '🧼', 'Quita la grasa, aroma limón.'],
            ['Lavandina 1 L', 900, 90, '🧴', 'Para desinfectar pisos y baños.'],
            ['Papel higiénico x 4 rollos', 2900, 80, '🧻', 'Doble hoja, suave.'],
            ['Jabón en polvo 800 g', 4200, 50, '🧺', 'Para lavarropas, ropa blanca y de color.'],
            ['Suavizante 900 ml', 2700, 50, '🌸', 'Deja la ropa suave y perfumada.']
        ]),
        grupo('Perfumería', [
            ['Shampoo 400 ml', 3600, 45, '🧴', 'Uso diario, para todo tipo de cabello.'],
            ['Jabón de tocador x 3', 1900, 60, '🧼', 'Pack de tres, aroma suave.'],
            ['Pasta dental 90 g', 1700, 70, '🪥', 'Protección anticaries.'],
            ['Desodorante en aerosol 150 ml', 3100, 40, '🚿', 'Protección de 48 horas.']
        ]),
        grupo('Congelados', [
            ['Hamburguesas x 4', 3800, 40, '🍔', 'Medallones de carne vacuna.'],
            ['Milanesas de pollo 500 g', 4700, 35, '🍗', 'Rebozadas, para horno o fritura.'],
            ['Papas fritas congeladas 700 g', 3300, 40, '🍟', 'Bastones prefritos.'],
            ['Helado de dulce de leche 1 L', 5200, 25, '🍨', 'Pote familiar.']
        ])
    ),

    // ------------------------------------------------------------------ Almacén
    'Almacén': catalogo(
        grupo('Almacén', [
            ['Fideos moñito 500 g', 1250, 60, '🍝', 'Pasta seca, ideal para sopas.'],
            ['Arroz común 1 kg', 1700, 60, '🍚', 'Bolsa de un kilo.'],
            ['Lentejas 500 g', 1900, 40, '🫘', 'Legumbre seca para guisos.'],
            ['Garbanzos 500 g', 1800, 40, '🫘', 'Se dejan en remojo la noche anterior.'],
            ['Polenta 1 kg', 1300, 40, '🌽', 'De cocción rápida.'],
            ['Sal fina 500 g', 700, 60, '🧂', 'Sal de mesa.'],
            ['Yerba mate suave 500 g', 3300, 50, '🧉', 'Con menos palo, sabor suave.'],
            ['Té negro en saquitos x 25', 1500, 50, '🍵', 'Té clásico para la tarde.'],
            ['Mate cocido x 25', 1200, 50, '🍵', 'Saquitos para la merienda.']
        ]),
        grupo('Fiambres y quesos', [
            ['Salame picado grueso 200 g', 4600, 25, '🥩', 'Feteado a pedido.'],
            ['Queso tipo Port Salut 300 g', 4300, 25, '🧀', 'Semiduro, suave y cremoso.'],
            ['Mortadela con aceitunas 200 g', 1800, 30, '🍖', 'Feteada fina.'],
            ['Jamón cocido 200 g', 3600, 30, '🍖', 'Feteado fino.']
        ]),
        grupo('Bebidas', [
            ['Gaseosa lima-limón 1,5 L', 2400, 60, '🥤', 'Cítrica y refrescante.'],
            ['Agua saborizada pomelo 1,5 L', 1500, 60, '🧃', 'Sin gas, sabor pomelo.'],
            ['Agua mineral sin gas 2 L', 1100, 60, '💧', 'Botella de dos litros.']
        ]),
        grupo('Golosinas', [
            ['Alfajor de dulce de leche', 650, 120, '🍫', 'Clásico, bañado en chocolate.'],
            ['Chicles x 5 sobres', 900, 80, '🍬', 'Menta y frutilla.'],
            ['Caramelos masticables x 10', 500, 100, '🍭', 'Sabores surtidos.']
        ]),
        grupo('Limpieza', [
            ['Detergente 500 ml', 1600, 50, '🧼', 'Para lavar la vajilla.'],
            ['Escobillón y pala', 5200, 15, '🧹', 'Set para el hogar.'],
            ['Esponja multiuso x 3', 1100, 60, '🧽', 'Doble cara.'],
            ['Trapo de piso', 1400, 40, '🧺', 'Algodón absorbente.']
        ])
    ),

    // ------------------------------------------------------------------ Verdulería
    'Verdulería': catalogo(
        grupo('Verduras', [
            ['Papa blanca x kg', 1300, 80, '🥔', 'Para puré, hervir u horno.'],
            ['Cebolla x kg', 1200, 80, '🧅', 'Cebolla amarilla común.'],
            ['Zanahoria x kg', 1100, 70, '🥕', 'Fresca y crocante.'],
            ['Tomate perita x kg', 2400, 60, '🍅', 'Ideal para salsas.'],
            ['Tomate redondo x kg', 2900, 60, '🍅', 'Para ensaladas.'],
            ['Zapallo anco x kg', 1500, 40, '🎃', 'Para guisos y puré.'],
            ['Morrón rojo x kg', 4200, 30, '🫑', 'Dulce y carnoso.'],
            ['Choclo x 2 unidades', 1800, 40, '🌽', 'Para humita o hervido.'],
            ['Berenjena x kg', 2300, 30, '🍆', 'Para escabeche o milanesas.'],
            ['Brócoli x unidad', 1900, 30, '🥦', 'Floretes verdes y compactos.']
        ]),
        grupo('Frutas', [
            ['Banana x kg', 2300, 70, '🍌', 'Maduras, listas para comer.'],
            ['Manzana roja x kg', 2700, 60, '🍎', 'Crocante y dulce.'],
            ['Naranja de jugo x kg', 1500, 80, '🍊', 'Para exprimir.'],
            ['Limón x kg', 2600, 50, '🍋', 'Jugosos.'],
            ['Frutillas x 500 g', 3900, 25, '🍓', 'De estación.'],
            ['Uvas blancas x kg', 4800, 25, '🍇', 'Sin semillas.'],
            ['Sandía x kg', 1300, 20, '🍉', 'Dulce y refrescante.'],
            ['Pera x kg', 2600, 40, '🍐', 'Pera Williams.']
        ]),
        grupo('Hojas y hierbas', [
            ['Lechuga criolla x unidad', 1100, 50, '🥬', 'Fresca, para ensaladas.'],
            ['Espinaca x atado', 1200, 40, '🥬', 'Para tartas y ensaladas.'],
            ['Perejil x atado', 600, 60, '🌿', 'Fresco.'],
            ['Albahaca x atado', 900, 30, '🌿', 'Para salsas y pesto.']
        ]),
        grupo('Otros', [
            ['Huevos de campo x 12', 3600, 40, '🥚', 'Docena de huevos de campo.'],
            ['Ajo x cabeza', 350, 100, '🧄', 'Cabeza de ajo morado.']
        ])
    ),

    // ------------------------------------------------------------------ Panadería
    'Panadería': catalogo(
        grupo('Panificados', [
            ['Pan francés x kg', 3200, 40, '🥖', 'Crocante, horneado en el día.'],
            ['Pan de molde blanco 600 g', 2900, 40, '🍞', 'Rebanado, listo para tostadas y sándwiches.'],
            ['Pan lactal integral 550 g', 3300, 30, '🍞', 'Con fibra, rebanado.'],
            ['Pan de campo x kg', 3600, 25, '🥖', 'Miga densa y corteza gruesa.'],
            ['Bizcochos de grasa x 12', 2900, 35, '🥯', 'Crocantes, para el mate.']
        ]),
        grupo('Facturas', [
            ['Medialunas de manteca x 6', 3600, 40, '🥐', 'Dulces, recién horneadas.'],
            ['Medialunas saladas x 6', 3400, 30, '🥐', 'Livianas, para el mate.'],
            ['Vigilantes x 6', 2800, 30, '🥮', 'Clásicos, con azúcar impalpable.'],
            ['Facturas surtidas x docena', 6800, 30, '🥮', 'Con dulce de leche y crema pastelera.'],
            ['Churros rellenos x 6', 4200, 25, '🍩', 'Rellenos de dulce de leche.'],
            ['Palmeritas 100 g', 1500, 40, '🥠', 'Crocantes y caramelizadas.']
        ]),
        grupo('Tortas y postres', [
            ['Lemon pie entero', 9800, 8, '🥧', 'Con merengue italiano.'],
            ['Torta de chocolate', 11500, 6, '🎂', 'Para ocho porciones.'],
            ['Alfajores de maicena x 6', 3900, 40, '🍪', 'Rellenos de dulce de leche y coco.'],
            ['Pastafrola de membrillo', 4800, 12, '🥧', 'Con masa quebrada casera.'],
            ['Brownie con nueces', 2200, 20, '🍫', 'Porción individual.']
        ]),
        grupo('Salados', [
            ['Empanadas de carne x 12', 9200, 20, '🥟', 'Carne cortada a cuchillo.'],
            ['Empanadas de jamón y queso x 12', 9000, 20, '🥟', 'Docena para el horno.'],
            ['Sándwiches de miga x 12', 6500, 15, '🥪', 'Surtidos de jamón y queso.'],
            ['Pizzeta lista para hornear', 2600, 25, '🍕', 'Con salsa y queso.'],
            ['Chipá x 10', 3200, 40, '🧀', 'Pan de queso, para el mate.']
        ]),
        grupo('Sin TACC', [
            ['Pan sin TACC 400 g', 4900, 10, '🍞', 'Elaborado sin gluten.'],
            ['Galletas sin TACC 200 g', 3100, 15, '🍪', 'Libres de gluten.']
        ])
    ),

    // ------------------------------------------------------------------ Kiosco
    'Kiosco': catalogo(
        grupo('Golosinas', [
            ['Alfajor triple de chocolate', 900, 100, '🍫', 'Con dulce de leche y baño de chocolate.'],
            ['Chocolate con leche 100 g', 2400, 60, '🍫', 'Tableta de chocolate con leche.'],
            ['Caramelos masticables x 12', 600, 100, '🍬', 'Sabores frutales.'],
            ['Chicles x 5', 800, 100, '🍬', 'Sabor menta.'],
            ['Chupetines x 5', 700, 90, '🍭', 'Sabores surtidos.'],
            ['Gomitas frutales 120 g', 1600, 60, '🍬', 'Blandas y azucaradas.']
        ]),
        grupo('Snacks', [
            ['Papas fritas 150 g', 2300, 60, '🍟', 'Clásicas, bolsa grande.'],
            ['Maní salado 120 g', 1400, 60, '🥜', 'Tostado y salado.'],
            ['Palitos salados 100 g', 1200, 60, '🥨', 'Crocantes.'],
            ['Pochoclo dulce', 1100, 50, '🍿', 'Bolsa individual.'],
            ['Galletitas rellenas x 3', 1800, 60, '🍪', 'Rellenas de crema de vainilla.']
        ]),
        grupo('Bebidas', [
            ['Gaseosa cola 500 ml', 1500, 100, '🥤', 'Botella individual.'],
            ['Agua sin gas 500 ml', 900, 100, '💧', 'Botella individual.'],
            ['Jugo en caja 200 ml', 700, 90, '🧃', 'Sabor manzana.'],
            ['Bebida energizante 473 ml', 2600, 40, '⚡', 'Lata, con cafeína.'],
            ['Agua saborizada 500 ml', 1100, 80, '🧃', 'Sabor pomelo.']
        ]),
        grupo('Helados', [
            ['Helado de agua', 900, 50, '🍧', 'Frutal, para el calor.'],
            ['Helado bombón', 1500, 50, '🍦', 'Cubierto de chocolate.'],
            ['Pote de helado de 1/4 kg', 3600, 30, '🍨', 'Cremoso, varios gustos.']
        ]),
        grupo('Varios', [
            ['Pilas AA x 4', 3200, 40, '🔋', 'Alcalinas de larga duración.'],
            ['Cargador de celular USB', 6500, 15, '🔌', 'Con cable incluido.'],
            ['Pañuelos descartables x 6', 1100, 60, '🧻', 'Paquetes individuales.'],
            ['Auriculares básicos', 5200, 15, '🎧', 'Con micrófono.']
        ])
    ),

    // ------------------------------------------------------------------ Bebidas
    'Bebidas': catalogo(
        grupo('Gaseosas', [
            ['Gaseosa cola 2,25 L', 3200, 100, '🥤', 'Botella familiar.'],
            ['Gaseosa cola light 1,5 L', 2500, 60, '🥤', 'Sin azúcar.'],
            ['Gaseosa lima-limón 2,25 L', 3100, 70, '🥤', 'Cítrica y refrescante.'],
            ['Gaseosa naranja 2,25 L', 3100, 70, '🍊', 'Sabor naranja.'],
            ['Pack de gaseosa cola 6 x 500 ml', 7800, 30, '🥤', 'Seis botellas individuales.']
        ]),
        grupo('Aguas y sodas', [
            ['Agua mineral sin gas 2 L', 1100, 120, '💧', 'Botella de dos litros.'],
            ['Agua mineral con gas 2 L', 1200, 80, '🫧', 'Botella de dos litros.'],
            ['Soda 2 L', 1000, 100, '🫧', 'Botella retornable.'],
            ['Bidón de agua 20 L', 4800, 40, '🚰', 'Agua de mesa, bidón retornable.'],
            ['Agua saborizada pomelo 1,5 L', 1500, 70, '🧃', 'Sin gas.'],
            ['Hielo en cubos 2 kg', 1800, 30, '🧊', 'Bolsa de hielo en cubos.']
        ]),
        grupo('Jugos', [
            ['Jugo de naranja 1 L', 2600, 50, '🍊', 'Listo para tomar.'],
            ['Jugo de manzana 1 L', 2600, 50, '🍎', 'Listo para tomar.'],
            ['Jugo de durazno 1 L', 2600, 40, '🍑', 'Listo para tomar.'],
            ['Jugo en polvo de naranja x 3', 1200, 90, '🍊', 'Tres sobres, uno por litro.']
        ]),
        grupo('Isotónicas y energizantes', [
            ['Bebida isotónica 500 ml', 1900, 70, '🏃', 'Repone sales y energía.'],
            ['Bebida energizante 473 ml', 2600, 60, '⚡', 'Lata, con cafeína.'],
            ['Té helado de durazno 500 ml', 1600, 50, '🍵', 'Listo para tomar, bien frío.']
        ])
    ),

    // ------------------------------------------------------------------ Farmacia
    'Farmacia': catalogo(
        grupo('Venta libre', [
            ['Ibuprofeno 400 mg x 10 comprimidos', 2400, 60, '💊', 'Venta libre. Leer el prospecto.'],
            ['Paracetamol 500 mg x 16 comprimidos', 1900, 80, '💊', 'Venta libre. Leer el prospecto.'],
            ['Antiácido masticable x 12', 1700, 60, '💊', 'Alivio de la acidez.'],
            ['Jarabe para la tos 120 ml', 3600, 30, '🧴', 'Venta libre. Consultá a tu farmacéutico.'],
            ['Pastillas para la garganta x 24', 2200, 50, '🍬', 'Sabor miel y limón.'],
            ['Antialérgico x 10 comprimidos', 2900, 40, '💊', 'Venta libre. Leer el prospecto.'],
            ['Sales de rehidratación x 4 sobres', 2600, 40, '🥤', 'Para disolver en agua.']
        ]),
        grupo('Primeros auxilios', [
            ['Alcohol en gel 250 ml', 2400, 60, '🧴', 'Antiséptico para manos.'],
            ['Gasas estériles x 10', 1600, 50, '🩹', 'Sobres individuales.'],
            ['Tiritas adhesivas x 20', 1500, 70, '🩹', 'Resistentes al agua.'],
            ['Termómetro digital', 5400, 20, '🌡️', 'Lectura en 30 segundos.'],
            ['Agua oxigenada 250 ml', 1100, 40, '🧴', 'Antiséptico de uso externo.'],
            ['Barbijos descartables x 10', 1800, 50, '😷', 'Tricapa.']
        ]),
        grupo('Cuidado personal', [
            ['Protector solar FPS 50 200 ml', 9800, 25, '🧴', 'Resistente al agua.'],
            ['Repelente de insectos 200 ml', 4200, 40, '🦟', 'Aerosol, ideal para el verano.'],
            ['Crema hidratante 200 ml', 3900, 35, '🧴', 'De uso diario, para cuerpo y manos.'],
            ['Pasta dental 90 g', 1700, 70, '🪥', 'Protección anticaries.'],
            ['Cepillos dentales x 2', 2100, 50, '🪥', 'Cerda media.'],
            ['Shampoo anticaspa 350 ml', 4600, 30, '🧴', 'Uso frecuente.']
        ]),
        grupo('Bebés y maternidad', [
            ['Pañales talle G x 30', 11800, 30, '👶', 'Absorbentes, con indicador de humedad.'],
            ['Toallitas húmedas x 80', 3100, 50, '👶', 'Sin alcohol.'],
            ['Crema para el pañal 100 g', 3700, 35, '👶', 'Protege de las rozaduras.'],
            ['Chupetes de silicona x 2', 3400, 25, '🍼', 'Libres de BPA.']
        ]),
        grupo('Vitaminas y suplementos', [
            ['Vitamina C 1 g x 10 comprimidos', 3800, 40, '🍊', 'Efervescentes sabor naranja.'],
            ['Multivitamínico x 30 comprimidos', 7600, 25, '💊', 'Uno por día.'],
            ['Magnesio x 30 comprimidos', 5400, 25, '💊', 'Suplemento dietario.']
        ])
    ),

    // ------------------------------------------------------------------ Perfumería
    'Perfumería': catalogo(
        grupo('Cuidado capilar', [
            ['Shampoo reparador 400 ml', 4800, 30, '🧴', 'Para cabello dañado.'],
            ['Acondicionador 400 ml', 4800, 30, '🧴', 'Suavidad y brillo.'],
            ['Máscara capilar 300 g', 6900, 20, '💆', 'Tratamiento intensivo semanal.'],
            ['Tintura castaño medio', 5200, 25, '🎨', 'Cobertura total de canas.']
        ]),
        grupo('Cuidado de la piel', [
            ['Crema facial hidratante 50 g', 9400, 20, '🧴', 'Para todo tipo de piel.'],
            ['Protector solar facial FPS 50', 8600, 25, '☀️', 'Toque seco.'],
            ['Agua micelar 400 ml', 7200, 25, '💧', 'Desmaquilla y limpia.']
        ]),
        grupo('Maquillaje', [
            ['Labial mate', 4600, 40, '💄', 'De larga duración.'],
            ['Máscara de pestañas', 5800, 30, '✨', 'Volumen y definición.'],
            ['Esmalte de uñas', 2400, 60, '💅', 'De secado rápido.'],
            ['Paleta de sombras x 12', 8900, 15, '🎨', 'Tonos neutros y brillantes.']
        ]),
        grupo('Fragancias', [
            ['Perfume floral 50 ml', 24800, 12, '🌸', 'Eau de toilette.'],
            ['Colonia fresca 100 ml', 12500, 20, '🌿', 'Cítrica y fresca.'],
            ['Body splash de vainilla 200 ml', 7400, 25, '🧴', 'Fragancia suave para el cuerpo.']
        ]),
        grupo('Higiene', [
            ['Desodorante roll-on x 2', 3600, 40, '🧴', 'Sin alcohol.'],
            ['Jabón líquido de manos 500 ml', 2800, 40, '🧼', 'Con glicerina.'],
            ['Toallas femeninas x 16', 2200, 50, '🌸', 'Ultrafinas, con alas.']
        ])
    ),

    // ------------------------------------------------------------------ Librería
    'Librería': catalogo(
        grupo('Papelería', [
            ['Cuaderno A4 tapa dura', 2100, 40, '📓', 'Cuaderno rayado de 100 hojas.'],
            ['Cuaderno espiral A4 x 80 hojas', 2600, 50, '📒', 'Hojas rayadas, tapa flexible.'],
            ['Resma A4 x 500 hojas', 8900, 30, '📄', 'Papel de 75 gramos.'],
            ['Carpeta N°3 con anillos', 5400, 25, '📁', 'Tapa plástica, dos anillos.'],
            ['Block de dibujo N°5 x 24 hojas', 2300, 30, '🎨', 'Hojas blancas de 120 gramos.'],
            ['Agenda semanal 2027', 7900, 20, '📅', 'Tapa dura, una semana por página.'],
            ['Notas autoadhesivas x 100', 1500, 60, '📝', 'Colores surtidos.']
        ]),
        grupo('Escritura', [
            ['Lapiceras azules x 3', 1500, 100, '🖊️', 'Tinta azul, punta media.'],
            ['Lápices negros HB x 6', 1900, 80, '✏️', 'Mina blanda.'],
            ['Marcadores x 12', 3600, 40, '🖍️', 'Punta gruesa, colores surtidos.'],
            ['Resaltadores x 4', 2400, 50, '🖍️', 'Colores fluo.'],
            ['Corrector líquido', 1100, 60, '✒️', 'Secado rápido.']
        ]),
        grupo('Mochilas y cartucheras', [
            ['Cartuchera triple', 5300, 15, '✏️', 'Cartuchera de tela con 3 compartimentos.'],
            ['Mochila escolar 18"', 24800, 12, '🎒', 'Dos compartimentos y espaldar acolchado.'],
            ['Mochila porta notebook', 29900, 10, '💼', 'Resistente al agua.']
        ]),
        grupo('Arte y manualidades', [
            ['Témperas x 6 colores', 3100, 35, '🎨', 'No tóxicas.'],
            ['Adhesivo vinílico 250 g', 1400, 60, '🧴', 'Para papel y cartón.'],
            ['Tijera escolar', 1300, 60, '✂️', 'Punta redonda.'],
            ['Cartulinas de colores x 10', 1700, 50, '📄', 'Tamaño 50 x 70 cm.']
        ]),
        grupo('Oficina', [
            ['Calculadora científica', 14800, 12, '🧮', 'Pantalla de dos líneas.'],
            ['Abrochadora con broches', 3900, 25, '📎', 'Incluye una caja de broches.'],
            ['Cinta adhesiva transparente', 900, 80, '📎', 'Rollo de 48 mm.']
        ]),
        grupo('Libros', [
            ['Libro de cuentos infantiles', 6900, 15, '📚', 'Tapa blanda, ilustrado.'],
            ['Diccionario de la lengua española', 12500, 8, '📖', 'Edición escolar.'],
            ['Atlas escolar', 9800, 10, '🗺️', 'Mapas físicos y políticos.']
        ])
    ),

    // ------------------------------------------------------------------ Ferretería
    'Ferretería': catalogo(
        grupo('Herramientas', [
            ['Martillo carpintero', 4500, 25, '🔨', 'Martillo de acero, mango de fibra de vidrio.'],
            ['Taladro percutor 650W', 32000, 10, '🛠️', 'Taladro percutor con maletín y accesorios.'],
            ['Destornillador plano', 1900, 50, '🪛', 'Mango antideslizante.'],
            ['Juego de destornilladores x 6', 6800, 20, '🪛', 'Planos y Phillips.'],
            ['Pinza universal 8"', 5900, 20, '🔧', 'Acero forjado.'],
            ['Llave ajustable 10"', 7400, 15, '🔧', 'Cromada.'],
            ['Cinta métrica 5 m', 2600, 40, '📏', 'Con freno.'],
            ['Serrucho 20"', 6200, 15, '🪚', 'Dientes templados.'],
            ['Nivel de burbuja 40 cm', 4800, 20, '📐', 'Aluminio.']
        ]),
        grupo('Ferretería', [
            ['Caja de tornillos (100u)', 1200, 60, '🔩', 'Tornillos autorroscantes 3/4 pulgada.'],
            ['Clavos de 2" 500 g', 1700, 50, '📍', 'Acero.'],
            ['Tarugos y tornillos x 50', 2100, 50, '🔩', 'Para pared de ladrillo.'],
            ['Candado 40 mm', 4200, 25, '🔒', 'Con dos llaves.'],
            ['Cinta de embalar', 1300, 60, '📦', 'Cinta marrón de 48 mm.'],
            ['Silicona transparente 280 ml', 3400, 35, '🧴', 'Para sellar baños y ventanas.']
        ]),
        grupo('Electricidad', [
            ['Lámpara LED 9W', 1800, 80, '💡', 'Luz cálida, rosca E27.'],
            ['Cable unipolar 2,5 mm x 10 m', 6900, 25, '🔌', 'Para instalaciones eléctricas.'],
            ['Alargue 5 m con 4 tomas', 7800, 25, '🔌', 'Con protección.'],
            ['Cinta aisladora', 900, 70, '⚡', 'Aislante, color negro.'],
            ['Zapatilla de 5 tomas', 6200, 25, '🔌', 'Con interruptor.']
        ]),
        grupo('Pinturería', [
            ['Pintura látex interior 4 L', 18900, 20, '🎨', 'Color blanco, lavable.'],
            ['Pincel de 2"', 1800, 50, '🖌️', 'Cerda natural.'],
            ['Rodillo de lana 22 cm', 3900, 30, '🖌️', 'Con mango.'],
            ['Lijas al agua x 5', 1200, 60, '📄', 'Granos surtidos.']
        ]),
        grupo('Jardín', [
            ['Manguera de 15 m', 12800, 15, '🌿', 'Con conectores.'],
            ['Pala ancha', 7200, 15, '⛏️', 'Mango de madera.'],
            ['Tijera de podar', 8600, 12, '✂️', 'Hoja de acero.'],
            ['Regadera de 5 L', 3600, 20, '🪣', 'De plástico resistente.']
        ]),
        grupo('Plomería', [
            ['Cinta de teflón', 500, 100, '🔧', 'Para sellar roscas.'],
            ['Canilla de lavatorio', 11800, 15, '🚰', 'Cromada.'],
            ['Flexible de agua 40 cm', 2400, 40, '🚰', 'Acero inoxidable.']
        ])
    ),

    // ------------------------------------------------------------------ Indumentaria
    'Indumentaria': catalogo(
        grupo('Remeras y camisas', [
            ['Remera básica de algodón', 6900, 60, '👕', 'Cuello redondo, varios colores.'],
            ['Remera estampada hombre', 8900, 40, '👕', 'Algodón peinado.'],
            ['Camisa de lino mujer', 17900, 20, '👚', 'Manga larga, liviana.'],
            ['Camisa manga corta hombre', 15900, 25, '👔', 'Estampada, corte clásico.'],
            ['Musculosa deportiva', 5900, 40, '🎽', 'De secado rápido.'],
            ['Camiseta de fútbol', 19900, 15, '⚽', 'Tela liviana, varios talles.']
        ]),
        grupo('Pantalones y jeans', [
            ['Jean clásico hombre', 29900, 30, '👖', 'Corte recto, talles 38 al 48.'],
            ['Jean elastizado mujer', 27900, 30, '👖', 'Tiro alto.'],
            ['Pantalón de gabardina', 23900, 20, '👖', 'Corte chino.'],
            ['Bermuda de algodón', 14900, 35, '🩳', 'Para el verano.'],
            ['Short de baño', 12900, 25, '🩳', 'De secado rápido.'],
            ['Calza larga deportiva', 11900, 40, '👖', 'Elastizada.'],
            ['Pollera midi', 17900, 20, '👗', 'Tela liviana.']
        ]),
        grupo('Abrigos', [
            ['Campera inflable', 48900, 12, '🧥', 'Liviana y abrigada.'],
            ['Buzo canguro con capucha', 24900, 25, '🧥', 'Friza suave.'],
            ['Sweater de lana', 21900, 15, '🧶', 'Tejido.'],
            ['Campera rompeviento', 27900, 15, '🧥', 'Impermeable.']
        ]),
        grupo('Ropa interior y medias', [
            ['Medias de algodón x 3', 4900, 80, '🧦', 'Talle único.'],
            ['Boxers de algodón x 2', 7400, 50, '🩲', 'Elastizados.'],
            ['Corpiño sin aro', 9800, 30, '👙', 'Con tazas suaves.'],
            ['Pijama de algodón', 16900, 20, '🌙', 'Dos piezas, para el verano.']
        ]),
        grupo('Accesorios', [
            ['Gorra con visera', 6900, 40, '🧢', 'Ajustable.'],
            ['Cinturón de cuero', 9900, 30, '🧷', 'Hebilla metálica.'],
            ['Bufanda de lana', 7900, 25, '🧣', 'Tejida.'],
            ['Lentes de sol', 12500, 30, '🕶️', 'Con protección UV.'],
            ['Mochila urbana', 19900, 20, '🎒', 'Resistente al agua.']
        ])
    ),

    // ------------------------------------------------------------------ Calzado
    'Calzado': catalogo(
        grupo('Zapatillas', [
            ['Zapatillas urbanas hombre', 39900, 25, '👟', 'Suela de goma, talles 39 al 45.'],
            ['Zapatillas running mujer', 44900, 20, '👟', 'Amortiguación liviana.'],
            ['Zapatillas de lona', 24900, 30, '👟', 'Clásicas, varios colores.'],
            ['Zapatillas infantiles', 27900, 25, '👟', 'Con abrojo.'],
            ['Botines de fútbol', 41900, 15, '⚽', 'Tapones moldeados.']
        ]),
        grupo('Zapatos', [
            ['Zapatos de vestir hombre', 46900, 12, '👞', 'Cuero vacuno.'],
            ['Mocasines de cuero', 39900, 12, '👞', 'Cómodos y livianos.'],
            ['Zapatos escolares', 29900, 20, '👞', 'Negros, con suela antideslizante.'],
            ['Chatitas mujer', 23900, 20, '🥿', 'Livianas.']
        ]),
        grupo('Sandalias y ojotas', [
            ['Sandalias de cuero', 21900, 25, '👡', 'Hebilla ajustable.'],
            ['Ojotas de goma', 5900, 60, '🩴', 'Livianas.'],
            ['Sandalias con plataforma', 27900, 15, '👡', 'Taco bajo.']
        ]),
        grupo('Botas y pantuflas', [
            ['Botas de cuero', 64900, 10, '🥾', 'Caña media.'],
            ['Pantuflas de peluche', 9900, 40, '🧦', 'Suaves y abrigadas.']
        ])
    ),

    // ------------------------------------------------------------------ Mascotas
    'Mascotas': catalogo(
        grupo('Alimento', [
            ['Alimento para perro adulto 15 kg', 32900, 20, '🐕', 'Balanceado con carne.'],
            ['Alimento para cachorro 3 kg', 11900, 25, '🐶', 'Con DHA para el crecimiento.'],
            ['Alimento para gato adulto 7,5 kg', 28900, 15, '🐱', 'Balanceado con pescado.'],
            ['Alimento para gato castrado 1,5 kg', 8900, 25, '🐱', 'Controla el peso.'],
            ['Snacks para perro 200 g', 3900, 40, '🦴', 'Palitos masticables.']
        ]),
        grupo('Higiene y salud', [
            ['Piedras sanitarias 4 kg', 5400, 30, '🐱', 'Absorbentes, para la bandeja.'],
            ['Shampoo para mascotas 250 ml', 4600, 25, '🛁', 'Aroma suave.'],
            ['Pipeta antipulgas para perro', 8900, 20, '🧴', 'Protección de un mes.'],
            ['Cepillo para mascotas', 3200, 25, '🧹', 'Quita el pelo muerto.']
        ]),
        grupo('Accesorios', [
            ['Correa extensible 5 m', 9800, 20, '🦮', 'Para perros medianos.'],
            ['Collar ajustable', 3600, 40, '🐕', 'Nylon resistente.'],
            ['Cama para mascota mediana', 17900, 10, '🛏️', 'Lavable.'],
            ['Comedero doble de acero', 6900, 25, '🥣', 'Antideslizante.'],
            ['Transportadora mediana', 19800, 8, '🧳', 'Con puerta metálica.']
        ]),
        grupo('Juguetes', [
            ['Pelota de goma', 1900, 50, '🎾', 'Resistente al mordisco.'],
            ['Hueso de soga', 2400, 40, '🦴', 'Para dientes y encías.'],
            ['Ratones de juguete x 3', 2100, 40, '🐭', 'Con catnip.'],
            ['Rascador pequeño', 14800, 10, '🐈', 'Con sisal.']
        ])
    ),

    // ------------------------------------------------------------------ Electrónica
    'Electrónica': catalogo(
        grupo('Celulares y accesorios', [
            ['Cargador USB-C 20W', 9800, 30, '🔌', 'Carga rápida.'],
            ['Cable USB-C 1 m', 3600, 60, '🔌', 'Reforzado.'],
            ['Funda de silicona', 4900, 50, '📱', 'Para varios modelos.'],
            ['Vidrio templado', 3200, 60, '📱', 'Protector de pantalla.'],
            ['Soporte para auto', 6400, 25, '📱', 'Ventosa universal.'],
            ['Power bank 10000 mAh', 17900, 20, '🔋', 'Dos puertos USB.']
        ]),
        grupo('Audio', [
            ['Auriculares inalámbricos', 24900, 25, '🎧', 'Bluetooth, con estuche de carga.'],
            ['Auriculares con cable', 4900, 50, '🎧', 'Con micrófono.'],
            ['Parlante Bluetooth portátil', 22900, 20, '🔊', 'Resistente a salpicaduras.']
        ]),
        grupo('Computación', [
            ['Pendrive 64 GB', 6900, 40, '💾', 'USB 3.0.'],
            ['Mouse inalámbrico', 7900, 40, '🖱️', 'Con receptor USB.'],
            ['Teclado USB', 9800, 25, '⌨️', 'En español, con ñ.'],
            ['Webcam HD', 16900, 15, '📷', 'Con micrófono.'],
            ['Notebook 15,6" 8 GB', 489900, 5, '💻', 'Disco sólido de 256 GB.'],
            ['Tablet 10"', 189900, 6, '📱', '64 GB, pantalla HD.']
        ]),
        grupo('Hogar inteligente', [
            ['Lámpara LED inteligente', 9800, 25, '💡', 'Wi-Fi, cambia de color.'],
            ['Enchufe inteligente Wi-Fi', 8400, 25, '🔌', 'Se controla desde el celular.'],
            ['Cámara de seguridad Wi-Fi', 29900, 12, '📹', 'Con visión nocturna.'],
            ['Smart TV 43" 4K', 459900, 4, '📺', 'Con acceso a aplicaciones.'],
            ['Ventilador de pie', 45900, 10, '🌀', 'Tres velocidades.']
        ])
    ),

    // ------------------------------------------------------------------ Juguetería
    'Juguetería': catalogo(
        grupo('Juegos de mesa', [
            ['Juego de la oca', 6900, 20, '🎲', 'Para dos a cuatro jugadores.'],
            ['Ajedrez de madera', 14900, 12, '♟️', 'Tablero plegable.'],
            ['Rompecabezas de 500 piezas', 7400, 20, '🧩', 'Imagen de paisaje.'],
            ['Naipes españoles', 2100, 50, '🃏', 'Mazo de 40 cartas.']
        ]),
        grupo('Muñecos y peluches', [
            ['Muñeca articulada', 16900, 15, '🪆', 'Con ropa intercambiable.'],
            ['Oso de peluche 40 cm', 12900, 15, '🧸', 'Suave y lavable.'],
            ['Muñeco de acción', 9800, 25, '🦸', 'Con accesorios.']
        ]),
        grupo('Vehículos y pistas', [
            ['Auto a control remoto', 24900, 12, '🚗', 'Batería recargable.'],
            ['Pista de autos con dos coches', 31900, 8, '🏎️', 'Con rampa y looping.'],
            ['Camión volcador', 8900, 20, '🚚', 'De plástico resistente.']
        ]),
        grupo('Construcción y didácticos', [
            ['Bloques de construcción x 100', 11900, 25, '🧱', 'Piezas encastrables.'],
            ['Set de ciencias', 15900, 10, '🔬', 'Experimentos para chicos.'],
            ['Plastilina x 12 colores', 2900, 40, '🎨', 'No tóxica.']
        ]),
        grupo('Aire libre', [
            ['Pelota de fútbol N°5', 12900, 20, '⚽', 'Cosida a mano.'],
            ['Bicicleta rodado 16', 139900, 3, '🚲', 'Con rueditas de apoyo.'],
            ['Pistola de agua', 3400, 40, '💦', 'Para el verano.'],
            ['Pileta inflable chica', 17900, 10, '🏊', 'Para el jardín.']
        ]),
        grupo('Bebés', [
            ['Sonajero', 2900, 30, '🔔', 'Suave y liviano.'],
            ['Gimnasio para bebé', 24900, 8, '👶', 'Con móvil y espejo.']
        ])
    )
};

// Catalogos propios de un comercio que no vende lo del rubro (reemplazan al del rubro)
const PROPIOS = {
    naturalRaices: catalogo(
        grupo('Frutos secos', [
            ['Almendras peladas 100 g', 2900, 30, '🌰', 'Naturales, sin sal.'],
            ['Nueces mariposa 100 g', 2600, 30, '🌰', 'Mitades seleccionadas.'],
            ['Mix de frutos secos 200 g', 4300, 25, '🥜', 'Almendras, nueces y pasas.'],
            ['Pasas de uva 200 g', 1900, 40, '🍇', 'Sin semillas.']
        ]),
        grupo('Cereales y semillas', [
            ['Granola casera 500 g', 4800, 25, '🥣', 'Avena, miel y frutos secos.'],
            ['Avena arrollada 500 g', 1700, 40, '🌾', 'Para desayunos y panificados.'],
            ['Semillas de chía 200 g', 2800, 30, '🌱', 'Ricas en fibra.'],
            ['Semillas de lino 250 g', 1900, 30, '🌱', 'Enteras.'],
            ['Quinoa 500 g', 4100, 25, '🌾', 'Lavada, lista para cocinar.']
        ]),
        grupo('Miel y endulzantes', [
            ['Miel pura 500 g', 5600, 30, '🍯', 'De productores locales.'],
            ['Stevia líquida 100 ml', 3200, 25, '🌿', 'Sin calorías.']
        ]),
        grupo('Sin TACC', [
            ['Harina de almendras 250 g', 6800, 15, '🌰', 'Sin gluten.'],
            ['Fideos de arroz sin TACC 250 g', 3100, 20, '🍜', 'Libres de gluten.'],
            ['Galletas de arroz 100 g', 2200, 30, '🍘', 'Livianas y crocantes.']
        ]),
        grupo('Aceites e infusiones', [
            ['Aceite de coco 250 ml', 7400, 15, '🥥', 'Prensado en frío.'],
            ['Té verde en hebras 100 g', 3900, 25, '🍵', 'Hebras seleccionadas.']
        ])
    )
};

// Productos propios que se suman a los del catalogo del rubro
const EXTRAS = {
    confiteriaDelCentro: grupo('Cafetería', [
        ['Café con leche y dos medialunas', 4900, 30, '☕', 'El desayuno de la casa.'],
        ['Tostado de jamón y queso', 4200, 30, '🥪', 'En pan de miga, calentito.'],
        ['Submarino', 3600, 30, '🍫', 'Leche caliente con barra de chocolate.']
    ])
};

// Los colores del fondo de la imagen de cada producto (claro arriba, un poco mas intenso abajo) y el
// emoji que lleva el logo de los comercios del rubro
const ESTILO_RUBRO = {
    'Supermercado': { fondo: ['#e6f6ea', '#b9e4c4'], emoji: '🛒' },
    'Almacén': { fondo: ['#fdf1dc', '#f3d9a8'], emoji: '🧺' },
    'Verdulería': { fondo: ['#e9f7dc', '#c3e6a0'], emoji: '🥕' },
    'Panadería': { fondo: ['#fff3d6', '#f6d98c'], emoji: '🥖' },
    'Kiosco': { fondo: ['#ffeed9', '#ffcf99'], emoji: '🍬' },
    'Bebidas': { fondo: ['#e2f1fc', '#b3d9f5'], emoji: '🥤' },
    'Farmacia': { fondo: ['#e0f6f3', '#aee3dc'], emoji: '💊' },
    'Perfumería': { fondo: ['#fbe6f1', '#f3bcd9'], emoji: '🌸' },
    'Librería': { fondo: ['#e4ebfb', '#bccaf3'], emoji: '📚' },
    'Ferretería': { fondo: ['#ffe9d6', '#fbc79d'], emoji: '🔧' },
    'Indumentaria': { fondo: ['#fbe7f6', '#f0bfe2'], emoji: '👕' },
    'Calzado': { fondo: ['#f1e8e0', '#dcc5b0'], emoji: '👟' },
    'Mascotas': { fondo: ['#fff0cc', '#f7d98a'], emoji: '🐾' },
    'Electrónica': { fondo: ['#ece7fb', '#cbbff0'], emoji: '💻' },
    'Juguetería': { fondo: ['#f0e6fb', '#d9c2f3'], emoji: '🧸' }
};

module.exports = { CATALOGOS, PROPIOS, EXTRAS, ESTILO_RUBRO };
