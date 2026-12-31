import {useTipoOperacion} from '@/features/operaciones/OperacionN3';
import {useMenuAplicaciones} from '@/features/aplicaciones/api';
import {LogoAplicacion} from '@/features/aplicaciones/iconos';




import {
  LayoutDashboard,
  Package,
  ShoppingCart,
  Store,
  Receipt,
  BarChart3,
  Settings,
  Bell,
  Users,
  ShieldAlert,
  Tag,
  FileStack,
  Calculator,
  Users2,
  UtensilsCrossed,
  CalendarClock,
  Landmark,
  Bike,

  Megaphone,
  Briefcase,
} from 'lucide-react';
import { useAuthStore } from '@/stores/authStore';
import { puedeVerRuta, incluidaEnPlan, puedeVerServiciosCitas, puedeVerServiciosOrdenes, incluidaEnPlanDirecta } from '@/lib/permisos';
import { useMiPlan } from '@/hooks/usePlataforma';

type NavItem = { to: string; label: string; icon: typeof LayoutDashboard; end?: boolean; fichaIcono?:string };

const NAV_GROUPS_DEF: { titulo: string | null; items: NavItem[] }[] = [
  {
    titulo: null,
    items: [{ to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true }],
  },
  {
    titulo: 'Ventas',
    items: [
      { to: '/pos', label: 'Punto de venta', icon: Store },
      { to: '/documentos', label: 'Documentos', icon: FileStack },
      { to: '/marketing', label: 'Marketing', icon: Megaphone },
      { to: '/ecommerce', label: 'E-commerce', icon: ShoppingCart },
      { to: '/descuentos', label: 'Descuentos e impuestos', icon: Tag },
    ],
  },
  {
    titulo: 'Operación',
    items: [
      { to: '/inventario', label: 'Inventario', icon: Package },
      { to: '/compras', label: 'Compras', icon: ShoppingCart },
      { to: '/gastos', label: 'Gastos', icon: Receipt },
      { to: '/restaurante', label: 'Restaurante', icon: UtensilsCrossed },
      { to: '/servicios', label: 'Servicios', icon: CalendarClock },
      { to: '/prestamos', label: 'Préstamos', icon: Landmark },
      { to: '/domicilios', label: 'Domicilios', icon: Bike },
    ],
  },
  {
    titulo: 'Análisis',
    items: [
      { to: '/reportes', label: 'Reportes', icon: BarChart3 },
      { to: '/alertas', label: 'Alertas', icon: Bell },
      { to: '/contabilidad', label: 'Contabilidad', icon: Calculator },
      { to: '/mis-clientes-contables', label: 'Mis clientes contables', icon: Briefcase },
      { to: '/nomina', label: 'Nómina', icon: Users2 },
      { to: '/turnos-laborales', label: 'Turnos laborales', icon: CalendarClock },
    ],
  },
  {
    titulo: 'Sistema',
    items: [
      { to: '/administracion', label: 'Administración', icon: Users },
      { to: '/configuracion', label: 'Configuración', icon: Settings },
      { to: '/aplicaciones', label: 'Tienda de aplicaciones', icon: Package },
    ],
  },
];

export function useModulosInicio(){
  const tipo=useTipoOperacion();
  const esSuperadmin = useAuthStore((state) => state.esSuperadmin);
  const esAdministradorTotal = useAuthStore((state) => state.esAdministradorTotal);
  const permisos = useAuthStore((state) => state.permisos);
  const { data: fichas } = useMenuAplicaciones();
  const { data: miPlan } = useMiPlan();

  const gruposVisibles = NAV_GROUPS_DEF.map((grupo) => ({
    ...grupo,
    items: grupo.items.filter((item) => {
      if(item.to==='/pos'&&tipo.data?.tipo==='RESTAURANTE'&&puedeVerRuta(permisos,'/restaurante')&&incluidaEnPlan(miPlan?.rutasHabilitadas,'/restaurante'))return false;
      if (item.to === "/aplicaciones") return esAdministradorTotal && !esSuperadmin;
      if (item.to === "/mis-clientes-contables") return useAuthStore.getState().accesoClientesContables === true;
      if (item.to === "/turnos-laborales") return !!miPlan && miPlan.estadoLicencia==="ACTIVA" && !!useAuthStore.getState().empresaId;
      if (esSuperadmin) return true;
      if (!miPlan) return false;
      // "Servicios" son dos módulos independientes (Citas y Órdenes de trabajo/Casos) —
      // el enlace se muestra si tiene al menos uno de los dos habilitados en su plan,
      // y (salvo que sea administrador total) el permiso de rol correspondiente.
      if (item.to === '/servicios') {
        const enPlan =
          incluidaEnPlanDirecta(miPlan?.rutasHabilitadas, 'servicios-citas') ||
          incluidaEnPlanDirecta(miPlan?.rutasHabilitadas, 'servicios-ordenes');
        const tienePermisoServicios =
          puedeVerServiciosCitas(permisos, miPlan?.rutasHabilitadas) || puedeVerServiciosOrdenes(permisos, miPlan?.rutasHabilitadas);
        return enPlan && tienePermisoServicios;
      }
      // El administrador general de la empresa siempre ve todo lo que el PLAN permite,
      // sin depender de si el permiso puntual quedó bien sincronizado en su rol.
      const tienePermiso = puedeVerRuta(permisos, item.to);
      return tienePermiso && incluidaEnPlan(miPlan?.rutasHabilitadas, item.to);
    }).flatMap(item=>{
      if(item.to==='/servicios'&&(fichas?.['/servicios?tab=citas']||fichas?.['/servicios?tab=ordenes'])){
        const servicios=[
          {to:'/servicios?tab=citas',label:'Citas',visible:esSuperadmin||puedeVerServiciosCitas(permisos,miPlan?.rutasHabilitadas)},
          {to:'/servicios?tab=ordenes',label:'Órdenes de trabajo',visible:esSuperadmin||puedeVerServiciosOrdenes(permisos,miPlan?.rutasHabilitadas)},
        ];
        return servicios.filter(s=>s.visible).map(s=>({...item,to:s.to,label:fichas?.[s.to]?.nombre??s.label,fichaIcono:fichas?.[s.to]?.icono}));
      }
      return [item];
    }).map(item=>{
      const ficha=item.to==='/'?(fichas?.['/dashboard']??fichas?.['/']):fichas?.[item.to];
      return ficha?{...item,label:(item.to==='/descuentos' && ficha.nombre==='Descuentos') ? item.label : ficha.nombre||item.label,fichaIcono:ficha.icono}:item;
    }),
  })).filter((grupo) => grupo.items.length > 0);

  return [...gruposVisibles.flatMap(g=>g.items).map(i=>i.to==='/'?{...i,to:'/dashboard'}:i),
   ...(esSuperadmin?[{to:'/plataforma',label:'Plataforma',icon:ShieldAlert}]:[])];
}

export const modulosDemostracion=NAV_GROUPS_DEF.flatMap(g=>g.items).slice(0,12);
export function InicioModulos({modulos,abrir,texto,compacto=false}:{modulos:ReturnType<typeof useModulosInicio>;abrir:(ruta:string,nueva:boolean)=>void;texto?:import("react").CSSProperties;compacto?:boolean}){
 return <section className="mx-auto max-w-6xl px-5 py-10 sm:py-14">
  <div className="mb-8 w-fit rounded-xl px-3 py-2 text-ink-900 dark:text-white" style={texto}>
   <h1 className="mb-2 text-3xl font-bold">Inicio</h1>
   <p className="text-sm">Selecciona una aplicación. Usa el botón + para abrir otra copia.</p>
  </div>
  <ul className={compacto?"grid grid-cols-2 gap-4":"grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.5rem),1fr))] gap-4"}>
   {modulos.map(({to,label,icon,fichaIcono})=><li key={to} className="relative rounded-2xl border border-ink-100 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:bg-ink-800">
    <button type="button" onClick={()=>abrir(to,false)} className="flex min-h-28 w-full flex-col items-center justify-center gap-3 rounded-2xl px-2 py-4 text-center text-sm font-semibold text-ink-800 focus-visible:ring-2 focus-visible:ring-emerald-600 dark:text-white">
     <span className="rounded-2xl bg-emerald-50 p-3 text-emerald-800"><LogoAplicacion codigo={fichaIcono} alternativo={icon} size={27}/></span>{label}
    </button>
    <button type="button" onClick={()=>abrir(to,true)} aria-label={`Abrir otra pestaña de ${label}`} className="absolute right-1.5 top-1.5 flex h-8 w-8 items-center justify-center rounded-full border border-ink-100 bg-white font-semibold text-ink-700 hover:bg-emerald-50">+</button>
   </li>)}
  </ul>
 </section>;
}
