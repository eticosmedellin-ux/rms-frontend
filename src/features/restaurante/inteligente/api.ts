import axios from 'axios';export {apiClient} from '@/api/client';
export const rest='/restaurante/inteligente';export const publico=axios.create({baseURL:(import.meta.env.VITE_API_BASE_URL??'/api').replace(/\/$/,'')+'/restaurante/menu/publico/mesa',timeout:45000,withCredentials:false});
export const moneda=(n:unknown,c='COP')=>new Intl.NumberFormat('es-CO',{style:'currency',currency:c,maximumFractionDigits:2}).format(Number(n??0));
export interface Opcion{nombre:string;tipo:'NOTA'|'ADICIONAL';productoId?:number}
export interface ArticuloConfig{descripcion?:string;tipo:'PRODUCTO'|'COMBO';id:number;secciones:string[];destacado:boolean;popular:boolean;opciones:Opcion[]}
export interface ConfigMenu{fondo?:string;portada?:string;estilo?:'TARJETAS'|'COMPACTO';nombre:string;descripcion:string;color:string;propina:number;puntos:boolean;mostrarPopulares:boolean;modoPopulares:'REAL'|'SELECCION';secciones:{id:string;nombre:string;descripcion:string}[];articulos:ArticuloConfig[]}
export interface ArticuloMenu{tipo:'PRODUCTO'|'COMBO';id:number;nombre:string;precio:number;precioCatalogo:number;imagen:string|null;descripcion?:string;disponible:boolean;vendidos:number;config:ArticuloConfig}
export interface LineaPedido{tipo:'PRODUCTO'|'COMBO';id:number;cantidad:number;notas:string;opciones:number[]}
export interface Fiscal{subtotal:number;descuento:number;base:number;impuestos:number;total:number;modoImpuesto:string;huella?:string;lineas:{tipo:string;id:number;nombre:string;cantidad:number;precio:number;notas:string}[];fiscales:{tipo:string;id:number;cantidad:number;precioUnitario:number;descuento:number;base:number;impuestos:number;total:number}[]}
export interface PedidoDigital{id:number;mesa:string;sucursal_id:number;comanda_id:number|null;estado:string;seguimiento:string;nombre:string;notas:string;motivo:string|null;origen:string;version:number;creado_en:string;datos:Fiscal;items:{id:number;nombre:string;cantidad:number;precio_unitario:number;notas:string;estado:string;motivo_cancelacion:string|null}[]}
export interface CuentaMesa extends Partial<Fiscal>{mesa:string;activa:boolean;pagado:boolean;pedidos:PedidoDigital[];facturaDigital?:string|null;estadoComanda?:string}
