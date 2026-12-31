import {useState} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {apiClient} from '@/api/client';
import {useAuthStore} from '@/stores/authStore';
import {getApiErrorMessage} from '@/api/errors';
type Lim={max_cajas:number|null;max_bodegas:number|null;cajas:number;bodegas:number};
export function ControlRecursos({empresaId}:{empresaId:number}){
 const a=useAuthStore(),qc=useQueryClient(),key=['recursos',a.usuarioId,empresaId],[c,setC]=useState<string|null>(null),[b,setB]=useState<string|null>(null),[msg,setMsg]=useState(''),[busy,setBusy]=useState(false);
 const path='/plataforma/limites-recursos/'+empresaId;
 const q=useQuery({queryKey:key,queryFn:async()=> (await apiClient.get<Lim>(path)).data,retry:false});
 const cajas=c??String(q.data?.max_cajas??''),bodegas=b??String(q.data?.max_bodegas??'');
 async function guardar(){setBusy(true);setMsg('');try{await apiClient.put(path,{maxCajas:cajas===''?null:Number(cajas),maxBodegas:bodegas===''?null:Number(bodegas)});await qc.invalidateQueries({queryKey:key});setC(null);setB(null);setMsg('Límites guardados');}catch(e){setMsg(getApiErrorMessage(e,'No se pudieron guardar'));}finally{setBusy(false)}}
 return <section className="rounded-lg border p-3"><h3 className="font-semibold">Límites de recursos de la empresa</h3>{q.isError?<p>No se pudieron cargar los límites.</p>:<div className="grid grid-cols-2 gap-2"><label>Cajas ({q.data?.cajas??'—'} usadas)<input type="number" min={1} className="input" placeholder="Sin límite" value={cajas} onChange={e=>setC(e.target.value)}/></label><label>Bodegas ({q.data?.bodegas??'—'} usadas)<input type="number" min={1} className="input" placeholder="Sin límite" value={bodegas} onChange={e=>setB(e.target.value)}/></label></div>}<button type="button" disabled={busy||!q.data} onClick={()=>void guardar()} className="mt-2 rounded bg-ink-800 px-3 py-2 text-white disabled:opacity-50">Guardar límites de cajas y bodegas</button>{msg&&<p role="status">{msg}</p>}</section>;
}
type Cierre={id:number;sucursal:string;fecha_cierre:string;diferencia:number;pendiente:number;signo:number};
type Registro={monto:number;motivo:string;fecha:string;username:string};
export function Regularizaciones(){
 const autorizado=useAuthStore(s=>s.esSuperadmin||s.esAdministradorTotal&&s.permisos.includes("CAJA_VER_RESUMEN")&&s.permisos.includes("CAJA_AJUSTAR_HISTORICO"));
 return autorizado?<RegularizacionesAdmin/>:null;
}
function RegularizacionesAdmin(){
 const a=useAuthStore(),qc=useQueryClient(),key=['regularizaciones',a.empresaId,a.usuarioId],[id,setId]=useState<number|null>(null),[monto,setMonto]=useState(''),[motivo,setMotivo]=useState(''),[msg,setMsg]=useState(''),[busy,setBusy]=useState(false);
 const path='/caja/regularizaciones',q=useQuery({queryKey:key,retry:false,queryFn:async()=> (await apiClient.get<Cierre[]>(path)).data});
 const h=useQuery({queryKey:[...key,id],enabled:!!id,queryFn:async()=> (await apiClient.get<Registro[]>(path+'/'+id)).data});
 const elegido=q.data?.find(c=>c.id===id);
 async function guardar(){if(!window.confirm('¿Registrar la regularización sin modificar el arqueo original?'))return;setBusy(true);setMsg('');try{await apiClient.post(path+'/'+id,{monto:Number(monto),motivo});setMonto('');setMotivo('');setMsg('Regularización registrada');await qc.invalidateQueries({queryKey:key});}catch(e){setMsg(getApiErrorMessage(e,'No se pudo regularizar'));}finally{setBusy(false)}}
 return <section className="rounded-xl border bg-white p-4"><h3 className="font-semibold">Regularizar descuadres históricos</h3><p className="text-sm">Registra la reposición o devolución sin modificar el cierre original. No genera un movimiento de efectivo en la caja actual.</p>{q.isError?<p>Acceso no disponible. Requiere autorización para regularizar.</p>:<div className="space-y-2"><select className="input" value={id??''} onChange={e=>{setId(e.target.value?Number(e.target.value):null);setMonto('');setMotivo('');setMsg('')}}><option value="">Selecciona un cierre</option>{q.data?.map(c=><option key={c.id} value={c.id}>#{c.id} · {c.sucursal} · {c.fecha_cierre} · {c.signo<0?'Faltante':'Sobrante'} · pendiente {c.pendiente}</option>)}</select>{elegido&&<><p>Diferencia original: {elegido.diferencia} COP — Pendiente: {elegido.pendiente} COP</p><label>Monto<input className="input" type="number" min={0.01} max={elegido.pendiente} step="0.01" value={monto} onChange={e=>setMonto(e.target.value)}/></label><label>Motivo<textarea className="input" value={motivo} maxLength={500} onChange={e=>setMotivo(e.target.value)}/></label><button className="rounded bg-ink-800 px-4 py-2 text-white disabled:opacity-50" disabled={busy||!(Number(monto)>0&&Number(monto)<=elegido.pendiente)||!motivo.trim()} onClick={()=>void guardar()}>Registrar</button><h4 className="font-medium">Historial de regularizaciones</h4>{h.data?.map((r,i)=><p key={i} className="border-t py-2 text-sm">{r.fecha} · {r.username} · {r.monto} · {r.motivo}</p>)}</>}</div>}{msg&&<p role="status">{msg}</p>}</section>;
}
