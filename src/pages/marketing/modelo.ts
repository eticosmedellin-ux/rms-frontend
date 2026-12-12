export type ConfigMarketing={cupones:boolean;fidelizacion:boolean;calificaciones:boolean;catalogo:boolean;contacto:boolean;referidos:boolean;pqrsf:boolean;recompra:boolean;
 cupon:{activa:boolean;tipo:string;valor:number;minimoOrigen:number;minimoUso:number;dias:number;objetivo:string;productos:number[];categorias:number[];condiciones:string};
 puntos:{activa:boolean;pesosPorPunto:number;puntosFijos:number;valorPunto:number;minimoCanje:number};referido:{activa:boolean;puntos:number;compraMinima:number;maxReferidos:number};
 productos:{productoId:number;nombre:string;descripcion:string;imagen:string;precio:number|null;destacado:boolean}[];canales:{titulo:string;url:string}[];pedidosUrl:string;};
export const herramientas=[['cupones','Cupones y descuentos'],['fidelizacion','Fidelización y puntos'],['calificaciones','Calificaciones y opiniones'],['catalogo','Catálogo de productos'],['contacto','Contacto directo'],['referidos','Programa de referidos'],['pqrsf','PQRSF'],['recompra','Recompra inteligente']] as const;
export const moneda=(n:unknown,currency='COP')=>Number(n??0).toLocaleString('es-CO',{style:'currency',currency,minimumFractionDigits:0,maximumFractionDigits:2});
