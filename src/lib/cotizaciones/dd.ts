/**
 * DD — Descuento directo.
 * Diferencias con las reglas base:
 *   - calcula con el ingreso BRUTO (rango, monto cliente, cuota / ingreso);
 *   - plazos fijos y el plazo elegido se aplica a todos sus productos;
 *   - promotor al 10 % para el saldo pagaré;
 *   - pide "% comisión empresa" y "Entidad"; la entidad da la letra máxima.
 */
import type { Entidad } from "@/config/matriz";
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

/**
 * Plazos del select "Plazo" (meses): fijos, porque los productos DD de Supabase no traen plazo.
 * El plazo elegido solo se usa para la cuota; no filtra productos (ver `calcular`).
 */
const PLAZOS = [12, 24, 36, 72];

/** Comisión del promotor independiente sobre el monto cliente (10 %), si tiene promotor. */
const COMISION_PROMOTOR = 0.1;

/** Letra máxima según la entidad: % del ingreso bruto. */
const LETRA_MAXIMA_ENTIDAD: Record<Entidad, number> = {
  publica: 0.35,
  privada: 0.2,
};

/**
 * Cuota con la comisión de la empresa: c = cuota inicial × % comisión empresa + cuota inicial
 * (decimal: 10 % → 0.1); resultado = (c / 11) + c. Es la cuota inicial de DD.
 * null si falta la cuota inicial o el %.
 */
export function calcularComisionEmpresa(cuotaInicial: number | null, porcentaje: number | null): number | null {
  if (cuotaInicial === null || porcentaje === null) return null;
  const comision = cuotaInicial * porcentaje + cuotaInicial;
  return (comision / 11) + comision;
}

export const DD: ReglasCotizacion = {
  codigo: "DD",
  nombre: "Descuento directo",
  parametros: PARAMETROS,
  ingresoNeto: INGRESO_NETO,
  plazos: PLAZOS,
  // DD calcula con el ingreso BRUTO (rango, monto cliente, cuota / ingreso), no con el neto.
  ingresoBase: "bruto",
  pideEmpresa: true,
  validar: (s) => {
    const errores = validarBase(s);
    if (s.comisionEmpresa === null) errores.push('Escribe el "% comisión empresa".');
    else if (!(s.comisionEmpresa >= 0 && s.comisionEmpresa <= 1))
      errores.push('El "% comisión empresa" debe estar entre 0 y 100.');
    if (!s.entidad) errores.push('Selecciona una opción en "Entidad".');
    return errores;
  },
  // El plazo del producto no cuenta para elegirlo: todos los productos del tipo se evalúan
  // (por rango de ingreso y monto) con el plazo que pide el cliente.
  // Luego se agregan subtotal, comisión Instacredit, ITBMS, saldo pagaré y cuota (ver `conSubtotal`).
  calcular: (s) => {
    const r = conSubtotal(
      calcularBase(
        { ...s, productos: s.productos.map((p) => ({ ...p, plazoMeses: s.plazo })) },
        PARAMETROS,
        INGRESO_NETO,
        false,
        "bruto",
      ),
      COMISION_PROMOTOR,
    );
    // Letra máxima = ingreso bruto × % de la entidad (pública 35 %, privada 20 %).
    const letraMaxima = s.entidad ? r.ingreso.bruto * LETRA_MAXIMA_ENTIDAD[s.entidad] : null;
    // La cuota inicial de DD incluye la comisión de la empresa, aplicada a la cuota sin asistencia;
    // la asistencia se suma al final. Mientras falte el % (vista previa del formulario) se deja
    // la cuota inicial base.
    if (r.cuotaInicial === null || r.asistencia === null) return { ...r, letraMaxima };
    const sinAsistencia = r.cuotaInicial - r.asistencia.total;
    const conComision = calcularComisionEmpresa(sinAsistencia, s.comisionEmpresa) ?? sinAsistencia;
    return { ...r, letraMaxima, cuotaInicial: conComision + r.asistencia.total };
  },
};
