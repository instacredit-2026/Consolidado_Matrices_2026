/**
 * DD — Descuento directo.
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

/** Plazos del select "Plazo" (meses): fijos, porque los productos DD de Supabase no traen plazo. */
const PLAZOS = [12, 24, 36, 72];

export const DD: ReglasCotizacion = {
  codigo: "DD",
  nombre: "Descuento directo",
  parametros: PARAMETROS,
  ingresoNeto: INGRESO_NETO,
  plazos: PLAZOS,
  validar: (s) => validarBase(s),
  calcular: (s) => calcularBase(s, PARAMETROS, INGRESO_NETO),
};
