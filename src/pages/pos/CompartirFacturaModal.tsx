import {apiClient} from '@/api/client';
import {useEnvioCliente} from '@/hooks/usePestanas';
import { useState } from 'react';
import { Mail, Loader2, Download, X, MessageCircle } from 'lucide-react';
import { useEnviarFacturaPorCorreo } from '@/hooks/usePos';
import { useEmpresaDocumentos as useEmpresa } from '@/hooks/useEmpresaDocumentos';
import { abrirFactura } from '@/lib/factura';
import { getApiErrorMessage } from '@/api/errors';
import type { Venta } from '@/types/pos';

/** Botón + panel de "Compartir" para una venta: permite mandarla a CUALQUIER correo
 *  (no solo al del cliente ya registrado, que es opcional) y también descargar/imprimir. */
export function CompartirFacturaModal({ venta, onClose }: { venta: Venta; onClose: () => void }) {
  const empresaDocumento=useEmpresa();
  const empresa=empresaDocumento.data;
  const enviar = useEnviarFacturaPorCorreo();
  const puedeEnviar=useEnvioCliente('VENTAS');
  const [correo, setCorreo] = useState('');
  const [numero,setNumero]=useState('');const [preparando,setPreparando]=useState(false);const [enlace,setEnlace]=useState('');
  async function whatsapp(){const n=numero.replace(/[^0-9]/g,'');if(!/^[1-9][0-9]{7,14}$/.test(n)){setError('Escribe el número con código de país, por ejemplo 573001234567');return;}const w=window.open('about:blank','_blank');if(w)w.opener=null;setPreparando(true);setError(null);try{const {data}=await apiClient.get<{token:string}>(`/ventas/${venta.id}/factura-inteligente`);const url=window.location.origin+'/factura-digital/'+data.token;setEnlace(url);const texto=`Gracias por tu compra. Consulta y descarga tu factura ${venta.numero}: ${url}`;const destino='https://wa.me/'+n+'?text='+encodeURIComponent(texto);if(w)w.location.href=destino;else setError('Tu navegador bloqueó la ventana. Usa el enlace de abajo para abrir WhatsApp.');}catch(e){w?.close();setError(getApiErrorMessage(e));}finally{setPreparando(false);}}
  const [enviado, setEnviado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleEnviar() {
    if(!puedeEnviar){setError('Tu rol no permite enviar documentos al cliente');return;}
    setError(null);
    setEnviado(false);
    try {
      await enviar.mutateAsync({ ventaId: venta.id, correo: correo || undefined });
      setEnviado(true);
    } catch (err) {
      setError(getApiErrorMessage(err, 'No se pudo enviar el correo'));
    }
  }

  if(!puedeEnviar)return <div role="alert">Tu rol no permite enviar documentos al cliente.<button onClick={onClose}>Cerrar</button></div>;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div
        className="w-full max-w-sm rounded-xl border border-ink-100 bg-white p-6 shadow-lift"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-display text-base font-semibold text-ink-800">Compartir venta {venta.numero}</h3>
          <button onClick={onClose} className="rounded-lg p-1 text-ink-400 hover:bg-ink-100">
            <X size={18} />
          </button>
        </div>

        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-ink-700">Correo del cliente (opcional)</span>
          <input
            type="email"
            className="input"
            placeholder="Déjalo vacío para usar el correo ya registrado del cliente"
            value={correo}
            onChange={(e) => setCorreo(e.target.value)}
          />
          <span className="mt-1 block text-xs text-ink-400">
            Si lo dejas vacío, se manda al correo que el cliente ya tenga guardado (si tiene uno).
          </span>
        </label>

        {empresaDocumento.isError&&<p role="alert" className="text-sm text-danger-600">{getApiErrorMessage(empresaDocumento.error,'No se pudieron cargar los datos de impresión')} <button className="underline" onClick={()=>void empresaDocumento.refetch()}>Reintentar</button></p>}
        {error && <div className="mt-3 rounded-lg bg-danger-50 px-3 py-2.5 text-sm text-danger-600">{error}</div>}
        {enviado && !error && (
          <div className="mt-3 rounded-lg bg-success-50 px-3 py-2.5 text-sm text-success-600">
            El proveedor aceptó el correo. La entrega al buzón aún puede tardar.
          </div>
        )}

        <button
          onClick={handleEnviar}
          disabled={enviar.isPending}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-ink-800 py-2.5 text-sm font-semibold text-white hover:bg-ink-700 disabled:opacity-60"
        >
          {enviar.isPending ? <Loader2 size={16} className="animate-spin" /> : <Mail size={16} />}
          Enviar por correo
        </button>

        <div className="mt-4 border-t pt-4"><label className="text-sm">WhatsApp del cliente (con código de país)<input className="input mt-1" inputMode="tel" placeholder="573001234567" value={numero} onChange={e=>setNumero(e.target.value)}/></label><button disabled={preparando} className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-700 py-2.5 text-white disabled:opacity-50" onClick={()=>void whatsapp()}><MessageCircle size={16}/>{preparando?'Preparando enlace…':'Enviar enlace por WhatsApp'}</button><p className="mt-1 text-xs text-ink-500">Se abrirá el chat con el enlace preparado. Confirma el envío en WhatsApp. No adjunta el PDF ni confirma su entrega.</p>{enlace&&<a className="mt-2 block text-sm underline" target="_blank" rel="noreferrer" href={'https://wa.me/'+numero.replace(/[^0-9]/g,'')+'?text='+encodeURIComponent('Consulta tu factura: '+enlace)}>Abrir WhatsApp con el enlace</a>}</div>
        {empresa && (
          <button
            onClick={() => abrirFactura(venta, empresa)}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg border border-ink-200 py-2.5 text-sm font-semibold text-ink-700 hover:bg-ink-50"
          >
            <Download size={16} />
            Descargar / imprimir PDF
          </button>
        )}
      </div>
    </div>
  );
}
