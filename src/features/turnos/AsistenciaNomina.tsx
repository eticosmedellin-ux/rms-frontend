import {useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {apiClient} from '@/api/client';
import {useAuthStore} from '@/stores/authStore';
import {horas} from './TurnosLaborales';
type Resumen={turnos:number;minutos_trabajados:number;minutos_extra:number;extra_aprobados:number;pendientes:number};
export function AsistenciaNomina({id}:{id:number}){
 const a=useAuthStore(),[desde,setDesde]=useState(''),[hasta,setHasta]=useState('');
 const q=useQuery({queryKey:['asistencia-nomina',a.empresaId,a.usuarioId,id,desde,hasta],enabled:!!desde&&!!hasta&&desde<=hasta,retry:false,queryFn:async()=> (await apiClient.get<Resumen>('/nomina/trabajadores/'+id+'/asistencia',{params:{desde,hasta}})).data});
 return <section className="my-3 rounded-xl border p-3"><h3 className="font-semibold">Asistencia y horas adicionales</h3><div className="grid grid-cols-2 gap-2"><label>Desde<input type="date" className="input" value={desde} onChange={e=>setDesde(e.target.value)}/></label><label>Hasta<input type="date" className="input" value={hasta} onChange={e=>setHasta(e.target.value)}/></label></div>{q.isError&&<p className="mt-2 text-amber-700">No se pudo obtener la asistencia. Comprueba el usuario asociado y el período.</p>}{q.data&&<div className="mt-2 grid grid-cols-2 gap-2 text-sm"><span>Turnos: {q.data.turnos}</span><span>Trabajado: {horas(q.data.minutos_trabajados)}</span><span>Extra registrado: {horas(q.data.minutos_extra)}</span><span>Extra aprobado: {horas(q.data.extra_aprobados)}</span><span>Pendientes: {q.data.pendientes}</span></div>}<p className="mt-2 text-xs">La asistencia no modifica automáticamente el pago. Revisa los recargos y conceptos aplicables antes de confirmar nómina.</p></section>;
}
