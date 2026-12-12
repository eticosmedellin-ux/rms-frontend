import {FacturaCompraDocumento} from './FacturaCompraDocumento';
import {usePestanas} from '@/hooks/usePestanas';
import {ImportarComprasXml} from './ImportarComprasXml';
import { useSearchParams } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { ProveedoresTab } from '@/pages/compras/ProveedoresTab';
import { OrdenesCompraTab } from '@/pages/compras/OrdenesCompraTab';
import { FacturasCuentasTab } from '@/pages/compras/FacturasCuentasTab';

const TABS = [
  {id:'documento',label:'Factura de compra'},
  {id:'xml',label:'Importar XML'},
  { id: 'proveedores', label: 'Proveedores' },
  { id: 'ordenes', label: 'Órdenes de compra' },
  { id: 'facturas', label: 'Facturas y cuentas por pagar' },
] as const;

type TabId = (typeof TABS)[number]['id'];

export default function ComprasPage() {
  const [url]=useSearchParams();
  const [seleccion, setTab] = useState<TabId>(()=>TABS.some(t=>t.id===url.get('tab'))?url.get('tab') as TabId:'proveedores');
  useEffect(()=>{
    const destino = url.get('tab');
    if (TABS.some(t=>t.id===destino)) setTab(destino as TabId);
  },[url]);
  const permiteTab=usePestanas('COMPRAS');
  const tabsPermitidas=TABS.filter(t=>permiteTab(t.id));
  const tab=tabsPermitidas.find(t=>t.id===seleccion)?.id??tabsPermitidas[0]?.id;

  if(!tab)return <p className="rounded border p-3">Tu rol no tiene pestañas habilitadas en este módulo.</p>;
  return (
    <div>
      <h1 className="font-display text-2xl font-semibold text-ink-800">Compras</h1>
      <p className="mt-1 text-sm text-ink-400">
        Proveedores, órdenes de compra, recepciones, facturas y cuentas por pagar.
      </p>

      <div className="mt-5 flex gap-1 border-b border-ink-100">
        {tabsPermitidas.map(({ id, label }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
              tab === id ? 'border-ink-800 text-ink-800' : 'border-transparent text-ink-400 hover:text-ink-600'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-5">
        {tab === 'documento'&&<FacturaCompraDocumento/>}
        {tab === 'xml'&&<ImportarComprasXml/>}
        {tab === 'proveedores' && <ProveedoresTab />}
        {tab === 'ordenes' && <OrdenesCompraTab />}
        {tab === 'facturas' && <FacturasCuentasTab />}
      </div>
    </div>
  );
}
