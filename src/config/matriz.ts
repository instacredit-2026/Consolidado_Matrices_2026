/**
 * MATRIZ DE EVALUACIÓN
 * ---------------------------------------------------------------
 * Aquí se editan la moneda, las opciones fijas del formulario y el umbral
 * de capacidad de pago. Los tipos de cotización y los productos (rango de
 * ingreso neto, plazo, tasa, monto) vienen de Supabase (ver src/lib/catalogo.ts):
 * el producto se sugiere a partir del ingreso neto y el plazo del cliente.
 */

/**
 * TIPO DE COTIZACIÓN (tabla `tipo_cotizacion` de Supabase).
 * Ya no se define aquí: se carga en `src/lib/catalogo.ts`.
 */
export type TipoCotizacion = {
  /** PV, DD, EP, PYME… (clave primaria). */
  codigo: string;
  /** Texto que ve el usuario. */
  descripcion: string;
  /** Relación cuota / ingreso del tipo (0.40 = 40 %), si está definida. */
  relacionCuotaIngreso: number | null;
};

export type CodigoTipoCotizacion = TipoCotizacion["codigo"];

/**
 * PRODUCTO (tabla `producto_credito` de Supabase, filtrada por el
 * `tipo_cotizacion` de su perfil). Ya no se define aquí: se carga en
 * `src/lib/catalogo.ts`. El perfil y el rango de ingreso forman la
 * categorización del cliente.
 */
export type Producto = {
  id: string;
  etiqueta: string;
  /** Nombre del perfil al que pertenece (tabla `perfil`). */
  perfil: string;
  /** Multiplicador del perfil (`perfil.multiplicador`): monto cliente = ingreso neto × multiplicador. */
  multiplicador: number;
  /** Rango de ingreso neto mensual del producto (tabla `rango_ingreso`), extremos incluidos. */
  ingresoMinimo: number;
  /** null = "en adelante". */
  ingresoMaximo: number | null;
  /** Texto del rango tal como está en la matriz original (p. ej. "$563,03 - $1044,02"). */
  rangoIngreso: string;
  /** Tasa de interés anual (0.18 = 18 %). Columna `tasa`. */
  tasaAnual: number;
  /** Plazo en meses. Columna `plazo` (puede venir vacía). */
  plazoMeses: number | null;
  /** Monto máximo que se puede prestar. Columna `monto_al_cliente`. */
  montoMaximo: number;
  montoPagare: number;
  comisionDesembolso: number;
  seguro: number;
  nivelEndeudamiento: number | null;
  scoreMin: number | null;
  scoreMax: number | null;
};

export const MONEDA = {
  /** Código ISO de la moneda, usado para formatear cifras. */
  codigo: "USD",
  /** Configuración regional para formato de números. */
  locale: "es-US",
};

/** Promotor independiente: Sí / No. Es solo informativo. */
export const PROMOTOR_INDEPENDIENTE = [
  { id: "si", etiqueta: "Sí" },
  { id: "no", etiqueta: "No" },
] as const;

export type PromotorIndependiente = (typeof PROMOTOR_INDEPENDIENTE)[number]["id"];

/**
 * ¿El cliente es jubilado? Sí / No. Separa los productos de jubilados (los que llevan
 * "Jubilado" en el nombre del producto o del perfil) de los demás.
 */
export const JUBILADO = [
  { id: "si", etiqueta: "Sí" },
  { id: "no", etiqueta: "No" },
] as const;

export type Jubilado = (typeof JUBILADO)[number]["id"];

/** Entidad donde trabaja el cliente (DD): pública o privada. El % de letra máxima está en dd.ts. */
export const ENTIDAD = [
  { id: "publica", etiqueta: "Pública" },
  { id: "privada", etiqueta: "Privada" },
] as const;

export type Entidad = (typeof ENTIDAD)[number]["id"];

/** Costo de notaría (en la moneda configurada). Común a todos los tipos de cotización. */
export const COSTO_NOTARIA = 4;

/** ITBMS (7 %): se aplica a la comisión del promotor + la comisión Instacredit. Común a todos los tipos. */
export const TASA_ITBMS = 0.07;

/**
 * Asistencia que se suma a la cuota inicial. Común a todos los tipos (ver `calcularAsistencia` en base.ts):
 *   costo de vida = saldo pagaré × `costoVidaPorMil` / 1000;
 *   costo desempleo = (cuota inicial − seguro) × `costoDesempleo`;
 *   subtotal = costo de vida + costo desempleo + `cargoFijo`;
 *   asistencia = subtotal × `recargo` + subtotal.
 */
export const ASISTENCIA = {
  costoVidaPorMil: 1.5,
  costoDesempleo: 0.0267,
  cargoFijo: 1.71,
  recargo: 0.05,
} as const;

export const UMBRALES = {
  /**
   * Relación cuota / ingreso neto aceptable (0.40 = 40 %). Un producto cuya cuota
   * la supere no se sugiere, y define el monto máximo sugerido.
   */
  relacionCuotaMax: 0.4,
};
