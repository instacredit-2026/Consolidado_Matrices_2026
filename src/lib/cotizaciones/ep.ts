/**
 * EP — Empleado público.
 * Usa las reglas base: calcula con el ingreso NETO y el monto cliente = neto × multiplicador.
 * Calcula el saldo pagaré con el promotor al 7 % (ver `conSubtotal`). Para reglas propias:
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

export const EP: ReglasCotizacion = {
  codigo: "EP",
  nombre: "Empleado público",
  parametros: PARAMETROS,
  ingresoNeto: INGRESO_NETO,
  validar: (s) => validarBase(s),
  // Ingreso neto; monto cliente = neto × multiplicador; luego subtotal, comisión Instacredit,
  // ITBMS, saldo pagaré y cuota (ver `conSubtotal`).
  calcular: (s) => conSubtotal(calcularBase(s, PARAMETROS, INGRESO_NETO), COMISION_PROMOTOR),
};
