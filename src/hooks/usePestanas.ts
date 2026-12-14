import {useQuery} from '@tanstack/react-query';
import {pestanaPermitida} from '@/lib/permisos';
import {apiClient} from '@/api/client';
import {useAuthStore} from '@/stores/authStore';
export function usePestanas(modulo:string){
 const s=useAuthStore();
 const q=useQuery({queryKey:['permisos-empresa',s.empresaId,s.usuarioId],queryFn:async()=>{const actual=await apiClient.get<{permisos:string[];roles:string[];esAdministradorTotal:boolean;autorizados:string[]}>('/permisos-empresa/estado-sesion');const vigente=useAuthStore.getState();if(vigente.empresaId===s.empresaId&&vigente.usuarioId===s.usuarioId)useAuthStore.setState({permisos:actual.data.permisos,roles:actual.data.roles,esAdministradorTotal:actual.data.esAdministradorTotal});return actual.data.autorizados;},enabled:!!s.accessToken&&!s.esSuperadmin,refetchInterval:5000,retry:false});
 return (id:string)=>{
  return pestanaPermitida(s.permisos,q.data,modulo,id,s.esSuperadmin);
 };
}
export function useEnvioCliente(modulo:string){const s=useAuthStore();return s.esSuperadmin||s.permisos.includes(modulo+'_ENVIAR_CLIENTE');}
