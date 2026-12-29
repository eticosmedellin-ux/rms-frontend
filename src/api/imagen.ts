/** Foto de catálogo legible: conserva proporción, limita dimensiones y controla el peso. */
export function comprimirImagen(file:File,anchoMaximo=1600,calidad=.9):Promise<string>{
 return new Promise((resolve,reject)=>{
  if(!file.type.startsWith('image/')||file.size>25*1024*1024){reject(new Error('Selecciona una imagen de hasta 25 MB'));return;}
  const lector=new FileReader();lector.onerror=()=>reject(new Error('No se pudo leer el archivo'));
  lector.onload=()=>{const img=new Image();img.onerror=()=>reject(new Error('No se pudo procesar la imagen'));img.onload=()=>{
   try{
    if(!img.width||!img.height)throw new Error('Imagen vacía');
    let lado=Math.min(anchoMaximo,1600);let calidadActual=Math.min(.95,Math.max(.8,calidad));
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');if(!ctx)throw new Error('No se pudo procesar la imagen');
    let resultado='';
    for(let intento=0;intento<7;intento++){
     const escala=Math.min(1,lado/Math.max(img.width,img.height));canvas.width=Math.max(1,Math.round(img.width*escala));canvas.height=Math.max(1,Math.round(img.height*escala));
     ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(img,0,0,canvas.width,canvas.height);resultado=canvas.toDataURL('image/jpeg',calidadActual);
     if(resultado.length<=2_600_000){resolve(resultado);return;}
     if(calidadActual>.82)calidadActual=.82;else lado=Math.round(lado*.85);
    }
    throw new Error('La imagen sigue siendo demasiado pesada; selecciona otra foto');
   }catch(e){reject(e);}
  };img.src=String(lector.result)};lector.readAsDataURL(file);
 });
}
