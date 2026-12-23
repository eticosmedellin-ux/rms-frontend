interface Props {
  habilitado?: boolean;
  codigo: string;
  mensaje: string;
  onCodigo: (codigo: string) => void;
  onAplicar: () => void;
}

export function CuponFacturaInteligenteCarrito({habilitado,codigo,mensaje,onCodigo,onAplicar}:Props) {
  if(habilitado!==true)return null;
  return <div className="mt-2 text-sm">
    <label>Cupón de Factura Inteligente<input className="input mt-1" value={codigo} onChange={e=>onCodigo(e.target.value)} placeholder="Código presentado por el cliente"/></label>
    <button type="button" className="mt-2 rounded border p-2" disabled={!codigo.trim()} onClick={onAplicar}>Validar y aplicar cupón</button>
    {mensaje&&<p role="status" className="mt-1 text-xs">{mensaje}</p>}
  </div>;
}
