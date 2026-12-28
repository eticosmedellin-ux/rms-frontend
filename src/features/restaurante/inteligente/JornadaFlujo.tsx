import {useEffect,useState} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {useAuthStore} from '@/stores/authStore';
import {usePosStore} from '@/stores/posStore';
import {useSucursales} from '@/hooks/useSucursales';
import {CerrarCajaModal,AbrirCajaModal} from '@/pages/pos/CajaBar';
import {apiClient} from './api';

type Corte={id:number;sucursal_id:number;caja_fisica_id:number;fecha_cierre:string};

export function JornadaFlujo(){
 const a=useAuthStore(),pos=usePosStore(),sedes=useSucursales(),qc=useQueryClient();
 const [abrir,setAbrir]=useState(false);
 const [nuevaCaja,setNuevaCaja]=useState<number|undefined>();
 const [nuevaSede,setNuevaSede]=useState<number>();
 const [pospuestos,setPospuestos]=useState<Set<number>>(()=>new Set());
 useEffect(()=>{setPospuestos(new Set());setAbrir(false);setNuevaCaja(undefined);setNuevaSede(undefined)},[a.empresaId,a.usuarioId]);
 const s=pos.sucursalId??(sedes.data?.length===1?sedes.data[0].id:null);
 const puede=a.esSuperadmin||a.esAdministradorTotal||a.permisos.includes('CAJA_ABRIR_CERRAR');
 const queryKey=['jornada-pendientes',s,a.usuarioId];
 const q=useQuery({
  queryKey,enabled:puede,
  queryFn:async()=>(await apiClient.get<Corte[]>('/caja/jornada/pendientes',{})).data,
  refetchInterval:x=>[401,403].includes((x.state.error as any)?.response?.status)?false:2000,
  refetchIntervalInBackground:true,retry:false,
 });
 const corte=q.data?.[0];
 const aplazar=(id:number)=>setPospuestos(actual=>new Set([...actual,id]));
 const terminarApertura=()=>{setAbrir(false);void q.refetch();void qc.invalidateQueries({queryKey:['caja-abierta']})};
 return <>
  {corte&&!abrir&&pospuestos.has(corte.id)&&<aside role="status" aria-label="Arqueo pendiente de corte automático" className="m-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
   <p><strong>Arqueo de corte automático pendiente.</strong> Puedes continuar en el sistema; declara el efectivo antes de volver a abrir esa caja.</p>
   <button type="button" className="rounded-lg border border-amber-400 bg-white px-3 py-2 font-semibold" onClick={()=>setPospuestos(actual=>{const siguiente=new Set(actual);siguiente.delete(corte.id);return siguiente})}>Revisar arqueo</button>
  </aside>}
  {corte&&!abrir&&!pospuestos.has(corte.id)&&<CerrarCajaModal key={corte.id} isOpen obligatorio cajaId={corte.id}
   onClose={()=>aplazar(corte.id)}
   alConfirmar={()=>{
    aplazar(corte.id);
    qc.setQueryData<Corte[]>(queryKey,actual=>actual?.filter(x=>x.id!==corte.id));
    setNuevaCaja(corte.caja_fisica_id);setNuevaSede(corte.sucursal_id);setAbrir(true);
    void q.refetch();void qc.invalidateQueries({queryKey:['caja-abierta']});
   }}/>} 
  {abrir&&(nuevaSede??s)&&<AbrirCajaModal isOpen sucursalId={nuevaSede??s} cajaFisicaId={nuevaCaja} onClose={terminarApertura}/>}
 </>;
}
