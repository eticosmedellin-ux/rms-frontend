import {useState,useEffect} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {useAuthStore} from '@/stores/authStore';
import {apiClient} from '@/api/client';
import {getApiErrorMessage} from '@/api/errors';
import {Modal} from '@/components/ui/Modal';
import type {OrdenCompra} from '@/types/compras';
type Pendiente={id:number;estado:string;nota?:string;recordar_en?:string};
export function AprobacionesOrdenes({soloAviso=false,ordenes=[]}:{soloAviso?:boolean;ordenes?:OrdenCompra[]}){
 const a=useAuthStore(),qc=useQueryClient(),permitido=!!a.empresaId&&(a.esSuperadmin||(a.esAdministradorTotal&&a.permisos.includes("COMPRAS_APROBAR_ORDEN")));
 const [abierto,setAbierto]=useState(false),[notificados,setNotificados]=useState<string[]>([]),[id,setId]=useState<number>(),[nota,setNota]=useState(''),[error,setError]=useState(''),[ocupado,setOcupado]=useState(false);
 const r=useQuery({queryKey:['ordenes-aprobaciones',a.empresaId,a.usuarioId],enabled:permitido,queryFn:async()=>(await apiClient.get<Pendiente[]>('/ordenes-compra/aprobaciones')).data,retry:false,refetchInterval:30000});
 const pendientes=r.data?.filter(x=>['PENDIENTE','APLAZADA'].includes(x.estado))??[];
 const clave=(x:Pendiente)=>x.id+':'+x.estado+':'+(x.recordar_en??'');
 const solicitar=pendientes.find(x=>!notificados.includes(clave(x))&&(x.estado==='PENDIENTE'||(x.recordar_en&&new Date(x.recordar_en).getTime()<=Date.now())));
 useEffect(()=>{if(soloAviso&&solicitar&&!abierto){setId(solicitar.id);setAbierto(true);setNotificados(prev=>[...prev,clave(solicitar)]);}},[soloAviso,solicitar?.id,solicitar?.recordar_en,abierto]);
 const detalle=useQuery({queryKey:['oc-aprobacion-detalle',a.empresaId,a.usuarioId,id],enabled:permitido&&abierto&&!!id&&!ordenes.some(x=>x.id===id),queryFn:async()=>(await apiClient.get<OrdenCompra>('/ordenes-compra/'+id)).data,retry:false});
 const orden=ordenes.find(x=>x.id===id)??detalle.data;
 if(!permitido)return null;
 async function decidir(accion:string){if(!id)return;setOcupado(true);setError('');try{await apiClient.post('/ordenes-compra/'+id+'/aprobacion',{accion,nota});setId(undefined);setNota('');await Promise.all([r.refetch(),qc.invalidateQueries({queryKey:['ordenes-compra']})]);}catch(e){setError(getApiErrorMessage(e));}finally{setOcupado(false)}}
 return <div className={soloAviso?"":"mb-3"}>{!soloAviso&&<button className="btn-secondary" onClick={()=>{setAbierto(true);setError('');}}>Aprobaciones de compra ({pendientes.length})</button>}
 <Modal isOpen={abierto} onClose={()=>setAbierto(false)} title="Aprobación de órdenes de compra" size="lg"><div className="space-y-3">
 <p className="text-sm text-ink-500">Aprobar habilita el envío al proveedor; no genera una recepción ni una factura. Más tarde aplaza el recordatorio una hora.</p>
 {r.isError&&<p role="alert">{getApiErrorMessage(r.error)}</p>}
 {pendientes.length===0&&<p>No hay órdenes pendientes de decisión.</p>}
 <label className="block text-sm">Orden<select className="input w-full" value={id??''} onChange={e=>{setId(Number(e.target.value)||undefined);setNota('');setError('')}}><option value="">Seleccionar orden</option>{pendientes.map(p=><option key={p.id} value={p.id}>{ordenes.find(o=>o.id===p.id)?.numero??'#'+p.id} · {p.estado}</option>)}</select></label>
 {detalle.isFetching&&<p>Cargando detalle…</p>}{detalle.isError&&<p role="alert">{getApiErrorMessage(detalle.error)}</p>}{orden&&<><div className="rounded bg-ink-50 p-3"><strong>{orden.numero} · {orden.proveedor}</strong><p>{orden.sucursal} · {new Date(orden.fecha).toLocaleDateString('es-CO')}</p><p>{orden.observaciones}</p></div><details open><summary className="font-semibold cursor-pointer">Detalle y análisis de la orden</summary><div className="overflow-auto"><table className="w-full text-sm"><thead><tr><th>Producto</th><th>Cantidad base</th><th>Costo estimado</th><th>Subtotal</th></tr></thead><tbody>{orden.detalles.map((d,i)=><tr key={i} className="border-t"><td className="p-2">{d.producto}</td><td>{d.cantidadPedida}</td><td>${Number(d.costoUnitarioEstimado).toLocaleString('es-CO')}</td><td>${(Number(d.cantidadPedida)*Number(d.costoUnitarioEstimado)).toLocaleString('es-CO')}</td></tr>)}</tbody></table></div><p className="text-right font-medium">Subtotal estimado antes de impuestos: ${orden.detalles.reduce((total,d)=>total+Number(d.cantidadPedida)*Number(d.costoUnitarioEstimado),0).toLocaleString('es-CO')}</p></details>
 <label className="block text-sm">Observación (obligatoria al rechazar)<textarea className="input w-full" maxLength={500} value={nota} onChange={e=>setNota(e.target.value)}/></label>
 <div className="flex flex-wrap gap-2"><button className="btn-primary" disabled={ocupado} onClick={()=>void decidir('APROBAR')}>Aceptar</button><button className="rounded border border-red-300 px-4 py-2 text-red-700" disabled={ocupado||!nota.trim()} onClick={()=>void decidir('RECHAZAR')}>Rechazar</button><button className="btn-secondary" disabled={ocupado} onClick={()=>void decidir('APLAZAR')}>Más tarde</button><button className="btn-secondary" onClick={()=>setAbierto(false)}>Cerrar sin decidir</button></div></>}
 {error&&<p role="alert">{error}</p>}
 </div></Modal></div>
}
