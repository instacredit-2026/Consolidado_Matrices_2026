/**
 * PV — Personales.
 * Hoy usa las reglas base. Cuando estén definidas sus reglas propias:
 *   - ajusta PARAMETROS o INGRESO_NETO (p. ej. crearIngresoNetoPanama({ seguroSocial: 0.1 })), o
 *   - reemplaza `validar` / `calcular` usando los pasos de ./base.ts
 *     (validarBase, productosElegibles, evaluarOferta, ordenarOfertas, calcularBase).
 */
import {
  calcularBase,
  conSubtotal,
  PARAMETROS_BASE,
  validarBase,
  type ParametrosCotizacion,
  type ReglasCotizacion,
} from "./base";
import { ingresoNetoPanama, type CalculoIngresoNeto } from "./ingresoNeto";

const PARAMETROS: ParametrosCotizacion = { ...PARAMETROS_BASE };

/** Ingreso neto a partir del bruto: hoy, descuentos de ley de Panamá. */
const INGRESO_NETO: CalculoIngresoNeto = ingresoNetoPanama;

/** Comisión del promotor independiente sobre el monto cliente (7 %), si tiene promotor. */
const COMISION_PROMOTOR = 0.07;

export const PV: ReglasCotizacion = {
  codigo: "PV",
  nombre: "Personales",
  parametros: PARAMETROS,
  ingresoNeto: INGRESO_NETO,
  validar: (s) => validarBase(s),
  // Subtotal = monto cliente + saldo actual + notaría + promotor;
  // comisión Instacredit = (subtotal − saldo actual) × comisión de desembolso. No se muestran.
  calcular: (s) => conSubtotal(calcularBase(s, PARAMETROS, INGRESO_NETO), COMISION_PROMOTOR),
};
