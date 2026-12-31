import {useState} from 'react';
import {Pencil,Package,UtensilsCrossed,ShoppingCart,Boxes,Wallet,Users,Settings,FileText,Bell,Calendar,Megaphone} from 'lucide-react';
type Permiso={id:number;modulo:string;accion:string;codigo:string;descripcion?:string|null};
const iconos:Record<string,typeof Package>={ECOMMERCE:ShoppingCart,MARKETING:Megaphone,RESTAURANTE:UtensilsCrossed,VENTAS:ShoppingCart,INVENTARIO:Boxes,CAJA:Wallet,GASTOS:Wallet,USUARIOS:Users,CONFIGURACION:Settings,REPORTES:FileText,ALERTAS:Bell,SERVICIOS_CITAS:Calendar};
export function PermisosTarjetas({permisos,seleccion,onChange}:{permisos:Permiso[];seleccion:number[];onChange:(ids:number[])=>void}){
 const [editando,setEditando]=useState<string|null>(null);
 const grupos:Record<string,Permiso[]>={};for(const p of permisos)(grupos[p.modulo==='CLIENTES'?'VENTAS':p.modulo==='NUCLEO'?'CONFIGURACION':p.modulo]??=[]).push(p);
 function todos(ids:number[]){const completos=ids.every(id=>seleccion.includes(id));onChange(completos?seleccion.filter(id=>!ids.includes(id)):[...new Set([...seleccion,...ids])]);}
 return <div className="space-y-3"><div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
 {Object.entries(grupos).sort(([a],[b])=>a.localeCompare(b)).map(([m,ps])=>{const lista=ps??[],ids=lista.map(p=>p.id),n=ids.filter(id=>seleccion.includes(id)).length,Icon=iconos[m]??Package;return <div key={m} className={`rounded-xl border p-3 ${n===ids.length?'border-emerald-400 bg-emerald-50':n?'border-amber-300 bg-amber-50':'border-ink-100 bg-white'}`}>
 <div className="flex items-center gap-2"><button type="button" className="flex flex-1 items-center gap-2 text-left font-semibold" onClick={()=>setEditando(editando===m?null:m)}><Icon size={22}/>{m.replaceAll('_',' ')}</button><input aria-label={'Todos los permisos de '+m} type="checkbox" checked={n===ids.length} onChange={()=>todos(ids)}/><button type="button" aria-label={'Editar permisos de '+m} className="rounded p-2 hover:bg-white" onClick={()=>setEditando(editando===m?null:m)}><Pencil size={16}/></button></div>
 <p className="mt-2 text-xs">{n}/{ids.length} permisos · {n===ids.length?'Completo':n?'Parcial':'Deshabilitado'}</p>
 </div>})}</div>
 {editando&&<section className="rounded-xl border bg-ink-50 p-3"><div className="flex justify-between"><h4 className="font-semibold">{editando.replaceAll('_',' ')}</h4><button type="button" onClick={()=>setEditando(null)}>Cerrar detalle</button></div>
 {['Pestañas','Acciones'].map(tipo=><div key={tipo}><h5 className="mt-3 font-medium">{tipo}</h5><div className="mt-2 grid gap-2 sm:grid-cols-2">{(grupos[editando]??[]).filter(p=>(p.codigo.includes('_TAB_')||p.accion==='PESTANAS')===(tipo==='Pestañas')).map(p=><label key={p.id} className="flex items-start gap-2 text-sm"><input type="checkbox" checked={seleccion.includes(p.id)} onChange={()=>onChange(seleccion.includes(p.id)?seleccion.filter(id=>id!==p.id):[...seleccion,p.id])}/><span>{p.descripcion||p.accion}<small className="block text-ink-500">{p.codigo}</small></span></label>)}</div></div>)}
 </section>}</div>;
}
