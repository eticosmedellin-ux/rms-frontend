import {useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {apiClient} from '@/api/client';
import {useAuthStore} from '@/stores/authStore';
import {useSucursales} from '@/hooks/useSucursales';
import {getApiErrorMessage} from '@/api/errors';
import {Regularizaciones} from '@/features/turnos/ControlRecursos';
import {History,Wallet,AlertTriangle,RefreshCw} from 'lucide-react';

type Cierre={id:number;sucursal_id:number;sucursal:string;operador:string;caja:string|null;estado:string;fecha_apertura:string;fecha_cierre:string|null;monto_apertura:number;esperado:number|null;contado:number|null;diferencia:number|null;observaciones:string|null};
type Vista='ABIERTA'|'CERRADA'|'DESCUADRE';
const fecha=(dias=0)=>new Date(Date.now()+dias*86400000).toLocaleDateString('sv-SE',{timeZone:'America/Bogota'});
const money=(n:number|null|undefined)=>n==null?'—':Number(n).toLocaleString('es-CO',{style:'currency',currency:'COP',maximumFractionDigits:2});
const mostrarFecha=(f:string|null)=>f?f.replace('T',' ').slice(0,19):'—';
export default function GestionCajas(){
 const a=useAuthStore();
 const sedes=useSucursales();
 const [desde,setDesde]=useState(fecha(-29)),[hasta,setHasta]=useState(fecha()),[sede,setSede]=useState(''),[vista,setVista]=useState<Vista>('CERRADA'),[seleccion,setSeleccion]=useState<number|null>(null);
 const permitido=!!a.empresaId&&!a.esSuperadmin&&a.esAdministradorTotal&&a.permisos.includes('CAJA_VER_RESUMEN');
 const regularizar=permitido&&a.permisos.includes('CAJA_AJUSTAR_HISTORICO');
 const fechasValidas=!!desde&&!!hasta&&desde<=hasta;
 const q=useQuery({queryKey:['gestion-cajas4',a.empresaId,a.usuarioId,desde,hasta,sede],enabled:permitido&&fechasValidas,queryFn:async()=>(await apiClient.get<Cierre[]>('/caja/gestion',{params:{desde,hasta,sucursalId:sede||undefined}})).data,refetchInterval:15000,retry:false});
 if(!permitido)return <section className="rounded-xl border border-amber-200 bg-amber-50 p-4"><h3 className="flex items-center gap-2 font-semibold"><AlertTriangle size={18}/> Permiso de gestión de cajas pendiente</h3><p className="mt-2 text-sm">El administrador de la empresa necesita <strong>Consultar resumen de caja (CAJA_VER_RESUMEN)</strong> autorizado en su empresa y rol. Para registrar ajustes históricos debe habilitar además CAJA_AJUSTAR_HISTORICO. Si acabas de otorgarlos, vuelve a ingresar al sistema.</p></section>;
 const cajas=q.data??[];
 const abiertas=cajas.filter(c=>c.estado==='ABIERTA'),cerradas=cajas.filter(c=>c.estado==='CERRADA'),descuadres=cerradas.filter(c=>c.diferencia!=null&&Number(c.diferencia)!==0);
 const faltantes=descuadres.filter(c=>Number(c.diferencia)<0).reduce((n,c)=>n+Math.abs(Number(c.diferencia)),0);
 const sobrantes=descuadres.filter(c=>Number(c.diferencia)>0).reduce((n,c)=>n+Number(c.diferencia),0);
 const visibles=vista==='ABIERTA'?abiertas:vista==='CERRADA'?cerradas:descuadres;
 const detalle=visibles.find(c=>c.id===seleccion);
 const resumen=[{label:'Cajas abiertas',valor:abiertas.length},{label:'Cierres del período',valor:cerradas.length},{label:'Faltantes',valor:money(faltantes)},{label:'Sobrantes',valor:money(sobrantes)}];
 return <section className="space-y-4">
   <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{resumen.map(({label,valor})=><div className="rounded-xl border border-slate-200 bg-white p-4" key={label}><p className="text-xs text-slate-500">{label}</p><p className="mt-1 text-xl font-bold tabular-nums">{q.isSuccess&&fechasValidas?valor:'—'}</p></div>)}</div>
   <div className="flex flex-wrap gap-2 border-b pb-2" aria-label="Vistas de control de caja">
   {([{id:'ABIERTA',label:'Cajas abiertas',Icon:Wallet},{id:'CERRADA',label:'Historial de cierres',Icon:History},{id:'DESCUADRE',label:'Descuadres y ajustes',Icon:AlertTriangle}] as const).map(({id,label,Icon})=><button type="button" key={id} onClick={()=>{setVista(id);setSeleccion(null)}} aria-pressed={vista===id} className={'flex items-center gap-2 rounded-lg border px-3 py-2 font-semibold text-sm '+(vista===id?'bg-ink-800 text-white':'bg-white hover:bg-ink-50')}><Icon size={16}/>{label}</button>)}
   </div>
   <div className="grid gap-2 sm:grid-cols-4"><label className="text-sm">Desde<input type="date" className="input" value={desde} onChange={e=>{setDesde(e.target.value);setSeleccion(null)}}/></label><label className="text-sm">Hasta<input type="date" className="input" value={hasta} onChange={e=>{setHasta(e.target.value);setSeleccion(null)}}/></label><label className="text-sm">Sucursal<select className="input" value={sede} onChange={e=>{setSede(e.target.value);setSeleccion(null)}}><option value="">Todas</option>{sedes.data?.map(s=><option value={s.id} key={s.id}>{s.nombre}</option>)}</select></label><button className="btn-secondary self-end flex items-center justify-center gap-2" type="button" disabled={!fechasValidas||q.isFetching} onClick={()=>void q.refetch()}><RefreshCw size={15}/> Actualizar</button></div>
   {!fechasValidas?<p className="text-red-700">Selecciona un período válido.</p>:q.isLoading?<p role="status" className="rounded border p-4">Cargando gestión de cajas…</p>:q.isError?<p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{getApiErrorMessage(q.error,'No se pudo consultar la gestión de cajas.')}</p>:<>
   {!visibles.length?<div className="rounded-xl border bg-slate-50 p-6 text-center text-sm text-slate-600">{vista==='ABIERTA'?'No hay cajas abiertas.':vista==='CERRADA'?'No se encontraron cierres en las fechas seleccionadas.':'No se encontraron descuadres en las fechas seleccionadas.'} {vista!=='ABIERTA'&&'Puedes ampliar el período.'}</div>:<div className="overflow-auto rounded-xl border bg-white"><table className="w-full whitespace-nowrap text-xs"><thead className="bg-slate-100"><tr>{['Caja','Sucursal','Operador','Apertura','Cierre','Esperado','Contado','Diferencia','Estado'].map(k=><th key={k} className="text-left p-3">{k}</th>)}</tr></thead><tbody>{visibles.map(c=><tr key={c.id} className={'border-t hover:bg-slate-50 '+(seleccion===c.id?'bg-indigo-50':'')}><td className="p-3"><button className="font-semibold underline text-indigo-700" type="button" onClick={()=>setSeleccion(c.id)}>{c.caja??'#'+c.id}</button></td><td className="p-2">{c.sucursal}</td><td className="p-2">{c.operador}</td><td className="p-2">{mostrarFecha(c.fecha_apertura)}</td><td className="p-2">{mostrarFecha(c.fecha_cierre)}</td><td className="p-2">{money(c.esperado)}</td><td className="p-2">{money(c.contado)}</td><td className={'p-2 font-medium '+(Number(c.diferencia)<0?'text-red-700':Number(c.diferencia)>0?'text-emerald-700':'text-slate-600')}>{money(c.diferencia)}</td><td className="p-2">{c.estado}</td></tr>)}</tbody></table></div>}
   {detalle&&<div className="rounded-xl border bg-white p-4"><div className="flex justify-between items-start gap-2"><h3 className="font-bold">Detalle de caja #{detalle.id} · {detalle.caja??detalle.sucursal}</h3><button className="underline text-sm" type="button" onClick={()=>setSeleccion(null)}>Cerrar detalle</button></div><div className="mt-3 grid gap-2 sm:grid-cols-2 text-sm"><p>Operador: <strong>{detalle.operador}</strong></p><p>Sucursal: <strong>{detalle.sucursal}</strong></p><p>Fecha apertura: {mostrarFecha(detalle.fecha_apertura)}</p><p>Fecha cierre: {mostrarFecha(detalle.fecha_cierre)}</p><p>Base de apertura: {money(detalle.monto_apertura)}</p><p>Esperado: {money(detalle.esperado)}</p><p>Contado: {money(detalle.contado)}</p><p>Diferencia original: {money(detalle.diferencia)}</p></div><p className="mt-2 text-sm whitespace-pre-wrap">Observaciones: {detalle.observaciones||'Ninguna'}</p></div>}
   </>
   }
   <p className="text-xs text-slate-500">Las cajas abiertas se consultan actualmente; los cierres se limitan al período y hasta 500 sesiones. Los descuadres muestran diferencias originales del arqueo.</p>
   {vista==='DESCUADRE'&&(regularizar?<Regularizaciones/>:<div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm">Para corregir un descuadre histórico sin borrar el arqueo original, habilita el permiso CAJA_AJUSTAR_HISTORICO.</div>)}
 </section>;
}
