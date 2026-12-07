"use client";

import { useEffect, useRef, useState } from "react";
import prestamitoCalculadora from "@/assets/prestamito/calculadora.png";
import AppShell from "@/components/AppShell";
import Formulario, { type DatosFormulario, type EstadoProductos } from "@/components/Formulario";
import Login from "@/components/Login";
import { SesionProvider, useSesion } from "@/lib/sesion";
import Resultado from "@/components/Resultado";
import SelectorTipoCotizacion from "@/components/SelectorTipoCotizacion";
import type { CodigoTipoCotizacion, Producto, TipoCotizacion } from "@/config/matriz";
import { cargarProductos, cargarTiposCotizacion } from "@/lib/catalogo";
import { hayProductosJubilado, type Resultado as R, type Solicitud } from "@/lib/calculos";
import { calcular, reglasDe, validar } from "@/lib/cotizaciones";

const INICIAL: DatosFormulario = {
  plazo: "",
  promotor: "",
  jubilado: "",
  ingresoBruto: "",
  saldoActual: "",
  montoCliente: "",
  comisionEmpresa: "",
  entidad: "",
  producto: "",
};

/** Por debajo de este ancho el resultado queda debajo del formulario. */
const APILADO = "(max-width: 1199.98px)";

const aSolicitud = (d: DatosFormulario, productos: Producto[], tipo: CodigoTipoCotizacion | null): Solicitud => ({
  tipoCotizacion: tipo ?? "",
  plazo: d.plazo ? Number(d.plazo) : null,
  productos,
  promotorIndependiente: d.promotor || null,
  jubilado: d.jubilado || null,
  ingresoBruto: Number(d.ingresoBruto),
  saldoActual: Number(d.saldoActual || 0),
  montoCliente: Number(d.montoCliente),
  // El usuario escribe el % como entero (10 = 10 %); se guarda como decimal (0.1).
  comisionEmpresa: d.comisionEmpresa.trim() === "" ? null : Number(d.comisionEmpresa) / 100,
  entidad: d.entidad || null,
  productoElegido: d.producto || null,
});

/** TEMPORAL: muestra en la consola todas las variables del cálculo. Borrar cuando ya no se necesite. */
function imprimirCalculo(r: R) {
  const s = r.solicitud;
  const oferta = r.sugerida ?? r.alternativas[0] ?? null;
  const p = oferta?.producto ?? null;
  console.log(`Cálculo ${s.tipoCotizacion} — producto: ${p?.etiqueta ?? "(ninguno)"}`);
  console.table({
    "Ingreso bruto": r.ingreso.bruto,
    "Ingreso neto": r.ingreso.neto,
    [`Ingreso de cálculo (${r.ingresoBase})`]: r.ingresoCalculo,
    "Plazo (meses)": p?.plazoMeses ?? s.plazo,
    "Tasa anual": p?.tasaAnual ?? null,
    "Multiplicador": p?.multiplicador ?? null,
    "Monto al cliente (máx. producto)": p?.montoMaximo ?? null,
    "Nivel de endeudamiento": p?.nivelEndeudamiento ?? null,
    "Comisión de desembolso": p?.comisionDesembolso ?? null,
    "Seguro": p?.seguro ?? null,
    "Monto cliente": r.montoCliente,
    "Saldo actual": s.saldoActual,
    "Notaría": r.subtotal?.notaria ?? null,
    "Promotor": r.subtotal?.promotor ?? null,
    "Subtotal": r.subtotal?.total ?? null,
    "Comisión Instacredit": r.comisionInstacredit,
    "ITBMS": r.itbms,
    "Saldo pagaré": r.saldoPagare,
    "Cuota sobre monto cliente": oferta?.cuotaMensual ?? null,
    "Cuota / ingreso": oferta?.relacionCuotaIngreso ?? null,
    "Cuota saldo pagaré": r.cuotaPagare,
    "Costo de vida": r.asistencia?.costoVida ?? null,
    "Costo desempleo": r.asistencia?.costoDesempleo ?? null,
    "Subtotal asistencia": r.asistencia?.subtotal ?? null,
    "Asistencia": r.asistencia?.total ?? null,
    "Cuota inicial": r.cuotaInicial,
    "Monto a entregar": r.montoAEntregar,
    "% comisión empresa": s.comisionEmpresa,
    "Letra máxima": r.letraMaxima,
  });
  if (oferta?.impedimentos.length) console.log("Impedimentos:", oferta.impedimentos);
}

const mensajeError =(e: unknown) =>
  e instanceof Error ? e.message : String((e as { message?: unknown })?.message ?? e);

const desplazamiento = (): ScrollBehavior =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";

/** Sin sesión muestra el login; con sesión, la aplicación. Al cerrar sesión se desmonta y su estado se pierde. */
export default function Home() {
  return (
    <SesionProvider>
      <ProtegerRuta />
    </SesionProvider>
  );
}

function ProtegerRuta() {
  const { cargando, sesion } = useSesion();
  if (cargando) {
    return (
      <div className="ic-login ic-login--cargando" role="status" aria-live="polite">
        <span className="ic-spinner" aria-hidden="true" />
        <span className="ic-sr-only">Cargando…</span>
      </div>
    );
  }
  return sesion ? <Evaluacion /> : <Login />;
}

function Evaluacion() {
  const [datos, setDatos] = useState<DatosFormulario>(INICIAL);
  const [intentado, setIntentado] = useState(false);
  const [resultado, setResultado] = useState<R | null>(null);
  const asideRef = useRef<HTMLDivElement>(null);

  // Tipo de cotización: se elige en una pantalla previa a la evaluación.
  const [tipo, setTipo] = useState<CodigoTipoCotizacion | null>(null);
  const [eligiendo, setEligiendo] = useState(false); // volvió a la pantalla previa para cambiarlo
  const tituloRef = useRef<HTMLHeadingElement>(null);

  // Tipos de cotización (tabla tipo_cotizacion), cargados una vez al entrar.
  const [tipos, setTipos] = useState<TipoCotizacion[] | null>(null);
  const [errorTipos, setErrorTipos] = useState("");
  const [recargaTipos, setRecargaTipos] = useState(0);
  useEffect(() => {
    let vigente = true;
    setErrorTipos("");
    cargarTiposCotizacion()
      .then((t) => vigente && setTipos(t))
      .catch((e) => vigente && setErrorTipos(mensajeError(e)));
    return () => {
      vigente = false;
    };
  }, [recargaTipos]);
  const tipoActual = tipos?.find((t) => t.codigo === tipo);

  // Productos (tabla producto_credito) filtrados por el tipo elegido; se recargan al cambiar de tipo.
  const [productos, setProductos] = useState<EstadoProductos>({ estado: "cargando" });
  const [recargaProductos, setRecargaProductos] = useState(0);
  useEffect(() => {
    if (!tipo) return;
    let vigente = true;
    setProductos({ estado: "cargando" });
    cargarProductos(tipo)
      .then((p) => vigente && setProductos({ estado: "listo", productos: p }))
      .catch((e) => vigente && setProductos({ estado: "error", mensaje: mensajeError(e) }));
    return () => {
      vigente = false;
    };
  }, [tipo, recargaProductos]);
  const listaProductos = productos.estado === "listo" ? productos.productos : [];

  // Solo algunos tipos (PYME) piden el monto; en los demás se calcula con el neto y el plazo.
  const reglas = reglasDe(tipo ?? "");
  const montoIngresado = Boolean(reglas.montoIngresado);
  // "Jubilado" solo se pregunta si el tipo tiene productos de jubilados.
  const preguntaJubilado = hayProductosJubilado(listaProductos);
  const puedePrever =
    Number(datos.ingresoBruto) > 0 &&
    Boolean(datos.plazo) &&
    (!preguntaJubilado || Boolean(datos.jubilado)) &&
    productos.estado === "listo";

  // PYME: mientras el usuario no escriba el monto cliente, vale el monto al cliente
  // (`monto_al_cliente`) del producto sugerido o elegido. Se puede editar.
  let montoPorDefecto: number | null = null;
  if (montoIngresado && datos.montoCliente.trim() === "" && puedePrever) {
    try {
      const sinMonto = calcular(aSolicitud(datos, listaProductos, tipo));
      montoPorDefecto = sinMonto.montoCliente > 0 ? sinMonto.montoCliente : null;
    } catch {
      montoPorDefecto = null;
    }
  }
  // Datos con el monto por defecto ya puesto: son los que se muestran, validan y calculan.
  const efectivos: DatosFormulario =
    montoPorDefecto !== null ? { ...datos, montoCliente: String(montoPorDefecto) } : datos;

  // Tras el primer intento, la validación se recalcula en cada cambio (en línea).
  const errores = intentado ? validar(aSolicitud(efectivos, listaProductos, tipo)) : [];

  // Vista previa en el formulario: con el ingreso y el plazo ya se sabe el producto sugerido
  // y, salvo en PYME, el monto cliente calculado.
  // `opciones` es el cálculo sin elección del usuario: da la lista del select "Producto" en su
  // orden de preferencia y el producto sugerido por defecto.
  let previa: R | null = null;
  let opciones: R | null = null;
  if (puedePrever) {
    try {
      opciones = calcular(aSolicitud({ ...efectivos, producto: "" }, listaProductos, tipo));
      previa = datos.producto ? calcular(aSolicitud(efectivos, listaProductos, tipo)) : opciones;
    } catch {
      previa = opciones = null;
    }
  }

  // Plazo, promotor, ingreso bruto y, según el tipo, jubilado y monto cliente (el saldo es opcional; el neto se calcula)
  const pideEmpresa = Boolean(reglas.pideEmpresa);
  const totalCampos = 3 + Number(montoIngresado) + Number(preguntaJubilado) + 2 * Number(pideEmpresa);
  const completados =
    [
      datos.plazo,
      datos.promotor,
      ...(preguntaJubilado ? [datos.jubilado] : []),
      ...(pideEmpresa ? [datos.comisionEmpresa.trim(), datos.entidad] : []),
    ].filter(Boolean).length +
    [datos.ingresoBruto, ...(montoIngresado ? [efectivos.montoCliente] : [])].filter((v) => Number(v) > 0).length;

  const cambiar = (d: DatosFormulario) => {
    // Si el monto sigue siendo el de por defecto (no lo tocó), se guarda vacío para que
    // siga al producto sugerido o elegido.
    const monto = montoPorDefecto !== null && d.montoCliente === efectivos.montoCliente ? "" : d.montoCliente;
    setDatos({ ...d, montoCliente: monto });
    setResultado(null); // evita mostrar un resultado con datos desactualizados
  };

  const onCalcular = () => {
    const solicitud = aSolicitud(efectivos, listaProductos, tipo);
    const errs = validar(solicitud);
    setIntentado(true);
    if (errs.length) {
      setResultado(null);
      requestAnimationFrame(() => {
        const primero = document.querySelector<HTMLElement>('[aria-invalid="true"]');
        primero?.focus({ preventScroll: true });
        primero?.scrollIntoView({ behavior: desplazamiento(), block: "center" });
      });
      return;
    }
    const r = calcular(solicitud);
    setResultado(r);
    imprimirCalculo(r); // TEMPORAL: variables del cálculo en la consola del navegador
    requestAnimationFrame(() => {
      if (window.matchMedia(APILADO).matches) asideRef.current?.scrollIntoView({ behavior: desplazamiento(), block: "start" });
    });
  };

  const limpiar = () => {
    setDatos(INICIAL);
    setIntentado(false);
    setResultado(null);
  };

  /** Al cambiar de pantalla: vuelve arriba y lleva el foco al título nuevo. */
  const alCambiarPantalla = () =>
    requestAnimationFrame(() => {
      window.scrollTo({ top: 0 });
      tituloRef.current?.focus({ preventScroll: true });
    });

  const elegirTipo = (codigo: CodigoTipoCotizacion) => {
    if (codigo !== tipo) limpiar(); // otro tipo es otra cotización: empieza en blanco
    setTipo(codigo);
    setEligiendo(false);
    alCambiarPantalla();
  };

  const cambiarTipo = () => {
    setEligiendo(true);
    alCambiarPantalla();
  };

  const volverAEvaluacion = () => {
    setEligiendo(false);
    alCambiarPantalla();
  };

  const progreso = Math.round((completados / totalCampos) * 100);

  if (!tipoActual || eligiendo) {
    return (
      <AppShell>
        <section className="ic-section ic-appear" id="tipo-cotizacion">
          <div className="ic-section__head">
            <h1 ref={tituloRef} tabIndex={-1} className="ic-section-title">Tipo de Cotización</h1>
          </div>
          <p className="ic-lead">Elige el tipo de cotización que vas a realizar.</p>
          <SelectorTipoCotizacion
            tipos={tipos}
            error={errorTipos}
            onReintentar={() => setRecargaTipos((n) => n + 1)}
            actual={tipo}
            onElegir={elegirTipo}
            onCancelar={volverAEvaluacion}
          />
        </section>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <section className="ic-section ic-appear" id="evaluacion">
        <div className="ic-section__head">
          <h1 ref={tituloRef} tabIndex={-1} className="ic-section-title">Evaluación de Solicitud</h1>
        </div>
        <p className="ic-lead">Ingresa el ingreso, el monto y el plazo: te sugerimos el producto y la categoría del cliente.</p>

        <div className="ic-context">
          <span>Tipo de cotización</span>
          <span className="ic-badge ic-badge--info">{tipoActual.codigo}</span>
          {tipoActual.descripcion !== tipoActual.codigo && (
            <span className="ic-context__value">{tipoActual.descripcion}</span>
          )}
          <button type="button" className="ic-btn ic-btn--ghost ic-btn--sm" onClick={cambiarTipo}>
            Cambiar
          </button>
        </div>

        <div className="ic-split">
          <div className="ic-card ic-card--elevated">
            <Formulario
              datos={efectivos}
              montoPorDefecto={montoPorDefecto !== null}
              productos={productos}
              calcularNeto={reglas.ingresoNeto}
              plazosFijos={reglas.plazos}
              montoIngresado={montoIngresado}
              preguntaJubilado={preguntaJubilado}
              ingresoBase={reglas.ingresoBase ?? "neto"}
              pideEmpresa={pideEmpresa}
              previa={previa}
              opciones={opciones}
              onReintentarProductos={() => setRecargaProductos((n) => n + 1)}
              onChange={cambiar} onCalcular={onCalcular} onLimpiar={limpiar} errores={errores} />
          </div>
          <div ref={asideRef} className="ic-card ic-card--elevated ic-split__aside">
            <h2 className="ic-subtitle">Resultado</h2>
            {resultado ? (
              <Resultado key={resultado.fecha.getTime()} r={resultado} />
            ) : (
              <div className="ic-empty">
                <img className="ic-empty__mascota" src={prestamitoCalculadora.src} alt="" aria-hidden="true" />

                <p className="ic-empty__title">
                  {completados === totalCampos ? "Todo listo" : "Sin resultado todavía"}
                </p>
                <p>
                  {completados === totalCampos ? (
                    <>Pulsa <strong>Calcular</strong> para ver el producto sugerido.</>
                  ) : (
                    <>Completa el formulario y pulsa <strong>Calcular</strong>.</>
                  )}
                </p>
                <div
                  className="ic-empty__progress"
                  role="progressbar"
                  aria-label="Campos completados"
                  aria-valuemin={0}
                  aria-valuemax={totalCampos}
                  aria-valuenow={completados}
                >
                  <div className="ic-meter__track ic-meter__track--thin">
                    <div className="ic-meter__bar ic-meter__bar--success" style={{ width: `${progreso}%` }} />
                  </div>
                  <span className="ic-note">{completados} de {totalCampos} campos obligatorios</span>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>
    </AppShell>
  );
}
