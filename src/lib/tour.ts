import type { DriveStep } from "driver.js";

export type TourView =
  "dashboard" | "monitor" | "routes" | "crews" | "novelties" | "pod" | "maintenance";

type Status = "completed" | "skipped";
const key = (v: TourView) => `ls_tour_${v}`;

/** Estado guardado en este dispositivo (localStorage): null = aún no visto. */
export function getTourStatus(view: TourView): Status | null {
  try {
    const v = localStorage.getItem(key(view));
    return v === "completed" || v === "skipped" ? v : null;
  } catch {
    return null;
  }
}

function setTourStatus(view: TourView, status: Status) {
  try {
    localStorage.setItem(key(view), status);
  } catch {
    /* sin almacenamiento: el tour se mostrará de nuevo */
  }
}

export function resetTours() {
  try {
    (Object.keys(STEPS) as TourView[]).forEach((v) => localStorage.removeItem(key(v)));
  } catch {
    /* noop */
  }
}

const sel = (name: string) => `[data-tour="${name}"]`;

// Paso que abre una pestaña de Mantenimiento al resaltarla.
const tabStep = (id: string, title: string, description: string): DriveStep => ({
  element: sel(`tab-${id}`),
  onHighlightStarted: (el) => (el as HTMLElement | undefined)?.click(),
  popover: { title, description },
});

const STEPS: Record<TourView, DriveStep[]> = {
  dashboard: [
    {
      element: sel("kpis"),
      popover: {
        title: "Indicadores (KPIs)",
        description:
          "Puntualidad, éxito en primer intento, despachos en ruta y novedades abiertas.",
      },
    },
    {
      element: sel("branch"),
      popover: { title: "Sucursal", description: "Filtra los indicadores por sucursal." },
    },
    {
      element: sel("charts"),
      popover: {
        title: "Gráficos",
        description:
          "Despachos por estado, sucursal y cuadrilla. Con «Exportar a Excel» los descargas.",
      },
    },
  ],
  monitor: [
    {
      element: sel("nav"),
      popover: {
        title: "Menú de navegación",
        description: "Cambia entre Despachos, Rutas Activas, Cuadrillas, Novedades y POD.",
      },
    },
    {
      element: sel("search"),
      popover: {
        title: "Búsqueda rápida",
        description: "Busca por orden, artículo, cliente o conductor. Atajo: Ctrl + K.",
      },
    },
    {
      element: sel("branch"),
      popover: {
        title: "Sucursal",
        description: "Filtra el monitor por sucursal.",
      },
    },
    {
      element: sel("bell"),
      popover: {
        title: "Notificaciones",
        description: "Muestra las novedades abiertas; haz clic en una para ir a ella.",
      },
    },
    {
      element: sel("profile"),
      popover: {
        title: "Tu perfil",
        description: "Consulta tu rol, vuelve a ver los tutoriales o cierra sesión.",
      },
    },
    {
      element: sel("monitor"),
      popover: {
        title: "Monitor de despachos",
        description:
          "Filtra, pagina y abre cada despacho. El administrador puede crear uno nuevo con «Nuevo».",
      },
    },
    {
      element: sel("pod"),
      popover: {
        title: "Expediente digital POD",
        description:
          "Detalle del despacho seleccionado. Evidencia, firma y PDF se habilitan al entregarse.",
      },
    },
  ],
  routes: [
    {
      element: sel("view-title"),
      popover: {
        title: "Rutas activas",
        description: "Despachos asignados, en camino o en punto de entrega.",
      },
    },
    {
      element: sel("view-content"),
      popover: {
        title: "Tarjetas de ruta",
        description: "Abre el expediente de la orden o llama al cliente directamente.",
      },
    },
  ],
  crews: [
    {
      element: sel("view-title"),
      popover: { title: "Cuadrillas", description: "Resumen del trabajo de cada cuadrilla." },
    },
    {
      element: sel("view-content"),
      popover: {
        title: "Carga por cuadrilla",
        description:
          "Ve órdenes en ruta, entregadas y con novedad. «Ver despachos» filtra el monitor.",
      },
    },
  ],
  novelties: [
    {
      element: sel("view-title"),
      popover: { title: "Novedades", description: "Incidencias abiertas y resueltas." },
    },
    {
      element: sel("view-content"),
      popover: {
        title: "Gestión de novedades",
        description: "Abre la orden afectada. El administrador puede marcarlas como resueltas.",
      },
    },
  ],
  maintenance: [
    {
      element: sel("view-title"),
      popover: {
        title: "Mantenimiento",
        description:
          "Aquí se administran los datos que usa el resto del sistema. Solo lo ve el administrador. Recorreremos cada pestaña.",
      },
    },
    tabStep(
      "carriers",
      "1. Transportistas",
      "Cada cuadrilla con su chofer, auxiliar, vehículo y teléfono. Registre al menos una activa antes de crear despachos.",
    ),
    {
      element: sel("maint-add"),
      popover: {
        title: "Agregar un registro",
        description:
          "1) Pulse este botón. 2) Complete el formulario. 3) Pulse «Guardar». El botón cambia según la pestaña abierta.",
      },
    },
    {
      element: sel("view-content"),
      popover: {
        title: "Editar y desactivar",
        description:
          "«Editar» cambia los datos. «Desactivar» retira el registro sin borrarlo y «Activar» lo recupera. La búsqueda de arriba filtra la lista. Al editar una cuadrilla, cambian sus órdenes sin entregar; las entregadas no.",
      },
    },
    tabStep(
      "materials",
      "2. Materiales",
      "Artículos que se despachan: nombre, categoría, SKU y peso (opcionales). Los activos aparecen como sugerencias en «Nuevo despacho».",
    ),
    tabStep(
      "categories",
      "3. Categorías",
      "Agrupan los materiales y sirven de filtro en el monitor. Al renombrar una, se actualizan sus materiales y despachos.",
    ),
    tabStep(
      "branches",
      "4. Sucursales",
      "Nombre, dirección y teléfono. Alimentan el selector de sucursal. Al renombrar una, se actualizan sus despachos; una inactiva no se ofrece en despachos nuevos.",
    ),
    tabStep(
      "users",
      "5. Usuarios",
      "Con «Nuevo usuario» defina usuario, nombre, contraseña (mínimo 4) y rol: Administrador o Usuario. Al editar, deje la contraseña vacía para no cambiarla. Desmarque «Cuenta activa» para impedir el acceso.",
    ),
    tabStep(
      "company",
      "6. Empresa",
      "Nombre, subtítulo y logo (URL https) que se muestran en el acceso, el menú, la pestaña del navegador y el vale PDF. Pulse «Guardar» para aplicar.",
    ),
  ],
  pod: [
    {
      element: sel("view-title"),
      popover: { title: "Proof of Delivery", description: "Entregas verificadas." },
    },
    {
      element: sel("view-content"),
      popover: {
        title: "Expedientes verificados",
        description: "Abre el expediente para ver evidencia y descargar el vale en PDF.",
      },
    },
  ],
};

// Solo pasos cuyo elemento existe y está a la vista (p. ej. el menú lateral no se ve en móvil).
function isVisible(selector: string) {
  const el = document.querySelector(selector);
  if (!el) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && r.right > 0 && r.left < window.innerWidth;
}

let active: { destroy: () => void } | null = null;

/** Lanza el tour de una pantalla. Sin `force`, solo si no se ha visto en este dispositivo. */
export async function runTour(view: TourView, opts: { force?: boolean } = {}) {
  if (!opts.force && getTourStatus(view)) return;
  const steps = STEPS[view].filter((s) => typeof s.element === "string" && isVisible(s.element));
  if (steps.length === 0) return;

  const [{ driver }] = await Promise.all([
    import("driver.js"),
    import("driver.js/dist/driver.css"),
  ]);
  active?.destroy();
  const d = driver({
    steps,
    showProgress: true,
    progressText: "{{current}} de {{total}}",
    nextBtnText: "Siguiente",
    prevBtnText: "Anterior",
    doneBtnText: "Finalizar",
    onDestroyStarted: () => {
      // Sin siguiente paso = el usuario llegó al final; si no, lo cerró antes.
      setTourStatus(view, d.hasNextStep() ? "skipped" : "completed");
      d.destroy();
    },
    onDestroyed: () => {
      active = null;
    },
  });
  active = d;
  d.drive();
}
