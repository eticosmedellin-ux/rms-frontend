import {useQuery} from '@tanstack/react-query';
import {useState} from 'react';
import {apiClient} from '@/api/client';
import {getApiErrorMessage} from '@/api/errors';
import {useAuthStore} from '@/stores/authStore';
type Cierre={referencia:number;creado_en:string;sucursal:string;responsable:string};
export function CierresGuardados(){
 const [error,setError]=useState(''),[filtro,setFiltro]=useState('');
 const auth=useAuthStore();const puede=auth.esSuperadmin||['CAJA_ABRIR_CERRAR','CAJA_VER_RESUMEN','REPORTES_CONSULTAR'].some(p=>auth.permisos.includes(p));
 const q=useQuery({queryKey:['cierres-guardados',auth.usuarioId],enabled:puede,queryFn:async()=>(await apiClient.get<Cierre[]>('/ventas/operaciones/cierres')).data,retry:false});
 async function abrir(id:number,descargar=false){const ventana=descargar?null:window.open('about:blank','_blank');if(ventana)ventana.opener=null;try{setError('');const {data}=await apiClient.get(`/ventas/operaciones/cierres/${id}/pdf`,{responseType:'blob'});const url=URL.createObjectURL(data);if(descargar){const a=document.createElement('a');a.href=url;a.download=`cierre-${id}.pdf`;a.click();}else if(ventana)ventana.location.href=url;else{setError('Permite ventanas emergentes o usa Descargar PDF.');}setTimeout(()=>URL.revokeObjectURL(url),120000);}catch(e){ventana?.close();setError(getApiErrorMessage(e));}}
 if(!puede)return null;
 return <section className="rounded-xl border bg-white p-4 space-y-3"><h3 className="font-semibold">Comprobantes de cierre de caja</h3><p className="text-sm text-ink-500">Consulta, descarga o imprime desde el visor PDF. No necesitas una impresora conectada ni una caja abierta.</p><input className="input" placeholder="Buscar cierre, sucursal o responsable" value={filtro} onChange={e=>setFiltro(e.target.value)}/>{q.isLoading&&<p>Cargando cierres…</p>}{q.isError&&<p role="alert">{getApiErrorMessage(q.error)}</p>}{error&&<p role="alert">{error}</p>}{q.data?.filter(c=>`${c.referencia} ${c.sucursal} ${c.responsable}`.toLowerCase().includes(filtro.toLowerCase())).map(c=><div key={c.referencia} className="flex flex-wrap items-center justify-between gap-2 border-b py-2"><span>Cierre #{c.referencia} · {c.sucursal} · {c.responsable}<small className="block">{new Date(c.creado_en).toLocaleString('es-CO')}</small></span><div className="flex gap-3"><button className="btn-secondary" onClick={()=>void abrir(c.referencia)}>Ver / imprimir</button><button className="btn-secondary" onClick={()=>void abrir(c.referencia,true)}>Descargar PDF</button></div></div>)}{q.data?.length===0&&<p>No hay cierres guardados todavía. Se conservan automáticamente al cerrar caja.</p>}</section>;
}
