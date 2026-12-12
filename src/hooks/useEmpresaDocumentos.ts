import {useQuery} from '@tanstack/react-query';
import {apiClient} from '@/api/client';
import {useAuthStore} from '@/stores/authStore';
import type {EmpresaDocumento} from '@/types/gestion';
export function useEmpresaDocumentos(){
 const empresaId=useAuthStore(s=>s.empresaId),usuarioId=useAuthStore(s=>s.usuarioId);
 return useQuery({queryKey:['empresa-documentos',empresaId,usuarioId],enabled:!!empresaId&&!!usuarioId,retry:false,staleTime:0,refetchOnWindowFocus:true,
  queryFn:async({signal})=>{const datos=(await apiClient.get<EmpresaDocumento>('/ventas/empresa-documentos',{signal})).data;if(datos.id!==empresaId)throw new Error('Cambió la empresa activa; vuelve a abrir el documento');return datos;}});
}
