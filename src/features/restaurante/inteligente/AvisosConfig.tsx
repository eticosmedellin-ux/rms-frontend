import {useEffect,useState} from 'react';
import {useQuery,useMutation,useQueryClient} from '@tanstack/react-query';
import {useAuthStore} from '@/stores/authStore';
import {apiClient,rest} from './api';
import {getApiErrorMessage} from '@/api/errors';
export interface AvisosRestaurante{visuales:boolean;voz:boolean;version:number}
export function useAvisosRestaurante(enabled=true){
 const empresa=useAuthStore(s=>s.empresaId),usuario=useAuthStore(s=>s.usuarioId);
 return useQuery({queryKey:['rm-avisos',empresa,usuario],enabled:enabled&&!!empresa&&!!usuario,retry:false,refetchInterval:5000,refetchIntervalInBackground:true,
 queryFn:async({signal})=>(await apiClient.get<AvisosRestaurante>(rest+'/avisos/config',{signal})).data});
}
export function AvisosConfig(){
 const q=useAvisosRestaurante(),cache=useQueryClient();const [valores,setValores]=useState<AvisosRestaurante|null>(null),[mensaje,setMensaje]=useState(''),[editando,setEditando]=useState(false);
 useEffect(()=>{if(q.data&&!editando)setValores(q.data)},[q.data,editando]);
 const guardar=useMutation({mutationFn:(c:AvisosRestaurante)=>apiClient.put<AvisosRestaurante>(rest+'/avisos/config',c),onSuccess:r=>{const a=useAuthStore.getState();cache.setQueryData(['rm-avisos',a.empresaId,a.usuarioId],r.data);setValores(r.data);setEditando(false);setMensaje('Avisos guardados para este restaurante');void cache.invalidateQueries({queryKey:['rm-avisos']})},onError:e=>setMensaje(getApiErrorMessage(e))});
 return <section className="space-y-4 rounded-2xl border bg-white p-5"><h3 className="text-xl font-bold">Avisos del restaurante</h3><p>Configuración independiente por empresa. Se aplica a sus dispositivos y sucursales.</p>{q.isPending&&<p>Consultando avisos…</p>}{q.isError&&<p role="alert">{getApiErrorMessage(q.error)} <button className="btn-secondary" onClick={()=>void q.refetch()}>Reintentar</button></p>}{valores&&<>
 <label className="flex items-start gap-3"><input type="checkbox" checked={valores.visuales} disabled={guardar.isPending} onChange={e=>{setEditando(true);setValores({...valores,visuales:e.target.checked})}}/><span><strong>Activar avisos visuales automáticos</strong><small className="block">Ventanas y recordatorios de pedidos pendientes y solicitudes de mesero o cuenta. Desactivarlos no elimina solicitudes: se siguen gestionando desde Restaurante.</small></span></label>
 <label className="flex items-start gap-3"><input type="checkbox" checked={valores.voz} disabled={guardar.isPending} onChange={e=>{setEditando(true);setValores({...valores,voz:e.target.checked})}}/><span><strong>Activar avisos de voz</strong><small className="block">Permite los anuncios configurados en Cocina/Bar. También debe estar activada y configurada la voz de esa sucursal.</small></span></label>
 <p className="text-sm">Puedes desactivar ambos o mantener solo un canal. No cambia pedidos, tiempos de preparación ni permisos de cobro.</p><button className="btn-primary" disabled={guardar.isPending||!editando} onClick={()=>guardar.mutate(valores)}>{guardar.isPending?'Guardando…':'Guardar avisos'}</button>{editando&&<button className="btn-secondary ml-3" disabled={guardar.isPending} onClick={()=>{setEditando(false);setValores(q.data??null);setMensaje('')}}>Descartar cambios</button>}
 </>}{mensaje&&<p role="status">{mensaje}</p>}</section>;
}
