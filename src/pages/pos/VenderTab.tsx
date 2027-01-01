import {useRepartidores,type EntregaDomicilio} from '@/api/repartosEntrega3';
import {FotoCatalogo} from '@/components/catalogo/FotoCatalogo';
import {CuponFacturaInteligenteCarrito} from '@/features/sicom/CuponFacturaInteligenteCarrito';
import {SelectorTerminalN3,CobroPendienteN3} from '@/features/operaciones/DatafonosN3';
import {useDemora,type Articulo} from '@/features/operaciones/Selectores';
import type {Producto} from '@/types/inventario';
import {PerfilClienteDian} from './PerfilClienteDian';
import {useOpcionesCarrito} from '@/hooks/useOpcionesCarrito';
import {enPractica,almacenamientoPestana} from '@/stores/pestanaEmpresa';
const almacenVenta = () => enPractica ? almacenamientoPestana() : window.localStorage;
import { EscanerBarras } from '@/components/busqueda/EscanerBarras';
import {useQuery} from '@tanstack/react-query';
import {apiClient} from '@/api/client';
import {useCalculoVenta} from '@/features/sicom/useCalculoVenta';
import {useAuthStore} from '@/stores/authStore';
import {useSicom,permitido} from '@/features/sicom/api';
import {useCrearCliente} from '@/hooks/usePos';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Search, Trash2, ShoppingCart, Loader2, Plus, ImageOff, Tag, FileText, Wrench, Package2, XCircle } from 'lucide-react';
import { useProductos, useStockSucursal } from '@/hooks/useInventario';
import { useCombos } from '@/hooks/useCombos';
import { useClientes } from '@/hooks/usePos';
import { useCajaAbierta, useRegistrarVenta } from '@/hooks/usePos';
import { useTiposDescuento } from '@/hooks/useDescuentos';
import { useEmpresaDocumentos as useEmpresa } from '@/hooks/useEmpresaDocumentos';
import { usePosStore } from '@/stores/posStore';
import { getApiErrorMessage } from '@/api/errors';
import { EmptyState } from '@/components/ui/States';
import { abrirFactura,imprimirTrasVenta,enviarFacturaImpresora } from '@/lib/factura';
import type { MetodoPagoVenta, TipoDescuento, Venta } from '@/types/pos';

/** Un artículo que se puede vender: producto (con o sin inventario) o combo. */
interface ItemVendible {
  tipo: 'PRODUCTO' | 'COMBO';
  id: number;
  nombre: string;
  precioVenta: number;
  imagen: string | null;
  manejaInventario: boolean;
  codigoInterno: string;
  codigoBarras?:string|null;
  stock: number | null; // null = no aplica (servicio o combo)
  stockBajo: boolean;
}

interface LineaCarrito {
  tipo: 'PRODUCTO' | 'COMBO';
  itemId: number;
  nombre: string;
  cantidad: number;
  precioUnitario: number;
  precioAutorizado?:number;
  tipoDescuentoId: number | null;
}

interface LineaPago {
  metodoPago: MetodoPagoVenta;
  monto: string;
}

type ModoDescuento = 'NINGUNO' | 'LINEA' | 'FACTURA';

interface VentaEnProceso {
  carrito: LineaCarrito[];
  pagos: LineaPago[];
  clienteId: string;
  modoDescuento: ModoDescuento;
  tipoDescuentoFacturaId: number | null;
  facturarVenta: boolean;
  domicilio?:EntregaDomicilio|null;
}

function claveVentaEnProceso(sucursalId: number) {
  const s=useAuthStore.getState();
  return `pos-venta-en-proceso-${s.empresaId}-${s.usuarioId}-${sucursalId}`;
}

/** Solo para PREVISUALIZAR en pantalla — el backend siempre recalcula esto desde el
 *  catálogo real antes de guardar la venta, nunca confía en lo que se muestra aquí. */
function calcularDescuentoLinea(linea: LineaCarrito, catalogo: TipoDescuento[]): number {
  if (!linea.tipoDescuentoId) return 0;
  const td = catalogo.find((c) => c.id === linea.tipoDescuentoId);
  if (!td) return 0;
  const subtotalLinea = linea.cantidad * linea.precioUnitario;
  const monto = td.tipo === 'PORCENTAJE' ? (subtotalLinea * td.valor) / 100 : td.valor;
  return Math.min(monto, subtotalLinea);
}

export function VenderTab() {
  const {data:opcionesCarrito}=useOpcionesCarrito();
  const { sucursalId } = usePosStore();
  const { data: caja } = useCajaAbierta(sucursalId);
  const { data: combos } = useCombos();
  const { data: clientes } = useClientes();
  const { data: tiposDescuento } = useTiposDescuento();
  const empresaDocumento=useEmpresa();
  const empresa=empresaDocumento.data;
  const registrarVenta = useRegistrarVenta();
  const [formulaBase64,setFormulaBase64]=useState<string>();
  const [comprobantesAdicionales,setComprobantesAdicionales]=useState<{nombre:string;tipo:string;base64:string}[]>([]);
  const [cargandoAdjuntos,setCargandoAdjuntos]=useState(false);
  const [reservaId,setReservaId]=useState('');
  const {data:reservasComercio=[]}=useQuery({queryKey:['comercio-reservas'],queryFn:async()=>(await apiClient.get<{id:number;cliente_id:number;sucursal_id:number;estado_actual:string}[]>('/ventas/reservas')).data});
  const {data:sicomBase}=useSicom();
  const authMarketing=useAuthStore();
  const preciosRegla=useQuery({queryKey:['precios-autorizados',authMarketing.empresaId],queryFn:async()=>(await apiClient.get<{bloquearDisminucion:boolean;bloquearAumento:boolean}>('/opciones-carrito/precios')).data,refetchInterval:10000,retry:false});
  const fidelidadSucursal=useQuery({queryKey:['fidelizacion-sucursal',authMarketing.empresaId,authMarketing.usuarioId,sucursalId],enabled:!!sucursalId,queryFn:async()=>(await apiClient.get<import('@/features/sicom/api').SicomConfig>('/ventas/fidelizacion-sucursal',{params:{sucursalId}})).data,retry:false,refetchInterval:15000});
  const sicom=fidelidadSucursal.data??sicomBase;
  const [codigoCupon,setCodigoCupon]=useState(''),[mensajeCupon,setMensajeCupon]=useState('');
  async function aplicarCupon(){if(opcionesCarrito?.cuponFacturaInteligente!==true)return;try{const r=await apiClient.get<{descuento_id:number;aplica_a:string;productos:number[]}>('/ventas/cupon-marketing',{params:{codigo:codigoCupon.trim(),sucursalId,clienteId:clienteId||undefined}});if(r.data.aplica_a==='FACTURA'){setModoDescuento('FACTURA');setTipoDescuentoFacturaId(r.data.descuento_id);}else{if(!carrito.some(l=>l.tipo==='PRODUCTO'&&r.data.productos.includes(l.itemId)))throw new Error('El carrito no contiene productos incluidos en este cupón.');setModoDescuento('LINEA');setCarrito(ls=>ls.map(l=>l.tipo==='PRODUCTO'&&r.data.productos.includes(l.itemId)?{...l,tipoDescuentoId:r.data.descuento_id}:l));}setPuntosCanje(0);setMensajeCupon('Cupón validado. El cálculo confirma sus condiciones y los mínimos de compra.');}catch(e){setMensajeCupon(e instanceof Error&&!('response' in e)?e.message:getApiErrorMessage(e));}}

  const crearCliente=useCrearCliente();
  const [registroRapido,setRegistroRapido]=useState(false);
  const [nombreRapido,setNombreRapido]=useState('');
  const [documentoRapido,setDocumentoRapido]=useState('');
  const [telefonoRapido,setTelefonoRapido]=useState('');
  const [puntosCanje,setPuntosCanje]=useState(0);
  async function registrarClienteRapido(){
    if(!nombreRapido.trim()||crearCliente.isPending)return;
    try{const c=await crearCliente.mutateAsync({nombre:nombreRapido.trim(),documento:documentoRapido.trim()||undefined,email:telefonoRapido.trim()||undefined});setClienteId(String(c.id));setRegistroRapido(false);setNombreRapido('');setDocumentoRapido('');setTelefonoRapido('');setError(null);}
    catch(e){setError(getApiErrorMessage(e,'No se pudo registrar el cliente'));}
  }

  const [busqueda, setBusqueda] = useState('');
  const textoCatalogo=useDemora(busqueda);const [paginaCatalogo,setPaginaCatalogo]=useState(0);const [conocidos,setConocidos]=useState<Record<number,Producto&{stockActual?:number;minimo?:number}>>({});
  useEffect(()=>setPaginaCatalogo(0),[textoCatalogo,sucursalId]);
  useEffect(()=>setConocidos({}),[sucursalId]);
  const catalogoRemoto=useQuery({queryKey:['pos-productos-paginados',authMarketing.empresaId,authMarketing.usuarioId,sucursalId,textoCatalogo,paginaCatalogo],enabled:!!sucursalId,retry:false,refetchInterval:15000,queryFn:async()=>(await apiClient.get<{contenido:Articulo[];hayMas:boolean}>('/productos/busqueda',{params:{q:textoCatalogo,sucursalId,pagina:paginaCatalogo,limite:30,tipo:"PRODUCTO"}})).data});
  const paginaProductos=useMemo(()=>(catalogoRemoto.data?.contenido??[]).map(p=>({id:p.id,nombre:p.nombre,codigoInterno:p.codigo_interno,codigoBarras:p.codigo_barras,descripcion:null,unidadMedida:p.unidad_medida,categoria:p.categoria,marca:p.marca,precioCompra:Number(p.precio_compra),precioVenta:Number(p.precio_venta),costoPromedio:Number(p.precio_compra),impuestoTipo:p.impuesto_tipo,impuestoTarifa:Number(p.impuesto_tarifa),manejaInventario:p.maneja_inventario,estado:true,imagen:p.imagen??null,presentaciones:p.presentaciones,stockActual:Number(p.stock),minimo:Number(p.minimo)})),[catalogoRemoto.data]);
  useEffect(()=>{setConocidos(v=>({...v,...Object.fromEntries(paginaProductos.map(p=>[p.id,p]))}));},[paginaProductos]);
  const productos=useMemo<Array<Producto&{stockActual?:number;minimo?:number}>>(()=>Object.values({...conocidos,...Object.fromEntries(paginaProductos.map(p=>[p.id,p]))}) as Array<Producto&{stockActual?:number;minimo?:number}>,[conocidos,paginaProductos]);
  const stockSucursal=useMemo(()=>productos.map(p=>({productoId:p.id,stockActual:p.stockActual??0,stockBajo:(p.stockActual??0)<=(p.minimo??0)})),[productos]);

  const [avisoStock, setAvisoStock] = useState<{productoId:number; sede:number|null; texto:string; consultar:boolean}|null>(null);
  const disponibilidad = useQuery({
    queryKey: ['disponibilidad-venta', sucursalId, avisoStock?.productoId],
    enabled: Boolean(avisoStock?.consultar && sucursalId && avisoStock.sede === sucursalId),
    queryFn: async () => (await apiClient.get<Array<string | { sucursal: string; cantidadDisponible: number; estado: 'DISPONIBLE' | 'AGOTADO' }>>(`/sicom/disponibilidad/${avisoStock!.productoId}`, {params:{sucursalId, detalle:true}})).data,
    retry:false,
  });
  const busquedaInputRef = useRef<HTMLInputElement>(null);
  const [carrito, setCarrito] = useState<LineaCarrito[]>([]);
  const [pagos, setPagos] = useState<LineaPago[]>([{ metodoPago: 'EFECTIVO', monto: '' }]);
  const [clienteId, setClienteId] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [terminalN3,setTerminalN3]=useState(''),[cobroN3,setCobroN3]=useState<string|null>(null);
  const [ventaExitosa, setVentaExitosa] = useState<string | null>(null);
  const [ultimaVenta, setUltimaVenta] = useState<Venta | null>(null);

  const [modoDescuento, setModoDescuento] = useState<ModoDescuento>('NINGUNO');
  const [tipoDescuentoFacturaId, setTipoDescuentoFacturaId] = useState<number | null>(null);
  const [facturarVenta, setFacturarVenta] = useState(true);
  const permisoDomicilio=authMarketing.permisos.includes('DOMICILIOS_ASIGNAR')||authMarketing.esSuperadmin;
  const [domicilio,setDomicilio]=useState<EntregaDomicilio|null>(null);
  const {data:repartidores,isError:errorRepartidores}=useRepartidores(sucursalId,permisoDomicilio&&!!domicilio);
  useEffect(()=>{setDomicilio(null)},[sucursalId]);
  const dianContexto=useQuery({queryKey:['dian-contexto',authMarketing.empresaId],queryFn:async()=>(await apiClient.get<{activa:boolean;ambiente:string;obligatoria:boolean}>('/ventas/facturacion-contexto')).data,retry:false,refetchInterval:15000});
  const [recuperada, setRecuperada] = useState(false);
  const restauradoRef = useRef(false);

  // Recuperación automática: si había una venta en proceso en esta sucursal (se cambió de
  // pantalla, se recargó la página, etc.), se restaura sola al volver al POS.
  useEffect(() => {
    if (!sucursalId || restauradoRef.current) return;
    restauradoRef.current = true;
    try {
      const guardado = almacenVenta().getItem(claveVentaEnProceso(sucursalId));
      if (guardado) {
        const datos: VentaEnProceso = JSON.parse(guardado);
        if (datos.carrito?.length > 0) {
          setCarrito(datos.carrito);
          setPagos(datos.pagos ?? [{ metodoPago: 'EFECTIVO', monto: '' }]);
          setClienteId(datos.clienteId ?? '');
          setModoDescuento(datos.modoDescuento ?? 'NINGUNO');
          setTipoDescuentoFacturaId(datos.tipoDescuentoFacturaId ?? null);
          setFacturarVenta(datos.facturarVenta ?? true);
          setDomicilio(datos.domicilio??null);
          setRecuperada(true);
        }
      }
    } catch {
      // localStorage no disponible o dato corrupto — se ignora, simplemente no se restaura nada
    }
  }, [sucursalId]);

  // Persistencia automática: cada cambio en la venta en proceso se guarda de inmediato.
  useEffect(() => {
    if (!sucursalId || !restauradoRef.current) return;
    try {
      if (carrito.length === 0) {
        almacenVenta().removeItem(claveVentaEnProceso(sucursalId));
      } else {
        const datos: VentaEnProceso = { carrito, pagos, clienteId, modoDescuento, tipoDescuentoFacturaId, facturarVenta, domicilio };
        almacenVenta().setItem(claveVentaEnProceso(sucursalId), JSON.stringify(datos));
      }
    } catch {
      // si el navegador bloquea localStorage, simplemente no persiste — no rompe la venta actual
    }
  }, [sucursalId, carrito, pagos, clienteId, modoDescuento, tipoDescuentoFacturaId, facturarVenta, domicilio]);

  function cancelarVenta() {
    setDomicilio(null);
    setCarrito([]);
    setPagos([{ metodoPago: 'EFECTIVO', monto: '' }]);
    setClienteId('');
    cambiarModoDescuento('NINGUNO');
    setError(null);
    setRecuperada(false);
    if (sucursalId) almacenVenta().removeItem(claveVentaEnProceso(sucursalId));
  }

  const catalogo = tiposDescuento ?? [];
  const opcionesLinea = useMemo(
    () => catalogo.filter((t) => t.vigente && (t.aplicaA === 'LINEA' || t.aplicaA === 'AMBOS')),
    [catalogo]
  );
  const opcionesFactura = useMemo(
    () => catalogo.filter((t) => t.vigente && (t.aplicaA === 'FACTURA' || t.aplicaA === 'AMBOS')),
    [catalogo]
  );

  // Productos y combos activos, unidos en una sola lista vendible.
  const stockPorProducto = useMemo(() => {
    const mapa = new Map<number, { stock: number; bajo: boolean }>();
    for (const s of stockSucursal ?? []) {
      mapa.set(s.productoId, { stock: s.stockActual, bajo: s.stockBajo });
    }
    return mapa;
  }, [stockSucursal]);

  const itemsVendibles = useMemo<ItemVendible[]>(() => {
    const productosItems: ItemVendible[] = (paginaProductos ?? [])
      .filter((p) => p.estado)
      .map((p) => {
        const stockInfo = p.manejaInventario ? stockPorProducto.get(p.id) : undefined;
        return {
          tipo: 'PRODUCTO',
          id: p.id,
          nombre: p.nombre,
          precioVenta: p.precioVenta,
          imagen: p.imagen,
          manejaInventario: p.manejaInventario,
          codigoInterno: p.codigoInterno,
          codigoBarras:p.codigoBarras,
          stock: p.manejaInventario && stockSucursal ? (stockInfo?.stock ?? 0) : null,
          stockBajo: stockInfo?.bajo ?? false,
        };
      });
    const combosItems: ItemVendible[] = (combos ?? [])
      .filter((c) => c.estado)
      .map((c) => ({
        tipo: 'COMBO',
        id: c.id,
        nombre: c.nombre,
        precioVenta: c.precioVenta,
        imagen: c.imagen ?? null,
        manejaInventario: false,
        codigoInterno: c.codigo,
        stock: null,
        stockBajo: false,
      }));
    return [...productosItems, ...combosItems];
  }, [paginaProductos, combos, stockPorProducto, stockSucursal]);

  const itemsVisibles = useMemo(() => {
    if (!busqueda.trim()) return itemsVendibles;
    const term = busqueda.toLowerCase();
    return itemsVendibles.filter(i=>i.tipo==='PRODUCTO'||i.nombre.toLowerCase().includes(term)||i.codigoInterno.toLowerCase().includes(term)||(i.codigoBarras?.toLowerCase().includes(term)??false));
  }, [itemsVendibles, busqueda]);

  const valorCanje=sicom?.fidelizacion_activa && clienteId && modoDescuento==='NINGUNO'?puntosCanje*Number(sicom.valor_punto):0;
  const calculo=useCalculoVenta({sucursalId,
    detalles:carrito.map(l=>({productoId:l.tipo==='PRODUCTO'?l.itemId:null,comboId:l.tipo==='COMBO'?l.itemId:null,cantidad:l.cantidad,precioUnitario:l.precioUnitario,tipoDescuentoId:modoDescuento==='LINEA'?l.tipoDescuentoId:null})),
    tipoDescuentoFacturaId:modoDescuento==='FACTURA'?tipoDescuentoFacturaId:null,
    clienteId:clienteId?Number(clienteId):null,puntosCanjear:valorCanje>0?puntosCanje:0
  },!!sicom);
  const subtotal=calculo.data?.subtotal??0;
  const descuentoTotal=calculo.data?.descuento??0;
  const total=calculo.data?.total??0;

  const totalPagos = pagos.reduce((acc, p) => acc + (Number(p.monto) || 0), 0);
  const totalNoEfectivo = pagos
    .filter((p) => p.metodoPago !== 'EFECTIVO')
    .reduce((acc, p) => acc + (Number(p.monto) || 0), 0);
  const cambio = Math.max(0, totalPagos - total);
  const requiereCredito = pagos.some((p) => p.metodoPago === 'CREDITO');

  function agregarItem(item: ItemVendible,cantidadAgregar=1) {
    const enCarrito = carrito.find(l => l.tipo === item.tipo && l.itemId === item.id)?.cantidad ?? 0;
    if (item.manejaInventario && (item.stock === null || sumarCantidades(enCarrito, cantidadAgregar) > item.stock)) {
      setAvisoStock({productoId:item.id,sede:sucursalId,consultar:item.tipo === 'PRODUCTO' && item.stock !== null,
        texto:item.stock === null ? 'Selecciona una sucursal y espera a que cargue el stock.' : `${item.nombre}: no hay existencias suficientes en esta sucursal.`});
      return false;
    }
    setAvisoStock(null);
    setCarrito((prev) => {
      const existente = prev.find((l) => l.tipo === item.tipo && l.itemId === item.id);
      if (existente) {
        return prev.map((l) =>
          l.tipo === item.tipo && l.itemId === item.id ? { ...l, cantidad: sumarCantidades(l.cantidad, cantidadAgregar) } : l
        );
      }
      return [
        ...prev,
        { tipo: item.tipo, itemId: item.id, nombre: item.nombre, cantidad: cantidadAgregar, precioUnitario: item.precioVenta, precioAutorizado:item.precioVenta, tipoDescuentoId: null },
      ];
    });
    return true;
  }

  /** Con un lector de código de barras (o al escribir un código exacto y dar Enter), si
   *  la búsqueda deja un solo artículo visible, se agrega directo sin soltar el teclado. */
  function manejarEnterBusqueda(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key !== 'Enter' || itemsVisibles.length !== 1) return;
    const item=itemsVisibles[0];
    const presentacion=item.tipo==='PRODUCTO'?productos?.find(p=>p.id===item.id)?.presentaciones?.find(p=>p.codigo_barras===busqueda.trim()):undefined;
    if (agregarItem(item,presentacion?.unidades??1)) setBusqueda('');
    busquedaInputRef.current?.focus();
  }

  function sumarCantidades(a:number,b:number) {
    return (Math.round(a*100)+Math.round(b*100))/100;
  }

  function actualizarCantidad(tipo: 'PRODUCTO' | 'COMBO', itemId: number, cantidad: number) {
    setCarrito((prev) => prev.map((l) => (l.tipo === tipo && l.itemId === itemId ? { ...l, cantidad } : l)));
  }

  function actualizarDescuentoLinea(tipo: 'PRODUCTO' | 'COMBO', itemId: number, tipoDescuentoId: number | null) {
    setCarrito((prev) => prev.map((l) => (l.tipo === tipo && l.itemId === itemId ? { ...l, tipoDescuentoId } : l)));
  }

  function quitarLinea(tipo: 'PRODUCTO' | 'COMBO', itemId: number) {
    setCarrito((prev) => prev.filter((l) => !(l.tipo === tipo && l.itemId === itemId)));
  }

  function actualizarPago(index: number, cambios: Partial<LineaPago>) {
    setPagos((prev) => prev.map((p, i) => (i === index ? { ...p, ...cambios } : p)));
  }

  function agregarLineaPago() {
    setPagos((prev) => [...prev, { metodoPago: 'EFECTIVO', monto: '' }]);
  }

  function quitarLineaPago(index: number) {
    setPagos((prev) => prev.filter((_, i) => i !== index));
  }

  function completarPagoRestante(index: number) {
    const restante = total - (totalPagos - (Number(pagos[index].monto) || 0));
    actualizarPago(index, { monto: restante > 0 ? String(restante) : '0' });
  }

  function cambiarModoDescuento(modo: ModoDescuento) {
    setPuntosCanje(0);
    setModoDescuento(modo);
    if (modo !== 'LINEA') {
      setCarrito((prev) => prev.map((l) => ({ ...l, tipoDescuentoId: null })));
    }
    if (modo !== 'FACTURA') {
      setTipoDescuentoFacturaId(null);
    }
  }

  async function confirmarVenta() {
    if(cargandoAdjuntos){setError("Espera a que terminen de cargar los comprobantes");return;}
    setError(null);
    setVentaExitosa(null);
    if (!caja || caja.cierrePendiente || carrito.length === 0 || !sucursalId || registrarVenta.isPending) return;
    if(domicilio&&(!permisoDomicilio||!repartidores?.some(r=>r.id===domicilio.repartidorId)||!domicilio.nombre.trim()||!domicilio.direccion.trim()||!domicilio.telefono.trim())){setError('Completa los datos y selecciona un domiciliario activo de esta sucursal');return;}
    if (!permitido(sicom,'VENDER')) {setError('El administrador no ha habilitado la venta');return;}
    if(!calculo.data||calculo.isFetching||calculo.isError){setError('Espera a que termine el cálculo de la venta');return;}
    if(total<=0){setError('La venta debe tener un total positivo');return;}

    if (empresa?.confirmarAntesDeVenta) {
      const confirmado = window.confirm(`¿Confirmar esta venta por $${total.toLocaleString('es-CO')}?`);
      if (!confirmado) return;
    }

    if (totalNoEfectivo > total + 0.001) {
      setError('El pago con tarjeta, transferencia o crédito no puede superar el total de la venta');
      return;
    }
    if (totalPagos + 0.001 < total) {
      setError(
        `Faltan $${(total - totalPagos).toLocaleString('es-CO')} por pagar del total ($${total.toLocaleString('es-CO')})`
      );
      return;
    }
    if (requiereCredito && !clienteId) {
      setError('Selecciona un cliente para ventas con abono a crédito');
      return;
    }

    if(terminalN3&&opcionesCarrito?.datafono!==true){setError('El datáfono ya no está habilitado. Actualiza el carrito y selecciona de nuevo el medio de pago antes de continuar.');return;}
    try {
      const payload = {
        sucursalId,
        cajaSesionId: caja.id,
        clienteId: clienteId ? Number(clienteId) : undefined,
        detalles: carrito.map((l) => ({
          productoId: l.tipo === 'PRODUCTO' ? l.itemId : undefined,
          comboId: l.tipo === 'COMBO' ? l.itemId : undefined,
          cantidad: l.cantidad,
          precioUnitario: l.precioUnitario,
          tipoDescuentoId: modoDescuento === 'LINEA' ? l.tipoDescuentoId : undefined,
        })),
        pagos: pagos.map((p) => ({ metodoPago: p.metodoPago, monto: Number(p.monto) || 0 })),
        tipoDescuentoFacturaId: modoDescuento === 'FACTURA' ? tipoDescuentoFacturaId : undefined,
        facturar: facturarVenta,
        domicilio: domicilio??undefined,
        totalEsperado:total,
        comprobantesAdicionales:opcionesCarrito?.comprobantes===false?undefined:comprobantesAdicionales,
        formulaBase64:opcionesCarrito?.formula===false?undefined:formulaBase64,
        reservaId:opcionesCarrito?.reserva===false?undefined:(reservaId?Number(reservaId):undefined),
        puntosCanjear: valorCanje>0?puntosCanje:0,
      };
      const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(payload)));
      const firma=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
      const claveLocal=claveVentaEnProceso(sucursalId)+'-operacion';
      const previa=JSON.parse(almacenVenta().getItem(claveLocal)||'null') as {firma:string;clave:string}|null;
      const clave=previa?.firma===firma?previa.clave:crypto.randomUUID();
      almacenVenta().setItem(claveLocal,JSON.stringify({firma,clave}));
      if(terminalN3&&opcionesCarrito?.datafono===true){await apiClient.post('/ventas/cobros-integrados',{clave,terminalId:Number(terminalN3),tipo:'VENTA',payload:{...payload,claveOperacion:clave}});setCobroN3(clave);return;}
      const venta = await registrarVenta.mutateAsync({...payload,claveOperacion:clave});
      almacenVenta().removeItem(claveLocal);
      setFormulaBase64(undefined);
      setReservaId('');
      setComprobantesAdicionales([]);
      const mensajeCambio = venta.cambio > 0 ? ` — vuelto: $${venta.cambio.toLocaleString('es-CO')}` : '';
      setVentaExitosa(`Venta ${venta.numero} registrada por $${venta.total.toLocaleString('es-CO')}${mensajeCambio}`);
      setUltimaVenta(venta);
      setDomicilio(null);
      if(empresa)void imprimirTrasVenta(venta,empresa);
      setCarrito([]);
      setClienteId('');
      setPuntosCanje(0);
      setPagos([{ metodoPago: 'EFECTIVO', monto: '' }]);
      cambiarModoDescuento('NINGUNO');
      setRecuperada(false);
      if (sucursalId) almacenVenta().removeItem(claveVentaEnProceso(sucursalId));
      busquedaInputRef.current?.focus();
    } catch (err) {
      setError(getApiErrorMessage(err, 'No se pudo registrar la venta'));
    }
  }

  if(cobroN3)return <CobroPendienteN3 id={cobroN3} alVolver={()=>{setCobroN3(null);if(sucursalId)almacenVenta().removeItem(claveVentaEnProceso(sucursalId)+'-operacion')}} alRegistrar={venta=>{setCobroN3(null);if(sucursalId)almacenVenta().removeItem(claveVentaEnProceso(sucursalId)+'-operacion');setCarrito([]);setDomicilio(null);setUltimaVenta(venta);setVentaExitosa(`Pago confirmado y venta ${venta.numero} registrada`);if(empresa)void imprimirTrasVenta(venta,empresa);}}/>;
  if (!sucursalId) {
    return <EmptyState title="Selecciona una sucursal arriba para empezar" />;
  }

  if (caja?.cierrePendiente) {
    return <EmptyState title="Cierre de jornada pendiente"
      description="Cierra esta caja y abre una sesión nueva antes de vender. Puedes seguir trabajando en otra caja abierta hoy." />;
  }

  if (!caja) {
    return (
      <EmptyState
        title="No hay una caja abierta en esta sucursal"
        description="Ábrela desde el botón de arriba antes de registrar ventas."
      />
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_380px]">
      {/* Catálogo: productos, servicios y combos en una sola cuadrícula visual */}
      <div>
        <div className="relative mb-4">
          <Search size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-300" />
          <input
            ref={busquedaInputRef}
            autoFocus
            className="input pl-10 pr-12"
            placeholder="Escanea o escribe un código, o busca por nombre…"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            onKeyDown={manejarEnterBusqueda}
          />
          <div className="absolute right-1 top-1/2 -translate-y-1/2">
            <EscanerBarras alLeer={codigo => { setBusqueda(codigo); setAvisoStock(null); busquedaInputRef.current?.focus(); }} />
          </div>
        </div>
        <div className="mb-3 flex gap-2 text-xs"><button className="rounded border px-2 py-1" disabled={paginaCatalogo===0} onClick={()=>setPaginaCatalogo(p=>p-1)}>Anterior</button><button className="rounded border px-2 py-1" disabled={!catalogoRemoto.data?.hayMas} onClick={()=>setPaginaCatalogo(p=>p+1)}>Más productos</button>{catalogoRemoto.isFetching&&<span>Buscando…</span>}{catalogoRemoto.isError&&<span role="alert">{getApiErrorMessage(catalogoRemoto.error)}</span>}</div>
        {avisoStock?.sede === sucursalId && avisoStock && <div role="status" className="mb-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm">
          {avisoStock.texto}
          {avisoStock.consultar && disponibilidad.isFetching && <p>Consultando existencias en otras sucursales…</p>}
          {avisoStock.consultar && disponibilidad.isError && <p>No se pudo consultar el inventario de otras sucursales.</p>}
          {avisoStock.consultar && !disponibilidad.isFetching && !disponibilidad.isError && disponibilidad.data && (
            disponibilidad.data.length ? <ul className="mt-1 list-disc pl-5">
              {disponibilidad.data.map((fila, i) => typeof fila === 'string'
                ? <li key={i}>{fila} — Disponible; cantidad sin informar</li>
                : <li key={i}>{fila.sucursal} — {fila.cantidadDisponible.toLocaleString('es-CO', { maximumFractionDigits: 20 })} · {fila.estado === 'DISPONIBLE' ? 'Disponible' : 'Agotado'}</li>)}
            </ul> : <p>Sin existencias registradas en otras sucursales.</p>
          )}
        </div>}

        {itemsVisibles.length > 0 ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
            {itemsVisibles.map((item) => (
              <button
                key={`${item.tipo}-${item.id}`}
                onClick={() => {
                  agregarItem(item);
                  busquedaInputRef.current?.focus();
                }}
                className="group rounded-xl border border-ink-100 bg-white p-2 text-left shadow-card transition-all hover:border-ink-300 hover:shadow-md"
              >
                <div className="aspect-square w-full overflow-hidden rounded-lg bg-ink-50">
                  {item.imagen ? (
                    <FotoCatalogo
                      src={item.imagen}
                      alt={item.nombre}
                      className="h-full w-full object-cover transition-transform group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-ink-300">
                      {item.tipo === 'COMBO' ? (
                        <Package2 size={28} />
                      ) : item.manejaInventario ? (
                        <ImageOff size={28} />
                      ) : (
                        <Wrench size={28} />
                      )}
                    </div>
                  )}
                </div>
                <p className="mt-2 truncate text-sm font-medium text-ink-800">
                  {item.nombre}
                  {item.tipo === 'COMBO' && (
                    <span className="ml-1.5 rounded-full bg-violet-50 px-1.5 py-0.5 text-[10px] font-medium text-violet-700">
                      Combo
                    </span>
                  )}
                  {item.tipo === 'PRODUCTO' && !item.manejaInventario && (
                    <span className="ml-1.5 rounded-full bg-sky-50 px-1.5 py-0.5 text-[10px] font-medium text-sky-700">
                      Servicio
                    </span>
                  )}
                </p>
                <p className="text-sm font-semibold text-ink-600">${item.precioVenta.toLocaleString('es-CO')}</p>
                {item.stock !== null && (
                  <p
                    className={`mt-0.5 text-[11px] font-medium ${
                      item.stock <= 0 ? 'text-danger-500' : item.stockBajo ? 'text-amber-600' : 'text-ink-400'
                    }`}
                  >
                    {item.stock <= 0 ? 'Agotado' : `Stock: ${item.stock}`}
                  </p>
                )}
              </button>
            ))}
          </div>
        ) : (
          <EmptyState
            title={busqueda ? 'Sin resultados' : 'Sin productos'}
            description={busqueda ? 'Prueba con otro nombre o código.' : 'Crea productos en Inventario para verlos aquí.'}
          />
        )}
      </div>

      {/* Carrito */}
      <div className="rounded-xl border border-ink-100 bg-white p-4 shadow-card">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="flex items-center gap-2 font-display text-base font-semibold text-ink-800">
            <ShoppingCart size={18} />
            Carrito
            <span className="ml-2 inline-flex gap-1 text-xs" aria-label="Tipo de documento"><button type="button" disabled={!dianContexto.data} aria-pressed={!facturarVenta||!dianContexto.data?.activa} onClick={()=>setFacturarVenta(false)} className={`rounded border px-2 py-1 ${!facturarVenta||!dianContexto.data?.activa?'bg-ink-800 text-white':''}`} title="Comprobante interno POS; consecutivo propio y sin envío DIAN">POS</button><button type="button" disabled={!dianContexto.data?.activa} aria-pressed={!!dianContexto.data?.activa&&facturarVenta} onClick={()=>setFacturarVenta(true)} className={`rounded border px-2 py-1 ${dianContexto.data?.activa&&facturarVenta?'bg-ink-800 text-white':''}`} title="Emite con la resolución electrónica configurada">Factura electrónica{dianContexto.data?.activa?` · ${dianContexto.data.ambiente==='PRODUCCION'?'Producción':'Pruebas'}`:''}</button></span>
          </h3>
          {carrito.length > 0 && (
            <button
              onClick={cancelarVenta}
              title="Cancelar venta y vaciar el carrito"
              className="flex items-center gap-1 text-xs font-medium text-ink-400 hover:text-danger-500"
            >
              <XCircle size={14} />
              Cancelar venta
            </button>
          )}
        </div>

        {recuperada && (
          <div className="mb-3 rounded-lg bg-sky-50 px-3 py-2 text-xs text-sky-700">
            Recuperamos la venta que tenías en proceso en esta sucursal.
          </div>
        )}

        <div className="max-h-64 space-y-3 overflow-y-auto">
          {carrito.map((l,indice) => (
            <div key={`${l.tipo}-${l.itemId}`} className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm">
                <div className="flex-1">
                  <p className="font-medium text-ink-800">
                    {l.nombre}
                    {l.tipo === 'COMBO' && <span className="ml-1 text-[10px] text-violet-600">(combo)</span>}
                  </p>
                  <p className="text-xs text-ink-400">
                    {calculo.data?.tributos?.[indice]?.length!==undefined&&calculo.data.tributos[indice].length>1&&calculo.data.tributos[indice].map(t=><span className="block" key={t.tipo}>{t.tipo} {t.tarifa}% · ${t.valor.toLocaleString('es-CO')}</span>)}
                    {calculo.data?.detalles[indice]&&calculo.data.modoImpuesto!=='DESACTIVADO'&&<span className="block">{calculo.data.detalles[indice].tipo} {calculo.data.detalles[indice].tarifa}% · Impuesto ${calculo.data.detalles[indice].impuesto.toLocaleString('es-CO')}</span>}
                    ${l.precioUnitario.toLocaleString('es-CO')} c/u
                    {permitido(sicom,'MODIFICAR_PRECIO')&&<span className="block mt-1">Precio autorizado<input aria-label={`Precio de ${l.nombre}`} type="number" min="0.01" step="0.01" className="input w-28" value={l.precioUnitario} disabled={!preciosRegla.data||(preciosRegla.data.bloquearDisminucion&&preciosRegla.data.bloquearAumento)} onChange={e=>{const n=Number(e.target.value),base=l.precioAutorizado??(l.tipo==='PRODUCTO'?productos?.find(p=>p.id===l.itemId)?.precioVenta:combos?.find(p=>p.id===l.itemId)?.precioVenta);if(base===undefined)return;if((preciosRegla.data?.bloquearDisminucion&&n<base)||(preciosRegla.data?.bloquearAumento&&n>base)){setError('La configuración de la empresa bloquea este cambio manual del precio autorizado');return;}setCarrito(prev=>prev.map(x=>x.tipo===l.tipo&&x.itemId===l.itemId?{...x,precioUnitario:n}:x));}}/></span>}
                    {l.tipo === 'PRODUCTO' &&
                      stockPorProducto.has(l.itemId) &&
                      (() => {
                        const s = stockPorProducto.get(l.itemId)!;
                        return (
                          <span className={`ml-2 ${s.stock < l.cantidad ? 'font-medium text-danger-500' : ''}`}>
                            (stock: {s.stock})
                          </span>
                        );
                      })()}
                  </p>
                </div>
                <input
                  type="number"
                  min={0.01}
                  step={0.01}
                  aria-label={`Cantidad de ${l.nombre}`}
                  value={l.cantidad}
                  onChange={(e) => actualizarCantidad(l.tipo, l.itemId, Number(e.target.value))}
                  className="w-16 rounded-lg border border-ink-200 px-2 py-1 text-center text-sm"
                />
                <span className="w-20 text-right font-medium text-ink-700">
                  ${(calculo.data?.detalles[indice]?.total??0).toLocaleString('es-CO')}
                </span>
                <button aria-label={`Retirar ${l.nombre}`} onClick={() => quitarLinea(l.tipo, l.itemId)} className="text-ink-300 hover:text-danger-500">
                  <Trash2 size={16} />
                </button>
              </div>

              {l.tipo==='PRODUCTO'&&(productos?.find(p=>p.id===l.itemId)?.presentaciones?.length??0)>0&&<label className="text-xs">Añadir una presentación<select className="input" value="" onChange={e=>{const p=productos?.find(p=>p.id===l.itemId)?.presentaciones?.find(x=>x.id===Number(e.target.value));if(p)actualizarCantidad(l.tipo,l.itemId,sumarCantidades(l.cantidad,p.unidades));}}><option value="">Selecciona presentación (cantidad en unidades base)</option>{productos?.find(p=>p.id===l.itemId)?.presentaciones?.map(p=><option key={p.id} value={p.id}>{p.nombre} · {p.unidades} unidades · ${(p.unidades*l.precioUnitario).toLocaleString('es-CO')}</option>)}</select></label>}
              {modoDescuento === 'LINEA' && (
                <div className="flex items-center gap-2 pl-1">
                  <Tag size={12} className="text-ink-300 shrink-0" />
                  <select
                    className="input flex-1 py-1 text-xs"
                    value={l.tipoDescuentoId ?? ''}
                    onChange={(e) =>
                      actualizarDescuentoLinea(l.tipo, l.itemId, e.target.value ? Number(e.target.value) : null)
                    }
                  >
                    <option value="">Sin descuento</option>
                    {opcionesLinea.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.nombre} ({t.tipo === 'PORCENTAJE' ? `${t.valor}%` : `$${t.valor.toLocaleString('es-CO')}`})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Selector de modo de descuento — por producto o por factura, nunca ambos */}
        <div className="mt-4 border-t border-ink-100 pt-3">
          <div className="mb-2 flex gap-1 rounded-lg bg-ink-50 p-1 text-xs font-medium">
            {(['NINGUNO', 'LINEA', 'FACTURA'] as ModoDescuento[]).filter(m=>m==='NINGUNO'||permitido(sicom,'DESCUENTOS')).map((modo) => (
              <button
                key={modo}
                onClick={() => cambiarModoDescuento(modo)}
                className={`flex-1 rounded-md py-1.5 transition-colors ${
                  modoDescuento === modo ? 'bg-white text-ink-800 shadow-sm' : 'text-ink-400 hover:text-ink-600'
                }`}
              >
                {modo === 'NINGUNO' ? 'Sin descuento' : modo === 'LINEA' ? 'Por producto' : 'De factura'}
              </button>
            ))}
          </div>

          {modoDescuento === 'FACTURA' && (
            <div className="mb-3 flex items-center gap-2">
              <Tag size={14} className="text-ink-400 shrink-0" />
              <select
                className="input flex-1"
                value={tipoDescuentoFacturaId ?? ''}
                onChange={(e) => setTipoDescuentoFacturaId(e.target.value ? Number(e.target.value) : null)}
              >
                <option value="">Selecciona un descuento…</option>
                {opcionesFactura.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nombre} ({t.tipo === 'PORCENTAJE' ? `${t.valor}%` : `$${t.valor.toLocaleString('es-CO')}`})
                  </option>
                ))}
              </select>
            </div>
          )}

          {modoDescuento !== 'NINGUNO' &&
            ((modoDescuento === 'LINEA' && opcionesLinea.length === 0) ||
              (modoDescuento === 'FACTURA' && opcionesFactura.length === 0)) && (
              <p className="mb-3 text-xs text-amber-600">
                No hay descuentos configurados para este tipo. Pídele a un administrador que los cree en "Descuentos".
              </p>
            )}

          {calculo.data?.alertas?.map((a,i)=><p key={i} role="alert" className="text-sm text-amber-700">{a}</p>)}
          {calculo.isFetching&&<p role="status" className="text-sm">Calculando total…</p>}
          <CuponFacturaInteligenteCarrito habilitado={opcionesCarrito?.cuponFacturaInteligente} codigo={codigoCupon} mensaje={mensajeCupon} onCodigo={setCodigoCupon} onAplicar={()=>void aplicarCupon()}/>
          {calculo.isError&&<p role="alert" className="text-sm text-danger-600">{getApiErrorMessage(calculo.error,'No se pudo calcular la venta')}</p>}
          <div className="space-y-1 text-sm">
            <div className="flex items-center justify-between text-ink-500">
              <span>Subtotal</span>
              <span>${subtotal.toLocaleString('es-CO')}</span>
            </div>
            {descuentoTotal > 0 && (
              <div className="flex items-center justify-between text-success-600">
                <span>Descuento</span>
                <span>-${descuentoTotal.toLocaleString('es-CO')}</span>
              </div>
            )}
            {calculo.data&&calculo.data.modoImpuesto!=='DESACTIVADO'&&<><div className="flex justify-between"><span>Base neta</span><span>${calculo.data.baseImponible.toLocaleString('es-CO')}</span></div><div className="flex justify-between"><span>Impuestos {calculo.data.modoImpuesto==='INCLUIDO'?'incluidos':'adicionales'}</span><span>${calculo.data.impuestos.toLocaleString('es-CO')}</span></div></>}
            <div className="flex items-center justify-between text-base font-semibold text-ink-800">
              <span>Total</span>
              <span>${total.toLocaleString('es-CO')}</span>
            </div>
          </div>
        </div>

        <div className="mt-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-600">Pagos</span>
            <button
              onClick={agregarLineaPago}
              className="flex items-center gap-1 text-xs font-medium text-ink-600 hover:text-ink-900"
            >
              <Plus size={14} />
              Dividir pago
            </button>
          </div>

          <SelectorTerminalN3 sucursalId={sucursalId} value={terminalN3} onChange={setTerminalN3} onRecuperar={setCobroN3}/>
          {pagos.map((p, i) => (
            <div key={i} className="flex items-center gap-2">
              <select
                className="input"
                value={p.metodoPago}
                onChange={(e) => actualizarPago(i, { metodoPago: e.target.value as MetodoPagoVenta })}
              >
                <option value="EFECTIVO">Efectivo</option>
                <option value="TARJETA">Tarjeta</option>
                <option value="TRANSFERENCIA">Transferencia</option>
                <option value="CREDITO">Crédito</option>
              </select>
              <input
                type="number"
                className="input w-28"
                placeholder="Monto"
                value={p.monto}
                onChange={(e) => actualizarPago(i, { monto: e.target.value })}
              />
              <button
                onClick={() => completarPagoRestante(i)}
                title="Completar con el restante"
                className="whitespace-nowrap text-xs text-ink-400 hover:text-ink-700"
              >
                todo
              </button>
              {pagos.length > 1 && (
                <button onClick={() => quitarLineaPago(i)} className="text-ink-300 hover:text-danger-500">
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          ))}

          <p className="text-xs text-ink-400">
            Pagado: ${totalPagos.toLocaleString('es-CO')} de ${total.toLocaleString('es-CO')}
          </p>

          {cambio > 0 && (
            <div className="flex items-center justify-between rounded-lg bg-amber-50 px-3 py-2 text-sm font-medium text-amber-700">
              <span>Cambio a devolver</span>
              <span>${cambio.toLocaleString('es-CO')}</span>
            </div>
          )}

          <div className="space-y-2 pt-2">
            <label className="block text-xs font-medium">Cliente {requiereCredito?'(obligatorio para crédito)':'(opcional)'}
              <select className="input mt-1" value={clienteId} onChange={e=>{setClienteId(e.target.value);setPuntosCanje(0);}}>
                <option value="">Consumidor final / sin cliente</option>
                {clientes?.map(c=><option key={c.id} value={c.id}>{c.nombre}{sicom?.fidelizacion_activa?` · ${c.puntosFidelizacion??0} puntos`:''}</option>)}
              </select>
            </label>
            {permitido(sicom,'REGISTRAR_CLIENTE')&&<button className="text-sm text-blue-700" onClick={()=>setRegistroRapido(!registroRapido)}>+ Registrar cliente rápidamente</button>}
            {opcionesCarrito?.comprobantes!==false&&<label className="block text-sm my-3">Comprobantes adicionales (opcionales, máximo 3)
              <input type="file" multiple accept="application/pdf,image/png,image/jpeg" disabled={cargandoAdjuntos} onChange={async e=>{
                const archivos=Array.from(e.target.files??[]);
                if(archivos.length>3||archivos.some(a=>a.size>5*1024*1024)){setError('Máximo 3 archivos de hasta 5 MB cada uno');e.target.value='';return;}
                setCargandoAdjuntos(true);
                try{const nuevos=await Promise.all(archivos.map(a=>new Promise<{nombre:string;tipo:string;base64:string}>((resolve,reject)=>{const r=new FileReader();r.onerror=reject;r.onload=()=>resolve({nombre:a.name,tipo:a.type,base64:String(r.result).split(',')[1]});r.readAsDataURL(a);})));setComprobantesAdicionales(nuevos);}
                catch{setError('No se pudieron leer los comprobantes');}finally{setCargandoAdjuntos(false);}
              }}/><span className="text-xs text-ink-400">{cargandoAdjuntos?'Leyendo archivos…':comprobantesAdicionales.map(a=>a.nombre).join(', ')}</span></label>}
            {opcionesCarrito?.reserva!==false&&<label className="block text-sm">Reserva del cliente<select className="input" value={reservaId} onChange={e=>setReservaId(e.target.value)}><option value="">Sin reserva</option>{reservasComercio.filter(r=>r.cliente_id===Number(clienteId)&&r.sucursal_id===sucursalId&&r.estado_actual==='ACTIVA').map(r=><option key={r.id} value={r.id}>Reserva #{r.id}</option>)}</select></label>}
            {opcionesCarrito?.formula!==false&&<label className="block text-sm my-3">Soporte de fórmula (solo si el producto lo requiere)<input type="file" accept="application/pdf,image/png,image/jpeg" onChange={e=>{const f=e.target.files?.[0];if(!f){setFormulaBase64(undefined);return;}if(f.size>5*1024*1024){setError('El soporte admite hasta 5 MB');e.target.value='';return;}const lector=new FileReader();lector.onload=()=>setFormulaBase64(String(lector.result));lector.readAsDataURL(f);}}/><span className="text-xs text-slate-500">El soporte se guarda con acceso restringido. Verifica la fórmula antes de entregar.</span></label>}
            {dianContexto.data?.activa&&facturarVenta&&clienteId&&clientes?.find(c=>String(c.id)===clienteId)?.documento!=='222222222222'&&<PerfilClienteDian key={clienteId} id={Number(clienteId)}/>}
            {registroRapido&&<div className="space-y-2 border rounded p-3"><label className="block text-xs">Nombre<input className="input" value={nombreRapido} onChange={e=>setNombreRapido(e.target.value)} maxLength={150}/></label><label className="block text-xs">Documento (opcional)<input className="input" value={documentoRapido} onChange={e=>setDocumentoRapido(e.target.value)} maxLength={30}/></label><label className="block text-xs">Correo electrónico<input type="email" className="input" value={telefonoRapido} onChange={e=>setTelefonoRapido(e.target.value)} maxLength={150}/></label><button disabled={!nombreRapido.trim()||crearCliente.isPending} onClick={registrarClienteRapido} className="rounded bg-slate-800 text-white p-2">Guardar y seleccionar</button></div>}
            {sicom?.fidelizacion_activa&&clienteId&&<div className="border rounded p-3 text-xs"><p>Puntos disponibles: {clientes?.find(c=>String(c.id)===clienteId)?.puntosFidelizacion??0}</p><p>Esta compra suma {Math.floor(total/Number(sicom.pesos_por_punto))+Number(sicom.puntos_por_compra)} puntos.</p>{Number(sicom.valor_punto)>0&&modoDescuento==='NINGUNO'&&<label className="block mt-2">Puntos a canjear (mínimo {sicom.minimo_canje})<input className="input" type="number" min={0} max={clientes?.find(c=>String(c.id)===clienteId)?.puntosFidelizacion??0} step={1} value={puntosCanje} onChange={e=>setPuntosCanje(Math.max(0,Math.floor(Number(e.target.value)||0)))}/></label>}{valorCanje>0&&<p>Descuento por puntos: ${valorCanje.toLocaleString('es-CO')}</p>}</div>}
          </div>

          {!permisoDomicilio&&domicilio&&<button className="text-sm text-red-700" onClick={()=>setDomicilio(null)}>Quitar domicilio: el permiso ya no está habilitado</button>}{permisoDomicilio&&<div className="rounded-lg border border-slate-200 p-3 my-2"><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!domicilio} onChange={e=>setDomicilio(e.target.checked?{repartidorId:0,nombre:clientes?.find(c=>String(c.id)===clienteId)?.nombre??'',direccion:'',telefono:'',notas:''}:null)}/>Pedido a domicilio</label>{domicilio&&<div className="mt-2 space-y-2"><select className="input" value={domicilio.repartidorId||''} onChange={e=>setDomicilio({...domicilio,repartidorId:Number(e.target.value)})}><option value="">Selecciona domiciliario</option>{repartidores?.map(r=><option key={r.id} value={r.id}>{r.nombre}</option>)}</select>{errorRepartidores&&<p className="text-xs text-red-600">No se pudieron consultar domiciliarios. Revisa permisos y conexión.</p>}{repartidores?.length===0&&<p className="text-xs text-amber-700">Crea un domiciliario en el módulo Domicilios para esta sucursal.</p>}{([['nombre','Nombre del destinatario',150],['direccion','Dirección de entrega',300],['telefono','Teléfono de contacto',40],['notas','Indicaciones (opcional)',500]] as const).map(([k,l,max])=><input key={k} className="input" placeholder={l} aria-label={l} maxLength={max} value={domicilio[k]??''} onChange={e=>setDomicilio({...domicilio,[k]:e.target.value})}/>)}<p className="text-xs text-slate-500">Al registrar la venta se envía el pedido al aplicativo del domiciliario, sin duplicar el cobro.</p></div>}</div>}
          <label className="flex items-center gap-2 pt-1">
            <input
              type="checkbox"
              checked={facturarVenta}
              disabled={!dianContexto.data}
              onChange={(e) => setFacturarVenta(e.target.checked)}
              className="h-4 w-4"
            />
            <span className="text-xs text-ink-600">{dianContexto.data?.activa ? "Emitir factura electrónica (desmarcado: comprobante POS interno)" : "Generar factura formal interna para esta venta"}</span>
          </label>
        </div>

        {error && <div className="mt-3 rounded-lg bg-danger-50 px-3 py-2.5 text-sm text-danger-600">{error}</div>}
        {ventaExitosa && (
          <div className="mt-3 space-y-2 rounded-lg bg-success-50 px-3 py-2.5 text-sm text-success-600">
            <p>{ventaExitosa}</p>
            {ultimaVenta&&empresaDocumento.isError&&<p role="alert" className="text-sm text-danger-600">{getApiErrorMessage(empresaDocumento.error,'La venta está guardada, pero faltan los datos de impresión.')} <button className="underline" onClick={()=>void empresaDocumento.refetch()}>Reintentar</button></p>}
            {ultimaVenta&&empresa&&permitido(sicom,'REIMPRIMIR')&&<button className="rounded border p-2" onClick={()=>void enviarFacturaImpresora(ultimaVenta,empresa)}>Enviar a impresora</button>}
            {ultimaVenta && permitido(sicom,'REIMPRIMIR') && (
              <button
                disabled={!empresa}
                onClick={() => {if(empresa)abrirFactura(ultimaVenta, empresa)}}
                className="flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-success-700 shadow-sm hover:bg-success-100"
              >
                <FileText size={14} />
                {ultimaVenta.numeroFactura ? 'Descargar factura' : 'Descargar comprobante'}
              </button>
            )}
          </div>
        )}

        <button
          onClick={confirmarVenta}
          disabled={carrito.length === 0 || registrarVenta.isPending}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-ink-800 py-3 text-sm font-semibold text-white hover:bg-ink-700 disabled:opacity-60"
        >
          {registrarVenta.isPending && <Loader2 size={16} className="animate-spin" />}
          Confirmar venta
        </button>
      </div>
    </div>
  );
}
