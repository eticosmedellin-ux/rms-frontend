import {useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {useAuthStore} from '@/stores/authStore';
import {useSucursales} from '@/hooks/useSucursales';
import {apiClient} from '@/api/client';
import {getApiErrorMessage} from '@/api/errors';
type Centro={id:number;nombre:string};
type Datos={centros:Centro[];resumen:{centro_id:number|null;nombre:string;cantidad:number;total:number}[];gastos:{id:number;concepto:string;monto:number;fecha:string;sucursal:string;centro_id:number|null}[]};
const dinero=(n:number)=>Number(n).toLocaleString('es-CO',{style:'currency',currency:'COP',maximumFractionDigits:2});
const hoy=()=>{const partes=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Bogota',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());return ['year','month','day'].map(k=>partes.find(p=>p.type===k)?.value).join('-')};
export function CentrosCosto(){
 const a=useAuthStore(),{data:sedes=[]}=useSucursales(),permitido=a.esSuperadmin||(a.esAdministradorTotal&&a.permisos.includes('GASTOS_CENTROS_COSTO'));
 const [abierto,setAbierto]=useState(false),[desde,setDesde]=useState(()=>hoy().slice(0,7)+'-01'),[hasta,setHasta]=useState(hoy),[sede,setSede]=useState(''),[nombre,setNombre]=useState(''),[error,setError]=useState(''),[ocupado,setOcupado]=useState(false);
 const ruta='/gastos/centros-costo';
 const r=useQuery({queryKey:['centros-costo',a.empresaId,a.usuarioId,desde,hasta,sede],enabled:permitido&&abierto&&!!desde&&!!hasta&&desde<=hasta,queryFn:async()=>(await apiClient.get<Datos>(ruta,{params:{desde,hasta,sucursalId:sede||undefined}})).data,retry:false});
 if(!permitido)return null;
 async function guardar(fn:()=>Promise<unknown>){setError('');setOcupado(true);try{await fn();await r.refetch()}catch(e){setError(getApiErrorMessage(e));}finally{setOcupado(false)}}
 const max=Math.max(1,...(r.data?.resumen.map(x=>Number(x.total))??[]));
 return <section className="rounded-xl border bg-white p-4 my-4"><button className="font-semibold flex w-full justify-between" onClick={()=>setAbierto(!abierto)}>Centros de costo y gastos por áreas <span>{abierto?'−':'+'}</span></button>{abierto&&<div className="space-y-4 mt-4"><p className="text-sm text-ink-500">Clasifica los gastos ya registrados por área (cocina, administración, logística, etc.). No se duplica su valor ni se cambia el registro contable.</p>
 <div className="flex flex-wrap gap-2"><label>Desde<input className="input" type="date" value={desde} onChange={e=>setDesde(e.target.value)}/></label><label>Hasta<input className="input" type="date" value={hasta} onChange={e=>setHasta(e.target.value)}/></label><label>Sucursal<select className="input" value={sede} onChange={e=>setSede(e.target.value)}><option value="">Todas</option>{sedes.map(s=><option key={s.id} value={s.id}>{s.nombre}</option>)}</select></label></div>
 <div className="flex gap-2"><input className="input" placeholder="Nombre del centro de costo" maxLength={100} value={nombre} onChange={e=>setNombre(e.target.value)}/><button className="btn-primary" disabled={ocupado||!nombre.trim()} onClick={()=>void guardar(async()=>{await apiClient.post(ruta,{nombre});setNombre('')})}>Crear centro</button></div>
 {r.isFetching&&<p>Cargando gastos…</p>}{r.isError&&<p role="alert">{getApiErrorMessage(r.error)}</p>}{error&&<p role="alert">{error}</p>}
 <div className="grid gap-2 sm:grid-cols-2">{r.data?.resumen.map(x=><div key={x.centro_id??'sin'} className="rounded-lg border p-3"><div className="flex justify-between gap-2"><strong>{x.nombre}</strong><span>{dinero(x.total)}</span></div><div className="h-2 rounded-full bg-ink-100 my-2"><div className="h-full rounded-full bg-teal-600" style={{width:Math.max(0,Math.min(100,Number(x.total)/max*100))+'%'}}/></div><p className="text-xs text-ink-500">{x.cantidad} gastos</p></div>)}</div>
 <h3 className="font-semibold">Asignar área al gasto (últimos 200 del período)</h3>
 <div className="overflow-auto"><table className="w-full text-sm"><thead><tr>{['Concepto','Sucursal','Monto','Área'].map(x=><th className="text-left p-2" key={x}>{x}</th>)}</tr></thead><tbody>{r.data?.gastos.map(x=><tr key={x.id} className="border-t"><td className="p-2">{x.concepto}</td><td>{x.sucursal}</td><td>{dinero(x.monto)}</td><td><select className="input" value={x.centro_id??''} disabled={ocupado} onChange={e=>void guardar(()=>apiClient.put(ruta+'/gastos/'+x.id,{centroId:Number(e.target.value)||null}))}><option value="">Sin asignar</option>{r.data?.centros.map(c=><option key={c.id} value={c.id}>{c.nombre}</option>)}</select></td></tr>)}</tbody></table></div>
 </div>}</section>
}
