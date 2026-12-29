import {useAvisosRestaurante} from './AvisosConfig';
import {useEffect,useRef,useState} from 'react';
import {apiClient,rest} from './api';
import {getApiErrorMessage} from '@/api/errors';
export function VozAutomatica(props:{sede:number;estacion:string}){const avisos=useAvisosRestaurante();return avisos.data?.voz?<ReproductorVozAutomatica {...props}/>:<p className="text-xs">{avisos.isError?'No se pudo consultar la configuración de avisos':avisos.data?'Avisos de voz desactivados para este restaurante':'Consultando avisos…'}</p>;}
function ReproductorVozAutomatica({sede,estacion}:{sede:number;estacion:string}) {
 const [msg,setMsg]=useState('Preparando avisos de cocina');
 const dispositivo=useRef(crypto.randomUUID());
 useEffect(()=>{
  let fin=false,ocupado=false,proximo=0,hablando=false;
  let audio:HTMLAudioElement|null=null,url='',reanudar:(()=>void)|null=null;
  let temporizador:ReturnType<typeof setTimeout>;
  const ac=new AbortController();
  const interactuar=()=>reanudar?.();
  document.addEventListener('pointerdown',interactuar);
  document.addEventListener('keydown',interactuar);
  function detener(){
   audio?.pause();audio=null;
   if(url){URL.revokeObjectURL(url);url=''}
   if(hablando){speechSynthesis.cancel();hablando=false}
   reanudar=null;
  }
  async function ciclo(){
   if(fin)return;
   try {
    const {data}=await apiClient.post(rest+'/cocina/voz/'+sede,{estacion,dispositivo:dispositivo.current},{signal:ac.signal});
    if(!data.activo){detener();ocupado=false;setMsg('Voces desactivadas en esta sucursal')}
    else if(data.secundaria){detener();ocupado=false;setMsg('Otra pantalla está anunciando esta estación')}
    else if(!ocupado&&Date.now()>=proximo){
     setMsg('Avisos automáticos · '+(data.motor==='LOCAL'?'Voz neuronal local':data.motor==='NAVEGADOR'?'Voz local del dispositivo':'Microsoft Azure'));
     const e=data.eventos?.[0];
     if(e){
      ocupado=true;
      let terminado=false;
      const terminar=async(ok:boolean)=>{
       if(fin||terminado)return;
       terminado=true;
       detener();
       await apiClient.post(rest+'/cocina/audio/'+e.id,{dispositivo:dispositivo.current,ok}).catch(()=>{});
       ocupado=false;proximo=Date.now()+Math.max(3,data.intervalo??8)*1000;
      };
      const bloqueo=()=>setMsg('El navegador solicita una interacción inicial: toca la pantalla o usa el teclado para permitir los anuncios automáticos.');
      if(data.motor==='NAVEGADOR'){
       if(!('speechSynthesis' in window)){
        setMsg('Este navegador no ofrece voz local. Selecciona el motor neuronal del servidor.');await terminar(false);
       }else{
        const voces=speechSynthesis.getVoices().filter(v=>v.localService&&/^es(?:-|$)/i.test(v.lang));
        const voz=voces.find(v=>v.voiceURI===data.vozDispositivo)??voces.sort((a,b)=>Number(/natural/i.test(b.name))-Number(/natural/i.test(a.name))||Number(/microsoft/i.test(b.name))-Number(/microsoft/i.test(a.name)))[0];
        if(!voz){
         setMsg('No hay una voz local en español disponible en este equipo. El motor neuronal del servidor funciona también en tablets.');await terminar(false);
        }else{
         const iniciar=()=>{
          if(fin)return;
          reanudar=null;
          const frase=new SpeechSynthesisUtterance(e.texto);
          frase.voice=voz;frase.lang=voz.lang;frase.rate=data.velocidad??0.98;frase.pitch=1;
          frase.volume=Math.min(1,Math.max(0,data.volumen/100));
          frase.onend=()=>void terminar(true);
          frase.onerror=err=>{
           if(err.error==='not-allowed'){reanudar=iniciar;bloqueo()}
           else{setMsg('No se pudo reproducir la voz local del dispositivo.');void terminar(false)}
          };
          hablando=true;speechSynthesis.speak(frase);
         };
         iniciar();
        }
       }
      }else{
       try {
        const r=await apiClient.get(rest+'/cocina/audio/'+e.id,{params:{dispositivo:dispositivo.current},responseType:'blob',signal:ac.signal});
        if(fin)return;
        url=URL.createObjectURL(r.data);audio=new Audio(url);
        audio.volume=Math.min(1,Math.max(0,data.volumen/100));
        audio.onended=()=>void terminar(true);
        audio.onerror=()=>{setMsg('No se pudo reproducir el audio de cocina.');void terminar(false)};
        const iniciar=()=>{
         if(fin||!audio)return;
         reanudar=null;
         void audio.play().catch(error=>{
          if(error.name==='NotAllowedError'){reanudar=iniciar;bloqueo()}
          else{setMsg('No se pudo iniciar el anuncio.');void terminar(false)}
         });
        };
        iniciar();
       }catch(error){
        if(!fin){setMsg(getApiErrorMessage(error,'Motor de voz no disponible'));await terminar(false)}
       }
      }
     }
    }
   }catch(error){
    if(!fin){setMsg(getApiErrorMessage(error,'No se pudo consultar los anuncios'));proximo=Date.now()+15000}
   }finally{
    if(!fin)temporizador=setTimeout(()=>void ciclo(),4000);
   }
  }
  void ciclo();
  return()=>{fin=true;clearTimeout(temporizador);ac.abort();detener();document.removeEventListener('pointerdown',interactuar);document.removeEventListener('keydown',interactuar)};
 },[sede,estacion]);
 return <p className="rounded bg-slate-100 text-slate-700 p-2 text-xs" role="status">{msg}</p>;
}
