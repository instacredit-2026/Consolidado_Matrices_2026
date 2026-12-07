"use client";

import {
  ENTIDAD,
  JUBILADO,
  MONEDA,
  PROMOTOR_INDEPENDIENTE,
  type Entidad,
  type Jubilado,
  type Producto,
  type PromotorIndependiente,
} from "@/config/matriz";
import { formatoMoneda, formatoPorcentaje, type IngresoBase, type Resultado } from "@/lib/calculos";
import type { CalculoIngresoNeto } from "@/lib/cotizaciones";

export type DatosFormulario = {
  /** Plazo que pide el cliente, en meses, como texto (valores de la columna plazo de producto_credito). */
  plazo: string;
  promotor: PromotorIndependiente | "";
  /** ¿Es jubilado? Solo se pregunta si el tipo tiene productos de jubilados. */
  jubilado: Jubilado | "";
  /** Ingreso bruto mensual; el neto no se ingresa, se calcula. */
  ingresoBruto: string;
  /** Saldo que el cliente ya tiene en el sistema (opcional, 0 si no tiene). */
  saldoActual: string;
  /** Monto total del préstamo nuevo. */
  montoCliente: string;
  /** % de comisión de la empresa como entero (10 = 10 %). Solo DD. */
  comisionEmpresa: string;
  /** Entidad donde trabaja el cliente. Solo DD. */
  entidad: Entidad | "";
  /** Id del producto elegido en el select "Producto"; "" = el sugerido por defecto. */
  producto: string;
};

/** Productos del tipo de cotización elegido, cargados desde Supabase. */
export type EstadoProductos =
  | { estado: "cargando" }
  | { estado: "error"; mensaje: string }
  | { estado: "listo"; productos: Producto[] };

type Props = {
  datos: DatosFormulario;
  productos: EstadoProductos;
  /** Cálculo del ingreso neto del tipo de cotización elegido. */
  calcularNeto: CalculoIngresoNeto;
  /** Plazos fijos del tipo de cotización (meses); si no hay, salen de los productos. */
  plazosFijos?: number[];
  /** true = el usuario escribe el monto (PYME); false = se calcula y se muestra de solo lectura. */
  montoIngresado: boolean;
  /** true = el "Monto cliente" escrito es el de por defecto (monto al cliente del producto, PYME). */
  montoPorDefecto?: boolean;
  /** true si el tipo tiene productos de jubilados: se muestra el select "Jubilado". */
  preguntaJubilado: boolean;
  /** Ingreso con que calcula el tipo: "neto" (por defecto) o "bruto" (DD); solo cambia los textos. */
  ingresoBase: IngresoBase;
  /** true = se piden "% comisión empresa" y "Entidad" (DD). */
  pideEmpresa: boolean;
  /** Cálculo con los datos actuales (producto sugerido y monto); null hasta tener ingreso y plazo. */
  previa: Resultado | null;
  /** Cálculo sin la elección del usuario: opciones del select "Producto" y el sugerido por defecto. */
  opciones: Resultado | null;
  onReintentarProductos: () => void;
  onChange: (datos: DatosFormulario) => void;
  onCalcular: () => void;
  onLimpiar: () => void;
  errores: string[];
};

type CampoProps = {
  id: string;
  etiqueta: string;
  valor: string;
  onChange: (v: string) => void;
  numerico?: boolean;
  invalido?: boolean;
  placeholder?: string;
  /** Texto fijo dentro del campo, a la izquierda (p. ej. el símbolo de moneda). */
  prefijo?: string;
  /** Texto de ayuda bajo el campo. */
  ayuda?: string;
};

const positivo = (v: string) => Number(v) > 0;

/** Símbolo corto de la moneda configurada ("$" para USD). */
const SIMBOLO_MONEDA =
  new Intl.NumberFormat(MONEDA.locale, { style: "currency", currency: MONEDA.codigo, currencyDisplay: "narrowSymbol" })
    .formatToParts(0)
    .find((p) => p.type === "currency")?.value ?? MONEDA.codigo;

/** Ayuda bajo el campo, enlazada con aria-describedby. */
function Ayuda({ id, texto }: { id: string; texto?: string }) {
  return texto ? <span id={`${id}-ayuda`} className="ic-field__hint">{texto}</span> : null;
}

/** Input con borde y etiqueta encima. */
function Campo({ id, etiqueta, valor, onChange, numerico, invalido, placeholder, prefijo, ayuda }: CampoProps) {
  return (
    <div className={`ic-field ic-field--full ic-field--stack${invalido ? " ic-field--error" : ""}`}>
      <label className="ic-field__label" htmlFor={id}>{etiqueta}</label>
      <div className="ic-field__control">
        {prefijo && <span className="ic-field__prefix" aria-hidden="true">{prefijo}</span>}
        <input
          id={id}
          className="ic-input"
          placeholder={placeholder ?? (numerico ? "0.00" : undefined)}
          value={valor}
          aria-invalid={invalido || undefined}
          aria-describedby={ayuda ? `${id}-ayuda` : undefined}
          onChange={(e) => onChange(e.target.value)}
          {...(numerico ? { type: "number", inputMode: "decimal" as const, min: 0, step: "0.01" } : {})}
        />
      </div>
      <Ayuda id={id} texto={ayuda} />
    </div>
  );
}

type SelectorProps = {
  id: string;
  etiqueta: string;
  valor: string;
  onChange: (v: string) => void;
  opciones: { valor: string; texto: string }[];
  invalido?: boolean;
  /** Texto de la opción vacía cuando no se puede elegir (cargando, error, sin opciones); deshabilita el menú. */
  estado?: string | null;
  ocupado?: boolean;
  ayuda?: string;
  /** true = sin la opción vacía "Seleccionar…" (siempre hay un valor elegido). */
  sinVacio?: boolean;
};

/** Menú desplegable con borde, etiqueta encima y chevrons arriba/abajo. */
function Selector({ id, etiqueta, valor, onChange, opciones, invalido, estado, ocupado, ayuda, sinVacio }: SelectorProps) {
  return (
    <div className={`ic-field ic-field--full ic-field--stack${invalido ? " ic-field--error" : ""}`}>
      <label className="ic-field__label" htmlFor={id}>{etiqueta}</label>
      <div className="ic-field__control ic-field__control--select">
        <select
          id={id}
          className="ic-select"
          required
          disabled={Boolean(estado)}
          aria-invalid={invalido || undefined}
          aria-busy={ocupado || undefined}
          aria-describedby={ayuda ? `${id}-ayuda` : undefined}
          value={valor}
          onChange={(e) => onChange(e.target.value)}
        >
          {(!sinVacio || estado) && <option value="">{estado || "Seleccionar…"}</option>}
          {opciones.map((o) => (
            <option key={o.valor} value={o.valor}>{o.texto}</option>
          ))}
        </select>
      </div>
      <Ayuda id={id} texto={ayuda} />
    </div>
  );
}

/** Encabezado de paso: el número se rellena cuando el grupo está completo. */
function Paso({ n, titulo, completo, extra }: { n: number; titulo: string; completo: boolean; extra?: React.ReactNode }) {
  return (
    <h2 className="ic-subtitle ic-subtitle--step">
      <span className={`ic-step${completo ? " ic-step--done" : ""}`} aria-hidden="true">
        {completo ? (
          <svg viewBox="0 0 24 24" fill="currentColor">
            <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" />
          </svg>
        ) : (
          n
        )}
      </span>
      {titulo}
      {extra}
    </h2>
  );
}

export default function Formulario({
  datos,
  productos,
  calcularNeto,
  plazosFijos,
  montoIngresado,
  montoPorDefecto = false,
  preguntaJubilado,
  ingresoBase,
  pideEmpresa,
  previa,
  opciones,
  onReintentarProductos,
  onChange,
  onCalcular,
  onLimpiar,
  errores,
}: Props) {
  const set = <K extends keyof DatosFormulario>(k: K, v: DatosFormulario[K]) => onChange({ ...datos, [k]: v });

  // Tras el primer intento de cálculo, los campos pendientes se marcan en línea.
  const marcar = errores.length > 0;
  // % comisión empresa: entero de 0 a 100 (DD).
  const comisionEmpresaValida =
    datos.comisionEmpresa.trim() !== "" && Number(datos.comisionEmpresa) >= 0 && Number(datos.comisionEmpresa) <= 100;
  // Paso 1: ingreso y plazo (y en DD, comisión empresa y entidad); con ellos se sugiere el producto.
  const ingresoYPlazoCompletos =
    positivo(datos.ingresoBruto) &&
    Boolean(datos.plazo) &&
    (!preguntaJubilado || Boolean(datos.jubilado)) &&
    (!pideEmpresa || (comisionEmpresaValida && Boolean(datos.entidad)));

  // Ingreso neto: se calcula del bruto con la fórmula del tipo de cotización.
  const ingreso = positivo(datos.ingresoBruto) ? calcularNeto(Number(datos.ingresoBruto)) : null;
  const saldo = Number(datos.saldoActual || 0);
  const montoNoCubreSaldo = montoIngresado && positivo(datos.montoCliente) && saldo > Number(datos.montoCliente);
  const aEntregar = Number(datos.montoCliente) - saldo;
  const productoYMontoCompletos =
    Boolean(datos.promotor) && (!montoIngresado || (positivo(datos.montoCliente) && !montoNoCubreSaldo));

  // Vista previa del producto sugerido y del monto calculado.
  const hayProductos = Boolean(previa && (previa.sugerida || previa.alternativas.length));
  const referencia = previa ? (previa.sugerida ?? previa.alternativas[0] ?? null) : null;
  const montoCalculado = !montoIngresado && hayProductos && previa ? previa.montoCliente : null;  // Select "Producto": todas las opciones del rango y plazo, en orden de preferencia. Por defecto
  // queda elegido el sugerido (la primera); el usuario puede cambiarlo.
  const ofertasProducto = opciones ? [...(opciones.sugerida ? [opciones.sugerida] : []), ...opciones.alternativas] : [];
  const productoPorDefecto = ofertasProducto[0]?.producto.id ?? "";
  const productoActual = ofertasProducto.some((o) => o.producto.id === datos.producto)
    ? datos.producto
    : productoPorDefecto;
  const faltaIngresoOPlazo = preguntaJubilado
    ? "Se calcula al ingresar el ingreso bruto y elegir si es jubilado y el plazo"
    : "Se calcula al ingresar el ingreso bruto y elegir el plazo";

  // Plazos: los fijos del tipo (p. ej. DD) o, si no tiene, los valores distintos de la
  // columna plazo de sus productos. El producto no se elige: se sugiere en el resultado
  // según el ingreso neto y el plazo.
  const lista = productos.estado === "listo" ? productos.productos : [];
  const plazos =
    plazosFijos ?? [...new Set(lista.map((p) => p.plazoMeses).filter((p): p is number => p !== null))].sort((a, b) => a - b);
  const estadoLista = plazosFijos
    ? null
    : productos.estado === "cargando" ? "Cargando…" : productos.estado === "error" ? "No se pudieron cargar" : null;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onCalcular();
      }}
      noValidate
    >
      <fieldset className="ic-form-group">
        <Paso n={1} titulo="Ingreso y plazo" completo={ingresoYPlazoCompletos} />
        <div className="ic-form-grid">
          <Campo
            id="ingresoBruto"
            etiqueta="Ingreso bruto"
            valor={datos.ingresoBruto}
            onChange={(v) => set("ingresoBruto", v)}
            numerico
            prefijo={SIMBOLO_MONEDA}
            ayuda={`Mensual, en ${MONEDA.codigo}`}
            invalido={marcar && !positivo(datos.ingresoBruto)}
          />
          <div className="ic-field ic-field--full ic-field--stack">
            <span className="ic-field__label" id="ingresoNeto-etiqueta">Ingreso neto</span>
            <output
              className="ic-calculado"
              htmlFor="ingresoBruto"
              aria-labelledby="ingresoNeto-etiqueta"
              aria-describedby="ingresoNeto-ayuda"
              aria-live="polite"
            >
              <span className="ic-calculado__valor">{ingreso ? formatoMoneda(ingreso.neto) : "—"}</span>
              <span className="ic-calculado__tag">Calculado</span>
            </output>
            <span id="ingresoNeto-ayuda" className="ic-field__hint">
              {ingreso
                ? ingreso.descuentos
                    .filter((d) => d.monto > 0)
                    .map((d) => `${d.concepto.replace(/ \(.*\)$/, "")} ${formatoMoneda(d.monto)}`)
                    .join(" · ") || "Sin descuentos"
                : "Se calcula del ingreso bruto con los descuentos de ley"}
            </span>
          </div>
          {preguntaJubilado && (
            <Selector
              id="jubilado"
              etiqueta="Jubilado"
              valor={datos.jubilado}
              onChange={(v) => set("jubilado", v as DatosFormulario["jubilado"])}
              opciones={JUBILADO.map((o) => ({ valor: o.id, texto: o.etiqueta }))}
              ayuda="Separa los productos de jubilados de los demás"
              invalido={marcar && !datos.jubilado}
            />
          )}
          <Selector
            id="plazo"
            etiqueta="Plazo"
            valor={datos.plazo}
            onChange={(v) => set("plazo", v)}
            opciones={plazos.map((p) => ({ valor: String(p), texto: `${p} meses` }))}
            invalido={marcar && !datos.plazo}
            estado={estadoLista ?? (plazos.length ? null : "Sin plazos para este tipo")}
            ocupado={!plazosFijos && productos.estado === "cargando"}
            ayuda={`Con el ingreso ${ingresoBase} y el plazo se sugiere el producto`}
          />
          {pideEmpresa && (
            <>
              <Campo
                id="comisionEmpresa"
                etiqueta="% comisión empresa"
                valor={datos.comisionEmpresa}
                onChange={(v) => set("comisionEmpresa", v)}
                numerico
                prefijo="%"
                placeholder="10"
                ayuda={
                  comisionEmpresaValida
                    ? `Se usa como ${Number(datos.comisionEmpresa) / 100}`
                    : "Número entero; por ejemplo, 10 para 10 %"
                }
                invalido={(marcar || datos.comisionEmpresa.trim() !== "") && !comisionEmpresaValida}
              />
              <Selector
                id="entidad"
                etiqueta="Entidad"
                valor={datos.entidad}
                onChange={(v) => set("entidad", v as DatosFormulario["entidad"])}
                opciones={ENTIDAD.map((o) => ({ valor: o.id, texto: o.etiqueta }))}
                ayuda="Define la letra máxima: pública 35 % y privada 20 % del ingreso bruto"
                invalido={marcar && !datos.entidad}
              />
            </>
          )}
        </div>
        {productos.estado === "error" && (
          <div role="alert" className="ic-alert ic-alert--danger ic-mt-8">
            <p className="ic-alert__title">No se pudieron cargar los productos.</p>
            <p>{productos.mensaje}</p>
            <button type="button" className="ic-btn ic-btn--ghost ic-btn--sm" onClick={onReintentarProductos}>
              Reintentar
            </button>
          </div>
        )}
      </fieldset>

      <fieldset className="ic-form-group">
        <Paso n={2} titulo="Producto y monto" completo={productoYMontoCompletos} />
        <div className="ic-form-grid">
          <Selector
            id="producto"
            etiqueta="Producto"
            valor={productoActual}
            // Elegir el sugerido deja "" para que siga al sugerido si cambian el ingreso o el plazo.
            onChange={(v) => set("producto", v === productoPorDefecto ? "" : v)}
            opciones={ofertasProducto.map((o, i) => ({
              valor: o.producto.id,
              texto:
                `${o.producto.etiqueta} · ${formatoPorcentaje(o.producto.tasaAnual, 2)}` +
                (i === 0 && opciones?.sugerida ? " (sugerido)" : "") +
                (o.impedimentos.length ? " — no se puede ofrecer" : ""),
            }))}
            sinVacio
            estado={
              !previa ? "—" : ofertasProducto.length ? null : "Sin productos para este ingreso y plazo"
            }
            ayuda={
              !previa
                ? faltaIngresoOPlazo
                : !referencia
                  ? `No hay productos para este ingreso ${ingresoBase} y plazo`
                  : previa.sugerida
                    ? `Tasa ${formatoPorcentaje(previa.sugerida.producto.tasaAnual, 2)} · cuota ${formatoMoneda(previa.cuotaInicial ?? previa.sugerida.cuotaMensual)}`
                    : montoIngresado && !positivo(datos.montoCliente)
                      ? "Escribe el monto cliente para ver la cuota"
                      : datos.producto
                        ? "Este producto no se puede ofrecer: revisa los motivos en el resultado"
                        : "Ninguno se puede ofrecer: revisa los motivos en el resultado"
            }
          />
          <Campo
            id="saldoActual"
            etiqueta="Saldo actual"
            valor={datos.saldoActual}
            onChange={(v) => set("saldoActual", v)}
            numerico
            prefijo={SIMBOLO_MONEDA}
            ayuda="Lo que el cliente ya debe en el sistema. Déjalo vacío si no tiene."
            invalido={marcar && saldo < 0}
          />
          {montoIngresado ? (
            <Campo
              id="montoCliente"
              etiqueta="Monto cliente"
              valor={datos.montoCliente}
              onChange={(v) => set("montoCliente", v)}
              numerico
              prefijo={SIMBOLO_MONEDA}
              ayuda={
                montoNoCubreSaldo
                  ? "Debe cubrir al menos el saldo actual"
                  : montoPorDefecto
                    ? "Monto al cliente del producto; puedes cambiarlo"
                    : positivo(datos.montoCliente) && saldo > 0
                    ? `El cliente recibe ${formatoMoneda(aEntregar)} tras cancelar el saldo`
                    : "Monto total del préstamo nuevo"
              }
              invalido={(marcar && !positivo(datos.montoCliente)) || montoNoCubreSaldo}
            />
          ) : (
            <div className="ic-field ic-field--full ic-field--stack">
              <span className="ic-field__label" id="montoCliente-etiqueta">Monto cliente</span>
              <output
                className="ic-calculado"
                htmlFor="ingresoBruto plazo"
                aria-labelledby="montoCliente-etiqueta"
                aria-describedby="montoCliente-ayuda"
                aria-live="polite"
              >
                <span className="ic-calculado__valor">
                  {montoCalculado !== null ? formatoMoneda(montoCalculado) : "—"}
                </span>
                <span className="ic-calculado__tag">Calculado</span>
              </output>
              <span id="montoCliente-ayuda" className="ic-field__hint">
                {montoCalculado === null
                  ? previa
                    ? `No hay productos para este ingreso ${ingresoBase} y plazo`
                    : faltaIngresoOPlazo
                  : saldo > 0
                    ? montoCalculado < saldo
                      ? "No cubre el saldo actual"
                      : `El cliente recibe ${formatoMoneda(montoCalculado - saldo)} tras cancelar el saldo`
                    : `Ingreso ${ingresoBase} × multiplicador`}
              </span>
            </div>
          )}
          <Selector
            id="promotor"
            etiqueta="Promotor independiente"
            valor={datos.promotor}
            onChange={(v) => set("promotor", v as DatosFormulario["promotor"])}
            opciones={PROMOTOR_INDEPENDIENTE.map((o) => ({ valor: o.id, texto: o.etiqueta }))}
            ayuda="Si tiene promotor, se cobra una comisión sobre el monto cliente"
            invalido={marcar && !datos.promotor}
          />
        </div>
      </fieldset>

      {errores.length > 0 && (
        <div role="alert" className="ic-alert ic-alert--danger ic-appear ic-mt-8">
          <p className="ic-alert__title">
            {errores.length === 1 ? "Revisa 1 dato:" : `Revisa ${errores.length} datos:`}
          </p>
          <ul className="ic-list">
            {errores.map((e) => <li key={e}>{e}</li>)}
          </ul>
        </div>
      )}

      <div className="ic-form-actions">
        <button type="submit" className="ic-btn ic-btn--primary ic-btn--wide">Calcular</button>
        <button type="button" onClick={onLimpiar} className="ic-btn ic-btn--ghost">Limpiar</button>
      </div>
    </form>
  );
}
