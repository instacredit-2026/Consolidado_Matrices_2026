/**
 * Tipos y utilidades comunes del cálculo. Las reglas de evaluación (validar,
 * calcular) están separadas por tipo de cotización en src/lib/cotizaciones/.
 */
import {
  MONEDA,
  type CodigoTipoCotizacion,
  type Entidad,
  type Jubilado,
  type Producto,
  type PromotorIndependiente,
} from "@/config/matriz";
import type { ParametrosCotizacion } from "@/lib/cotizaciones/base";
import type { DesgloseIngreso } from "@/lib/cotizaciones/ingresoNeto";

/** Ingreso con que se calcula: el neto (por defecto) o el bruto (DD). */
export type IngresoBase = "neto" | "bruto";

export type Solicitud = {
  /** Tipo de cotización elegido (PV, DD, EP, PYME…); decide qué reglas se aplican. */
  tipoCotizacion: CodigoTipoCotizacion;
  /** Plazo que pide el cliente, en meses (columna plazo de producto_credito), o null si falta. */
  plazo: number | null;
  /** Catálogo de productos del tipo de cotización, entre los que se busca la sugerencia. */
  productos: Producto[];
  promotorIndependiente: PromotorIndependiente | null;
  /**
   * ¿Es jubilado? Si es "si", solo se consideran productos de jubilados; si es "no", solo los demás.
   * Solo se pide si el catálogo del tipo tiene productos de jubilados (ver `hayProductosJubilado`).
   */
  jubilado: Jubilado | null;
  /**
   * % de comisión de la empresa como decimal (el usuario escribe 10 → 0.1). Solo lo piden los
   * tipos con `pideEmpresa` (DD); null si no se escribió.
   */
  comisionEmpresa: number | null;
  /** Entidad donde trabaja el cliente (pública / privada). Solo la piden los tipos con `pideEmpresa` (DD). */
  entidad: Entidad | null;
  /** Ingreso bruto mensual; el neto se calcula según el tipo de cotización. */
  ingresoBruto: number;
  /** Saldo que el cliente ya tiene en el sistema; se cancela con el préstamo nuevo. Puede ser 0. */
  saldoActual: number;
  /**
   * Monto total del préstamo nuevo escrito por el usuario. Solo se usa en los tipos con
   * `montoIngresado` (PYME); en los demás el monto se calcula por producto.
   */
  montoCliente: number;
  /**
   * Id del producto que eligió el usuario en el select "Producto". null (o un id que no está
   * entre los elegibles) = se usa el sugerido por defecto (ver `ordenarOfertas`).
   */
  productoElegido?: string | null;
};

/** Categorización del cliente: el perfil y el rango de ingreso neto en que cae. */
export type Categoria = {
  perfil: string;
  rangoIngreso: string;
};

/** Un producto que corresponde al ingreso neto y al plazo del cliente, con sus cifras. */
export type Oferta = {
  producto: Producto & { plazoMeses: number };
  /** Monto que se financia con este producto: el escrito (PYME) o neto × multiplicador. */
  montoCliente: number;
  cuotaMensual: number;
  totalAPagar: number;
  /** Cuota / ingreso neto. */
  relacionCuotaIngreso: number;
  /** Lo máximo que se puede prestar con este producto sin pasar la relación cuota / ingreso. */
  montoMaximoSugerido: number;
  /** Por qué no se puede ofrecer tal como se pidió; vacío = se puede ofrecer. */
  impedimentos: string[];
};

/** Asistencia que se suma a la cuota inicial, con su desglose (ver `calcularAsistencia` en base.ts). */
export type Asistencia = {
  /** Saldo pagaré × 1.5 / 1000. */
  costoVida: number;
  /** (Cuota inicial − seguro) × 2.67 / 100. */
  costoDesempleo: number;
  /** Costo de vida + costo desempleo + 1.71. */
  subtotal: number;
  /** Subtotal × 0.05 + subtotal: lo que se suma a la cuota inicial. */
  total: number;
};

/** Subtotal de la operación (no se muestra en pantalla). */
export type Subtotal = {
  montoCliente: number;
  saldoActual: number;
  /** Costo de notaría (`COSTO_NOTARIA`). */
  notaria: number;
  /** Comisión del promotor independiente: monto cliente × % si tiene promotor; 0 si no. */
  promotor: number;
  /** montoCliente + saldoActual + notaria + promotor. */
  total: number;
};

export type Resultado = {
  fecha: Date;
  solicitud: Solicitud;
  /** Parámetros del tipo de cotización con que se evaluó. */
  parametros: ParametrosCotizacion;
  /** Ingreso bruto, descuentos y neto calculado. */
  ingreso: DesgloseIngreso;
  /** Qué ingreso se usó en los cálculos: "neto" (por defecto) o "bruto" (DD). */
  ingresoBase: IngresoBase;
  /** Valor de ese ingreso: decide el rango, el monto cliente y la relación cuota / ingreso. */
  ingresoCalculo: number;
  /** Categoría del producto sugerido (o de la primera opción si ninguna se puede ofrecer); null si no hay productos. */
  categoria: Categoria | null;
  /** Mejor producto que se puede ofrecer; null si ninguno cumple. */
  sugerida: Oferta | null;
  /** Los demás productos del rango y plazo del cliente (viables primero). */
  alternativas: Oferta[];
  /** true si el monto lo escribió el usuario (PYME); false si se calculó. */
  montoIngresado: boolean;
  /** Monto cliente: el escrito, o el calculado del producto sugerido (o de la primera opción); 0 sin productos. */
  montoCliente: number;
  /** Lo que recibe el cliente: monto cliente − saldo actual. */
  montoAEntregar: number;
  /** Subtotal de la operación; solo lo calculan los tipos que lo definen (hoy PV). No se muestra. */
  subtotal: Subtotal | null;
  /**
   * Comisión Instacredit = (subtotal − saldo actual) × comisión de desembolso del producto
   * sugerido (o de la primera opción). null si el tipo no calcula subtotal o no hay producto. No se muestra.
   */
  comisionInstacredit: number | null;
  /** ITBMS = (comisión del promotor + comisión Instacredit) × `TASA_ITBMS`. null si no hay comisión Instacredit. No se muestra. */
  itbms: number | null;
  /**
   * Saldo pagaré = subtotal + ITBMS + comisión Instacredit. null si no hay comisión Instacredit.
   * Es el "Total a pagar" del resultado (la cuota sigue saliendo del monto cliente).
   */
  saldoPagare: number | null;
  /**
   * Cuota inicial = cuota fija (amortización francesa) del saldo pagaré con la tasa y el plazo
   * del producto sugerido (o de la primera opción), más su `seguro` (monto fijo).
   * Excel: =-PAGO(tasa/12, plazo, saldo pagaré, 0, 0) + seguro; más la `asistencia`
   * (en DD, la comisión de la empresa se aplica antes de sumar la asistencia).
   * Reemplaza la "Cuota mensual" en pantalla. null si no hay saldo pagaré (hoy la calculan PV, DD, EP y PYME).
   */
  cuotaInicial: number | null;
  /** Cuota fija del saldo pagaré, sin seguro ni asistencia (=-PAGO(tasa/12, plazo, saldo pagaré)). null si no hay saldo pagaré. */
  cuotaPagare: number | null;
  /** Asistencia sumada a la cuota inicial y su desglose (ver `calcularAsistencia` en base.ts). null si no hay cuota inicial. */
  asistencia: Asistencia | null;
  /** Letra máxima según la entidad = ingreso bruto × % de la entidad (DD). null en los demás tipos. */
  letraMaxima: number | null;
};

/** ¿Es un producto para jubilados? Se reconoce por "Jubilado" en el nombre del producto o del perfil. */
export function esProductoJubilado(p: Pick<Producto, "etiqueta" | "perfil">): boolean {
  return /jubilad/i.test(p.etiqueta) || /jubilad/i.test(p.perfil);
}

/** ¿El catálogo tiene productos de jubilados? Si no, no se pregunta si el cliente es jubilado. */
export function hayProductosJubilado(productos: Producto[]): boolean {
  return productos.some(esProductoJubilado);
}

/** Cuota mensual con amortización francesa (cuota fija). */
export function cuotaMensual(monto: number, tasaAnual: number, plazoMeses: number): number {
  const r = tasaAnual / 12;
  if (r === 0) return monto / plazoMeses;
  return (monto * r) / (1 - Math.pow(1 + r, -plazoMeses));
}

/** Monto que se puede financiar con una cuota dada (valor presente). */
export function montoParaCuota(cuota: number, tasaAnual: number, plazoMeses: number): number {
  const r = tasaAnual / 12;
  if (r === 0) return cuota * plazoMeses;
  return (cuota * (1 - Math.pow(1 + r, -plazoMeses))) / r;
}

/** ¿El ingreso neto cae en el rango del producto? Se compara en centavos (la matriz usa 2 decimales). */
export function enRangoIngreso(neto: number, p: Pick<Producto, "ingresoMinimo" | "ingresoMaximo">): boolean {
  const n = Math.round(neto * 100) / 100;
  return n >= p.ingresoMinimo && (p.ingresoMaximo === null || n <= p.ingresoMaximo);
}

const fmtMoneda = new Intl.NumberFormat(MONEDA.locale, {
  style: "currency",
  currency: MONEDA.codigo,
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatoMoneda(n: number): string {
  return fmtMoneda.format(n);
}

export function formatoPorcentaje(n: number, decimales = 1): string {
  return `${(n * 100).toFixed(decimales)} %`;
}
