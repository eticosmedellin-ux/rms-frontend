export interface Proveedor {
  id: number;
  nombre: string;
  nit: string | null;
  contactoNombre: string | null;
  telefono: string | null;
  email: string | null;
  direccion: string | null;
  diasCredito: number;
  estado: boolean;
}

export interface ProveedorRequest {
  nombre: string;
  nit?: string;
  contactoNombre?: string;
  telefono?: string;
  email?: string;
  direccion?: string;
  diasCredito?: number;
}

export type EstadoOrdenCompra =
  | 'BORRADOR'
  | 'ENVIADA'
  | 'PARCIALMENTE_RECIBIDA'
  | 'RECIBIDA'
  | 'CERRADA'
  | 'CANCELADA';

export interface DetalleOrdenCompraResponse {
  id?:number;sucursalId?:number;sucursal?:string;cantidadCompra?:number;factorConversion?:number;presentacion?:string;costoCompra?:number;impuestoTipo?:string;impuestoTarifa?:number;ubicacion?:string;
  productoId: number;
  producto: string;
  cantidadPedida: number;
  cantidadRecibida: number;
  cantidadFacturada: number;
  costoUnitarioEstimado: number;
}

export interface OrdenCompra {
  aprobacion?: "PENDIENTE"|"APLAZADA"|"APROBADA"|"RECHAZADA"|"ANTERIOR";
  facturas?:string;
  id: number;
  numero: string;
  proveedorId: number;
  proveedor: string;
  sucursalId: number;
  sucursal: string;
  estado: EstadoOrdenCompra;
  fecha: string;
  fechaEsperada: string | null;
  observaciones: string | null;
  detalles: DetalleOrdenCompraResponse[];
}

export interface OrdenCompraRequest {
  sucursalId: number;
  proveedorId: number;
  fechaEsperada?: string | null;
  observaciones?: string | null;
  detalles: { productoId: number; cantidadPedida: number; costoUnitarioEstimado?: number; sucursalId?:number;presentacionId?:number;impuestoTipo?:string;impuestoTarifa?:number;ubicacion?:string }[];
}

export interface RecepcionCompraRequest {
  ordenId?: number | null;
  sucursalId: number;
  observaciones?: string | null;
  detalles: { detalleOrdenId?:number;sucursalId?:number;productoId: number; cantidadRecibida: number; costoUnitario: number; lote?:string; vencimiento?:string; condicionesRecepcion?:string; cantidadRechazada?:number; motivoRechazo?:string }[];
}

export interface FacturaCompra {
  id: number;
  proveedor: string;
  numeroFacturaProveedor: string | null;
  fechaEmision: string;
  fechaVencimiento: string | null;
  esCredito: boolean;
  subtotal: number;
  impuestos: number;
  total: number;
  estado: string;
}

export interface FacturaCompraRequest {
  proveedorId: number;
  ordenId?: number | null;
  numeroFacturaProveedor?: string | null;
  fechaEmision: string;
  fechaVencimiento?: string | null;
  esCredito: boolean;
  impuestos?: number;
  metodoPago?: string;
  cajaSesionId?: number;
  montoInicial?: number;
  recibirEnSucursalId?: number;
  detalles: { productoId: number; cantidad: number; costoUnitario: number; fiscal?:{modo:string;descuento:number;descuentoPorcentaje?:number;tributos:{tipo:string;tarifa:number}[]}; lote?:string; vencimiento?:string; condicionesRecepcion?:string; cantidadRechazada?:number; motivoRechazo?:string }[];
}

export interface CuentaPorPagar {
  id: number;
  facturaId: number;
  proveedor: string;
  montoOriginal: number;
  saldoPendiente: number;
  fechaVencimiento: string | null;
  estado: string;
}

export interface AbonoProveedorRequest {
  monto: number;
  metodoPago: string;
  cajaSesionId?: number | null;
}
