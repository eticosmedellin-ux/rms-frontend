import {useState,useRef,useEffect} from 'react';
import {useQuery,useMutation} from '@tanstack/react-query';
import {Link} from 'react-router-dom';
import {useAuthStore} from '@/stores/authStore';
import {apiClient} from '@/api/client';
import {getApiErrorMessage} from '@/api/errors';
import {Modal} from '@/components/ui/Modal';
import {Sparkles,Send,Trash2,AlertCircle,RefreshCw} from 'lucide-react';

type EstadoFuncion={autorizado:boolean;habilitado:boolean;listo:boolean;motivo:string};
type EstadoIA={activo:boolean;menu:boolean;asistente?:EstadoFuncion;importacionMenu?:EstadoFuncion;proveedorConfigurado?:boolean};
export function useEstadoIA(){
 const a=useAuthStore();
 const puedeConsultar=!!a.empresaId&&!a.esSuperadmin&&(a.esAdministradorTotal||a.permisos.includes('REPORTES_IA_CONSULTAR')||a.permisos.includes('RESTAURANTE_MENU_IMPORTAR_IA'));
 const alcance=a.permisos.filter(p=>p.startsWith('REPORTES_')||p.startsWith('RESTAURANTE_')).sort().join('|');
 return useQuery({queryKey:['estado-ia4',a.empresaId,a.usuarioId,a.esAdministradorTotal,alcance],enabled:puedeConsultar,queryFn:async()=>(await apiClient.get<EstadoIA>('/inteligencia/estado')).data,refetchInterval:15000,retry:false});
}
function EstadoPendiente({cfg,funcion,onConfig}:{cfg:ReturnType<typeof useEstadoIA>;funcion:'asistente'|'importacionMenu';onConfig?:()=>void}){
 const a=useAuthStore();
 const st=cfg.data?.[funcion];
 const texto=cfg.isError?'No se pudo verificar el estado del asistente en el servidor.':cfg.isLoading?'Consultando la disponibilidad…':st?.motivo??'La función aún no está disponible. Verifica permisos, habilitación y conexión de OpenAI.';
 return <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-900">
   <div className="flex items-start gap-2"><AlertCircle className="mt-0.5 shrink-0" size={18}/><div><strong>Configuración pendiente</strong><p className="mt-1 text-sm">{texto}</p></div></div>
   <div className="mt-3 flex flex-wrap items-center gap-3">
   {a.esAdministradorTotal&&a.permisos.includes('CONFIGURACION_INTEGRACIONES_ADMIN')&&<Link className="rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm font-semibold" to="/configuracion?tab=integraciones" onClick={onConfig}>Abrir configuración de IA</Link>}
   <button type="button" onClick={()=>void cfg.refetch()} disabled={cfg.isFetching} className="inline-flex items-center gap-1 text-sm underline"><RefreshCw size={14}/> Verificar nuevamente</button></div>
 </div>;
}
type Turno={id:number;pregunta:string;respuesta:string;creado:string};
export function AsistenteIA(){
 const a=useAuthStore();const cfg=useEstadoIA();
 const [abierto,setAbierto]=useState(false),[pregunta,setPregunta]=useState(''),[consentir,setConsentir]=useState(false),[error,setError]=useState('');
 const fin=useRef<HTMLDivElement>(null);
 const listo=cfg.data?.activo===true;
 // El administrador puede diagnosticar tanto permisos como conexión. Para empleados, solo se
 // muestra si la función está autorizada y activada; la API vuelve a comprobar cada consulta.
 const permitido=!!a.empresaId&&!a.esSuperadmin&&(a.esAdministradorTotal||
  (a.permisos.includes('REPORTES_IA_CONSULTAR')&&a.permisos.includes('REPORTES_CONSULTAR')&&(listo||cfg.data?.asistente?.autorizado===true&&cfg.data?.asistente?.habilitado===true)));
 const historial=useQuery({queryKey:['ia4-historial',a.empresaId,a.usuarioId,[...a.permisos].sort().join('|')],enabled:abierto&&permitido&&listo,queryFn:async()=>(await apiClient.get<Turno[]>('/inteligencia/historial')).data,retry:false});
 const m=useMutation({mutationFn:async()=>apiClient.post('/inteligencia/preguntar',{pregunta,consentir}),onSuccess:()=>{setPregunta('');setError('');historial.refetch()},onError:e=>setError(getApiErrorMessage(e))});
 useEffect(()=>{fin.current?.scrollIntoView({block:'nearest'});},[historial.data?.length,abierto]);
 useEffect(()=>{if(!permitido)setAbierto(false);},[permitido]);
 if(!permitido)return null;
 return <>
   <button className={'relative flex shrink-0 items-center gap-1 rounded-lg border p-2 '+(listo?'border-indigo-200 bg-indigo-50 text-indigo-700':'border-amber-200 bg-white text-indigo-700')} aria-label="Asistente de IA SICOMEP" title={listo?'Asistente de IA SICOMEP':'Asistente de IA · configuración pendiente'} onClick={()=>setAbierto(true)}>
     <Sparkles size={20}/><span className="hidden xl:inline text-xs font-semibold">Asistente IA</span>{!listo&&<span aria-hidden="true" className="absolute right-0 top-0 h-2 w-2 rounded-full bg-amber-500"/>}
   </button>
   <Modal isOpen={abierto} onClose={()=>setAbierto(false)} title="SICOMEP · Asistente inteligente" size="lg">
   {!listo?<EstadoPendiente cfg={cfg} funcion="asistente" onConfig={()=>setAbierto(false)}/>:<>
   <p className="text-xs text-slate-500">Consultas de solo lectura. El proveedor externo recibe la pregunta y resultados limitados de reportes autorizados. No escribas datos de acceso.</p>
   <div className="my-3 max-h-[45vh] overflow-auto rounded-xl bg-slate-50 p-3 space-y-3">
    {historial.isError&&<p role="alert" className="text-sm text-red-700">{getApiErrorMessage(historial.error,'No se pudo consultar el historial')}</p>}
    {!historial.data?.length&&<div className="p-3"><h3 className="font-bold">¿Qué quieres saber de tu negocio?</h3>{['¿Cuánto vendimos hoy por sucursal?','¿Qué productos tienen stock bajo?','¿Qué ventas se hicieron hoy y quién las registró?'].map(q=><button key={q} className="block rounded border bg-white p-2 mt-2 text-sm text-left" onClick={()=>setPregunta(q)}>{q}</button>)}</div>}
    {historial.data?.map(t=><div key={t.id} className="space-y-2"><p className="rounded-lg bg-indigo-100 p-3 text-sm ml-8 whitespace-pre-wrap">{t.pregunta}</p><p className="rounded-lg border bg-white p-3 text-sm mr-4 whitespace-pre-wrap">{t.respuesta}</p></div>)}
    {m.isPending&&<p className="text-sm text-indigo-700 animate-pulse">Consultando los datos autorizados…</p>}<div ref={fin}/>
   </div>
   <label className="flex gap-2 text-xs"><input type="checkbox" checked={consentir} onChange={e=>setConsentir(e.target.checked)}/>Autorizo enviar mi consulta y un resumen limitado al proveedor de IA.</label>
   <form className="mt-3 flex gap-2" onSubmit={e=>{e.preventDefault();if(listo&&consentir&&pregunta.trim().length>=3&&!m.isPending)m.mutate()}}><textarea rows={2} className="input flex-1" maxLength={1000} placeholder="Pregunta sobre tu empresa" value={pregunta} onChange={e=>setPregunta(e.target.value)}/><button aria-label="Consultar" className="rounded bg-indigo-700 p-3 text-white disabled:opacity-50" disabled={!listo||!consentir||pregunta.trim().length<3||m.isPending}><Send size={18}/></button></form>
   {error&&<p role="alert" className="text-sm text-red-700 mt-2">{error}</p>}
   <button className="mt-3 text-xs text-red-700 flex gap-2 items-center" disabled={m.isPending} onClick={async()=>{if(window.confirm('¿Eliminar tu historial de IA?')){try{await apiClient.delete('/inteligencia/historial');historial.refetch()}catch(e){setError(getApiErrorMessage(e))}}}}><Trash2 size={14}/> Eliminar historial</button>
   </>}
   </Modal>
 </>;
}
export type ArticuloIA={nombre:string;categoria:string;descripcion:string;precio:string};
export function ImportarMenuIA({aplicar}:{aplicar:(articulos:ArticuloIA[])=>string}){
 const a=useAuthStore(),cfg=useEstadoIA();
 const [texto,setTexto]=useState(''),[acepto,setAcepto]=useState(false),[borrador,setBorrador]=useState<ArticuloIA[]>([]),[error,setError]=useState(''),[estado,setEstado]=useState('');
 const listo=cfg.data?.menu===true;
 const visible=a.esAdministradorTotal||(!a.esSuperadmin&&a.permisos.includes('RESTAURANTE_MENU_IMPORTAR_IA')&&(listo||cfg.data?.importacionMenu?.autorizado===true&&cfg.data?.importacionMenu?.habilitado===true));
 const m=useMutation({mutationFn:async()=>(await apiClient.post<{articulos:ArticuloIA[]}>('/inteligencia/menu',{texto,consentir:acepto})).data,onSuccess:r=>{setBorrador(r.articulos);setError('');setEstado('')},onError:e=>setError(getApiErrorMessage(e))});
 if(!visible)return null;
 return <section className="my-3 rounded-xl border border-indigo-200 bg-indigo-50/40 p-4" aria-label="Importar menú con IA">
   <h4 className="flex items-center gap-2 font-semibold text-indigo-800"><Sparkles size={19}/> Importar menú con inteligencia artificial</h4>
   <p className="mt-2 text-sm">Pega el texto del menú. La IA propone artículos; solo se enlazan los existentes en el catálogo. No cambia precios, recetas ni inventario.</p>
   {!listo?<div className="mt-3"><EstadoPendiente cfg={cfg} funcion="importacionMenu"/></div>:<>
   <textarea className="input mt-2" rows={5} maxLength={10000} value={texto} onChange={e=>setTexto(e.target.value)} placeholder="Pega el menú con nombres, categorías, precios y descripciones"/>
   <label className="text-xs mt-2 flex gap-2"><input type="checkbox" checked={acepto} onChange={e=>setAcepto(e.target.checked)}/>Autorizo enviar este menú a IA externa.</label>
   <button type="button" className="btn-primary mt-2" disabled={!listo||m.isPending||!acepto||texto.trim().length<5} onClick={()=>m.mutate()}>{m.isPending?'Analizando…':'Analizar menú'}</button>
   {error&&<p role="alert" className="text-red-700">{error}</p>}
   {!!borrador.length&&<><div className="max-h-64 overflow-auto space-y-2 mt-3">{borrador.map((x,i)=><div className="rounded border bg-white p-2 text-sm" key={i}><strong>{x.nombre}</strong> · {x.precio||'Sin precio informado'}<p>{x.categoria} · {x.descripcion}</p></div>)}</div><button type="button" className="btn-secondary mt-2" onClick={()=>setEstado(aplicar(borrador))}>Aplicar coincidencias al borrador</button></>}
   {estado&&<p className="text-sm mt-2" role="status">{estado}</p>}
   </>}
 </section>;
}
