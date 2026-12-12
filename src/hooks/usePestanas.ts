import {useQuery} from '@tanstack/react-query';
import {pestanaPermitida} from '@/lib/permisos';
import {apiClient} from '@/api/client';
import {useAuthStore} from '@/stores/authStore';
export function usePestanas(modulo:string){
 const s=useAuthStore();
 const q=useQuery({queryKey:['permisos-empresa',s.empresaId,s.usuarioId],queryFn:async()=>(await apiClient.get<string[]>('/permisos-empresa')).data,enabled:!!s.accessToken&&!s.esSuperadmin,refetchInterval:5000,retry:false});
 return (id:string)=>{
  return pestanaPermitida(s.permisos,q.data,modulo,id,s.esSuperadmin);
 };
}
export function useEnvioCliente(modulo:string){const s=useAuthStore();return s.esSuperadmin||s.permisos.includes(modulo+'_ENVIAR_CLIENTE');}
