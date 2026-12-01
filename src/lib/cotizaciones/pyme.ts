/**
 * PYME — Pequeña y mediana empresa.
 * Hoy usa las reglas base. Cuando estén definidas sus reglas propias:
 *   - ajusta PARAMETROS o INGRESO_NETO (p. ej. crearIngresoNetoPanama({ seguroSocial: 0.1 })), o
 *   - reemplaza `validar` / `calcular` usando los pasos de ./base.ts
 *     (validarBase, productosElegibles, evaluarOferta, ordenarOfertas, calcularBase).
 */
import { calcularBase, PARAMETROS_BASE, validarBase, type ParametrosCotizacion, type ReglasCotizacion } from "./base";
import { ingresoNetoPanama, type CalculoIngresoNeto } from "./ingresoNeto";

const PARAMETROS: ParametrosCotizacion = { ...PARAMETROS_BASE };

/** Ingreso neto a partir del bruto: hoy, descuentos de ley de Panamá. */
const INGRESO_NETO: CalculoIngresoNeto = ingresoNetoPanama;

export const PYME: ReglasCotizacion = {
  codigo: "PYME",
  nombre: "PYME",
  parametros: PARAMETROS,
  ingresoNeto: INGRESO_NETO,
  // PYME es el único tipo en que el usuario escribe el "Monto cliente".
  montoIngresado: true,
  validar: (s) => validarBase(s, true),
  calcular: (s) => calcularBase(s, PARAMETROS, INGRESO_NETO, true),
};
