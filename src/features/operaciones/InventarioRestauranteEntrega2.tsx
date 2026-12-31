import {useState} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {useAuthStore} from '@/stores/authStore';
import {useSucursales} from '@/hooks/useSucursales';
import {apiClient} from '@/api/client';
import {getApiErrorMessage} from '@/api/errors';
import {ProductoBuscador,type Articulo} from './Selectores';

const ruta='/restaurante/gestion/inventario';
const cop=(v:number|string)=>Number(v).toLocaleString('es-CO',{style:'currency',currency:'COP',maximumFractionDigits:2});
export function IngredientesControl({onCreado}:{onCreado:()=>void}){
 const a=useAuthStore(),{data:sedes=[]}=useSucursales(),qc=useQueryClient();
 const [sede,setSede]=useState(''),[codigo,setCodigo]=useState(''),[nombre,setNombre]=useState(''),[unidad,setUnidad]=useState('G'),[costo,setCosto]=useState(''),[mensaje,setMensaje]=useState(''),[ocupado,setOcupado]=useState(false),[existente,setExistente]=useState<Articulo>();
 async function invalidar(){await Promise.all(['inventario-paginado','busqueda-productos','ingredientes-restaurante','catalogo-restaurante','config-catalogo-restaurante','pos-productos-paginados'].map(k=>qc.invalidateQueries({queryKey:[k]})));}
 if(!(a.esSuperadmin||a.permisos.includes('RESTAURANTE_CONFIGURAR')))return null;
 return <section className="rounded-xl border bg-white p-4 space-y-4">
 <h2 className="font-semibold text-lg">Crear ingrediente</h2>
 <p className="text-sm text-ink-500">Usa gramos (G), mililitros (ML) o unidades (UND). Si compras un kilogramo, ingresa 1.000 G o configura una presentación de 1.000. El ingrediente no aparece para venta directa; su saldo se descuenta cuando se vende el plato.</p>
 <label className="block text-sm">Sucursal autorizada<select className="input ml-2" value={sede} onChange={e=>{setSede(e.target.value);setExistente(undefined)}}><option value="">Selecciona</option>{sedes.map(s=><option key={s.id} value={s.id}>{s.nombre}</option>)}</select></label>
 <form className="grid gap-3 sm:grid-cols-2" onSubmit={async e=>{e.preventDefault();setOcupado(true);setMensaje('');try{await apiClient.post(ruta+'/ingredientes',{sucursalId:Number(sede),codigo,nombre,unidad,costo:Number(costo)});await invalidar();onCreado();}catch(e){setMensaje(getApiErrorMessage(e));}finally{setOcupado(false);}}}>
 <label>Código<input className="input w-full" required maxLength={50} value={codigo} onChange={e=>setCodigo(e.target.value)}/></label><label>Nombre<input required maxLength={150} className="input w-full" value={nombre} onChange={e=>setNombre(e.target.value)}/></label>
 <label>Unidad base<select className="input w-full" value={unidad} onChange={e=>setUnidad(e.target.value)}><option value="G">Gramos</option><option value="ML">Mililitros</option><option value="UND">Unidades</option></select></label><label>Costo por un {unidad}<input type="number" min="0" step="0.000001" required className="input w-full" value={costo} onChange={e=>setCosto(e.target.value)}/></label>
 <button className="btn-primary" disabled={!sede||ocupado}>Guardar ingrediente</button></form>
 <p className="text-xs text-ink-500">Las existencias se registran en Ingresar inventario, con proveedor, presentación y sucursal.</p>
 {!!sede&&<details className="border-t pt-3"><summary className="cursor-pointer font-medium">Clasificar una referencia existente</summary><p className="text-sm mt-2">Conserva su unidad, código, saldo e historial. No convierte kilos a gramos automáticamente. Solo cambia si el artículo se puede vender directamente.</p><ProductoBuscador sucursal={Number(sede)} onSelect={setExistente}/>{existente&&<div className="rounded bg-ink-50 p-3 space-y-2"><strong>{existente.nombre} · {existente.unidad_medida}</strong><p>{existente.es_ingrediente?'Actualmente es ingrediente':'Actualmente es producto de venta'}</p><button disabled={ocupado||!existente.maneja_inventario} className="btn-primary" onClick={async()=>{if(!confirm('¿Cambiar la clasificación para todas las sucursales?'))return;setOcupado(true);try{await apiClient.put(ruta+'/ingredientes/'+existente.id,{sucursalId:Number(sede),ingrediente:!existente.es_ingrediente});await invalidar();setMensaje('Clasificación guardada.');setExistente(undefined)}catch(e){setMensaje(getApiErrorMessage(e));}finally{setOcupado(false)}}}>{existente.es_ingrediente?'Convertir a producto de venta':'Convertir a ingrediente'}</button></div>}</details>}
 {mensaje&&<p role="status" className="text-sm">{mensaje}</p>}
 </section>
}
type Componente={producto_id:number|null;nombre:string;unidad_medida:string|null;cantidad:number;costo_unitario:number|null;costo:number|null};
type PlatoCosto={id:number;nombre:string;precio_venta:number;costo_conocido:number;completo:boolean;diferencia:number|null;componentes:Componente[]};
export function CostosPlatos(){
 const a=useAuthStore(),{data:sedes=[]}=useSucursales();
 const [sede,setSede]=useState(''),[q,setQ]=useState('');
 const r=useQuery({queryKey:['costos-platos',a.empresaId,a.usuarioId,sede],enabled:!!sede,queryFn:async()=>(await apiClient.get<PlatoCosto[]>(ruta+'/costos',{params:{sucursalId:sede}})).data,retry:false});
 return <section className="space-y-4"><h2 className="text-xl font-semibold">Costos por plato</h2><p className="text-sm text-ink-500">Costo estimado usando el costo promedio del ingrediente; si no existe, usa el precio de compra. La diferencia contra el precio publicado no es utilidad neta: no incluye impuestos, gastos ni mano de obra. Las recetas son de la empresa.</p>
 <div className="flex flex-wrap gap-2"><select aria-label="Sucursal" className="input" value={sede} onChange={e=>setSede(e.target.value)}><option value="">Selecciona sucursal</option>{sedes.map(s=><option key={s.id} value={s.id}>{s.nombre}</option>)}</select><input className="input" placeholder="Buscar plato" value={q} onChange={e=>setQ(e.target.value)}/><button className="btn-secondary" disabled={!sede} onClick={()=>void r.refetch()}>Actualizar costos</button></div>
 {r.isError&&<p role="alert">{getApiErrorMessage(r.error)}</p>}{r.isFetching&&<p>Calculando…</p>}
 {r.data?.filter(p=>p.nombre.toLowerCase().includes(q.toLowerCase())).map(p=><details key={p.id} className="rounded-xl border bg-white p-4"><summary className="cursor-pointer"><div className="inline-flex flex-wrap gap-x-6 gap-y-2"><strong>{p.nombre}</strong><span>Venta: {cop(p.precio_venta)}</span><span>Costo {p.completo?'estimado':'parcial'}: {cop(p.costo_conocido)}</span><span className={p.completo?'text-teal-800':'text-amber-700'}>{p.diferencia===null?'Faltan costos': 'Diferencia: '+cop(p.diferencia)}</span></div></summary><div className="overflow-x-auto mt-3"><table className="w-full text-sm"><thead><tr>{['Componente','Cantidad por plato','Costo unitario','Subtotal'].map(x=><th className="p-2 text-left" key={x}>{x}</th>)}</tr></thead><tbody>{p.componentes.map((c,i)=><tr key={i} className="border-t"><td className="p-2">{c.nombre}</td><td>{c.cantidad} {c.unidad_medida}</td><td>{c.costo_unitario===null?'Sin costo':cop(c.costo_unitario)}</td><td>{c.costo===null?'Pendiente':cop(c.costo)}</td></tr>)}</tbody></table></div></details>)}
 {r.data?.length===0&&<p>No hay platos registrados.</p>}</section>
}
