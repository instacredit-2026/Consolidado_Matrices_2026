/**
 * PYME — Pequeña y mediana empresa.
 * Usa las reglas base con el monto cliente escrito (sin multiplicador) y calcula el saldo
 * pagaré con el promotor al 7 %. Cuando estén definidas sus reglas propias:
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

export const PYME: ReglasCotizacion = {
  codigo: "PYME",
  nombre: "PYME",
  parametros: PARAMETROS,
  ingresoNeto: INGRESO_NETO,
  // PYME es el único tipo en que el usuario escribe el "Monto cliente" (sin multiplicador).
  montoIngresado: true,
  // PYME calcula con el ingreso BRUTO (rango, cuota / ingreso, máximo sugerido), no con el neto.
  ingresoBase: "bruto",
  validar: (s) => validarBase(s, true),
  // Saldo pagaré con el monto escrito: subtotal, comisión Instacredit, ITBMS y cuota (ver `conSubtotal`).
  calcular: (s) =>
    conSubtotal(calcularBase(s, PARAMETROS, INGRESO_NETO, true, "bruto"), COMISION_PROMOTOR),
};
