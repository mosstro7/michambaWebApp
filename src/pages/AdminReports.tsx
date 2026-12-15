import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Circle, ExternalLink } from 'lucide-react';
import { getReports, toggleReportRevisado, isApiError } from '@/lib/api';
import type { Report } from '@/lib/api';
import { formatDateTime } from '@/utils';

const ROL_COLORS: Record<string, string> = {
  CLIENTE: 'bg-rol-cliente-suave text-rol-cliente',
  ESPECIALISTA: 'bg-rol-especialista-suave text-rol-especialista',
  ADMIN: 'bg-rol-admin-suave text-rol-admin',
};

function RolBadge({ rol }: { rol: string }) {
  return (
    <span className={`text-xs font-bold px-2 py-0.5 rounded-full uppercase ${ROL_COLORS[rol] ?? 'bg-superficie-hundida text-texto-medio'}`}>
      {rol}
    </span>
  );
}

export function AdminReports() {
  const [reports, setReports] = useState<Report[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [toggling, setToggling] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');

  const cargarReportes = () =>
    getReports()
      .then(setReports)
      .catch((err: Error) => setError(err.message || 'Error al cargar reportes'))
      .finally(() => setIsLoading(false));

  useEffect(() => {
    cargarReportes();
  }, []);

  const handleToggleRevisado = async (id: string) => {
    setToggling(id);
    setActionError('');
    try {
      const updated = await toggleReportRevisado(id);
      setReports((prev) => prev.map((r) => (r.id === id ? { ...r, revisado: updated.revisado } : r)));
    } catch (err) {
      setActionError((err as Error).message || 'No se pudo actualizar el reporte');
      // 409 "El reporte cambió mientras lo revisabas" (otro admin lo tocó): se
      // relee la lista para mostrar el estado real.
      if (isApiError(err) && err.status === 409) cargarReportes();
    } finally {
      setToggling(null);
    }
  };

  return (
    <div className="space-y-6 pt-4">
      <div>
        <h1 className="text-2xl font-bold">Reportes</h1>
        <p className="text-texto-secundario text-sm">Denuncias enviadas por usuarios</p>
      </div>

      {isLoading && (
        <div className="flex justify-center py-20">
          <div className="w-8 h-8 border-4 border-primario border-t-transparent rounded-full animate-spin" />
        </div>
      )}

      {error && (
        <div className="rounded-lg bg-error-suave px-4 py-3 text-sm text-error-fuerte border border-error-borde">
          {error}
        </div>
      )}

      {actionError && (
        <div className="rounded-lg bg-error-suave px-4 py-3 text-sm text-error-fuerte border border-error-borde">
          {actionError}
        </div>
      )}

      {!isLoading && !error && (
        <div className="bg-superficie rounded-2xl border border-borde-suave overflow-hidden">
          <div className="px-4 py-3 border-b border-borde-suave text-xs font-semibold text-texto-secundario uppercase tracking-wide">
            {reports.length} reporte{reports.length !== 1 ? 's' : ''}
          </div>

          {reports.length === 0 ? (
            <p className="px-4 py-12 text-center text-sm text-texto-tenue">No hay reportes todavía.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-superficie-suave text-xs text-texto-secundario uppercase">
                  <tr>
                    <th className="px-4 py-3 text-left font-semibold">Fecha</th>
                    <th className="px-4 py-3 text-left font-semibold">Reportante</th>
                    <th className="px-4 py-3 text-left font-semibold">Reportado</th>
                    <th className="px-4 py-3 text-left font-semibold">Motivo</th>
                    <th className="px-4 py-3 text-left font-semibold">Pedido</th>
                    <th className="px-4 py-3 text-center font-semibold">Revisado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-borde-tenue">
                  {reports.map((r) => (
                    <tr
                      key={r.id}
                      className={`hover:bg-superficie-hover transition-colors ${r.revisado ? 'opacity-60' : ''}`}
                    >
                      <td className="px-4 py-3 text-texto-secundario whitespace-nowrap">
                        {formatDateTime(r.creadoEn)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-0.5">
                          <span className="font-medium text-texto">
                            {r.reportante.nombre} {r.reportante.apellido}
                          </span>
                          <RolBadge rol={r.reportante.rol} />
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-0.5">
                          <span className="font-medium text-texto">
                            {r.reportado.nombre} {r.reportado.apellido}
                          </span>
                          <RolBadge rol={r.reportado.rol} />
                        </div>
                      </td>
                      <td className="px-4 py-3 text-texto-cuerpo max-w-xs">
                        <span className="line-clamp-2">{r.motivo}</span>
                      </td>
                      <td className="px-4 py-3">
                        <Link
                          to={`/order/${r.pedido.id}`}
                          className="inline-flex items-center gap-1 text-primario hover:text-primario-oscuro hover:underline"
                        >
                          <span className="truncate max-w-[140px]">{r.pedido.titulo}</span>
                          <ExternalLink size={12} className="flex-shrink-0" />
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <button
                          onClick={() => handleToggleRevisado(r.id)}
                          disabled={toggling === r.id}
                          className="inline-flex items-center justify-center text-texto-tenue hover:text-primario-medio disabled:opacity-40 transition-colors"
                          title={r.revisado ? 'Marcar como no revisado' : 'Marcar como revisado'}
                        >
                          {toggling === r.id ? (
                            <div className="w-5 h-5 border-2 border-primario-medio border-t-transparent rounded-full animate-spin" />
                          ) : r.revisado ? (
                            <CheckCircle2 size={20} className="text-primario-medio" />
                          ) : (
                            <Circle size={20} />
                          )}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
