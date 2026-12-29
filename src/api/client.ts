import {enPractica} from '@/stores/pestanaEmpresa';
import {adjuntarSoportes,solicitarSoporte} from '@/lib/soportePago';
import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { useAuthStore } from '@/stores/authStore';
import type { LoginResponse } from '@/types/auth';

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL ?? '/api',
  params: {_fotos: 2},
  headers: { 'Content-Type': 'application/json' },
  ...(enPractica ? {adapter: async () => {throw new Error('Conexión deshabilitada en la práctica');}} : {}),
});

// Adjunta el access token vigente a cada petición saliente.
apiClient.interceptors.request.use(async (config: InternalAxiosRequestConfig) => {
  if(enPractica){config.headers.delete('Authorization');return config;}
  if(config.method==='post'){
    const pagos = config.data?.pagos;
    const transferenciaOpcional = config.url === '/ventas' && Array.isArray(pagos)
      && pagos.some(p => p?.metodoPago === 'TRANSFERENCIA' && !p.soporte && Number(p.monto)>0)
      && (await apiClient.get<{exigirSoporteTransferencia?: boolean}>('/empresa')).data.exigirSoporteTransferencia === false;
    await adjuntarSoportes(config.data, transferenciaOpcional);const r=config.data as Record<string,unknown>|undefined;if(r&&/\/(anticipos|anticipar|abonos|anticipo)$/.test(config.url??'')&&['TRANSFERENCIA','TARJETA'].includes(String(r.metodo))&&!r.soporte)r.soporte=await solicitarSoporte(String(r.metodo));}
  const { accessToken } = useAuthStore.getState();
  const publica = config.url?.startsWith('/auth/') || config.url === '/noticias-login/activas' || config.url === '/apariencia/publica';
  if (accessToken && !publica) {
    config.headers.set('Authorization', `Bearer ${accessToken}`);
  }
  return config;
});

let versionPermisos='';
let refreshPromise: Promise<string> | null = null;

async function refreshAccessToken(): Promise<string> {
  const { refreshToken, updateAccessToken, logout } = useAuthStore.getState();
  if (!refreshToken) {
    logout();
    throw new Error('No hay refresh token disponible');
  }

  const response = await axios.post<LoginResponse>(
    `${import.meta.env.VITE_API_BASE_URL ?? '/api'}/auth/refresh`,
    { refreshToken }
  );
  updateAccessToken(response.data.accessToken);
  return response.data.accessToken;
}

// Si una petición responde 401, intenta refrescar el token UNA sola vez y reintenta.
// Si el refresh también falla, cierra la sesión (el ProtectedRoute redirige al login).
apiClient.interceptors.response.use(
  (response) => {
    const version=response.headers['x-sicom-permisos-version'];
    const actual=useAuthStore.getState();
    const llave=String(actual.empresaId)+':'+String(actual.usuarioId)+':'+String(version);
    if(typeof version==='string' && versionPermisos!==llave && response.config.url!=='/permisos-empresa/estado-sesion' && response.config.headers?.Authorization==='Bearer '+actual.accessToken) {
      versionPermisos=llave;
      void apiClient.get<{permisos:string[];roles:string[];esAdministradorTotal:boolean}>('/permisos-empresa/estado-sesion').then(r=>{
        const ahora=useAuthStore.getState();
        if(ahora.empresaId===actual.empresaId&&ahora.usuarioId===actual.usuarioId)useAuthStore.setState(r.data);
      }).catch(()=>{versionPermisos='';});
    }
    return response;
  },
  async (error: AxiosError) => {
    const originalRequest = error.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;

    if (!enPractica && error.response?.status === 401 && originalRequest && !originalRequest.url?.startsWith('/auth/') && originalRequest.url !== '/noticias-login/activas' && originalRequest.url !== '/apariencia/publica' && !originalRequest._retry) {
      originalRequest._retry = true;
      try {
        refreshPromise ??= refreshAccessToken().finally(() => {
          refreshPromise = null;
        });
        const newToken = await refreshPromise;
        originalRequest.headers.set('Authorization', `Bearer ${newToken}`);
        return apiClient(originalRequest);
      } catch {
        useAuthStore.getState().logout();
      }
    }

    return Promise.reject(error);
  }
);
