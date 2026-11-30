import {useState} from 'react';
import {apiClient} from '@/api/client';
export function AdjuntosVenta({ventaId}:{ventaId:number}){
 const [lista,setLista]=useState<{id:number;nombre:string;tipo:string}[]|null>(null),[error,setError]=useState('');
 async function abrir(){try{setError('');setLista((await apiClient.get('/ventas/'+ventaId+'/adjuntos')).data);}catch{setError('No se pudieron consultar los adjuntos');}}
 async function descargar(id:number,nombre:string){try{setError('');const r=await apiClient.get('/ventas/'+ventaId+'/adjuntos/'+id,{responseType:'blob'});const url=URL.createObjectURL(r.data);const a=document.createElement('a');a.href=url;a.download=nombre;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch{setError('No se pudo descargar el archivo');}}
 return <div><button type="button" className="rounded border px-2 py-1 text-xs" onClick={()=>lista===null?void abrir():setLista(null)}>Adjuntos</button>{lista&&<div>{lista.length===0?<span className="text-xs">Sin adjuntos</span>:lista.map(a=><button type="button" className="block text-xs underline" key={a.id} onClick={()=>void descargar(a.id,a.nombre)}>{a.nombre}</button>)}</div>}{error&&<span role="alert" className="text-xs text-red-700">{error}</span>}</div>;
}
