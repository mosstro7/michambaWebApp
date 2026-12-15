// Trabajos comunes por rubro para NewOrder: completan el título y dejan una
// descripción guía que el cliente edita. Solo front: el backend no los conoce.
// Indexado por el nombre de la categoría (GET /categories), normalizado sin
// tildes y en minúsculas. Un rubro sin entrada no muestra chips.

export interface TipoTrabajo {
  titulo: string;
  // Preguntas para que el cliente complete: no se publica tal cual si no la edita.
  guia: string;
}

const CATALOGO: Record<string, TipoTrabajo[]> = {
  'aire acondicionado': [
    { titulo: 'Instalación de aire acondicionado', guia: 'Equipo (marca y frigorías): \nAmbiente y piso: \n¿Ya tenés el equipo? \n¿Hay que hacer agujero en la pared o ya está la cañería?' },
    { titulo: 'Service y limpieza de aire acondicionado', guia: 'Cantidad de equipos: \nTipo (split, ventana): \n¿Cuándo fue el último service?' },
    { titulo: 'Carga de gas de aire acondicionado', guia: 'Equipo (marca y frigorías): \n¿Enfría poco o no enfría nada? \n¿Desde cuándo pasa?' },
    { titulo: 'Reparación de aire acondicionado', guia: 'Equipo (marca y antigüedad): \n¿Qué hace? (no prende, gotea, hace ruido, tira aire caliente): \n¿Desde cuándo?' },
    { titulo: 'Desinstalación de aire acondicionado', guia: 'Equipo y ambiente: \n¿Se reinstala en otro lugar o solo se saca?' },
  ],
  albanileria: [
    { titulo: 'Arreglo de humedad en pared', guia: 'Ambiente y tamaño aproximado de la mancha: \n¿Es en una pared que da al exterior o al baño? \n¿Desde cuándo está?' },
    { titulo: 'Revoque y reparación de paredes', guia: 'Ambiente y metros aproximados: \n¿Interior o exterior? \nEstado actual (fisuras, revoque caído): ' },
    { titulo: 'Colocación de cerámicos o porcelanato', guia: 'Ambiente y metros cuadrados: \n¿Piso, pared o los dos? \n¿Ya tenés el material? \n¿Hay que sacar lo que está?' },
    { titulo: 'Construcción de pared o tabique', guia: 'Largo y alto aproximados: \nMaterial (ladrillo, durlock): \n¿Lleva puerta o ventana?' },
    { titulo: 'Contrapiso y carpeta', guia: 'Ambiente y metros cuadrados: \n¿Para qué piso es después? \nEstado actual: ' },
  ],
  carpinteria: [
    { titulo: 'Mueble a medida', guia: 'Qué mueble (placard, bajo mesada, biblioteca): \nMedidas aproximadas: \nMaterial y terminación que te gustaría: ' },
    { titulo: 'Arreglo de puerta que no cierra', guia: 'Puerta (interior, de entrada, de placard): \n¿Roza, se cayó, no traba? \n¿Es de madera o placa?' },
    { titulo: 'Colocación de puertas o ventanas', guia: 'Cantidad y medidas: \n¿Ya las tenés o hay que conseguirlas? \n¿Hay que sacar las que están?' },
    { titulo: 'Arreglo de muebles', guia: 'Mueble y qué tiene (bisagras, cajones, patas): \nMaterial: ' },
    { titulo: 'Plastificado o pulido de pisos de madera', guia: 'Ambientes y metros cuadrados: \nEstado actual del piso: ' },
  ],
  cerrajeria: [
    { titulo: 'Apertura de puerta', guia: 'Tipo de puerta y cerradura: \n¿Quedaron las llaves adentro o se trabó? \n¿Es urgente?' },
    { titulo: 'Cambio de cerradura', guia: 'Puerta (entrada, interior, reja): \nTipo de cerradura actual: \n¿Querés una de seguridad?' },
    { titulo: 'Copia de llaves', guia: 'Tipo de llave (común, doble paleta, computada): \nCantidad de copias: ' },
    { titulo: 'Colocación de cerradura de seguridad', guia: 'Puerta (material y grosor aproximado): \n¿Ya tenés la cerradura?' },
  ],
  computacion: [
    { titulo: 'Reparación de computadora o notebook', guia: 'Equipo (marca y modelo): \n¿Qué le pasa? (no prende, está lenta, pantalla): \n¿Desde cuándo?' },
    { titulo: 'Formateo e instalación de sistema', guia: 'Equipo y sistema que querés: \n¿Hay archivos para guardar antes?' },
    { titulo: 'Configuración de red e internet', guia: 'Qué querés configurar (wifi, router, repetidor): \nCantidad de dispositivos y ambientes: ' },
    { titulo: 'Eliminación de virus', guia: 'Equipo y sistema: \n¿Qué notás? (publicidad, lentitud, archivos raros): ' },
    { titulo: 'Recuperación de archivos', guia: 'Dónde estaban (disco, pendrive, celular): \n¿Qué pasó? (se borraron, el disco no anda): ' },
  ],
  electricidad: [
    { titulo: 'Instalación de tomacorrientes', guia: 'Cantidad y ambientes: \n¿Hay cañería o va por afuera? \n¿Es para algún equipo en especial?' },
    { titulo: 'Colocación de luminarias o ventiladores de techo', guia: 'Qué hay que colocar y cuántos: \nAltura aproximada del techo: \n¿Ya los tenés?' },
    { titulo: 'Arreglo de cortocircuito', guia: '¿Salta la térmica o el disyuntor? \n¿En qué ambiente o con qué equipo pasa? \n¿Desde cuándo?' },
    { titulo: 'Cambio de tablero eléctrico', guia: 'Antigüedad de la instalación: \n¿Tiene disyuntor y térmicas? \nCantidad de ambientes: ' },
    { titulo: 'Revisión de la instalación eléctrica', guia: 'Tipo de vivienda y cantidad de ambientes: \n¿Qué te preocupa? (olor a quemado, cables viejos, cortes): ' },
  ],
  gas: [
    { titulo: 'Instalación de cocina o calefón', guia: 'Artefacto (marca y tipo): \n¿Gas natural o envasado? \n¿Ya está la conexión o hay que hacerla?' },
    { titulo: 'Detección de pérdida de gas', guia: '¿Dónde sentís olor? \n¿Cerraste la llave de paso? \nArtefactos que hay en la casa: ' },
    { titulo: 'Service de calefón o termotanque', guia: 'Artefacto (marca y antigüedad): \n¿Qué hace? (se apaga, no calienta, piloto): ' },
    { titulo: 'Instalación de estufa', guia: 'Tipo de estufa (tiro balanceado, sin salida): \nAmbiente: \n¿Ya la tenés?' },
    { titulo: 'Habilitación o plano de gas', guia: 'Tipo de trámite: \nTipo de vivienda: \n¿Tenés planos anteriores?' },
  ],
  herreria: [
    { titulo: 'Reja para ventana o balcón', guia: 'Cantidad y medidas aproximadas: \nDiseño que te gustaría: \n¿Lleva pintura?' },
    { titulo: 'Portón o puerta de hierro', guia: 'Medidas aproximadas: \n¿Corredizo o de abrir? \n¿Es nuevo o arreglo del que está?' },
    { titulo: 'Soldadura y arreglos', guia: 'Qué hay que soldar o arreglar: \n¿Se puede llevar al taller o tiene que ser en el lugar?' },
    { titulo: 'Estructura metálica', guia: 'Qué estructura (escalera, entrepiso, techo): \nMedidas aproximadas: ' },
  ],
  jardineria: [
    { titulo: 'Corte de pasto', guia: 'Metros aproximados del jardín: \n¿Hay que llevarse el pasto cortado? \n¿Una vez o periódico?' },
    { titulo: 'Poda de árboles o arbustos', guia: 'Cantidad y altura aproximada: \n¿Hay que retirar las ramas?' },
    { titulo: 'Diseño y armado de jardín', guia: 'Metros aproximados: \nQué te gustaría (plantas, césped, canteros): ' },
    { titulo: 'Instalación de riego', guia: 'Metros aproximados y zonas: \n¿Riego automático o manual?' },
    { titulo: 'Mantenimiento periódico de jardín', guia: 'Metros aproximados: \nFrecuencia que buscás: \nTareas (corte, poda, limpieza): ' },
  ],
  limpieza: [
    { titulo: 'Limpieza general de casa o departamento', guia: 'Cantidad de ambientes: \n¿Una vez o periódica? \n¿Hay que llevar productos?' },
    { titulo: 'Limpieza final de obra', guia: 'Metros aproximados: \nQué se hizo en la obra: ' },
    { titulo: 'Limpieza de vidrios', guia: 'Cantidad de ventanas y altura: \n¿Hay vidrios exteriores difíciles de alcanzar?' },
    { titulo: 'Limpieza de alfombras o tapizados', guia: 'Qué hay que limpiar (sillones, alfombras, colchones) y cantidad: \nManchas especiales: ' },
    { titulo: 'Limpieza de mudanza', guia: '¿Entrada o salida? \nCantidad de ambientes: \nFecha: ' },
  ],
  mudanzas: [
    { titulo: 'Mudanza de departamento', guia: 'Desde qué barrio y hasta dónde: \nCantidad de ambientes: \n¿Hay ascensor en los dos lugares? \nFecha: ' },
    { titulo: 'Flete de pocos muebles', guia: 'Qué hay que llevar: \nDesde y hasta qué barrio: \nFecha: ' },
    { titulo: 'Embalaje y desarme de muebles', guia: 'Cantidad de ambientes: \nMuebles para desarmar: ' },
    { titulo: 'Traslado de electrodomésticos', guia: 'Qué electrodomésticos: \nDesde y hasta dónde: \n¿Hay escaleras?' },
  ],
  pintura: [
    { titulo: 'Pintura de ambiente', guia: 'Ambientes y metros aproximados: \n¿Paredes, techo o los dos? \nEstado actual (humedad, descascarado): \n¿Ya tenés la pintura?' },
    { titulo: 'Pintura de frente o exterior', guia: 'Metros aproximados y altura: \nEstado actual: \n¿Hace falta andamio?' },
    { titulo: 'Pintura de rejas y aberturas', guia: 'Qué hay que pintar y cantidad: \n¿Hay óxido?' },
    { titulo: 'Arreglo de humedad y pintura', guia: 'Ambiente y tamaño de la mancha: \n¿Ya se arregló la causa de la humedad?' },
    { titulo: 'Empapelado o revestimiento', guia: 'Ambiente y metros aproximados: \n¿Ya tenés el material?' },
  ],
  plomeria: [
    { titulo: 'Arreglo de pérdida de agua', guia: '¿Dónde está la pérdida? (canilla, caño, inodoro): \n¿Gotea o sale mucha agua? \n¿Desde cuándo?' },
    { titulo: 'Destapación de cañería', guia: '¿Qué está tapado? (pileta, inodoro, desagüe): \n¿Es la primera vez que pasa?' },
    { titulo: 'Cambio de canilla o grifería', guia: 'Cuáles y cuántas: \n¿Ya tenés la grifería nueva?' },
    { titulo: 'Instalación de termotanque', guia: 'Tipo y litros: \n¿Reemplaza uno que ya está? \n¿Eléctrico o a gas?' },
    { titulo: 'Arreglo de inodoro o depósito', guia: '¿Qué hace? (pierde agua, no carga, no descarga): \nTipo de depósito (de colgar, de apoyar, embutido): ' },
  ],
  'techos e impermeabilizacion': [
    { titulo: 'Impermeabilización de terraza', guia: 'Metros cuadrados aproximados: \nEstado actual (membrana vieja, fisuras): \n¿Hay filtraciones adentro?' },
    { titulo: 'Arreglo de filtración en el techo', guia: '¿Dónde se filtra y cuándo? (con cualquier lluvia o fuerte): \nTipo de techo (losa, chapa, tejas): ' },
    { titulo: 'Colocación de membrana', guia: 'Metros cuadrados aproximados: \n¿Hay que sacar la membrana vieja?' },
    { titulo: 'Arreglo de techo de chapa o tejas', guia: 'Tipo de techo y metros aproximados: \nQué tiene (chapas sueltas, tejas rotas, óxido): ' },
    { titulo: 'Limpieza de canaletas', guia: 'Metros aproximados de canaleta: \nAltura: \n¿Desbordan cuando llueve?' },
  ],
};

export function normalizarRubro(nombre: string): string {
  return nombre
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toLowerCase();
}

export function tiposDeTrabajo(nombreCategoria?: string | null): TipoTrabajo[] {
  if (!nombreCategoria) return [];
  return CATALOGO[normalizarRubro(nombreCategoria)] ?? [];
}

// Estado de la descripción frente a la guía que puso un chip:
// - 'sin-tocar': es la guía tal cual (no se puede publicar así).
// - 'a-medias': alguna pregunta quedó sola, sin nada escrito después en su
//   línea ni en la siguiente (se avisa, no bloquea).
// - 'ok': sin guía, o todas las preguntas tienen algo.
export function estadoGuia(guia: string, descripcion: string): 'sin-tocar' | 'a-medias' | 'ok' {
  if (!guia) return 'ok';
  const limpio = (s: string) => s.replace(/\s+/g, ' ').trim();
  if (limpio(descripcion) === limpio(guia)) return 'sin-tocar';
  const preguntas = new Set(guia.split('\n').map(limpio).filter(Boolean));
  const lineas = descripcion.split('\n').map(limpio);
  for (let i = 0; i < lineas.length; i++) {
    if (!preguntas.has(lineas[i])) continue;
    const siguiente = lineas.slice(i + 1).find(Boolean);
    if (siguiente === undefined || preguntas.has(siguiente)) return 'a-medias';
  }
  return 'ok';
}
