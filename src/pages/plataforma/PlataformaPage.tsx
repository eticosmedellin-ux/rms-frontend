import IntegracionesPlataforma from './IntegracionesPlataforma';
import {TipoEmpresaN3} from '@/features/operaciones/OperacionN3';
import {FacturacionDianPlataforma} from './FacturacionDianPlataforma';
import {GestionAplicaciones} from '@/features/aplicaciones/GestionAplicaciones';
import {AbrirEmpresa} from './AbrirEmpresa';
import {FichaEmpresaPlataforma,Superadministradores} from './OperacionesPlataforma';
import {PlanesCobrosTab} from './PlanesCobrosTab';
import {GestionUsuarios} from '@/features/sicom/GestionUsuarios';
import EditorApariencia from '@/features/apariencia/EditorApariencia';
import {DobleFactor} from '@/features/sicom/DobleFactor';
import {ContadoresPlataforma} from '@/features/sicom/ContadoresPlataforma';
import {getApiErrorMessage} from '@/api/errors';
import { Fragment, useState } from 'react';
import { Settings2, Trash2 } from 'lucide-react';
import { useEmpresasPlataforma, useSuspenderEmpresa, useActivarEmpresa, useEliminarEmpresa } from '@/hooks/usePlataforma';
import { LoadingState, EmptyState } from '@/components/ui/States';
import { Modal } from '@/components/ui/Modal';
import { CodigosInvitacionTab } from '@/pages/plataforma/CodigosInvitacionTab';
import { PlanEmpresaModal } from '@/pages/plataforma/PlanEmpresaModal';
import { BackupsTab } from '@/pages/plataforma/BackupsTab';
import { CobroAutomaticoTab } from '@/pages/plataforma/CobroAutomaticoTab';
import { AyudaAdminTab } from '@/pages/plataforma/AyudaAdminTab';
import { NoticiasLoginTab } from '@/pages/plataforma/NoticiasLoginTab';
import { TiposNegocioTab } from '@/pages/plataforma/TiposNegocioTab';
import { DashboardEjecutivoTab } from '@/pages/plataforma/DashboardEjecutivoTab';

const TABS = [
  { id: 'usuarios', label: 'Usuarios por empresa' },
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'seguridad', label: 'Seguridad' },
  { id: 'facturacion-dian', label: 'Factura electrónica' },
  { id: 'integraciones', label: 'IA, API y automatizaciones' },
  { id: 'apariencia', label: 'Apariencia en vivo' },
  { id: 'contadores', label: 'Contadores' },
  { id: 'empresas', label: 'Empresas' },
  { id: 'aplicaciones', label: 'Aplicaciones' },
  { id: 'codigos', label: 'Códigos de invitación' },
  { id: 'backups', label: 'Copias de seguridad' },
  { id: 'cobro', label: 'Cobro automático' },
  { id: 'cobros-manuales', label: 'Planes y cobros' },
  { id: 'noticias', label: 'Noticias del login' },
  { id: 'tipos-negocio', label: 'Tipos de negocio' },
  { id: 'ayuda', label: 'Asistente de ayuda' },
] as const;

type TabId = (typeof TABS)[number]['id'];

export default function PlataformaPage() {
  const [tab, setTab] = useState<TabId>('dashboard');

  return (
    <div>
      <h1 className="font-display text-2xl font-semibold text-ink-800">Plataforma</h1>
      <p className="mt-1 text-sm text-ink-400">
        Empresas que rentan el sistema y códigos de invitación. Este panel solo lo ves tú, como superadministrador.
      </p>

      <div className="mt-5 flex gap-1 overflow-x-auto border-b border-ink-100">
        {TABS.map(({ id, label }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
              tab === id ? 'border-ink-800 text-ink-800' : 'border-transparent text-ink-400 hover:text-ink-600'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-5">
        {tab === 'usuarios' && <EmpresasTab />}
        {tab === 'dashboard' && <DashboardEjecutivoTab />}
        {tab === 'seguridad' && <div className="space-y-4"><DobleFactor /><Superadministradores /></div>}
        {tab === 'apariencia' && <EditorApariencia />}
        {tab === 'contadores' && <ContadoresPlataforma />}
        {tab === 'aplicaciones' && <GestionAplicaciones />}
        {tab === 'empresas' && <EmpresasTab />}
        {tab === 'facturacion-dian' && <FacturacionDianPlataforma />}
        {tab === 'integraciones' && <IntegracionesPlataforma />}
        {tab === 'codigos' && <CodigosInvitacionTab />}
        {tab === 'backups' && <BackupsTab />}
        {tab === 'cobros-manuales' && <PlanesCobrosTab />}
        {tab === 'cobro' && <CobroAutomaticoTab />}
        {tab === 'noticias' && <NoticiasLoginTab />}
        {tab === 'tipos-negocio' && <TiposNegocioTab />}
        {tab === 'ayuda' && <AyudaAdminTab />}
      </div>
    </div>
  );
}

function EmpresasTab() {
  const [abiertas,setAbiertas] = useState<Set<number>>(new Set());
  function alternar(id:number) {
    setAbiertas(prev => { const sig = new Set(prev); if (sig.has(id)) sig.delete(id); else sig.add(id); return sig; });
  }
  const [fichaEmpresa,setFichaEmpresa]=useState<number|null>(null);
  const { data: empresas, isLoading } = useEmpresasPlataforma();
  const suspender = useSuspenderEmpresa();
  const activar = useActivarEmpresa();
  const eliminar = useEliminarEmpresa();
  const [empresaPlan, setEmpresaPlan] = useState<{ id: number; nombre: string } | null>(null);
  const [empresaEliminar, setEmpresaEliminar] = useState<{ id: number; nombre: string } | null>(null);
  const [confirmacionTexto, setConfirmacionTexto] = useState('');

  return (
    <div>
      {fichaEmpresa!==null&&<FichaEmpresaPlataforma id={fichaEmpresa} cerrar={()=>setFichaEmpresa(null)}/>}

      {isLoading ? (
        <div className="mt-6">
          <LoadingState />
        </div>
      ) : empresas && empresas.length > 0 ? (
        <div className="mt-6 overflow-x-auto rounded-xl border border-ink-100 bg-white shadow-card">
          <table className="w-full text-sm">
            <thead className="border-b border-ink-100 bg-ink-50 text-xs text-ink-500">
              <tr>
                <th className="px-4 py-3 text-left font-medium">Empresa</th>
                <th className="px-4 py-3 text-left font-medium">NIT</th>
                <th className="px-4 py-3 text-right font-medium">Usuarios</th>
                <th className="px-4 py-3 text-left font-medium">Registrada</th>
                <th className="px-4 py-3 text-left font-medium">Estado</th>
                <th className="px-4 py-3 text-right font-medium">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-50">
              {[...empresas].sort((a,b)=>new Date(b.creadoEn).getTime()-new Date(a.creadoEn).getTime()||b.id-a.id).map((e) => (
                <Fragment key={e.id}><tr className="hover:bg-ink-50/60">
                  <td className="px-4 py-3">
                    <button type="button" aria-expanded={abiertas.has(e.id)} onClick={()=>alternar(e.id)} className="text-left font-medium text-ink-800 underline">{abiertas.has(e.id) ? '▾' : '▸'} {e.nombreComercial ?? e.nombre}</button>
                    <p className="text-xs text-ink-400">{e.nombre}</p>
                  </td>
                  <td className="px-4 py-3 text-ink-500">{e.nit ?? '—'}</td>
                  <td className="px-4 py-3 text-right text-ink-700">{e.cantidadUsuarios}</td>
                  <td className="px-4 py-3 text-ink-500">
                    {new Date(e.creadoEn).toLocaleDateString('es-CO')}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                        e.estado ? 'bg-success-50 text-success-600' : 'bg-danger-50 text-danger-600'
                      }`}
                    >
                      {e.estado ? 'Activa' : 'Suspendida'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex justify-end gap-2">
                      <AbrirEmpresa id={e.id} nombre={e.nombre} activa={e.estado}/>
                      <button type="button" className="text-xs underline" onClick={()=>setFichaEmpresa(e.id)}>Ver ficha</button>
                      <button
                        onClick={() => setEmpresaPlan({ id: e.id, nombre: e.nombreComercial ?? e.nombre })}
                        title="Gestionar plan y licencia"
                        className="rounded-lg p-1.5 text-ink-400 hover:bg-ink-100 hover:text-ink-700"
                      >
                        <Settings2 size={16} />
                      </button>
                      {e.estado ? (
                        <button
                          onClick={() => suspender.mutate(e.id)}
                          className="rounded-lg border border-ink-200 px-3 py-1.5 text-xs font-medium text-ink-600 hover:border-danger-500 hover:text-danger-500"
                        >
                          Suspender
                        </button>
                      ) : (
                        <button
                          onClick={() => activar.mutate(e.id)}
                          className="rounded-lg bg-ink-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-ink-700"
                        >
                          Reactivar
                        </button>
                      )}
                      <button
                        onClick={() => {
                          setEmpresaEliminar({ id: e.id, nombre: e.nombreComercial ?? e.nombre });
                          setConfirmacionTexto('');
                        }}
                        title="Eliminar empresa (ya no funcional)"
                        className="rounded-lg p-1.5 text-ink-300 hover:bg-danger-50 hover:text-danger-500"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
                {abiertas.has(e.id) && <tr><td colSpan={6} className="bg-ink-50 px-4 py-3"><TipoEmpresaN3 id={e.id}/><GestionUsuarios plataforma empresaId={e.id}/></td></tr>}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="mt-6">
          <EmptyState title="Sin empresas registradas todavía" />
        </div>
      )}

      <PlanEmpresaModal
        isOpen={empresaPlan !== null}
        onClose={() => setEmpresaPlan(null)}
        empresaId={empresaPlan?.id ?? null}
        empresaNombre={empresaPlan?.nombre ?? ''}
      />

      <Modal isOpen={empresaEliminar !== null} onClose={() => setEmpresaEliminar(null)} title="Eliminar empresa" size="sm">
        {empresaEliminar && (
          <div className="space-y-4">
            <p className="text-sm text-ink-600">
              Vas a eliminar <span className="font-semibold text-ink-800">{empresaEliminar.nombre}</span>. Sus datos
              (ventas, facturas, usuarios, archivos e historial) se borrarán definitivamente. Esta acción no puede deshacerse.
            </p>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-ink-600">
                Escribe <span className="font-mono font-semibold">ELIMINAR EMPRESA {empresaEliminar.id}</span> para confirmar
              </span>
              <input className="input" value={confirmacionTexto} onChange={(e) => setConfirmacionTexto(e.target.value)} />
            </label>
            <div className="flex justify-end gap-3 pt-2">
              <button
                onClick={() => setEmpresaEliminar(null)}
                className="rounded-lg border border-ink-200 px-4 py-2 text-sm font-medium text-ink-600 hover:bg-ink-50"
              >
                Cancelar
              </button>
              <button
                onClick={async () => {
                  try{await eliminar.mutateAsync({id:empresaEliminar.id,confirmacion:confirmacionTexto});}catch(e){window.alert(getApiErrorMessage(e,'No se pudo eliminar la empresa'));return;}
                  setEmpresaEliminar(null);
                }}
                disabled={confirmacionTexto !== `ELIMINAR EMPRESA ${empresaEliminar.id}` || eliminar.isPending}
                className="rounded-lg bg-danger-500 px-4 py-2 text-sm font-semibold text-white hover:bg-danger-600 disabled:opacity-50"
              >
                Eliminar empresa
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
