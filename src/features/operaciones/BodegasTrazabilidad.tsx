import {useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {useAuthStore} from '@/stores/authStore';
import {useSucursales} from '@/hooks/useSucursales';
import {apiClient} from '@/api/client';
import {getApiErrorMessage} from '@/api/errors';
type Datos={resumen:{id:number;nombre:string;operaciones:number;ultimo:string|null}[];historial:{id:number;tipo:string;fecha:string;bodega:string;responsable:string;motivo:string|null}[]};
export function BodegasTrazabilidad(){
 const a=useAuthStore(),{data:sedes=[]}=useSucursales(),[sede,setSede]=useState(''),[abierto,setAbierto]=useState(false);
 const permitido=a.esSuperadmin||a.permisos.includes('INVENTARIO_BODEGAS_TRAZABILIDAD');
 const r=useQuery({queryKey:['trazabilidad-bodega',a.empresaId,a.usuarioId,sede],enabled:permitido&&abierto&&!!sede,queryFn:async()=>(await apiClient.get<Datos>('/inventario/operaciones/bodegas/trazabilidad',{params:{sucursalId:sede}})).data,retry:false});
 if(!permitido)return null;
 return <section className="rounded-xl border p-4 bg-white"><button className="font-semibold flex w-full justify-between" onClick={()=>setAbierto(!abierto)}>Trazabilidad de bodegas <span>{abierto?'−':'+'}</span></button>{abierto&&<div className="mt-3 space-y-3"><p className="text-sm text-ink-500">Consulta operaciones que registraron una ubicación. Las existencias oficiales siguen siendo por sucursal; este historial no representa un saldo independiente por bodega.</p><select className="input" value={sede} onChange={e=>setSede(e.target.value)}><option value="">Selecciona sucursal</option>{sedes.map(s=><option key={s.id} value={s.id}>{s.nombre}</option>)}</select>{r.isError&&<p role="alert">{getApiErrorMessage(r.error)}</p>}<div className="grid gap-2 sm:grid-cols-3">{r.data?.resumen.map(x=><div className="rounded border p-3" key={x.id}><strong>{x.nombre}</strong><p>{x.operaciones} operaciones</p><p className="text-xs">{x.ultimo?new Date(x.ultimo).toLocaleString('es-CO'):'Sin movimientos'}</p></div>)}</div><div className="overflow-auto"><table className="w-full text-sm"><thead><tr>{['Fecha','Bodega','Operación','Responsable','Motivo'].map(x=><th className="text-left p-2" key={x}>{x}</th>)}</tr></thead><tbody>{r.data?.historial.map(x=><tr key={x.id} className="border-t"><td className="p-2">{new Date(x.fecha).toLocaleString('es-CO')}</td><td>{x.bodega}</td><td>{x.tipo}</td><td>{x.responsable}</td><td>{x.motivo||'—'}</td></tr>)}</tbody></table></div></div>}</section>
}
