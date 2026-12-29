import {FotoCatalogo} from '@/components/catalogo/FotoCatalogo';
import {useQueries} from '@tanstack/react-query';
import {stockPorSucursal} from '@/api/inventario';
import {useSucursales} from '@/hooks/useSucursales';
import {useVistaInventario} from '@/hooks/useVistaInventario';
import {useAuthStore} from '@/stores/authStore';
import {EscanerBarras} from '@/components/busqueda/EscanerBarras';
import {normalizar,concordancia} from '@/components/busqueda/BuscarSeleccion';
import {ProductoFicha} from '@/features/inventario/ProductoFicha';
import { useSearchParams } from 'react-router-dom';
import { useState } from 'react';
import { Plus, Boxes, Pencil, Upload, Camera } from 'lucide-react';
import { useProductos } from '@/hooks/useInventario';
import { LoadingState, EmptyState } from '@/components/ui/States';
import { ProductoFormModal } from '@/pages/inventario/ProductoFormModal';
import { StockKardexModal } from '@/pages/inventario/StockKardexModal';
import { ImportarProductosModal } from '@/pages/inventario/ImportarProductosModal';
import { ImagenProductoModal } from '@/pages/inventario/ImagenProductoModal';
import type { Producto } from '@/types/inventario';

export function ProductosTab() {
  const [url,setUrl]=useSearchParams();const referencia=url.get('origen')==='reporte'?url.get('referencia'):null;
  const { data: todos, isLoading } = useProductos();
  const [busqueda,setBusqueda]=useState(''),[categoria,setCategoria]=useState('');
  const {data:sucursales, isLoading:cargandoSucursales, isError:errorSucursales} = useSucursales();
  const {vista, admin} = useVistaInventario();
  const empresaId = useAuthStore(s => s.empresaId);
  const usuarioId = useAuthStore(s => s.usuarioId);
  const [sede, setSede] = useState('');
  const activas = (sucursales ?? []).filter(s => s.estado);
  const catalogo = admin && sede === 'catalogo';
  const consolidada = admin && vista.data?.consolidada === true && sede === 'todas';
  const actual = activas.find(s => String(s.id) === sede) ?? activas.find(s => s.esPrincipal) ?? activas[0];
  const consultas = useQueries({ queries: (catalogo ? [] : consolidada ? activas : actual ? [actual] : []).map(s => ({
    queryKey: ['stock', 'inventario-productos', empresaId, usuarioId, s.id],
    queryFn: () => stockPorSucursal(s.id),
    refetchInterval: 15000,
  })) });
  const cargandoStock = consultas.some(q => q.isPending);
  const errorStock = consultas.some(q => q.isError);
  const saldos = new Map<number, number>();
  consultas.forEach(q => q.data?.forEach(fila => saldos.set(fila.productoId,
    (saldos.get(fila.productoId) ?? 0) + Number(fila.stockActual))));
  const [ficha,setFicha]=useState<Producto|null>(null);
  const productos=(referencia?todos?.filter(p=>String(p.id)===referencia):todos)?.filter(p=>(catalogo || !p.manejaInventario || saldos.has(p.id))&&(!categoria||p.categoria===categoria)&&normalizar([p.nombre,p.codigoInterno,p.codigoBarras,...(p.presentaciones??[]).map(x=>x.codigo_barras),p.categoria,p.marca,p.descripcion,p.ubicacion].join(' ')).includes(normalizar(busqueda))).sort((a,b)=>concordancia(a.nombre,busqueda)-concordancia(b.nombre,busqueda));
  const [modalFormAbierto, setModalFormAbierto] = useState(false);
  const [modalImportarAbierto, setModalImportarAbierto] = useState(false);
  const [productoEditando, setProductoEditando] = useState<Producto | null>(null);
  const [productoStock, setProductoStock] = useState<Producto | null>(null);
  const [productoFoto, setProductoFoto] = useState<Producto | null>(null);

  function abrirCrear() {
    setProductoEditando(null);
    setModalFormAbierto(true);
  }

  function abrirEditar(producto: Producto) {
    setProductoEditando(producto);
    setModalFormAbierto(true);
  }

  return (
    <div>
      {referencia&&<p className="mb-3 rounded bg-ink-50 p-3 text-sm">Producto #{referencia} desde el reporte: abre Stock y Kardex para revisar sus existencias. <button className="underline" onClick={()=>{const p=new URLSearchParams(url);p.delete('referencia');setUrl(p);}}>Ver todos los productos</button></p>}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-ink-400">
          {productos?.length ?? 0} producto{productos?.length === 1 ? '' : 's'} registrado
          {productos?.length === 1 ? '' : 's'}
        </p>
        <div className="flex flex-wrap gap-2">
          <select aria-label="Sucursal del inventario" className="input w-auto" disabled={!activas.length}
            value={catalogo ? 'catalogo' : consolidada ? 'todas' : String(actual?.id ?? '')} onChange={e => setSede(e.target.value)}>
            {!activas.length && <option value="">Sin sucursales disponibles</option>}
            {activas.map(s => <option value={s.id} key={s.id}>{s.nombre}</option>)}
            {admin && <option value="catalogo">Catálogo de empresa (sin stock)</option>}
            {admin && vista.data?.consolidada && <option value="todas">Todas las sucursales</option>}
          </select>
          <button
            onClick={() => setModalImportarAbierto(true)}
            className="flex items-center gap-1.5 rounded-lg border border-ink-200 px-4 py-2 text-sm font-medium text-ink-600 hover:bg-ink-50"
          >
            <Upload size={16} />
            Importar
          </button>
          <button
            onClick={abrirCrear}
            className="flex items-center gap-1.5 rounded-lg bg-ink-800 px-4 py-2 text-sm font-semibold text-white hover:bg-ink-700"
          >
            <Plus size={16} />
            Nuevo producto
          </button>
        </div>
      </div>

      <div className="flex gap-2 mb-3"><input aria-label="Buscar producto" type="search" className="input" placeholder="Nombre, código, barras, categoría, marca o ubicación" value={busqueda} onChange={e=>setBusqueda(e.target.value)}/><EscanerBarras alLeer={setBusqueda}/><select className="input max-w-48" aria-label="Filtrar categoría" value={categoria} onChange={e=>setCategoria(e.target.value)}><option value="">Todas las categorías</option>{Array.from(new Set(todos?.map(p=>p.categoria).filter(Boolean))).map(c=><option key={c} value={c??''}>{c}</option>)}</select></div>
      <p className="mb-2 text-xs text-ink-500">El filtro consulta existencias. Importar y editar actualiza el catálogo de la empresa; los movimientos se registran por sucursal.</p>
      {errorStock || errorSucursales ? <p role="alert">No se pudieron consultar las existencias. Intenta recargar.</p> : isLoading || cargandoStock || cargandoSucursales ? (
        <LoadingState label="Cargando productos…" />
      ) : productos && productos.length > 0 ? (
        <div className="overflow-x-auto rounded-xl border border-ink-100 bg-white shadow-card">
          <table className="w-full text-sm">
            <thead className="border-b border-ink-100 bg-ink-50 text-xs text-ink-500">
              <tr>
                <th className="px-4 py-3 text-left font-medium"></th>
                <th className="px-4 py-3 text-left font-medium">Código</th>
                <th className="px-4 py-3 text-left font-medium">Nombre</th>
                <th className="px-4 py-3 text-left font-medium">Categoría</th>
                <th className="px-4 py-3 text-left font-medium">Marca</th>
                <th className="px-4 py-3 text-right font-medium">Existencias</th>
                <th className="px-4 py-3 text-right font-medium">Costo prom.</th>
                <th className="px-4 py-3 text-right font-medium">Precio venta</th>
                <th className="px-4 py-3 text-right font-medium">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-50">
              {productos.map((p) => (
                <tr key={p.id} className="hover:bg-ink-50/60">
                  <td className="px-4 py-2">
                    {p.imagen ? (
                      <FotoCatalogo src={p.imagen} alt={p.nombre} className="h-10 w-10 rounded-lg object-contain" />
                    ) : (
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-ink-50 text-ink-300">
                        <Camera size={16} />
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-ink-500">{p.codigoInterno}</td>
                  <td className="px-4 py-3 font-medium text-ink-800">
                    <button className="underline" onClick={()=>setFicha(p)}>{p.nombre}</button>
                    {!p.manejaInventario && (
                      <span className="ml-2 rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-700">
                        Servicio
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-ink-500">{p.categoria ?? '—'}</td>
                  <td className="px-4 py-3 text-ink-500">{p.marca ?? '—'}</td>
                  <td className="px-4 py-3 text-right">{p.manejaInventario && !catalogo ? saldos.get(p.id)?.toLocaleString('es-CO', {maximumFractionDigits: 20}) : '—'}</td>
                  <td className="px-4 py-3 text-right text-ink-700">
                    ${p.costoPromedio.toLocaleString('es-CO')}
                  </td>
                  <td className="px-4 py-3 text-right font-medium text-ink-800">
                    ${p.precioVenta.toLocaleString('es-CO')}
                    <p className="text-xs text-ink-400">Margen: {p.precioVenta>0?((p.precioVenta-p.precioCompra)/p.precioVenta*100).toLocaleString('es-CO',{maximumFractionDigits:2}):'—'}%</p>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      <button
                        onClick={() => setProductoFoto(p)}
                        title="Foto del producto"
                        className="rounded-lg p-1.5 text-ink-400 hover:bg-ink-100 hover:text-ink-700"
                      >
                        <Camera size={16} />
                      </button>
                      {p.manejaInventario && (
                        <button
                          onClick={() => setProductoStock(p)}
                          title="Ver stock y kardex"
                          className="rounded-lg p-1.5 text-ink-400 hover:bg-ink-100 hover:text-ink-700"
                        >
                          <Boxes size={16} />
                        </button>
                      )}
                      <button
                        onClick={() => abrirEditar(p)}
                        title="Editar producto"
                        className="rounded-lg p-1.5 text-ink-400 hover:bg-ink-100 hover:text-ink-700"
                      >
                        <Pencil size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState
          title="No hay productos para esta vista"
          description="Elige otra sucursal o registra existencias desde el catálogo de empresa."
        />
      )}

      {ficha&&<ProductoFicha producto={ficha} cerrar={()=>setFicha(null)}/>}
      <ProductoFormModal
        isOpen={modalFormAbierto}
        onClose={() => setModalFormAbierto(false)}
        productoEditando={productoEditando}
      />
      <StockKardexModal
        isOpen={productoStock !== null}
        onClose={() => setProductoStock(null)}
        producto={productoStock}
      />
      <ImportarProductosModal isOpen={modalImportarAbierto} onClose={() => setModalImportarAbierto(false)} />
      <ImagenProductoModal isOpen={productoFoto !== null} onClose={() => setProductoFoto(null)} producto={productoFoto} />
    </div>
  );
}
