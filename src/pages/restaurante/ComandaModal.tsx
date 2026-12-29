import {FotoCatalogo} from '@/components/catalogo/FotoCatalogo';
import {useQuery} from '@tanstack/react-query';
import {PedidosComanda} from '@/features/restaurante/inteligente/PedidosGlobal';
import {CajaBar} from '@/pages/pos/CajaBar';
import {useQueryClient} from '@tanstack/react-query';
import {CatalogoRestaurante} from '@/features/restaurante/CatalogoRestaurante';
import {CompartirFacturaModal} from '@/pages/pos/CompartirFacturaModal';
import type {Venta} from '@/types/pos';
import {apiClient} from '@/api/client';
import {SelectorTerminalN3,CobroPendienteN3} from '@/features/operaciones/DatafonosN3';
import {useEmpresaDocumentos} from '@/hooks/useEmpresaDocumentos';
import {abrirFactura,imprimirTrasVenta} from '@/lib/factura';
import {AbonosCuenta,useAbonosCuenta} from '@/features/restaurante/AbonosCuenta';
import {capturar,pendientes} from '@/features/restaurante/outbox';
import {PedidosCapturados} from '@/features/restaurante/PedidosCapturados';
import axios from 'axios';
import {useCalculoVenta,agruparLineas} from '@/features/sicom/useCalculoVenta';
import { useEffect, useState } from 'react';
import { Loader2, Plus, X, Receipt, Ban, ArrowRightLeft, Merge, UserCog, Package2, ImageOff } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import {
  useAbrirComanda,
  useComanda,
  useAgregarItemComanda,
  useCambiarEstadoItem,
  useCerrarComanda,
  useCancelarComanda,
  useMesas,
  useComandasActivas,
  useCambiarMesaComanda,
  useUnirComanda,
  useAsignarMesero,
} from '@/hooks/useRestaurante';
import { useCajaAbierta,useClientes } from '@/hooks/usePos';
import { useUsuarios } from '@/hooks/useNucleo';
import { useTiposDescuento } from '@/hooks/useDescuentos';
import { type ItemSeleccionable } from '@/components/SelectorProductoOCombo';
import { getApiErrorMessage } from '@/api/errors';
import { LoadingState } from '@/components/ui/States';
import type { Mesa, EstadoItemComanda } from '@/api/restaurante';
import type { MetodoPagoVenta } from '@/types/pos';

const METODOS_PAGO: { valor: MetodoPagoVenta; etiqueta: string }[] = [
  { valor: 'EFECTIVO', etiqueta: 'Efectivo' },
  { valor: 'TARJETA', etiqueta: 'Tarjeta' },
  { valor: 'TRANSFERENCIA', etiqueta: 'Transferencia' },
  { valor: 'CREDITO', etiqueta: 'Crédito' },
];

const ESTADO_ITEM_LABELS: Record<EstadoItemComanda, string> = {
  PENDIENTE: 'Pendiente',
  PREPARANDO: 'Preparando',
  LISTO: 'Listo',
  ENTREGADO: 'Entregado',
  CANCELADO: 'Cancelado',
};

const SIGUIENTE_ESTADO: Partial<Record<EstadoItemComanda, EstadoItemComanda>> = {
  PENDIENTE: 'PREPARANDO',
  PREPARANDO: 'LISTO',
  LISTO: 'ENTREGADO',
};

interface LineaPago {
  metodoPago: MetodoPagoVenta;
  monto: string;
}

function formatoMoneda(v: number) {
  return v.toLocaleString('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function ComandaModal({ isOpen, onClose, mesa }: { isOpen: boolean; onClose: () => void; mesa: Mesa | null }) {
  const empresaImpresion=useEmpresaDocumentos();
  const qc=useQueryClient();
  const [nuevaComanda,setNuevaComanda]=useState<number|null>(null);
  const [ventaFinal,setVentaFinal]=useState<Venta|null>(null);
  const [compartir,setCompartir]=useState(false);
  useEffect(()=>{setNuevaComanda(null);setVentaFinal(null);setCompartir(false);},[mesa?.id,isOpen]);
  const abrir = useAbrirComanda();
  const { data: comanda, isLoading } = useComanda(nuevaComanda ?? mesa?.comandaActivaId ?? null);
  const { data: cajaPropia } = useCajaAbierta(mesa?.sucursalId ?? null);
  const [cajaElegida,setCajaElegida]=useState(''),[puntosCanjear,setPuntosCanjear]=useState('');
  const cajasCobro=useQuery({queryKey:['rm-cajas-cobro',mesa?.sucursalId],enabled:isOpen&&!!mesa,queryFn:async()=>(await apiClient.get('/restaurante/inteligente/cajas',{params:{sucursalId:mesa!.sucursalId}})).data,refetchInterval:3000});
  const cajaAbierta=cajaElegida?cajasCobro.data?.find((x:any)=>String(x.id)===cajaElegida):cajaPropia;
  useEffect(()=>{setCajaElegida('');setPuntosCanjear('')},[mesa?.id,isOpen]);
  const { data: mesas } = useMesas();
  const { data: comandasActivas } = useComandasActivas();
  const { data: usuarios } = useUsuarios();
  const { data: tiposDescuento } = useTiposDescuento();
  const agregarItem = useAgregarItemComanda();
  const cambiarEstado = useCambiarEstadoItem();
  const {data:clientesN3}=useClientes();const [clienteN3,setClienteN3]=useState('');
  const cerrar = useCerrarComanda();
  const [solicitudCaja,setSolicitudCaja]=useState('');
  useEffect(()=>setSolicitudCaja(''),[mesa?.id]);
  const autorizacion=useQuery({queryKey:['rm-solicitud-caja',solicitudCaja],enabled:!!solicitudCaja,queryFn:async()=>(await apiClient.get('/restaurante/inteligente/cobros/'+solicitudCaja)).data,refetchInterval:2000});
  const [terminalN3,setTerminalN3]=useState(''),[cobroN3,setCobroN3]=useState('');
  const cancelar = useCancelarComanda();
  const cambiarMesa = useCambiarMesaComanda();
  const unir = useUnirComanda();
  const asignarMesero = useAsignarMesero();

  const [itemElegido, setItemElegido] = useState<ItemSeleccionable | null>(null);
  const [cantidad, setCantidad] = useState('1');
  const [notasItem, setNotasItem] = useState('');
  const [vista, setVista] = useState<'comanda' | 'cierre' | 'cambiarMesa' | 'unir'>('comanda');
  const [pagos, setPagos] = useState<LineaPago[]>([{ metodoPago: 'EFECTIVO', monto: '' }]);
  const abonos=useAbonosCuenta(comanda?.id??null);
  const abonado=(abonos.data??[]).filter(a=>!a.revertido_en).reduce((n,a)=>n+Number(a.monto),0);
  const [propinaAceptada,setPropinaAceptada]=useState(false);
  const [motivoDescuento,setMotivoDescuento]=useState('');
  const [propina, setPropina] = useState('');
  const [tipoDescuentoFacturaId, setTipoDescuentoFacturaId] = useState('');
  const [mesaDestinoId, setMesaDestinoId] = useState('');
  const [comandaAUnirId, setComandaAUnirId] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setVista('comanda');
      setError(null);
      setPropina('');
      setPropinaAceptada(false);
      setMotivoDescuento('');
      setTipoDescuentoFacturaId('');
      setMesaDestinoId('');
      setComandaAUnirId('');
      setItemElegido(null);
    }
  }, [isOpen, mesa?.id]);

  const calculo=useCalculoVenta({sucursalId:mesa?.sucursalId,clienteId:clienteN3?Number(clienteN3):null,puntosCanjear:puntosCanjear?Number(puntosCanjear):0,detalles:agruparLineas((comanda?.items??[]).filter(i=>i.estado!=='CANCELADO').map(i=>({productoId:i.productoId,comboId:i.comboId,cantidad:i.cantidad,precioUnitario:i.precioUnitario}))),tipoDescuentoFacturaId:tipoDescuentoFacturaId?Number(tipoDescuentoFacturaId):null},isOpen&&vista==='cierre','restaurante');
  useEffect(()=>{if(vista==='cierre'&&calculo.data)setPagos([{metodoPago:'EFECTIVO',monto:String(Math.max(0,calculo.data.total-abonado))}]);},[vista,calculo.data,abonado]);
  useEffect(()=>{if(autorizacion.data?.estado==='COMPLETADA'&&autorizacion.data.venta_id){void apiClient.get<Venta>('/ventas/'+autorizacion.data.venta_id).then(r=>{setVentaFinal(r.data);setSolicitudCaja('')}).catch(e=>setError(getApiErrorMessage(e)))}else if(autorizacion.data?.estado==='APROBADA'&&autorizacion.data.terminal_id){setSolicitudCaja('');void handleCerrarCuenta(true)}},[autorizacion.data?.estado,autorizacion.data?.venta_id]);
  if(!mesa)return null;
  const totalPagos=pagos.reduce((acc,p)=>acc+(Number(p.monto)||0),0);
  const montoDescuento=calculo.data?.descuento??0;
  const totalConDescuento=calculo.data?.total??0;
  const diferenciaPago = comanda ? Math.round((totalPagos + abonado - totalConDescuento) * 100) / 100 : 0;

  function actualizarLineaPago(i: number, campo: keyof LineaPago, valor: string) {
    setPagos((prev) => prev.map((p, idx) => (idx === i ? { ...p, [campo]: valor } : p)));
  }

  async function handleAbrir() {
    setError(null);
    try {
      const creada=await abrir.mutateAsync({ mesaId: mesa!.id, data: {} });
      qc.setQueryData(['comanda',creada.id],creada);
      setNuevaComanda(creada.id);setVista('comanda');
    } catch (err) {
      setError(getApiErrorMessage(err, 'No se pudo abrir la comanda'));
    }
  }

  async function handleAgregarItem() {
    setError(null);
    if (!comanda || !itemElegido) return;
    const data = {productoId:itemElegido.tipo==='PRODUCTO'?itemElegido.id:undefined,comboId:itemElegido.tipo==='COMBO'?itemElegido.id:undefined,cantidad:Number(cantidad)||1,notas:notasItem||undefined,clave:crypto.randomUUID()};
    try {
      try {await agregarItem.mutateAsync({comandaId:comanda.id,data});}
      catch(e) {
        if(axios.isAxiosError(e)&&!e.response){await capturar({comandaId:comanda.id,data,nombre:itemElegido.nombre,fecha:new Date().toISOString()});}
        else throw e;
      }
      setItemElegido(null);
      setCantidad('1');
      setNotasItem('');
    } catch (err) {
      setError(getApiErrorMessage(err, 'No se pudo agregar el producto'));
    }
  }

  async function handleCerrarCuenta(autorizado=false) {
    if(comanda && pendientes().some(p=>p.comandaId===comanda.id)){setError('Sincroniza o descarta las capturas pendientes antes de cobrar');return;}
    setError(null);
    if (!comanda) return;
    if(!calculo.data||calculo.isFetching||calculo.isError){setError(getApiErrorMessage(calculo.error,'Espera el cálculo del cobro'));return;}
    if (!cajaAbierta) {
      setError('No hay una caja abierta en esta sucursal — ábrela desde esta pantalla o solicita una caja autorizada vigente');
      return;
    }
    if (Math.abs(diferenciaPago) > 0.005) {
      setError(`Los pagos suman ${formatoMoneda(totalPagos)}, pero el total es ${formatoMoneda(totalConDescuento)} — ajusta los montos.`);
      return;
    }
    try {
      if(cajaAbierta.requiere_autorizacion&&!autorizado){const id=crypto.randomUUID();const respuestaSolicitud=await apiClient.post(`/restaurante/inteligente/comandas/${comanda.id}/solicitar-cobro`,{clave:id,terminalId:terminalN3?Number(terminalN3):null,payload:{clienteId:clienteN3?Number(clienteN3):undefined,puntosCanjear:puntosCanjear?Number(puntosCanjear):0,cajaSesionId:cajaAbierta.id,totalEsperado:calculo.data.total,pagos:pagos.filter(p=>Number(p.monto)>0).map(p=>({metodoPago:p.metodoPago,monto:Number(p.monto)})),propina:propina?Number(propina):undefined,propinaAceptada,motivoDescuento:motivoDescuento||undefined,tipoDescuentoFacturaId:tipoDescuentoFacturaId?Number(tipoDescuentoFacturaId):undefined}});setSolicitudCaja(respuestaSolicitud.data.id);return;}
      if(terminalN3){const clave=crypto.randomUUID();await apiClient.post('/ventas/cobros-integrados',{clave,terminalId:Number(terminalN3),tipo:'COMANDA',objetoId:comanda.id,payload:{clienteId:clienteN3?Number(clienteN3):undefined,puntosCanjear:puntosCanjear?Number(puntosCanjear):0,cajaSesionId:cajaAbierta.id,totalEsperado:calculo.data.total,pagos:pagos.filter(p=>Number(p.monto)>0).map(p=>({metodoPago:p.metodoPago,monto:Number(p.monto)})),propina:propina?Number(propina):undefined,propinaAceptada,motivoDescuento:motivoDescuento||undefined,tipoDescuentoFacturaId:tipoDescuentoFacturaId?Number(tipoDescuentoFacturaId):undefined}});setCobroN3(clave);return;}
      const ventaCerrada=await cerrar.mutateAsync({
        comandaId: comanda.id,
        data: {
          clienteId:clienteN3?Number(clienteN3):undefined,puntosCanjear:puntosCanjear?Number(puntosCanjear):0,
          cajaSesionId: cajaAbierta.id,
          totalEsperado:calculo.data.total,
          pagos: pagos.filter(p=>Number(p.monto)>0).map((p) => ({ metodoPago: p.metodoPago, monto: Number(p.monto) || 0 })),
          propina: propina ? Number(propina) : undefined,
          propinaAceptada,
          motivoDescuento:motivoDescuento||undefined,
          tipoDescuentoFacturaId: tipoDescuentoFacturaId ? Number(tipoDescuentoFacturaId) : undefined,
        },
      });
      if(empresaImpresion.data)void imprimirTrasVenta(ventaCerrada,empresaImpresion.data);
      setVentaFinal(ventaCerrada);
    } catch (err) {
      setError(getApiErrorMessage(err, 'No se pudo cerrar la cuenta'));
    }
  }

  if(solicitudCaja)return <Modal isOpen={isOpen} onClose={onClose} title="Autorización de caja"><p>Solicitud enviada al responsable de la caja. La mesa permanece abierta hasta registrar la venta.</p><p>Estado: {autorizacion.data?.estado??'Consultando…'}</p>{autorizacion.data?.motivo&&<p>{autorizacion.data.motivo}</p>}{autorizacion.isError&&<p>{getApiErrorMessage(autorizacion.error)}</p>}{['RECHAZADA','CANCELADA'].includes(autorizacion.data?.estado)&&<button className="btn-secondary" onClick={()=>{setSolicitudCaja('');setError('La solicitud no se completó. Revisa caja, motivo e importes antes de solicitarla de nuevo.')}}>Corregir cobro</button>}{error&&<p>{error}</p>}</Modal>;
  if(ventaFinal)return <Modal isOpen={isOpen} onClose={onClose} title="Venta registrada"><div className="space-y-4"><p className="text-green-700">Cuenta cerrada · Factura {ventaFinal.numero}</p><button className="btn-primary" onClick={()=>{if(empresaImpresion.data)void abrirFactura(ventaFinal,empresaImpresion.data).catch(e=>setError(getApiErrorMessage(e)));}}>Ver y descargar factura</button><button className="btn-secondary ml-2" onClick={()=>setCompartir(true)}>Compartir factura</button>{error&&<p role="alert">{error}</p>}{compartir&&<CompartirFacturaModal venta={ventaFinal} onClose={()=>setCompartir(false)}/>}</div></Modal>;
  if(cobroN3)return <Modal isOpen={isOpen} onClose={onClose} title="Cobro de la mesa"><CobroPendienteN3 id={cobroN3} alVolver={()=>setCobroN3('')} alRegistrar={v=>{setCobroN3('');if(empresaImpresion.data)void imprimirTrasVenta(v,empresaImpresion.data);setVentaFinal(v);}}/></Modal>;
  async function handleCancelar() {
    if (!comanda) return;
    setError(null);
    try {
      const motivo = window.prompt('Motivo de cancelación (requiere autorización de tu rol):');
      if (!motivo?.trim()) return;
      await cancelar.mutateAsync({comandaId: comanda.id, motivo: motivo.trim()});
      onClose();
    } catch (err) {
      setError(getApiErrorMessage(err, 'No se pudo cancelar la comanda'));
    }
  }

  async function handleCambiarMesa() {
    setError(null);
    if (!comanda || !mesaDestinoId) return;
    try {
      await cambiarMesa.mutateAsync({ comandaId: comanda.id, nuevaMesaId: Number(mesaDestinoId) });
      onClose();
    } catch (err) {
      setError(getApiErrorMessage(err, 'No se pudo cambiar de mesa'));
    }
  }

  async function handleUnir() {
    setError(null);
    if (!comanda || !comandaAUnirId) return;
    try {
      await unir.mutateAsync({ comandaId: comanda.id, otraComandaId: Number(comandaAUnirId) });
      setVista('comanda');
    } catch (err) {
      setError(getApiErrorMessage(err, 'No se pudieron unir las mesas'));
    }
  }

  const mesasLibres = mesas?.filter((m) => m.estado === 'LIBRE') ?? [];
  const otrasComandasAbiertas = comandasActivas?.filter((c) => c.id !== comanda?.id) ?? [];

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={`Mesa ${mesa.numero}`} size="lg">
      <div className="space-y-4">
        <PedidosCapturados/>{comanda&&<PedidosComanda id={comanda.id}/>}
        {comanda&&comanda.estado==='ABIERTA'&&<AbonosCuenta comanda={comanda} cajaId={cajaAbierta?.id??null}/>}
        {mesa.estado === 'LIBRE' && !mesa.comandaActivaId && !nuevaComanda ? (
          <div className="flex flex-col items-center gap-3 py-8">
            <p className="text-sm text-ink-500">Esta mesa está libre.</p>
            <button
              onClick={handleAbrir}
              disabled={abrir.isPending}
              className="flex items-center gap-2 rounded-lg bg-ink-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-ink-700 disabled:opacity-60"
            >
              {abrir.isPending && <Loader2 size={16} className="animate-spin" />}
              Abrir comanda
            </button>
          </div>
        ) : isLoading || !comanda ? (
          <LoadingState />
        ) : vista === 'cierre' ? (
          <div className="space-y-4">
            <p className="rounded bg-success-50 p-3">Abonos registrados: {formatoMoneda(abonado)} · saldo para este cierre: {formatoMoneda(totalConDescuento-abonado)}</p>
            {calculo.isError&&<p role="alert" className="text-danger-600">{getApiErrorMessage(calculo.error,'No se pudo calcular el cobro')}</p>}
            <div className="rounded-lg bg-ink-50 p-3 text-sm">
              <div className="flex justify-between text-ink-500">
                <span>Subtotal</span>
                <span>{formatoMoneda(calculo.data?.subtotal??comanda.total)}</span>
              </div>
              {montoDescuento > 0 && (
                <div className="flex justify-between text-success-600">
                  <span>Descuento</span>
                  <span>- {formatoMoneda(montoDescuento)}</span>
                </div>
              )}
              {calculo.data&&calculo.data.modoImpuesto!=='DESACTIVADO'&&<div className="flex justify-between"><span>Impuestos {calculo.data.modoImpuesto==='INCLUIDO'?'incluidos':'adicionales'}</span><span>{formatoMoneda(calculo.data.impuestos)}</span></div>}
              <div className="mt-1 flex justify-between border-t border-ink-200 pt-1 font-semibold text-ink-800">
                <span>Total a cobrar {calculo.isFetching?'(calculando…)':''}</span>
                <span>{formatoMoneda(totalConDescuento)}</span>
              </div>
            </div>

            <label className="block">
              <span className="mb-1 block text-xs font-medium text-ink-600">Cliente</span><select className="input mb-3" value={clienteN3} onChange={e=>setClienteN3(e.target.value)}><option value="">Consumidor final</option>{clientesN3?.map(c=><option key={c.id} value={c.id}>{c.nombre} · {c.documento}</option>)}</select><span className="mb-1 block text-xs font-medium text-ink-600">Descuento (opcional)</span>
              <input className="input mb-2" placeholder="Motivo del descuento o cortesía" maxLength={500} value={motivoDescuento} onChange={e=>setMotivoDescuento(e.target.value)}/>
              <select className="input" value={tipoDescuentoFacturaId} onChange={(e) => setTipoDescuentoFacturaId(e.target.value)}>
                <option value="">Sin descuento</option>
                {tiposDescuento
                  ?.filter((t) => t.vigente && (t.aplicaA === 'FACTURA' || t.aplicaA === 'AMBOS'))
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nombre} ({t.tipo === 'PORCENTAJE' ? `${t.valor}%` : formatoMoneda(t.valor)})
                    </option>
                  ))}
              </select>
            </label>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-xs font-medium text-ink-600">Métodos de pago (divide la cuenta si hace falta)</span>
                <button
                  onClick={() => setPagos((prev) => [...prev, { metodoPago: 'EFECTIVO', monto: '' }])}
                  className="flex items-center gap-1 text-xs font-medium text-ink-600 hover:text-ink-800"
                >
                  <Plus size={12} />
                  Agregar pago
                </button>
              </div>
              <div className="space-y-2">
                <SelectorTerminalN3 sucursalId={mesa?.sucursalId??null} value={terminalN3} onChange={setTerminalN3} onRecuperar={setCobroN3}/>{pagos.map((p, i) => (
                  <div key={i} className="grid grid-cols-[1fr_1fr_auto] items-center gap-2">
                    <select
                      className="input text-sm"
                      value={p.metodoPago}
                      onChange={(e) => actualizarLineaPago(i, 'metodoPago', e.target.value)}
                    >
                      {METODOS_PAGO.map((m) => (
                        <option key={m.valor} value={m.valor}>
                          {m.etiqueta}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      className="input text-sm"
                      value={p.monto}
                      onChange={(e) => actualizarLineaPago(i, 'monto', e.target.value)}
                      placeholder="Monto"
                    />
                    {pagos.length > 1 && (
                      <button
                        onClick={() => setPagos((prev) => prev.filter((_, idx) => idx !== i))}
                        className="rounded p-1.5 text-ink-300 hover:text-danger-500"
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              {Math.abs(diferenciaPago) > 0.5 && (
                <p className={`mt-1.5 text-xs ${diferenciaPago > 0 ? 'text-amber-600' : 'text-danger-500'}`}>
                  {diferenciaPago > 0
                    ? `Los pagos suman ${formatoMoneda(diferenciaPago)} de más`
                    : `Faltan ${formatoMoneda(Math.abs(diferenciaPago))} por cubrir`}
                </p>
              )}
            </div>

            <label className="block">
              <span className="mb-1 block text-xs font-medium text-ink-600">Propina (opcional)</span>
              <input type="number" className="input" value={propina} onChange={(e) => setPropina(e.target.value)} placeholder="0" />
              <label className="mt-2 block text-sm"><input type="checkbox" checked={propinaAceptada} onChange={e=>setPropinaAceptada(e.target.checked)}/> El cliente aceptó voluntariamente esta propina en efectivo</label>
            </label>

            <label className="block">Caja receptora del cobro<select className="input" value={cajaElegida} onChange={e=>setCajaElegida(e.target.value)}><option value="">Mi caja abierta</option>{cajasCobro.data?.map((x:any)=><option key={x.id} value={x.id}>Caja {x.nombre??x.id} · {x.responsable??''}</option>)}</select></label>
            <label className="block">Puntos a canjear del cliente identificado<input className="input" min={0} type="number" value={puntosCanjear} onChange={e=>setPuntosCanjear(e.target.value)}/></label>
            {!cajaAbierta&&<CajaBar/>}
            {!cajaAbierta && (
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700">
                No hay una caja abierta en esta sucursal. Abre una caja aquí o selecciona una caja autorizada para cobrar.
              </p>
            )}
            {error && <div className="rounded-lg bg-danger-50 px-3 py-2.5 text-sm text-danger-600">{error}</div>}
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setVista('comanda')}
                className="rounded-lg border border-ink-200 px-4 py-2 text-sm font-medium text-ink-600 hover:bg-ink-50"
              >
                Volver
              </button><button className="rounded border px-3" onClick={async()=>{try{await apiClient.post(`/restaurante/comandas/${comanda.id}/solicitar-cuenta`);setError('Cuenta solicitada: la mesa se marca pendiente de pago.')}catch(e){setError(getApiErrorMessage(e))}}}>Solicitar cuenta</button>
              <button
                onClick={()=>void handleCerrarCuenta()}
                disabled={cerrar.isPending}
                className="flex items-center gap-2 rounded-lg bg-success-600 px-4 py-2 text-sm font-semibold text-white hover:bg-success-700 disabled:opacity-60"
              >
                {cerrar.isPending && <Loader2 size={16} className="animate-spin" />}
                Confirmar y facturar
              </button>
            </div>
          </div>
        ) : vista === 'cambiarMesa' ? (
          <div className="space-y-4">
            <p className="text-sm text-ink-600">Elige la mesa libre a la que quieres mover esta comanda.</p>
            <select className="input" value={mesaDestinoId} onChange={(e) => setMesaDestinoId(e.target.value)}>
              <option value="">Elegir mesa...</option>
              {mesasLibres.map((m) => (
                <option key={m.id} value={m.id}>
                  Mesa {m.numero} {m.zona ? `— ${m.zona}` : ''}
                </option>
              ))}
            </select>
            {error && <div className="rounded-lg bg-danger-50 px-3 py-2.5 text-sm text-danger-600">{error}</div>}
            <div className="flex justify-end gap-3">
              <button onClick={() => setVista('comanda')} className="rounded-lg border border-ink-200 px-4 py-2 text-sm font-medium text-ink-600 hover:bg-ink-50">
                Cancelar
              </button>
              <button
                onClick={handleCambiarMesa}
                disabled={!mesaDestinoId || cambiarMesa.isPending}
                className="flex items-center gap-2 rounded-lg bg-ink-800 px-4 py-2 text-sm font-semibold text-white hover:bg-ink-700 disabled:opacity-60"
              >
                {cambiarMesa.isPending && <Loader2 size={16} className="animate-spin" />}
                Mover comanda
              </button>
            </div>
          </div>
        ) : vista === 'unir' ? (
          <div className="space-y-4">
            <p className="text-sm text-ink-600">Elige la otra mesa que quieres unir a esta cuenta — sus productos se sumarán aquí.</p>
            <select className="input" value={comandaAUnirId} onChange={(e) => setComandaAUnirId(e.target.value)}>
              <option value="">Elegir mesa...</option>
              {otrasComandasAbiertas.map((c) => (
                <option key={c.id} value={c.id}>
                  Mesa {c.mesaNumero} — {formatoMoneda(c.total)}
                </option>
              ))}
            </select>
            {error && <div className="rounded-lg bg-danger-50 px-3 py-2.5 text-sm text-danger-600">{error}</div>}
            <div className="flex justify-end gap-3">
              <button onClick={() => setVista('comanda')} className="rounded-lg border border-ink-200 px-4 py-2 text-sm font-medium text-ink-600 hover:bg-ink-50">
                Cancelar
              </button>
              <button
                onClick={handleUnir}
                disabled={!comandaAUnirId || unir.isPending}
                className="flex items-center gap-2 rounded-lg bg-ink-800 px-4 py-2 text-sm font-semibold text-white hover:bg-ink-700 disabled:opacity-60"
              >
                {unir.isPending && <Loader2 size={16} className="animate-spin" />}
                Unir mesas
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-ink-50 px-3 py-2 text-xs">
              <div className="flex items-center gap-1.5">
                <UserCog size={13} className="text-ink-400" />
                <span className="text-ink-500">Mesero:</span>
                <select
                  className="rounded border border-ink-200 bg-white px-1.5 py-0.5 text-xs"
                  value={comanda.meseroId}
                  onChange={(e) => asignarMesero.mutate({ comandaId: comanda.id, meseroUsuarioId: Number(e.target.value) })}
                >
                  {usuarios?.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.nombre} {u.apellido ?? ''}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex gap-3">
                <button onClick={() => setVista('cambiarMesa')} className="flex items-center gap-1 text-ink-500 hover:text-ink-800">
                  <ArrowRightLeft size={12} />
                  Cambiar mesa
                </button>
                <button onClick={() => setVista('unir')} className="flex items-center gap-1 text-ink-500 hover:text-ink-800">
                  <Merge size={12} />
                  Unir mesa
                </button>
              </div>
            </div>

            <div className="rounded-lg border border-ink-100 bg-ink-50 p-3">
              {itemElegido ? (
                <div className="flex items-center gap-3">
                  <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-white">
                    {itemElegido.imagen ? (
                      <FotoCatalogo src={itemElegido.imagen} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-ink-300">
                        {itemElegido.tipo === 'COMBO' ? <Package2 size={18} /> : <ImageOff size={18} />}
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-ink-800">{itemElegido.nombre}</p>
                    <button onClick={() => setItemElegido(null)} className="text-xs font-medium text-ink-500 hover:text-ink-800">
                      Cambiar
                    </button>
                  </div>
                  <label className="block w-16">
                    <span className="mb-1 block text-[11px] font-medium text-ink-500">Cant.</span>
                    <input type="number" min={1} className="input text-sm" value={cantidad} onChange={(e) => setCantidad(e.target.value)} />
                  </label>
                  <label className="block flex-1">
                    <span className="mb-1 block text-[11px] font-medium text-ink-500">Notas</span>
                    <input className="input text-sm" value={notasItem} onChange={(e) => setNotasItem(e.target.value)} placeholder="sin cebolla..." />
                  </label>
                  <button
                    onClick={handleAgregarItem}
                    disabled={agregarItem.isPending}
                    className="flex items-center gap-1 self-end rounded-lg bg-ink-800 px-3 py-2 text-sm font-semibold text-white hover:bg-ink-700 disabled:opacity-50"
                  >
                    <Plus size={15} />
                  </button>
                </div>
              ) : null}
              <CatalogoRestaurante sucursalId={mesa.sucursalId} onSeleccionar={setItemElegido}/>
            </div>

            <div className="max-h-72 space-y-1.5 overflow-y-auto">
              {comanda.items.length === 0 && <p className="py-4 text-center text-sm text-ink-400">Sin ítems todavía.</p>}
              {comanda.items.map((item) => (
                <div
                  key={item.id}
                  className={`flex items-center justify-between rounded-lg border border-ink-100 px-3 py-2 ${
                    item.estado === 'CANCELADO' ? 'opacity-50' : ''
                  }`}
                >
                  <div>
                    <p className="text-sm font-medium text-ink-800">
                      {item.cantidad}× {item.comboNombre ?? item.productoNombre}
                    </p>
                    {item.pedidoId&&<p className="text-xs text-emerald-700">Pedido {item.pedidoId}</p>}
                    {item.notas && <p className="text-xs text-ink-400">{item.notas}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-ink-600">{formatoMoneda(item.precioUnitario * item.cantidad)}</span>
                    {item.estado==='PENDIENTE'&&<button className="rounded border px-2 text-xs" onClick={async()=>{const cantidad=window.prompt('Cantidad nueva',String(item.cantidad));if(cantidad===null)return;const notas=window.prompt('Indicaciones de cocina',item.notas??'');if(notas===null)return;const motivo=window.prompt('Motivo de la corrección (mínimo 5 caracteres)');if(!motivo)return;try{await apiClient.post(`/restaurante/inteligente/comandas/${comanda.id}/items/${item.id}/modificar`,{cantidad:Number(cantidad),notas,motivo});await qc.invalidateQueries({queryKey:['comanda',comanda.id]})}catch(e){setError(getApiErrorMessage(e))}}}>Editar</button>}
                    {item.estado !== 'CANCELADO' && item.estado !== 'ENTREGADO' && (
                      <button
                        onClick={() =>
                          cambiarEstado.mutate({ comandaId: comanda.id, itemId: item.id, estado: SIGUIENTE_ESTADO[item.estado]! })
                        }
                        className="rounded-full bg-ink-100 px-2.5 py-1 text-xs font-medium text-ink-600 hover:bg-ink-200"
                      >
                        {ESTADO_ITEM_LABELS[item.estado]}
                      </button>
                    )}
                    {item.estado === 'ENTREGADO' && (
                      <span className="rounded-full bg-success-50 px-2.5 py-1 text-xs font-medium text-success-600">Entregado</span>
                    )}
                    {item.estado !== 'CANCELADO' && (
                      <button
                        onClick={() => {const motivo = window.prompt('Motivo de cancelación:'); if (motivo?.trim()) cambiarEstado.mutate({ comandaId: comanda.id, itemId: item.id, estado: 'CANCELADO', motivo: motivo.trim() }, {onError: err => setError(getApiErrorMessage(err, 'No se pudo cancelar'))});}}
                        className="rounded p-1 text-ink-300 hover:text-danger-500"
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between border-t border-ink-100 pt-3">
              <p className="text-sm font-semibold text-ink-700">Total: {formatoMoneda(comanda.total)}</p>
              <div className="flex gap-2">
                <button
                  onClick={handleCancelar}
                  disabled={cancelar.isPending}
                  className="flex items-center gap-1.5 rounded-lg border border-ink-200 px-3 py-2 text-xs font-medium text-ink-500 hover:bg-ink-50"
                >
                  <Ban size={14} />
                  Cancelar comanda
                </button>
                <button
                  onClick={() => setVista('cierre')}
                  className="flex items-center gap-1.5 rounded-lg bg-success-600 px-4 py-2 text-sm font-semibold text-white hover:bg-success-700"
                >
                  <Receipt size={15} />
                  Cobrar mesa
                </button>
              </div>
            </div>
            {error && <div className="rounded-lg bg-danger-50 px-3 py-2.5 text-sm text-danger-600">{error}</div>}
          </>
        )}
      </div>
    </Modal>
  );
}
