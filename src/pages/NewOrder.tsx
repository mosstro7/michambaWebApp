import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { createOrder, LIMITE_FOTOS_PEDIDO } from '@/lib/api';
import {
  BotonElegirFotos,
  GrillaFotosLocales,
  liberarPreviews,
  prepararFotos,
  subirEnSerie,
  type FotoLocal,
} from '@/components/pedido/FotosPedido';
import { useCategorias } from '@/hooks/useCategorias';
import { BARRIOS } from '@/data/mockData';
import { tiposDeTrabajo, estadoGuia, type TipoTrabajo } from '@/data/tiposTrabajo';
import { Button } from '@/components/ui/Button';
import { EncabezadoSeccion } from '@/components/ui/EncabezadoSeccion';
import { EstimacionRango, useEstimacion } from '@/components/pedido/EstimacionPrecio';
import { ChevronLeft, Check } from 'lucide-react';

const STEP_LABELS = ['Categoría', 'Detalles'];
const TOTAL_STEPS = STEP_LABELS.length;

export function NewOrder() {
  const [step, setStep] = useState(1);
  const { categorias: categories, isLoading: isLoadingCats, error: catsError } = useCategorias();
  const [categoriaId, setCategoriaId] = useState('');
  const [titulo, setTitulo] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [barrio, setBarrio] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  // Fotos elegidas: se suben recién después de crear el pedido, una por una.
  const [fotos, setFotos] = useState<FotoLocal[]>([]);
  const [fotosError, setFotosError] = useState('');
  // Pedido ya creado con alguna foto que no se subió: se ofrece ir al detalle.
  const [creado, setCreado] = useState<{ id: string; fallidas: number; conflicto: string | null } | null>(null);
  const fotosRef = useRef(fotos);
  fotosRef.current = fotos;
  useEffect(() => () => liberarPreviews(fotosRef.current), []);

  const navigate = useNavigate();

  useEffect(() => {
    if (catsError) setError(catsError);
  }, [catsError]);

  // Trabajos comunes del rubro: el chip completa el título y deja una guía en
  // la descripción. La guía solo reemplaza una descripción vacía o otra guía.
  // El chip elegido viaja como tipoTrabajo aunque después se edite el título;
  // se quita tocándolo de nuevo.
  const categoriaNombre = categories.find((c) => c.id === categoriaId)?.nombre;
  const tipos = tiposDeTrabajo(categoriaNombre);
  const [tipoElegido, setTipoElegido] = useState<string | null>(null);
  const [guiaAplicada, setGuiaAplicada] = useState('');
  // Rango de ofertas de pedidos parecidos: reemplaza al costo que antes escribía el cliente.
  const { estimacion, cargando: cargandoEstimacion } = useEstimacion(categoriaId || null, tipoElegido);
  // La guía del chip sin tocar no se publica; a medio responder solo se avisa.
  const guia = estadoGuia(guiaAplicada, descripcion);

  const elegirTipo = (t: TipoTrabajo) => {
    if (tipoElegido === t.titulo) {
      setTipoElegido(null);
      return;
    }
    setTitulo(t.titulo);
    setTipoElegido(t.titulo);
    if (!descripcion.trim() || descripcion === guiaAplicada) {
      setDescripcion(t.guia);
      setGuiaAplicada(t.guia);
    }
  };

  // Al cambiar de rubro se borra lo que puso un chip y el cliente no tocó.
  const elegirCategoria = (id: string) => {
    if (id !== categoriaId) {
      if (tipoElegido && titulo === tipoElegido) setTitulo('');
      if (guiaAplicada && descripcion === guiaAplicada) setDescripcion('');
      setTipoElegido(null);
      setGuiaAplicada('');
    }
    setCategoriaId(id);
    setStep(2);
  };

  const elegirFotos = async (archivos: File[]) => {
    setFotosError('');
    const { fotos: nuevas, errores } = await prepararFotos(archivos, LIMITE_FOTOS_PEDIDO - fotos.length);
    if (errores.length) setFotosError(errores.join(' '));
    if (nuevas.length) setFotos((prev) => [...prev, ...nuevas]);
  };

  const quitarFoto = (id: string) => {
    setFotos((prev) => {
      const quitada = prev.find((f) => f.id === id);
      if (quitada) URL.revokeObjectURL(quitada.preview);
      return prev.filter((f) => f.id !== id);
    });
  };

  const cambiarFoto = (id: string, cambio: Partial<FotoLocal>) =>
    setFotos((prev) => prev.map((f) => (f.id === id ? { ...f, ...cambio } : f)));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creado || guia === 'sin-tocar') return;
    setError('');
    setIsSubmitting(true);
    let pedidoId: string;
    try {
      pedidoId = (await createOrder(titulo, descripcion, categoriaId, barrio, tipoElegido)).id;
    } catch (err: any) {
      setError(err.message || 'Error al publicar el pedido');
      setIsSubmitting(false);
      return;
    }
    if (fotos.length) {
      // Si una falla, el pedido igual queda publicado y se reintenta desde el detalle.
      const { fallidas, conflicto } = await subirEnSerie(pedidoId, fotos, cambiarFoto);
      if (fallidas) {
        setCreado({ id: pedidoId, fallidas, conflicto });
        setIsSubmitting(false);
        return;
      }
    }
    setIsSubmitting(false);
    navigate('/');
  };

  const subidas = fotos.filter((f) => f.estado === 'ok').length;
  const subiendoFotos = isSubmitting && fotos.some((f) => f.estado === 'subiendo');

  return (
    <div className="max-w-xl mx-auto pt-4 pb-12">
      <EncabezadoSeccion
        className="mb-6"
        titulo="Publicar Pedido"
        volver={
          <button
            onClick={() => (step === 1 ? navigate(-1) : setStep(step - 1))}
            className="p-2 -ml-2 mr-1 text-icono-secundario"
            aria-label={step === 1 ? 'Volver' : 'Paso anterior'}
          >
            <ChevronLeft size={24} />
          </button>
        }
      />

      <div className="mb-8 space-y-3 px-2">
        <div className="flex items-center justify-between text-sm">
          <span className="font-semibold text-primario">
            Paso {step} de {TOTAL_STEPS}
          </span>
          <span className="text-texto-secundario">{STEP_LABELS[step - 1]}</span>
        </div>
        <div className="flex items-center gap-3">
          {STEP_LABELS.map((_, i) => i + 1).map((s, i) => (
            <span key={s} className="contents">
              <div
                className={`w-8 h-8 rounded-full flex-shrink-0 flex items-center justify-center text-sm font-bold transition-colors ${
                  s < step
                    ? 'bg-positivo-medio text-texto-invertido'
                    : s === step
                    ? 'bg-primario text-texto-invertido'
                    : 'bg-superficie-marcada text-texto-secundario'
                }`}
              >
                {s < step ? <Check size={16} /> : s}
              </div>
              {i < TOTAL_STEPS - 1 && <div className="flex-1 h-px bg-superficie-marcada" />}
            </span>
          ))}
        </div>
        <div
          className="h-1.5 bg-superficie-marcada rounded-full overflow-hidden"
          role="progressbar"
          aria-label="Progreso del pedido"
          aria-valuemin={1}
          aria-valuemax={TOTAL_STEPS}
          aria-valuenow={step}
          aria-valuetext={`Paso ${step} de ${TOTAL_STEPS}: ${STEP_LABELS[step - 1]}`}
        >
          <div
            className="h-full bg-primario rounded-full transition-all duration-500"
            style={{ width: `${(step / TOTAL_STEPS) * 100}%` }}
          />
        </div>
      </div>

      <form onSubmit={handleSubmit}>
        {step === 1 && (
          <div className="space-y-4 animate-in fade-in slide-in-from-right-4 duration-300">
            <h2 className="text-lg font-semibold px-2">¿Qué necesitás arreglar?</h2>

            {isLoadingCats ? (
              <div className="flex justify-center py-12">
                <div className="w-8 h-8 border-4 border-primario border-t-transparent rounded-full animate-spin" />
              </div>
            ) : error ? (
              <div className="rounded-lg bg-error-suave px-4 py-3 text-sm text-error-fuerte border border-error-borde">
                {error}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => elegirCategoria(cat.id)}
                    className={`flex items-center justify-center p-4 rounded-2xl border-2 transition-all ${
                      categoriaId === cat.id
                        ? 'border-primario bg-primario-suave text-primario'
                        : 'border-borde-suave bg-superficie hover:border-borde'
                    }`}
                  >
                    <span className="text-sm font-medium">{cat.nombre}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {step === 2 && (
          <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
            <h2 className="text-lg font-semibold">Contanos más detalles</h2>

            {error && (
              <div className="rounded-lg bg-error-suave px-4 py-3 text-sm text-error-fuerte border border-error-borde">
                {error}
              </div>
            )}

            <div className="space-y-4 text-left">
              {tipos.length > 0 && (
                <div className="space-y-2" data-testid="tipos-trabajo">
                  <p className="text-sm font-medium text-texto-cuerpo">
                    Trabajos comunes en {categoriaNombre}
                    <span className="font-normal text-texto-tenue"> (opcional)</span>
                  </p>
                  <div className="flex flex-wrap gap-2" role="group" aria-label={`Trabajos comunes en ${categoriaNombre}`}>
                    {tipos.map((t) => {
                      const activo = tipoElegido === t.titulo;
                      return (
                        <button
                          key={t.titulo}
                          type="button"
                          aria-pressed={activo}
                          onClick={() => elegirTipo(t)}
                          disabled={isSubmitting || !!creado}
                          className={`px-3 py-1.5 rounded-full border text-sm transition-colors text-left ${
                            activo
                              ? 'bg-primario border-primario text-texto-invertido'
                              : 'bg-superficie border-borde-fuerte text-texto-cuerpo hover:border-primario-medio hover:text-primario'
                          }`}
                        >
                          {t.titulo}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-xs text-texto-secundario">
                    Completa el título y te deja preguntas guía en la descripción. Podés cambiar todo; para quitarlo, tocalo de nuevo.
                  </p>
                </div>
              )}

              <EstimacionRango estimacion={estimacion} rubro={categoriaNombre} cargando={cargandoEstimacion && !estimacion} />

              <div>
                <label className="block text-sm font-medium text-texto-cuerpo mb-1">
                  Título del pedido
                </label>
                <input
                  required
                  value={titulo}
                  onChange={(e) => setTitulo(e.target.value)}
                  placeholder="Ej: Reparación de gotera en baño"
                  className="w-full px-4 py-3 rounded-xl border border-borde-fuerte focus:ring-2 focus:ring-foco focus:border-transparent"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-texto-cuerpo mb-1">
                  Descripción del problema
                </label>
                <textarea
                  required
                  value={descripcion}
                  onChange={(e) => setDescripcion(e.target.value)}
                  placeholder="Ej: Tengo una gotera en el baño principal que moja el piso..."
                  className="w-full px-4 py-3 rounded-xl border border-borde-fuerte focus:ring-2 focus:ring-foco focus:border-transparent min-h-[120px]"
                />
              </div>

              <div>
                <label htmlFor="barrio" className="block text-sm font-medium text-texto-cuerpo mb-1">
                  Tu barrio
                </label>
                <select
                  id="barrio"
                  required
                  value={barrio}
                  onChange={(e) => setBarrio(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-borde-fuerte focus:ring-2 focus:ring-foco focus:border-transparent"
                >
                  <option value="">Seleccioná tu barrio</option>
                  {BARRIOS.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="block text-sm font-medium text-texto-cuerpo">
                    Fotos <span className="font-normal text-texto-tenue">(opcional, hasta {LIMITE_FOTOS_PEDIDO})</span>
                  </span>
                  {fotos.length < LIMITE_FOTOS_PEDIDO && !isSubmitting && !creado && (
                    <BotonElegirFotos onElegidas={elegirFotos} label={fotos.length ? 'Agregar más' : 'Agregar fotos'} />
                  )}
                </div>
                <GrillaFotosLocales fotos={fotos} onQuitar={isSubmitting || creado ? undefined : quitarFoto} />
                {fotosError && <p className="text-xs text-error-texto">{fotosError}</p>}
                {subiendoFotos && (
                  <p className="text-xs text-texto-medio" aria-live="polite">
                    Subiendo fotos: {subidas} de {fotos.length}
                  </p>
                )}
              </div>
            </div>

            {creado ? (
              <div role="alert" className="rounded-xl bg-alerta-suave border border-alerta-borde p-4 space-y-3">
                <p className="text-sm text-alerta-oscuro">
                  <span className="font-semibold">Tu pedido quedó publicado</span>, pero{' '}
                  {creado.fallidas === 1 ? 'una foto no se pudo subir' : `${creado.fallidas} fotos no se pudieron subir`}.
                  {creado.conflicto ? ` ${creado.conflicto}` : ' Podés volver a intentarlo desde el detalle del pedido.'}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" size="sm" onClick={() => navigate(`/order/${creado.id}`)}>
                    Ir al pedido
                  </Button>
                  <Button type="button" size="sm" variant="outline" onClick={() => navigate('/')}>
                    Ir a mis pedidos
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                {guia === 'a-medias' && (
                  <p className="text-xs text-alerta-texto bg-alerta-suave border border-alerta-borde rounded-lg px-3 py-2" data-testid="guia-a-medias">
                    Quedan preguntas de la descripción sin responder. Podés publicar igual.
                  </p>
                )}
                <Button
                  type="submit"
                  className="w-full"
                  isLoading={isSubmitting}
                  disabled={!titulo || !descripcion || !barrio || guia === 'sin-tocar'}
                  aria-describedby={guia === 'sin-tocar' ? 'guia-sin-tocar' : undefined}
                >
                  Publicar Pedido
                </Button>
                {guia === 'sin-tocar' && (
                  <p id="guia-sin-tocar" className="text-xs text-texto-secundario text-center" data-testid="guia-sin-tocar">
                    Completá las preguntas de la descripción
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </form>
    </div>
  );
}
