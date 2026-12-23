import { apiClient } from '@/api/client';
import type { Venta } from '@/types/pos';

export interface Mesa {
  id: number;
  numero: string;
  zona: string | null;
  capacidad: number | null;
  sucursalId: number;
  sucursalNombre: string;
  estado: 'LIBRE' | 'OCUPADA' | 'RESERVADA' | 'LIMPIEZA';
  activa: boolean;
  comandaActivaId: number | null;
}

export interface MesaRequest {
  numero: string;
  zona?: string;
  capacidad?: number;
  sucursalId: number;
  activa?: boolean;
}

export type EstadoItemComanda = 'PENDIENTE' | 'PREPARANDO' | 'LISTO' | 'ENTREGADO' | 'CANCELADO';

export interface ComandaItem {
  pedidoId?:number|null;
  id: number;
  productoId: number | null;
  productoNombre: string | null;
  comboId: number | null;
  comboNombre: string | null;
  cantidad: number;
  precioUnitario: number;
  notas: string | null;
  estado: EstadoItemComanda;
  motivoCancelacion?: string;
  estacion?: string;
  creadoEn?: string;
  preparandoEn?: string;
  listoEn?: string;
}

export interface Comanda {
  id: number;
  mesaId: number;
  mesaNumero: string;
  meseroId: number;
  meseroNombre: string;
  estado: 'ABIERTA' | 'CERRADA' | 'CANCELADA';
  numeroComensales: number | null;
  notas: string | null;
  fechaApertura: string;
  fechaCierre: string | null;
  ventaId: number | null;
  total: number;
  propina: number | null;
  items: ComandaItem[];
}

export interface CerrarComandaRequest {
  puntosCanjear?:number;
  totalEsperado?:number;
  cajaSesionId: number;
  clienteId?: number;
  pagos: { metodoPago: string; monto: number }[];
  tipoDescuentoFacturaId?: number;
  facturar?: boolean;
  propina?: number;
  propinaAceptada?: boolean;
  motivoDescuento?: string;
}

export const listarMesas = async (): Promise<Mesa[]> => (await apiClient.get<Mesa[]>('/restaurante/mesas')).data;

export const crearMesa = async (data: MesaRequest): Promise<Mesa> =>
  (await apiClient.post<Mesa>('/restaurante/mesas', data)).data;

export const actualizarMesa = async (id: number, data: MesaRequest): Promise<Mesa> =>
  (await apiClient.put<Mesa>(`/restaurante/mesas/${id}`, data)).data;

export const cambiarEstadoMesa = async (id: number, estado: Mesa['estado']): Promise<Mesa> =>
  (await apiClient.patch<Mesa>(`/restaurante/mesas/${id}/estado`, { estado })).data;

export const abrirComanda = async (
  mesaId: number,
  data: { numeroComensales?: number; notas?: string }
): Promise<Comanda> => (await apiClient.post<Comanda>(`/restaurante/mesas/${mesaId}/comandas`, data)).data;

export const listarComandasActivas = async (): Promise<Comanda[]> =>
  (await apiClient.get<Comanda[]>('/restaurante/comandas/activas')).data;

export const listarComandasHistorial = async (): Promise<Comanda[]> =>
  (await apiClient.get<Comanda[]>('/restaurante/comandas/historial')).data;

export const obtenerComanda = async (id: number): Promise<Comanda> =>
  (await apiClient.get<Comanda>(`/restaurante/comandas/${id}`)).data;

export const agregarItemComanda = async (
  comandaId: number,
  data: { productoId?: number; comboId?: number; cantidad: number; notas?: string; clave?: string }
): Promise<Comanda> => (await apiClient.post<Comanda>(`/restaurante/comandas/${comandaId}/items`, data)).data;

export const cambiarEstadoItem = async (
  comandaId: number,
  itemId: number,
  estado: EstadoItemComanda,
  motivo?: string
): Promise<Comanda> => (await apiClient.patch<Comanda>(`/restaurante/comandas/${comandaId}/items/${itemId}`, { estado, motivo })).data;

export const cerrarComanda = async (comandaId: number, data: CerrarComandaRequest): Promise<Venta> =>
  (await apiClient.post<Venta>(`/restaurante/comandas/${comandaId}/cerrar`, data)).data;

export const cancelarComanda = async (comandaId: number, motivo: string): Promise<void> => {
  await apiClient.post(`/restaurante/comandas/${comandaId}/cancelar`, {motivo});
};

export const cambiarMesaComanda = async (comandaId: number, nuevaMesaId: number): Promise<Comanda> =>
  (await apiClient.post<Comanda>(`/restaurante/comandas/${comandaId}/cambiar-mesa`, { nuevaMesaId })).data;

export const unirComanda = async (comandaId: number, otraComandaId: number): Promise<Comanda> =>
  (await apiClient.post<Comanda>(`/restaurante/comandas/${comandaId}/unir/${otraComandaId}`)).data;

export const asignarMesero = async (comandaId: number, meseroUsuarioId: number): Promise<Comanda> =>
  (await apiClient.patch<Comanda>(`/restaurante/comandas/${comandaId}/mesero`, { meseroUsuarioId })).data;

// --- Reservas (Fase 2) ---

export type EstadoReserva = 'EN_ESPERA' | 'PENDIENTE' | 'CONFIRMADA' | 'CUMPLIDA' | 'CANCELADA' | 'NO_ASISTIO';

export interface Reserva {
  id: number;
  sucursalId: number;
  sucursalNombre: string;
  mesaId: number | null;
  mesaNumero: string | null;
  clienteId: number | null;
  clienteNombre: string | null;
  nombreContacto: string | null;
  telefonoContacto: string | null;
  fechaHora: string;
  numeroPersonas: number;
  estado: EstadoReserva;
  notas: string | null;
}

export interface ReservaRequest {
  enEspera?: boolean;
  sucursalId: number;
  mesaId?: number;
  clienteId?: number;
  nombreContacto?: string;
  telefonoContacto?: string;
  fechaHora: string;
  numeroPersonas: number;
  notas?: string;
}

export const listarReservas = async (soloProximas = false): Promise<Reserva[]> =>
  (await apiClient.get<Reserva[]>('/restaurante/reservas', { params: { soloProximas } })).data;

export const crearReserva = async (data: ReservaRequest): Promise<Reserva> =>
  (await apiClient.post<Reserva>('/restaurante/reservas', data)).data;

export const actualizarReserva = async (id: number, data: ReservaRequest): Promise<Reserva> =>
  (await apiClient.put<Reserva>(`/restaurante/reservas/${id}`, data)).data;

export const cambiarEstadoReserva = async (id: number, estado: EstadoReserva): Promise<Reserva> =>
  (await apiClient.patch<Reserva>(`/restaurante/reservas/${id}/estado`, { estado })).data;

// --- Analítica (Fase 3) ---

export interface RestauranteAnalitica {
  ventasTotales: number;
  numeroComandas: number;
  ticketPromedio: number;
  propinasTotales: number;
  tiempoPromedioAtencionMinutos: number | null;
  ventasPorHora: { hora: number; total: number }[];
  ventasPorMesero: { meseroId: number; meseroNombre: string; numeroComandas: number; ventasTotales: number; propinas: number }[];
  platosMasVendidos: { nombre: string; cantidad: number }[];
  mesasMasUtilizadas: { nombre: string; cantidad: number }[];
}

export const obtenerAnaliticaRestaurante = async (desde: string, hasta: string): Promise<RestauranteAnalitica> =>
  (await apiClient.get<RestauranteAnalitica>('/restaurante/analitica', { params: { desde, hasta } })).data;
