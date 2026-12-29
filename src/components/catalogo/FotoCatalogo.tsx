import {useEffect,useRef,useState,type ImgHTMLAttributes} from 'react';
import {useAuthStore} from '@/stores/authStore';
import {apiClient} from '@/api/client';
const vacia='data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="80" height="80" viewBox="0 0 80 80"%3E%3Crect width="80" height="80" fill="%23f1f5f9"/%3E%3Cpath d="M18 55l15-18 10 11 9-8 12 15" fill="none" stroke="%2394a3b8" stroke-width="3"/%3E%3C/svg%3E';
const cache=new Map<string,Blob>(),pendientes=new Map<string,Promise<Blob>>(),intereses=new Map<string,Set<AbortSignal>>();let contexto='',activos=0;const cola:Array<()=>void>=[];
function limitar<T>(tarea:()=>Promise<T>):Promise<T>{return new Promise((resolve,reject)=>{const ejecutar=()=>{activos++;tarea().then(resolve,reject).finally(()=>{activos--;cola.shift()?.()})};if(activos<4)ejecutar();else cola.push(ejecutar)})}
function cargar(src:string,scope:string,signal:AbortSignal){
 const clave=scope+'|'+src;if(contexto!==scope){contexto=scope;cache.clear()}
 const previa=cache.get(clave);if(previa){cache.delete(clave);cache.set(clave,previa);return Promise.resolve(previa)}
 const consumidores=intereses.get(clave)??new Set<AbortSignal>();consumidores.add(signal);intereses.set(clave,consumidores);const liberar=()=>{consumidores.delete(signal);if(!consumidores.size)intereses.delete(clave)};
 const pendiente=pendientes.get(clave);if(pendiente)return pendiente.finally(liberar);
 const promesa=limitar(async()=>{if(![...consumidores].some(x=>!x.aborted))throw new Error('Foto fuera de pantalla');const a=useAuthStore.getState();if(scope!==String(a.empresaId)+':'+String(a.usuarioId))throw new Error('Sesión cambiada');const r=await apiClient.get<Blob>(src,{responseType:'blob',timeout:15000});if(!r.data.type.startsWith('image/'))throw new Error('Foto no disponible');if(contexto===scope){cache.set(clave,r.data);while(cache.size>64)cache.delete(cache.keys().next().value!)}return r.data}).finally(()=>pendientes.delete(clave));pendientes.set(clave,promesa);return promesa.finally(liberar);
}
export function rutaFoto(src:string,detalle=false){
 let ruta=detalle?src.replace(/([?&])tam=mini\b/,'$1tam=detalle'):src;
 if(/^\/(ecommerce\/publico\/|restaurante\/menu\/publico\/)/.test(ruta))ruta=(import.meta.env.VITE_API_BASE_URL??'/api').replace(/\/$/,'')+ruta;
 return ruta;
}
export function FotoCatalogo({src,detalle=false,loading='lazy',decoding='async',onError,...props}:ImgHTMLAttributes<HTMLImageElement>&{detalle?:boolean}){
 const scope=useAuthStore(s=>String(s.empresaId)+':'+String(s.usuarioId));const img=useRef<HTMLImageElement>(null);const [visible,setVisible]=useState(false);const [foto,setFoto]=useState<{clave:string;url:string}|null>(null);
 const ruta=rutaFoto(src??'',detalle),privada=/^\/catalogo\/fotos\/(producto|combo)\/\d+\?/.test(ruta),clave=scope+'|'+ruta;
 useEffect(()=>{if(!privada)return;const nodo=img.current;if(!nodo)return;if(!('IntersectionObserver' in window)){setVisible(true);return;}const observador=new IntersectionObserver(e=>setVisible(e.some(x=>x.isIntersecting)),{rootMargin:'300px'});observador.observe(nodo);return()=>observador.disconnect()},[privada,ruta]);
 useEffect(()=>{if(!privada||!visible)return;let fin=false,url='';const ac=new AbortController();cargar(ruta,scope,ac.signal).then(blob=>{if(fin)return;url=URL.createObjectURL(blob);setFoto({clave,url})}).catch(()=>{if(!fin)setFoto({clave,url:vacia})});return()=>{fin=true;ac.abort();if(url)URL.revokeObjectURL(url)}},[privada,visible,ruta,scope,clave]);
 return <img {...props} ref={img} src={privada?(visible&&foto?.clave===clave?foto.url:vacia):ruta||vacia} loading={loading} decoding={decoding} onError={e=>{if(e.currentTarget.dataset.fallback!=='1'){e.currentTarget.dataset.fallback='1';e.currentTarget.src=vacia}onError?.(e)}}/>;
}
