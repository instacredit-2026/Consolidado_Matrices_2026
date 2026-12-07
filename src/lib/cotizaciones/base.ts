/**
 * REGLAS BASE DE EVALUACIÓN
 * ---------------------------------------------------------------
 * Cálculo común a todos los tipos de cotización. Cada tipo (pv.ts, dd.ts,
 * ep.ts, pyme.ts) parte de aquí y cambia solo lo que sea distinto:
 *   - sus `parametros` (relación cuota / ingreso), o
 *   - su `validar` / `calcular`, reutilizando los pasos exportados abajo.
 *
 * Sugerencia de producto: entre los productos del tipo se toman los del plazo
 * del cliente cuyo rango de ingreso neto contiene su neto. Cada uno se evalúa
 * con el monto cliente; se sugiere el mejor que se pueda ofrecer (ver `ordenarOfertas`).
 */
import { ASISTENCIA, COSTO_NOTARIA, TASA_ITBMS, UMBRALES, type Producto } from "@/config/matriz";
import {
  cuotaMensual,
  enRangoIngreso,
  esProductoJubilado,
  formatoMoneda,
  hayProductosJubilado,
  formatoPorcentaje,
  montoParaCuota,
  type Oferta,
  type Resultado,
  type Solicitud,
  type IngresoBase,
  type Subtotal,
  type Asistencia,
} from "@/lib/calculos";
import { ingresoNetoPanama, type CalculoIngresoNeto } from "./ingresoNeto";

/** Valores numéricos que cada tipo puede ajustar. */
export type ParametrosCotizacion = {
  /**
   * Relación cuota / ingreso neto aceptable (0.40 = 40 %) de respaldo: cada producto usa su
   * `nivelEndeudamiento` (Supabase) y solo si no lo trae se usa este valor. Un producto cuya
   * cuota supere su límite no se sugiere, y el límite define el monto máximo sugerido.
   */
  relacionCuotaMax: number;
};

/** Reglas de un tipo de cotización. */
export type ReglasCotizacion = {
  /** Código del tipo (columna `codigo` de `tipo_cotizacion`). */
  codigo: string;
  nombre: string;
  parametros: ParametrosCotizacion;
  /** Cómo se obtiene el ingreso neto a partir del bruto (ver ./ingresoNeto.ts). */
  ingresoNeto: CalculoIngresoNeto;
  /** Plazos fijos (meses) del select "Plazo". Si falta, salen de los productos de Supabase. */
  plazos?: number[];
  /**
   * true = el usuario escribe el "Monto cliente" (PYME). Si falta, el monto se calcula por
   * producto: ingreso neto × multiplicador del perfil.
   */
  montoIngresado?: boolean;
  /**
   * Ingreso con que se hacen los cálculos (rango de ingreso, monto cliente, cuota / ingreso,
   * máximo sugerido). Por defecto "neto"; DD usa "bruto".
   */
  ingresoBase?: IngresoBase;
  /** true = el formulario pide "% comisión empresa" y "Entidad" (DD). */
  pideEmpresa?: boolean;
  validar: (s: Solicitud) => string[];
  calcular: (s: Solicitud) => Resultado;
};

/** Parámetros por defecto (los de `UMBRALES` en matriz.ts). */
export const PARAMETROS_BASE: ParametrosCotizacion = {
  relacionCuotaMax: UMBRALES.relacionCuotaMax,
};

// ---------------------------------------------------------------
// Validación
// ---------------------------------------------------------------

/** Errores de validación comunes a todos los tipos (vacía si todo está bien). */
export function validarBase(s: Solicitud, montoIngresado = false): string[] {
  const errores: string[] = [];
  if (!s.plazo) errores.push('Selecciona una opción en "Plazo".');
  if (!s.promotorIndependiente) errores.push('Selecciona una opción en "Promotor independiente".');
  if (!s.jubilado && hayProductosJubilado(s.productos)) errores.push('Selecciona una opción en "Jubilado".');
  if (!(s.ingresoBruto > 0)) errores.push("El ingreso bruto debe ser mayor que 0.");
  if (!(s.saldoActual >= 0)) errores.push("El saldo actual no puede ser negativo.");
  if (!montoIngresado) return errores; // el monto se calcula: no hay nada más que revisar
  if (!(s.montoCliente > 0)) errores.push("El monto cliente debe ser mayor que 0.");
  else if (s.saldoActual > 0 && s.montoCliente < s.saldoActual)
    errores.push("El monto cliente debe cubrir al menos el saldo actual.");
  return errores;
}

// ---------------------------------------------------------------
// Pasos del cálculo (reutilizables desde cada tipo)
// ---------------------------------------------------------------

/**
 * Productos del plazo pedido cuyo rango de ingreso neto contiene el neto del cliente.
 * Con `jubilado` "si" quedan solo los de jubilados; con "no", solo los demás; null no filtra.
 */
export function productosElegibles(
  productos: Producto[],
  neto: number,
  plazo: number,
  jubilado: Solicitud["jubilado"] = null,
): Producto[] {
  return productos.filter(
    (p) =>
      p.plazoMeses === plazo &&
      enRangoIngreso(neto, p) &&
      (jubilado === null || esProductoJubilado(p) === (jubilado === "si")),
  );
}

/**
 * Monto cliente calculado de un producto: ingreso neto × multiplicador de su perfil.
 * No se topa con el máximo del producto: si lo supera, `evaluarOferta` lo marca como impedimento.
 */
export function montoCalculado(producto: Producto, neto: number): number {
  return neto * producto.multiplicador;
}

/**
 * Cifras de un producto para el monto dado, y lo que impide ofrecerlo.
 * `neto` es el ingreso de cálculo del tipo (el neto, o el bruto en DD; ver `ingresoBase`).
 */
export function evaluarOferta(
  s: Solicitud,
  producto: Producto,
  neto: number,
  p: ParametrosCotizacion,
  monto: number = s.montoCliente,
  ingresoBase: IngresoBase = "neto",
): Oferta {
  if (!producto.plazoMeses) throw new Error(`El producto "${producto.etiqueta}" no tiene plazo.`);
  const conPlazo = { ...producto, plazoMeses: producto.plazoMeses };
  const cuota = cuotaMensual(monto, producto.tasaAnual, producto.plazoMeses);
  const relacion = cuota / neto;
  // Límite cuota / neto del producto (`nivel_endeudamiento` en Supabase); si falta, el del tipo.
  const limite = producto.nivelEndeudamiento ?? p.relacionCuotaMax;
  const montoMaximoSugerido = Math.min(
    montoParaCuota(neto * limite, producto.tasaAnual, producto.plazoMeses),
    producto.montoMaximo,
  );

  const impedimentos: string[] = [];
  if (!(monto > 0)) impedimentos.push("El monto calculado es 0.");
  if (monto > producto.montoMaximo)
    impedimentos.push(`El monto supera el máximo del producto (${formatoMoneda(producto.montoMaximo)}).`);
  if (monto < s.saldoActual)
    impedimentos.push(`El monto no cubre el saldo actual (${formatoMoneda(s.saldoActual)}).`);
  if (relacion > limite)
    impedimentos.push(
      `La cuota es el ${formatoPorcentaje(relacion)} del ingreso ${ingresoBase} (máximo ${formatoPorcentaje(limite)}).`,
    );

  return {
    producto: conPlazo,
    montoCliente: monto,
    cuotaMensual: cuota,
    totalAPagar: cuota * producto.plazoMeses,
    relacionCuotaIngreso: relacion,
    montoMaximoSugerido,
    impedimentos,
  };
}

/**
 * Orden de preferencia: primero las que se pueden ofrecer; luego la menor tasa
 * (menor cuota para el cliente) y, a igual tasa, el mayor monto máximo.
 */
export function ordenarOfertas(ofertas: Oferta[]): Oferta[] {
  return [...ofertas].sort(
    (a, b) =>
      Number(a.impedimentos.length > 0) - Number(b.impedimentos.length > 0) ||
      a.producto.tasaAnual - b.producto.tasaAnual ||
      b.producto.montoMaximo - a.producto.montoMaximo,
  );
}

/**
 * Si el usuario eligió un producto (select "Producto") y está entre las ofertas, lo pone primero:
 * pasa a ser el sugerido (o, si tiene impedimentos, la primera opción). Si no, deja el orden.
 */
export function priorizarElegido(ofertas: Oferta[], productoElegido?: string | null): Oferta[] {
  const i = productoElegido ? ofertas.findIndex((o) => o.producto.id === productoElegido) : -1;
  return i > 0 ? [ofertas[i], ...ofertas.slice(0, i), ...ofertas.slice(i + 1)] : ofertas;
}

// ---------------------------------------------------------------
// Cálculo completo
// ---------------------------------------------------------------

/**
 * Cálculo común. Supone que `validarBase(s, montoIngresado)` no devolvió errores.
 * Con `montoIngresado` se usa el monto que escribió el usuario; si no, cada producto
 * usa su `montoCalculado` (ingreso × multiplicador).
 * `ingresoBase` elige el ingreso de todos los cálculos: el neto (por defecto) o el bruto (DD).
 */
export function calcularBase(
  s: Solicitud,
  p: ParametrosCotizacion,
  calcularNeto: CalculoIngresoNeto = ingresoNetoPanama,
  montoIngresado = false,
  ingresoBase: IngresoBase = "neto",
): Resultado {
  const ingreso = calcularNeto(s.ingresoBruto);
  const base = ingresoBase === "bruto" ? ingreso.bruto : ingreso.neto;
  if (!(base > 0)) throw new Error(`El ingreso ${ingresoBase} no es mayor que 0.`);
  if (!s.plazo) throw new Error("Falta el plazo.");

  // Monto de cada producto: el escrito (PYME) o, si aún no hay, su monto al cliente;
  // en los demás tipos, ingreso × multiplicador.
  const montoEscrito = montoIngresado && s.montoCliente > 0;
  const montoDe = (prod: Producto) =>
    montoEscrito ? s.montoCliente : montoIngresado ? prod.montoMaximo : montoCalculado(prod, base);

  const ofertas = priorizarElegido(
    ordenarOfertas(
      productosElegibles(s.productos, base, s.plazo, s.jubilado).map((prod) =>
        evaluarOferta(s, prod, base, p, montoDe(prod), ingresoBase),
      ),
    ),
    s.productoElegido,
  );
  const sugerida = ofertas[0] && ofertas[0].impedimentos.length === 0 ? ofertas[0] : null;
  const referencia = sugerida ?? ofertas[0];
  const montoCliente = montoEscrito ? s.montoCliente : (referencia?.montoCliente ?? 0);

  return {
    fecha: new Date(),
    solicitud: s,
    parametros: p,
    ingreso,
    ingresoBase,
    ingresoCalculo: base,
    categoria: referencia
      ? { perfil: referencia.producto.perfil, rangoIngreso: referencia.producto.rangoIngreso }
      : null,
    sugerida,
    alternativas: sugerida ? ofertas.slice(1) : ofertas,
    montoIngresado,
    montoCliente,
    montoAEntregar: montoCliente - s.saldoActual,
    subtotal: null,
    comisionInstacredit: null,
    itbms: null,
    saldoPagare: null,
    cuotaInicial: null,
    cuotaPagare: null,
    asistencia: null,
    letraMaxima: null,
  };
}

/**
 * Agrega al resultado:
 *   - el subtotal (ver `calcularSubtotal`);
 *   - la comisión Instacredit = (subtotal − saldo actual) × `comisionDesembolso` del producto
 *     sugerido (o de la primera opción);
 *   - el ITBMS = (comisión del promotor + comisión Instacredit) × `TASA_ITBMS`;
 *   - el saldo pagaré = subtotal + ITBMS + comisión Instacredit;
 *   - la cuota inicial = cuota fija del saldo pagaré con la tasa y el plazo del producto
 *     (en Excel: =-PAGO(tasa/12, plazo, saldo pagaré, 0, 0)) + el `seguro` del producto (monto fijo)
 *     + la asistencia (ver `calcularAsistencia`).
 */
export function conSubtotal(r: Resultado, comisionPromotor: number): Resultado {
  const s = r.solicitud;
  const subtotal = calcularSubtotal(s, r.montoCliente, comisionPromotor);
  const producto = (r.sugerida ?? r.alternativas[0])?.producto;
  const comisionInstacredit = producto ? (subtotal.total - s.saldoActual) * producto.comisionDesembolso : null;
  if (!producto || comisionInstacredit === null)
    return {
      ...r,
      subtotal,
      comisionInstacredit,
      itbms: null,
      saldoPagare: null,
      cuotaInicial: null,
      cuotaPagare: null,
      asistencia: null,
    };
  const itbms = (subtotal.promotor + comisionInstacredit) * TASA_ITBMS;
  const saldoPagare = subtotal.total + itbms + comisionInstacredit;
  // Cuota del saldo pagaré sin seguro: es la "cuota inicial − seguro" del costo desempleo.
  const cuotaPagare = cuotaMensual(saldoPagare, producto.tasaAnual, producto.plazoMeses);
  const asistencia = calcularAsistencia(saldoPagare, cuotaPagare);
  const cuotaInicial = cuotaPagare + producto.seguro + asistencia.total;
  return { ...r, subtotal, comisionInstacredit, itbms, saldoPagare, cuotaInicial, cuotaPagare, asistencia };
}

/**
 * Asistencia que se suma a la cuota inicial (valores en `ASISTENCIA`, matriz.ts):
 *   costo de vida = saldo pagaré × 1.5 / 1000;
 *   costo desempleo = (cuota inicial − seguro) × 2.67 / 100;
 *   subtotal asistencia = costo de vida + costo desempleo + 1.71;
 *   asistencia = subtotal asistencia × 0.05 + subtotal asistencia.
 */
export function calcularAsistencia(saldoPagare: number, cuotaSinSeguro: number): Asistencia {
  const costoVida = (saldoPagare * ASISTENCIA.costoVidaPorMil) / 1000;
  const costoDesempleo = cuotaSinSeguro * ASISTENCIA.costoDesempleo;
  const subtotal = costoVida + costoDesempleo + ASISTENCIA.cargoFijo;
  return { costoVida, costoDesempleo, subtotal, total: subtotal * ASISTENCIA.recargo + subtotal };
}

/**
 * Subtotal: monto cliente + saldo actual + notaría + comisión del promotor independiente
 * (monto cliente × `comisionPromotor` si tiene promotor; 0 si no).
 */
export function calcularSubtotal(s: Solicitud, montoCliente: number, comisionPromotor: number): Subtotal {
  const promotor = s.promotorIndependiente === "si" ? montoCliente * comisionPromotor : 0;
  const notaria = COSTO_NOTARIA;
  return {
    montoCliente,
    saldoActual: s.saldoActual,
    notaria,
    promotor,
    total: montoCliente + s.saldoActual + notaria + promotor,
  };
}

/** Reglas que usan el cálculo base con los parámetros dados. */
export function reglasBase(
  codigo: string,
  nombre: string,
  parametros: ParametrosCotizacion,
  ingresoNeto: CalculoIngresoNeto = ingresoNetoPanama,
  montoIngresado = false,
): ReglasCotizacion {
  return {
    codigo,
    nombre,
    parametros,
    ingresoNeto,
    montoIngresado,
    validar: (s) => validarBase(s, montoIngresado),
    calcular: (s) => calcularBase(s, parametros, ingresoNeto, montoIngresado),
  };
}
