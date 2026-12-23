import {useQuery} from '@tanstack/react-query';
import {apiClient} from '@/api/client';
import {useAuthStore} from '@/stores/authStore';
export type OpcionesCarrito={reserva:boolean;formula:boolean;comprobantes:boolean;cuponFacturaInteligente:boolean;datafono:boolean};
export function useOpcionesCarrito(){const e=useAuthStore(s=>s.empresaId);return useQuery({queryKey:['opciones-carrito',e],queryFn:async()=>(await apiClient.get<OpcionesCarrito>('/opciones-carrito')).data,enabled:!!e,refetchOnWindowFocus:true,refetchInterval:15000});}
