import RentabilidadEntrega3 from '@/features/restaurante/RentabilidadEntrega3';
import {AvisosConfig} from '@/features/restaurante/inteligente/AvisosConfig';
import {CocinaConfig} from '@/features/restaurante/inteligente/CocinaConfig';
import {CocinaInteligente} from '@/features/restaurante/inteligente/CocinaInteligente';
import {MenuInteligenteConfig,QrMesa} from '@/features/restaurante/inteligente/MenuConfig';
import {PlatosConfiguracion} from '@/features/restaurante/PlatosConfiguracion';
import {CajaBar} from '@/pages/pos/CajaBar';
import {useAuthStore} from '@/stores/authStore';
import {usePestanas} from '@/hooks/usePestanas';
import {usePermisosOperacion} from '@/hooks/usePermisosOperacion';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {apiClient} from '@/api/client';
import {OperacionRestaurante} from '@/features/restaurante/OperacionRestaurante';
import {CatalogoOperacion} from '@/features/restaurante/CatalogoOperacion';
import {PedidosCapturados} from '@/features/restaurante/PedidosCapturados';
import { useEffect,useState, type ChangeEvent } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Users, MapPin, History as HistoryIcon, QrCode, ChefHat, Sparkles, CalendarPlus, X, Loader2, BarChart3, Clock, Award, Bike, UtensilsCrossed } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import {
  useMesas, useComandasHistorial, useComandasActivas, useCambiarEstadoMesa, useCambiarEstadoItem,
  useReservas, useCrearReserva, useCambiarEstadoReserva, useAnaliticaRestaurante,
} from '@/hooks/useRestaurante';
import { useSucursales } from '@/hooks/useSucursales';
import { useClientes } from '@/hooks/usePos';
import { getApiErrorMessage } from '@/api/errors';
import { comprimirImagen } from '@/api/imagen';
import { useMenuArchivos, useSubirArchivoMenu, useActivarArchivoMenu, useEliminarArchivoMenu } from '@/hooks/useMenu';
import { LoadingState, EmptyState } from '@/components/ui/States';
import { Modal } from '@/components/ui/Modal';
import { MesaFormModal } from '@/pages/restaurante/MesaFormModal';
import { ComandaModal } from '@/pages/restaurante/ComandaModal';
import type { Mesa, EstadoItemComanda } from '@/api/restaurante';

const ESTADO_TONOS: Record<Mesa['estado'], string> = {
  LIBRE: 'border-success-200 bg-success-50 hover:border-success-300',
  OCUPADA: 'border-amber-300 bg-amber-50 hover:border-amber-400',
  RESERVADA: 'border-blue-300 bg-blue-50 hover:border-blue-400',
  LIMPIEZA: 'border-blue-200 bg-blue-50 hover:border-blue-300',
};

const ESTADO_LABELS: Record<Mesa['estado'], string> = {
  LIBRE: 'Libre',
  OCUPADA: 'Ocupada',
  RESERVADA: 'Reservada',
  LIMPIEZA: 'Limpieza',
};

const ESTADO_ITEM_LABELS: Record<EstadoItemComanda, string> = {
  PENDIENTE: 'Pendiente',
  PREPARANDO: 'Preparando',
  LISTO: 'Listo',
  ENTREGADO: 'Entregado',
  CANCELADO: 'Cancelado',
};

const SIGUIENTE_ESTADO_ITEM: Partial<Record<EstadoItemComanda, EstadoItemComanda>> = {
  PENDIENTE: 'PREPARANDO',
  PREPARANDO: 'LISTO',
  LISTO: 'ENTREGADO',
};

function formatoMoneda(v: number) {
  return v.toLocaleString('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });
}

export default function RestaurantePage(){const p=usePermisosOperacion('RESTAURANTE');return p.consultar?<><button className="btn-secondary mb-3" onClick={()=>window.dispatchEvent(new Event('sicomep:restaurante:pendientes'))}>Consultar pedidos y llamadas</button><RestauranteContenido/></>:<p>Tu administrador debe habilitar la consulta de restaurante y su alcance en tu rol.</p>;}
function RestauranteContenido() {
 const permisos=usePermisosOperacion('RESTAURANTE');
  const { data: mesas, isLoading } = useMesas();
  const a=useAuthStore();const [zona,setZona]=useState('Todas');const [orden,setOrden]=useState<number[]>(()=>{try{return JSON.parse(localStorage.getItem('sicom-mesas-orden-'+a.empresaId+'-'+a.usuarioId)??'[]')}catch{return []}});
  const info=useQuery({queryKey:['mesas-gestion-n3',a.empresaId,a.usuarioId],queryFn:async()=>(await apiClient.get<any[]>('/restaurante/gestion/mesas')).data,refetchInterval:15000});
  useEffect(()=>{if(info.data)setOrden([...info.data].sort((a,b)=>Number(a.orden)-Number(b.orden)).map(x=>Number(x.id)))},[info.data]);
  const extra=(id:number)=>info.data?.find(x=>Number(x.id)===id);
  const pendientes=(id:number)=>extra(id)?.solicita_cuenta===true;
  const estados=[['Disponibles','LIBRE'],['Ocupadas','OCUPADA'],['Reservadas','RESERVADA'],['Pendiente de pago','PENDIENTE']];
  function reordenar(id:number,antes:number){const ids=orden.length?orden:(mesas??[]).map(m=>m.id);const n=ids.filter(x=>x!==id);n.splice(Math.max(0,n.indexOf(antes)),0,id);setOrden(n);void apiClient.put('/restaurante/gestion/mesas/orden',n).then(()=>info.refetch()).catch(e=>{window.alert(getApiErrorMessage(e));void info.refetch()});localStorage.setItem('sicom-mesas-orden-'+a.empresaId+'-'+a.usuarioId,JSON.stringify(n));}
  const cambiarEstadoMesa = useCambiarEstadoMesa();
  const [formAbierto, setFormAbierto] = useState(false);
  const [mesaEditar, setMesaEditar] = useState<Mesa | null>(null);
  const [mesaSeleccionada, setMesaSeleccionada] = useState<Mesa | null>(null);
  const [mesaQr, setMesaQr] = useState<Mesa | null>(null);
  const [vistaSolicitada, setVista] = useState<'mesas' | 'cocina' | 'reservas' | 'menu' | 'analitica' | 'historial' | 'operacion'>('mesas');
  const tabPermiso=usePestanas('RESTAURANTE');
  const menuVisible=!!a.empresaId&&!a.esSuperadmin&&a.esAdministradorTotal;
  const vistas=["mesas","cocina","reservas","historial",...(menuVisible?["menu"]:[])];
  const permiteVista=(t:string)=>t==="menu"?menuVisible:tabPermiso(t);
  const vista=vistas.find(t=>t===vistaSolicitada&&permiteVista(t))??vistas.find(permiteVista)??'';

  function manejarClicMesa(m: Mesa) {
    // Una mesa en Limpieza no tiene comanda que gestionar — clic rápido la libera.
    if (m.estado === 'LIMPIEZA') {
      cambiarEstadoMesa.mutate({ id: m.id, estado: 'LIBRE' });
      return;
    }
    setMesaSeleccionada(m);
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-ink-800">Restaurante</h1>
          <p className="mt-1 text-sm text-ink-400">Mesas y comandas en tiempo real.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/app/mesero"
            target="_blank"
            className="hidden items-center gap-1.5 rounded-lg border border-ink-200 px-3 py-2 text-sm font-medium text-ink-600 hover:bg-ink-50 sm:flex"
            title="Abrir la app simplificada para meseros en una pestaña/dispositivo nuevo"
          >
            <UtensilsCrossed size={15} />
            App mesero
          </Link>
          <Link
            to="/app/cocina"
            target="_blank"
            className="hidden items-center gap-1.5 rounded-lg border border-ink-200 px-3 py-2 text-sm font-medium text-ink-600 hover:bg-ink-50 sm:flex"
            title="Abrir la app simplificada de cocina en una pestaña/dispositivo nuevo"
          >
            <ChefHat size={15} />
            App cocina
          </Link>
          <Link
            to="/domicilios"
            className="flex items-center gap-1.5 rounded-lg border border-ink-200 px-4 py-2 text-sm font-medium text-ink-600 hover:bg-ink-50"
          >
            <Bike size={16} />
            Ir a Domicilios
          </Link>
          <button
            onClick={() => {
              setMesaEditar(null);
              setFormAbierto(true);
            }}
            className="flex items-center gap-1.5 rounded-lg bg-ink-800 px-4 py-2 text-sm font-semibold text-white hover:bg-ink-700"
          >
            <Plus size={16} />
            Nueva mesa
          </button>
        </div>
      </div>

      {permisos.operar&&<div className="my-4"><CajaBar/></div>}
      {permisos.operar&&<PedidosCapturados/>}

      <div className="mt-4 flex flex-wrap gap-1 border-b border-ink-100">
        {tabPermiso('mesas')&&(<button
          onClick={() => setVista('mesas')}
          className={`border-b-2 px-4 py-2 text-sm font-medium transition-colors ${
            vista === 'mesas' ? 'border-ink-800 text-ink-800' : 'border-transparent text-ink-400 hover:text-ink-600'
          }`}
        >
          Mesas
        </button>)}
        {tabPermiso('cocina')&&(<button
          onClick={() => setVista('cocina')}
          className={`flex items-center gap-1.5 border-b-2 px-4 py-2 text-sm font-medium transition-colors ${
            vista === 'cocina' ? 'border-ink-800 text-ink-800' : 'border-transparent text-ink-400 hover:text-ink-600'
          }`}
        >
          <ChefHat size={14} />
          Cocina / Bar
        </button>)}
        {tabPermiso('reservas')&&(<button
          onClick={() => setVista('reservas')}
          className={`flex items-center gap-1.5 border-b-2 px-4 py-2 text-sm font-medium transition-colors ${
            vista === 'reservas' ? 'border-ink-800 text-ink-800' : 'border-transparent text-ink-400 hover:text-ink-600'
          }`}
        >
          <CalendarPlus size={14} />
          Reservas
        </button>)}
        {tabPermiso('historial')&&(<button
          onClick={() => setVista('historial')}
          className={`flex items-center gap-1.5 border-b-2 px-4 py-2 text-sm font-medium transition-colors ${
            vista === 'historial' ? 'border-ink-800 text-ink-800' : 'border-transparent text-ink-400 hover:text-ink-600'
          }`}
        >
          <HistoryIcon size={14} />
          Historial
        </button>)}
        {menuVisible&&<button type="button" onClick={()=>setVista('menu')}
          className={`flex items-center gap-1.5 border-b-2 px-4 py-2 text-sm font-semibold ${vista==='menu'?'border-indigo-700 text-indigo-800':'border-transparent text-indigo-700 hover:bg-indigo-50'}`}>
          <QrCode size={16}/> Menú e importación IA
        </button>}
      </div>

      {vista==='operacion'&&<OperacionRestaurante/>}
      {vista === 'mesas' && (
        <div className="mt-6"><div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-5">{estados.map(([label,estado])=><div key={estado} className="rounded-lg border bg-white p-3"><strong className={estado==='LIBRE'?'text-emerald-700':estado==='OCUPADA'?'text-amber-600':estado==='RESERVADA'?'text-blue-600':'text-red-600'}>{mesas?.filter(m=>estado==='PENDIENTE'?pendientes(m.id):m.estado===estado&&!pendientes(m.id)).length??0}</strong><p className="text-xs">{label}</p></div>)}<div className="rounded-lg border bg-white p-3"><strong>{mesas?.length??0}</strong><p className="text-xs">Total de mesas</p></div></div><div className="mb-4 flex flex-wrap gap-2">{['Todas',...new Set(mesas?.map(m=>m.zona||'Sin zona'))].map(z=><button key={z} className={`rounded-full border px-3 py-1 text-sm ${z===zona?'bg-ink-800 text-white':'bg-white'}`} onClick={()=>setZona(z)}>{z}</button>)}</div>
          {isLoading ? (
            <LoadingState />
          ) : mesas && mesas.length > 0 ? (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
              {[...mesas].filter(m=>zona==='Todas'||(m.zona||'Sin zona')===zona).sort((a,b)=>{const ia=orden.indexOf(a.id),ib=orden.indexOf(b.id);return (ia<0?99999:ia)-(ib<0?99999:ib)}).map((m) => (
                <div
                  key={m.id}
                  draggable={permisos.administrar}
                  onDragStart={e=>e.dataTransfer.setData('text/plain',String(m.id))}
                  onDragOver={e=>e.preventDefault()}
                  onDrop={e=>{e.preventDefault();reordenar(Number(e.dataTransfer.getData('text/plain')),m.id)}}
                  onClick={() => manejarClicMesa(m)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setMesaEditar(m);
                    setFormAbierto(true);
                  }}
                  className={`relative cursor-pointer rounded-xl border-2 p-4 text-left shadow-card transition-colors ${pendientes(m.id)?'border-red-300 bg-red-50':ESTADO_TONOS[m.estado]}`}
                >
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setMesaQr(m);
                    }}
                    title="Ver código QR de la mesa"
                    className="absolute right-2 top-2 rounded-lg bg-white/70 p-1 text-ink-500 hover:text-ink-800"
                  >
                    <QrCode size={14} />
                  </button>
                  <div className="flex w-full items-center justify-between pr-6">
                    <span className="font-display text-lg font-bold text-ink-800"><UtensilsCrossed className="mx-auto mb-3 text-ink-400" size={32}/>Mesa {m.numero}</span>
                  </div>
                  <span className="mt-1 inline-block rounded-full bg-white/70 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-ink-600">
                    {pendientes(m.id)?'Pendiente de pago':ESTADO_LABELS[m.estado]}
                  </span>
                  {m.zona && (
                    <p className="mt-1.5 flex items-center gap-1 text-xs text-ink-500">
                      <MapPin size={12} />
                      {m.zona}
                    </p>
                  )}
                  {m.capacidad && (
                    <p className="flex items-center gap-1 text-xs text-ink-500">
                      <Users size={12} />
                      {m.capacidad} personas
                    </p>
                  )}
                  {extra(m.id)?.comanda_id&&<div className="mt-3 text-xs"><p>{extra(m.id)?.mesero}</p><p>{Math.max(0,Math.floor((Date.now()-new Date(extra(m.id)?.fecha_apertura).getTime())/60000))} min</p><strong>{formatoMoneda(Number(extra(m.id)?.subtotal_previo_impuestos??0))}</strong><p className="text-[10px]">Consumo antes de ajustes</p></div>}
                  {m.estado === 'LIMPIEZA' && (
                    <p className="mt-1.5 flex items-center gap-1 text-[11px] text-blue-600">
                      <Sparkles size={11} />
                      Clic para marcar libre
                    </p>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <EmptyState title="Sin mesas configuradas" description="Agrega tu primera mesa para empezar a tomar comandas." />
          )}
          <p className="mt-3 text-xs text-ink-400">Clic para gestionar · clic derecho para editar · arrastra para organizar en este dispositivo. Verde: disponible · naranja: ocupada · azul: reservada · rojo: cuenta solicitada.</p>
        </div>
      )}

      {vista === 'cocina' && <><CocinaInteligente/><details className="mt-4"><summary>Vista clásica de cocina</summary><PantallaCocina /></details></>}
      {vista === 'reservas' && <ReservasTab />}
      {vista === 'menu' && <MenuGestionRestaurante />}
      {vista === 'analitica' && <AnaliticaTab />}
      {vista === 'historial' && <HistorialComandas />}

      <MesaFormModal isOpen={formAbierto} onClose={() => setFormAbierto(false)} mesa={mesaEditar} />
      <ComandaModal isOpen={mesaSeleccionada !== null} onClose={() => setMesaSeleccionada(null)} mesa={mesaSeleccionada} />
      <QrMesaModal mesa={mesaQr} onClose={() => setMesaQr(null)} />
    </div>
  );
}

/** QR por mesa — enlaza al menú digital público (imágenes/PDF que el administrador sube
 *  desde "Menú digital"), NO al sistema interno — así el cliente lo ve sin iniciar sesión. */
function QrMesaModal({mesa,onClose}:{mesa:Mesa|null;onClose:()=>void}){const q=useQuery({queryKey:['rm-qrs',mesa?.sucursalId],enabled:!!mesa,queryFn:async()=>(await apiClient.get('/restaurante/inteligente/qrs',{params:{sucursalId:mesa!.sucursalId}})).data});return <Modal isOpen={!!mesa} onClose={onClose} title="QR exclusivo de la mesa"><p className="mb-3">Habilita y configura el menú por mesa antes de compartirlo.</p>{q.isError&&<p>{getApiErrorMessage(q.error)}</p>}{q.data?.filter((m:any)=>m.id===mesa?.id).map((m:any)=><QrMesa key={m.id} mesa={m}/>)}</Modal>}

function PantallaCocina() {
  const { data: comandas, isLoading } = useComandasActivas();
  const cambiarEstadoItem = useCambiarEstadoItem();

  const items = (comandas ?? [])
    .flatMap((c) =>
      c.items
        .filter((i) => i.estado !== 'ENTREGADO')
        .map((i) => ({ ...i, mesaNumero: c.mesaNumero, comandaId: c.id }))
    )
    .sort((a, b) => a.id - b.id);

  return (
    <div className="mt-6">
      {isLoading ? (
        <LoadingState />
      ) : items.length > 0 ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <div key={item.id} className="rounded-xl border border-ink-100 bg-white p-4 shadow-card">
              <div className="flex items-center justify-between">
                <span className="rounded-full bg-ink-800 px-2.5 py-1 text-xs font-bold text-white">Mesa {item.mesaNumero}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                    item.estado === 'PENDIENTE' ? 'bg-ink-100 text-ink-600' : 'bg-amber-100 text-amber-700'
                  }`}
                >
                  {ESTADO_ITEM_LABELS[item.estado]}
                </span>
              </div>
              <p className="mt-2 font-display text-base font-semibold text-ink-800">
                {item.pedidoId&&<small className="mr-2 text-emerald-700">Pedido {item.pedidoId}</small>}{item.cantidad}× {item.comboNombre ?? item.productoNombre}
              </p>
              {item.notas && <p className="text-xs text-ink-400">{item.notas}</p>}
              {SIGUIENTE_ESTADO_ITEM[item.estado] && (
                <button
                  onClick={() =>
                    cambiarEstadoItem.mutate({ comandaId: item.comandaId, itemId: item.id, estado: SIGUIENTE_ESTADO_ITEM[item.estado]! })
                  }
                  className="mt-3 w-full rounded-lg bg-success-600 py-2 text-sm font-semibold text-white hover:bg-success-700"
                >
                  Marcar {ESTADO_ITEM_LABELS[SIGUIENTE_ESTADO_ITEM[item.estado]!]}
                </button>
              )}
            </div>
          ))}
        </div>
      ) : (
        <EmptyState title="Sin pedidos pendientes" description="Aquí aparecen los ítems de todas las mesas mientras se preparan." />
      )}
    </div>
  );
}

const ESTADO_RESERVA_LABELS: Record<string, string> = {
  EN_ESPERA: 'Lista de espera',
  PENDIENTE: 'Pendiente',
  CONFIRMADA: 'Confirmada',
  CUMPLIDA: 'Cumplida',
  CANCELADA: 'Cancelada',
  NO_ASISTIO: 'No asistió',
};

const ESTADO_RESERVA_TONOS: Record<string, string> = {
  EN_ESPERA: 'bg-amber-100 text-amber-700',
  PENDIENTE: 'bg-ink-100 text-ink-600',
  CONFIRMADA: 'bg-blue-100 text-blue-700',
  CUMPLIDA: 'bg-success-50 text-success-600',
  CANCELADA: 'bg-danger-50 text-danger-500',
  NO_ASISTIO: 'bg-danger-50 text-danger-500',
};

function ReservasTab() {
  const {data:mesas}=useMesas();
  const client=useQueryClient();
  const [errorOperacion,setErrorOperacion]=useState('');
  async function operacionReserva(id:number,accion:string,mesaId?:number){try{setErrorOperacion('');await apiClient.post(`/restaurante/reservas/${id}/${accion}`,mesaId?{mesaId}:{});await Promise.all([client.invalidateQueries({queryKey:['reservas']}),client.invalidateQueries({queryKey:['mesas']}),client.invalidateQueries({queryKey:['comandas-activas']})]);}catch(e){setErrorOperacion(getApiErrorMessage(e,'No se pudo atender la reserva'));}}
  const { data: reservas, isLoading } = useReservas();
  const { data: sucursales } = useSucursales();
  const { data: clientes } = useClientes();
  const crear = useCrearReserva();
  const cambiarEstado = useCambiarEstadoReserva();

  const [mostrarForm, setMostrarForm] = useState(false);
  const [filtroReserva,setFiltroReserva]=useState('ACTIVAS'),[diaReserva,setDiaReserva]=useState(''),[sedeReserva,setSedeReserva]=useState('');
  const reservasVisibles=(reservas??[]).filter(r=>(!sedeReserva||String(r.sucursalId)===sedeReserva)&&(!diaReserva||r.fechaHora.slice(0,10)===diaReserva)&&(filtroReserva==='TODAS'||(filtroReserva==='ACTIVAS'?['EN_ESPERA','PENDIENTE','CONFIRMADA'].includes(r.estado):r.estado===filtroReserva)));

  const [sucursalId, setSucursalId] = useState('');
  const [clienteId, setClienteId] = useState('');
  const [mesaReserva,setMesaReserva]=useState('');
  const [nombreContacto, setNombreContacto] = useState('');
  const [telefonoContacto, setTelefonoContacto] = useState('');
  const [fechaHora, setFechaHora] = useState('');
  const [numeroPersonas, setNumeroPersonas] = useState('2');
  const [enEspera,setEnEspera]=useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCrear() {
    setError(null);
    if (!sucursalId || !fechaHora) {
      setError('Sucursal y fecha/hora son obligatorias');
      return;
    }
    try {
      await crear.mutateAsync({
        sucursalId: Number(sucursalId),
        clienteId: clienteId ? Number(clienteId) : undefined,
        nombreContacto: nombreContacto || undefined,
        telefonoContacto: telefonoContacto || undefined,
        fechaHora: fechaHora.length===16?fechaHora+':00':fechaHora,
        mesaId:mesaReserva&&!enEspera?Number(mesaReserva):undefined,
        numeroPersonas: Number(numeroPersonas) || 1,
        enEspera,
      });
      setMostrarForm(false);
      setClienteId('');
      setNombreContacto('');
      setTelefonoContacto('');
      setFechaHora('');
      setNumeroPersonas('2');
      setEnEspera(false);setMesaReserva('');
    } catch (err) {
      setError(getApiErrorMessage(err, 'No se pudo crear la reserva'));
    }
  }

  return (
    <div className="mt-6">
      {errorOperacion&&<p role="alert" className="text-danger-600">{errorOperacion}</p>}
      <div className="flex justify-end">
        <button
          onClick={() => {
            setSucursalId(sucursales?.[0] ? String(sucursales[0].id) : '');
            setMostrarForm(true);
          }}
          className="flex items-center gap-1.5 rounded-lg bg-ink-800 px-4 py-2 text-sm font-semibold text-white hover:bg-ink-700"
        >
          <Plus size={16} />
          Nueva reserva
        </button>
      </div>

      {mostrarForm && (
        <div className="mt-4 rounded-xl border border-ink-100 bg-ink-50 p-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-ink-600">Sucursal</span>
              <select className="input text-sm" value={sucursalId} onChange={(e) => {setSucursalId(e.target.value);setMesaReserva('');}}> 
                {sucursales?.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nombre}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-ink-600">Cliente (opcional)</span>
              <select className="input text-sm" value={clienteId} onChange={(e) => setClienteId(e.target.value)}>
                <option value="">Sin registrar</option>
                {clientes?.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-ink-600">Nombre de contacto</span>
              <input className="input text-sm" value={nombreContacto} onChange={(e) => setNombreContacto(e.target.value)} />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-ink-600">Teléfono</span>
              <input className="input text-sm" value={telefonoContacto} onChange={(e) => setTelefonoContacto(e.target.value)} />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-ink-600">Fecha y hora</span>
              <input type="datetime-local" className="input text-sm" value={fechaHora} onChange={(e) => setFechaHora(e.target.value)} />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-ink-600">Personas</span>
              <input type="number" min={1} className="input text-sm" value={numeroPersonas} onChange={(e) => setNumeroPersonas(e.target.value)} />
            </label>
          </div>
          {!enEspera&&<label className="block text-sm">Mesa (opcional)<select className="input" value={mesaReserva} onChange={e=>setMesaReserva(e.target.value)}><option value="">Asignar después</option>{mesas?.filter(m=>m.sucursalId===Number(sucursalId)&&(!m.capacidad||m.capacidad>=Number(numeroPersonas))).map(m=><option key={m.id} value={m.id}>Mesa {m.numero} · {m.capacidad} personas</option>)}</select></label>}
          <label className="block text-sm"><input type="checkbox" checked={enEspera} onChange={e=>setEnEspera(e.target.checked)}/> Ingresar a la lista de espera</label>
          {error && <p className="mt-2 text-xs text-danger-500">{error}</p>}
          <div className="mt-3 flex justify-end gap-2">
            <button onClick={() => setMostrarForm(false)} className="rounded-lg border border-ink-200 px-3 py-1.5 text-xs font-medium text-ink-600 hover:bg-white">
              Cancelar
            </button>
            <button
              onClick={handleCrear}
              disabled={crear.isPending}
              className="rounded-lg bg-ink-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-ink-700"
            >
              Crear reserva
            </button>
          </div>
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-3"><label className="text-xs">Sucursal<select className="input" value={sedeReserva} onChange={e=>setSedeReserva(e.target.value)}><option value="">Todas mis sucursales</option>{sucursales?.map(s=><option key={s.id} value={s.id}>{s.nombre}</option>)}</select></label><label className="text-xs">Fecha<input className="input" type="date" value={diaReserva} onChange={e=>setDiaReserva(e.target.value)}/></label><label className="text-xs">Estado<select className="input" value={filtroReserva} onChange={e=>setFiltroReserva(e.target.value)}>{['ACTIVAS','TODAS','EN_ESPERA','PENDIENTE','CONFIRMADA','CUMPLIDA','CANCELADA','NO_ASISTIO'].map(e=><option value={e} key={e}>{e.replaceAll('_',' ')}</option>)}</select></label><p className="self-end text-sm">{reservasVisibles.length} reservas · {reservasVisibles.reduce((n,r)=>n+r.numeroPersonas,0)} personas</p></div>
      <div className="mt-4">
        {isLoading ? (
          <LoadingState />
        ) : reservasVisibles.length > 0 ? (
          <div className="space-y-2">
            {reservasVisibles.map((r) => (
              <div key={r.id} className="flex items-center justify-between rounded-xl border border-ink-100 bg-white px-4 py-3 shadow-card">
                <div>
                  <p className="text-sm font-medium text-ink-800">
                    {r.clienteNombre ?? r.nombreContacto ?? 'Sin nombre'} · {r.numeroPersonas} personas
                  </p>
                  <p className="text-xs text-ink-400">
                    {new Date(r.fechaHora).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' })}
                    {r.mesaNumero ? ` · Mesa ${r.mesaNumero}` : ''}
                    {r.telefonoContacto ? ` · ${r.telefonoContacto}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {['EN_ESPERA','PENDIENTE','CONFIRMADA'].includes(r.estado)&&<div className="flex flex-wrap gap-2"><select className="input" aria-label="Asignar mesa" value={r.mesaId??''} onChange={e=>{if(e.target.value)operacionReserva(r.id,'asignar',Number(e.target.value));}}><option value="">Asignar mesa</option>{mesas?.filter(m=>m.sucursalId===r.sucursalId).map(m=><option key={m.id} value={m.id}>Mesa {m.numero}</option>)}</select>{r.mesaId&&<button className="text-success-600" onClick={()=>operacionReserva(r.id,'atender')}>Sentar y abrir cuenta</button>}</div>}
                  {(r.estado === 'PENDIENTE'||r.estado==='EN_ESPERA') && (
                    <button
                      onClick={() => cambiarEstado.mutate({ id: r.id, estado: 'CONFIRMADA' })}
                      className="rounded-full bg-ink-100 px-2.5 py-1 text-xs font-medium text-ink-600 hover:bg-ink-200"
                    >
                      Confirmar
                    </button>
                  )}
                  {(r.estado === 'PENDIENTE' || r.estado === 'EN_ESPERA' || r.estado === 'CONFIRMADA') && (
                    <>
                      <button
                        onClick={() => cambiarEstado.mutate({ id: r.id, estado: 'CUMPLIDA' })}
                        className="rounded-full bg-success-50 px-2.5 py-1 text-xs font-medium text-success-600 hover:bg-success-100"
                      >
                        Cumplida
                      </button>
                      <button
                        onClick={() => cambiarEstado.mutate({ id: r.id, estado: 'CANCELADA' })}
                        className="rounded p-1 text-ink-300 hover:text-danger-500"
                      >
                        <X size={14} />
                      </button>
                    </>
                  )}
                  <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${ESTADO_RESERVA_TONOS[r.estado]}`}>
                    {ESTADO_RESERVA_LABELS[r.estado]}
                  </span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState title="Sin reservas" description="Crea la primera reserva de mesa." />
        )}
      </div>
    </div>
  );
}

function leerArchivoComoBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const lector = new FileReader();
    lector.onerror = () => reject(new Error('No se pudo leer el archivo'));
    lector.onload = () => resolve(lector.result as string);
    lector.readAsDataURL(file);
  });
}

function MenuGestionRestaurante(){
 const a=useAuthStore(),tabs=usePestanas('RESTAURANTE');
 const [vista,setVista]=useState<'inteligente'|'archivos'>('inteligente');
 const esAdmin=!!a.empresaId&&a.esAdministradorTotal&&!a.esSuperadmin;
 const puede=esAdmin&&tabs('menu')&&a.permisos.includes('RESTAURANTE_CONFIGURAR')&&a.permisos.includes('RESTAURANTE_CONSULTAR');
 if(!puede)return <section className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-5">
   <h3 className="font-semibold">Menú digital e importación mediante IA</h3>
   <p className="mt-2 text-sm">El administrador necesita tener autorizados en la empresa y en su rol los permisos Consultar restaurante, Configurar restaurante y Menú digital (RESTAURANTE_CONSULTAR, RESTAURANTE_CONFIGURAR, RESTAURANTE_TAB_MENU). Para el análisis mediante IA también se requiere RESTAURANTE_MENU_IMPORTAR_IA.</p>
 </section>;
 return <section className="mt-5 space-y-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-semibold">Menú del restaurante</h2><p className="text-sm text-slate-500">Configura la carta publicada por sucursal, sus QR y la importación de artículos.</p></div>
 <div className="flex flex-wrap gap-2"><button type="button" className={`rounded-lg border px-3 py-2 text-sm font-semibold ${vista==='inteligente'?'bg-ink-800 text-white':'bg-white'}`} onClick={()=>setVista('inteligente')}><Sparkles size={16} className="mr-1 inline"/> Menú inteligente / Importar con IA</button><button type="button" className={`rounded-lg border px-3 py-2 text-sm font-semibold ${vista==='archivos'?'bg-ink-800 text-white':'bg-white'}`} onClick={()=>setVista('archivos')}>Carta PDF o imagen</button></div></div>
 {vista==='inteligente'?<MenuInteligenteConfig/>:<MenuDigitalTab/>}</section>;
}

function MenuDigitalTab() {
  const { data: archivos, isLoading } = useMenuArchivos();
  const { data: sucursales } = useSucursales();
  const subir = useSubirArchivoMenu();
  const activar = useActivarArchivoMenu();
  const eliminar = useEliminarArchivoMenu();
  const [sucursalId, setSucursalId] = useState('');
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleArchivo(e: ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    e.target.value = '';
    if (!archivo) return;
    setError(null);
    setSubiendo(true);
    try {
      const esPdf = archivo.type === 'application/pdf';
      const contenido = esPdf ? await leerArchivoComoBase64(archivo) : await comprimirImagen(archivo, 1200, 0.85);
      await subir.mutateAsync({
        nombre: archivo.name,
        tipoArchivo: esPdf ? 'PDF' : 'IMAGEN',
        contenido,
        sucursalId: sucursalId ? Number(sucursalId) : undefined,
      });
    } catch (err) {
      setError(getApiErrorMessage(err, 'No se pudo subir el archivo'));
    } finally {
      setSubiendo(false);
    }
  }

  return (
    <div className="mt-6">
      <p className="text-sm text-ink-400">
        Sube tu carta/menú como foto o PDF — esto es justo lo que ven tus clientes al escanear el código QR de la
        mesa, sin necesidad de entrar al sistema. Puedes subir un menú general (deja "Todas las sucursales") o uno
        distinto por sucursal.
      </p>

      <div className="mt-4 flex flex-wrap items-end gap-3 rounded-xl border border-ink-100 bg-ink-50 p-4">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-ink-600">Sucursal (opcional)</span>
          <select className="input text-sm" value={sucursalId} onChange={(e) => setSucursalId(e.target.value)}>
            <option value="">Todas las sucursales</option>
            {sucursales?.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nombre}
              </option>
            ))}
          </select>
        </label>
        <label className="flex cursor-pointer items-center gap-1.5 rounded-lg bg-ink-800 px-4 py-2 text-sm font-semibold text-white hover:bg-ink-700">
          {subiendo && <Loader2 size={15} className="animate-spin" />}
          Subir foto o PDF
          <input type="file" accept="image/*,application/pdf" className="hidden" onChange={handleArchivo} disabled={subiendo} />
        </label>
        <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-ink-200 px-4 py-2 text-sm font-medium text-ink-600 hover:bg-white">
          Tomar foto
          <input type="file" accept="image/*" capture="environment" className="hidden" onChange={handleArchivo} disabled={subiendo} />
        </label>
      </div>
      {error && <p className="mt-2 text-xs text-danger-500">{error}</p>}

      <div className="mt-4">
        {isLoading ? (
          <LoadingState />
        ) : archivos && archivos.length > 0 ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {archivos.map((a) => (
              <div key={a.id} className={`rounded-xl border border-ink-100 bg-white p-2 shadow-card ${!a.activo ? 'opacity-50' : ''}`}>
                {a.tipoArchivo === 'PDF' ? (
                  <div className="flex h-32 items-center justify-center rounded-lg bg-ink-50 text-xs text-ink-400">Archivo PDF</div>
                ) : (
                  <img src={a.contenido} alt={a.nombre} className="h-32 w-full rounded-lg object-cover" />
                )}
                <p className="mt-1.5 truncate text-xs font-medium text-ink-700">{a.nombre}</p>
                <p className="text-[10px] text-ink-400">{a.sucursalNombre ?? 'Todas las sucursales'}</p>
                <div className="mt-1.5 flex items-center justify-between">
                  <button
                    onClick={() => activar.mutate({ id: a.id, activo: !a.activo })}
                    className="text-[11px] font-medium text-ink-500 hover:text-ink-800"
                  >
                    {a.activo ? 'Desactivar' : 'Activar'}
                  </button>
                  <button onClick={() => eliminar.mutate(a.id)} className="rounded p-1 text-ink-300 hover:text-danger-500">
                    <X size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState title="Sin menú digital todavía" description="Sube tu primera foto o PDF del menú." />
        )}
      </div>
    </div>
  );
}

function formatoHora(hora: number) {
  return `${hora.toString().padStart(2, '0')}:00`;
}

function AnaliticaTab() {
  const hoy = new Date().toISOString().slice(0, 10);
  const primerDiaMes = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10);
  const [desde, setDesde] = useState(primerDiaMes);
  const [hasta, setHasta] = useState(hoy);
  const { data, isLoading } = useAnaliticaRestaurante(desde, hasta);

  return (
    <div className="mt-6 space-y-6">
      <div className="flex flex-wrap items-end gap-3">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-ink-600">Desde</span>
          <input type="date" className="input text-sm" value={desde} onChange={(e) => setDesde(e.target.value)} />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-ink-600">Hasta</span>
          <input type="date" className="input text-sm" value={hasta} onChange={(e) => setHasta(e.target.value)} />
        </label>
      </div>

      <RentabilidadEntrega3 desde={desde} hasta={hasta}/>
      {isLoading || !data ? (
        <LoadingState />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            <div className="rounded-xl border border-ink-100 bg-white p-4 shadow-card">
              <p className="text-xs font-medium text-ink-400">Ventas totales</p>
              <p className="mt-1 font-display text-xl font-bold text-ink-800">{formatoMoneda(data.ventasTotales)}</p>
            </div>
            <div className="rounded-xl border border-ink-100 bg-white p-4 shadow-card">
              <p className="text-xs font-medium text-ink-400">Comandas cerradas</p>
              <p className="mt-1 font-display text-xl font-bold text-ink-800">{data.numeroComandas}</p>
            </div>
            <div className="rounded-xl border border-ink-100 bg-white p-4 shadow-card">
              <p className="text-xs font-medium text-ink-400">Ticket promedio</p>
              <p className="mt-1 font-display text-xl font-bold text-ink-800">{formatoMoneda(data.ticketPromedio)}</p>
            </div>
            <div className="rounded-xl border border-ink-100 bg-white p-4 shadow-card">
              <p className="text-xs font-medium text-ink-400">Propinas</p>
              <p className="mt-1 font-display text-xl font-bold text-ink-800">{formatoMoneda(data.propinasTotales)}</p>
            </div>
            <div className="rounded-xl border border-ink-100 bg-white p-4 shadow-card">
              <p className="flex items-center gap-1 text-xs font-medium text-ink-400">
                <Clock size={12} />
                Tiempo promedio
              </p>
              <p className="mt-1 font-display text-xl font-bold text-ink-800">
                {data.tiempoPromedioAtencionMinutos != null ? `${Math.round(data.tiempoPromedioAtencionMinutos)} min` : '—'}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-ink-100 bg-white p-4 shadow-card">
            <p className="mb-3 text-sm font-semibold text-ink-700">Ventas por hora</p>
            {data.ventasPorHora.length > 0 ? (
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={data.ventasPorHora.map((v) => ({ ...v, horaTexto: formatoHora(v.hora) }))} margin={{ left: 8, right: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="horaTexto" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(v: number) => formatoMoneda(v)} />
                  <Bar dataKey="total" fill="#16a34a" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <EmptyState title="Sin ventas en este rango" />
            )}
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="rounded-xl border border-ink-100 bg-white p-4 shadow-card">
              <p className="mb-3 text-sm font-semibold text-ink-700">Ventas por mesero</p>
              {data.ventasPorMesero.length > 0 ? (
                <div className="space-y-2">
                  {data.ventasPorMesero.map((m) => (
                    <div key={m.meseroId} className="flex items-center justify-between text-sm">
                      <span className="text-ink-600">{m.meseroNombre}</span>
                      <span className="font-medium text-ink-800">
                        {formatoMoneda(m.ventasTotales)}
                        {m.propinas > 0 && <span className="ml-1 text-xs text-ink-400">(+{formatoMoneda(m.propinas)} propina)</span>}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState title="Sin datos" />
              )}
            </div>

            <div className="rounded-xl border border-ink-100 bg-white p-4 shadow-card">
              <p className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-ink-700">
                <Award size={14} className="text-amber-500" />
                Platos más vendidos
              </p>
              {data.platosMasVendidos.length > 0 ? (
                <div className="space-y-2">
                  {data.platosMasVendidos.map((p) => (
                    <div key={p.nombre} className="flex items-center justify-between text-sm">
                      <span className="text-ink-600">{p.nombre}</span>
                      <span className="font-medium text-ink-800">{p.cantidad}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState title="Sin datos" />
              )}
            </div>

            <div className="rounded-xl border border-ink-100 bg-white p-4 shadow-card">
              <p className="mb-3 text-sm font-semibold text-ink-700">Mesas más utilizadas</p>
              {data.mesasMasUtilizadas.length > 0 ? (
                <div className="space-y-2">
                  {data.mesasMasUtilizadas.map((m) => (
                    <div key={m.nombre} className="flex items-center justify-between text-sm">
                      <span className="text-ink-600">Mesa {m.nombre}</span>
                      <span className="font-medium text-ink-800">{m.cantidad} veces</span>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState title="Sin datos" />
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function HistorialComandas() {
  const { data: comandas, isLoading } = useComandasHistorial();

  return (
    <div className="mt-6">
      {isLoading ? (
        <LoadingState />
      ) : comandas && comandas.length > 0 ? (
        <div className="space-y-2">
          {comandas.map((c) => (
            <div key={c.id} className="flex items-center justify-between rounded-xl border border-ink-100 bg-white px-4 py-3 shadow-card">
              <div>
                <p className="text-sm font-medium text-ink-800">Mesa {c.mesaNumero}</p>
                <p className="text-xs text-ink-400">
                  {c.meseroNombre} · {c.fechaCierre ? new Date(c.fechaCierre).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' }) : '—'}
                  {c.ventaId ? ` · Venta #${c.ventaId}` : ''}
                  {c.propina ? ` · Propina ${formatoMoneda(c.propina)}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-sm font-medium text-ink-700">{formatoMoneda(c.total)}</span>
                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                    c.estado === 'CERRADA' ? 'bg-success-50 text-success-600' : 'bg-danger-50 text-danger-500'
                  }`}
                >
                  {c.estado === 'CERRADA' ? 'Facturada' : 'Cancelada'}
                </span>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState title="Sin historial todavía" description="Aquí verás las comandas ya cerradas o canceladas." />
      )}
    </div>
  );
}

export function ConfiguracionRestauranteN3(){const p=usePermisosOperacion('RESTAURANTE'),tabs=usePestanas('RESTAURANTE'),[tab,setTab]=useState('operacion');if(!p.consultar)return null;return <section className="space-y-4"><h3 className="font-semibold">Restaurante</h3><div className="flex flex-wrap gap-2">{[['operacion','Operaciones y liquidaciones'],['menu','Menú digital'],['inteligente','Menú por mesa · QR'],['avisos','Avisos'],['cocinaNueva','Tiempos y notificaciones por voz'],['platos','Disponibilidad de platos']].filter(([id])=>tabs(id==='platos'?'operacion':id==='inteligente'?'menu':id==='cocinaNueva'||id==='avisos'?'menu':id)).map(([id,n])=><button className="rounded border p-2" key={id} onClick={()=>setTab(id)}>{n}</button>)}</div>{tab==='operacion'&&tabs('operacion')&&<OperacionRestaurante/>}{tab==='menu'&&tabs('menu')&&<MenuDigitalTab/>}{tab==='inteligente'&&tabs('menu')&&<MenuInteligenteConfig/>}{tab==='avisos'&&tabs('menu')&&<AvisosConfig/>}{tab==='cocinaNueva'&&tabs('menu')&&<CocinaConfig/>}{tab==='platos'&&tabs('operacion')&&<PlatosConfiguracion/>}{p.administrar&&p.empresa&&<CatalogoOperacion/>}</section>}
export function ReporteRestauranteN3(){const p=usePermisosOperacion('RESTAURANTE'),tabs=usePestanas('RESTAURANTE');return p.reportes&&tabs('analitica')?<AnaliticaTab/>:null;}
