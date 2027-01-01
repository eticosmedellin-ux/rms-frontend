import {useQuery} from '@tanstack/react-query';
import {apiClient} from '@/api/client';
import {useAuthStore} from '@/stores/authStore';
export type Repartidor={id:number;nombre:string;telefono:string|null};
export type EntregaDomicilio={repartidorId:number;nombre:string;direccion:string;telefono:string;notas?:string};
export type Reparto={id:number;sucursal_id:number;venta_id:number|null;domicilio_id:number|null;nombre:string;direccion:string;telefono:string|null;notas:string|null;detalle:string|null;estado:'ASIGNADO'|'ACEPTADO'|'EN_RUTA'|'ENTREGADO'|'CANCELADO';creado_en:string;actualizado_en:string;repartidor:string;repartidor_telefono?:string;referencia:string;sucursal:string;facturado?:boolean};
export function useRepartidores(sucursalId:number|null|undefined,activo=true){
 const auth=useAuthStore();
 return useQuery({queryKey:['repartidores-e3',auth.empresaId,auth.usuarioId,sucursalId],enabled:!!sucursalId&&activo,queryFn:async()=>(await apiClient.get<Repartidor[]>('/domicilios/repartos/sucursal',{params:{sucursalId}})).data,retry:false});
}
export function useRepartos(propios=false){
 const auth=useAuthStore();
 return useQuery({queryKey:['repartos-e3',auth.empresaId,auth.usuarioId,propios],queryFn:async()=>(await apiClient.get<Reparto[]>('/domicilios/repartos'+(propios?'/mis-pedidos':''))).data,refetchInterval:6000,retry:false});
}
export const estadoReparto:Record<Reparto['estado'],string>={ASIGNADO:'Por aceptar',ACEPTADO:'Aceptado',EN_RUTA:'En ruta',ENTREGADO:'Entregado',CANCELADO:'Cancelado'};
