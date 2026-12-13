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
import { tiposDeTrabajo, type TipoTrabajo } from '@/data/tiposTrabajo';
import { Button } from '@/components/ui/Button';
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
    if (creado) return;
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
      <div className="flex items-center mb-6">
        <button
          onClick={() => (step === 1 ? navigate(-1) : setStep(step - 1))}
          className="p-2 -ml-2 text-gray-500"
          aria-label={step === 1 ? 'Volver' : 'Paso anterior'}
        >
          <ChevronLeft size={24} />
        </button>
        <h1 className="text-xl font-bold ml-2">Publicar Pedido</h1>
      </div>

      <div className="mb-8 space-y-3 px-2">
        <div className="flex items-center justify-between text-sm">
          <span className="font-semibold text-teal-700">
            Paso {step} de {TOTAL_STEPS}
          </span>
          <span className="text-gray-500">{STEP_LABELS[step - 1]}</span>
        </div>
        <div className="flex items-center gap-3">
          {STEP_LABELS.map((_, i) => i + 1).map((s, i) => (
            <span key={s} className="contents">
              <div
                className={`w-8 h-8 rounded-full flex-shrink-0 flex items-center justify-center text-sm font-bold transition-colors ${
                  s < step
                    ? 'bg-green-500 text-white'
                    : s === step
                    ? 'bg-teal-700 text-white'
                    : 'bg-gray-200 text-gray-500'
                }`}
              >
                {s < step ? <Check size={16} /> : s}
              </div>
              {i < TOTAL_STEPS - 1 && <div className="flex-1 h-px bg-gray-200" />}
            </span>
          ))}
        </div>
        <div
          className="h-1.5 bg-gray-200 rounded-full overflow-hidden"
          role="progressbar"
          aria-valuemin={1}
          aria-valuemax={TOTAL_STEPS}
          aria-valuenow={step}
          aria-valuetext={`Paso ${step} de ${TOTAL_STEPS}: ${STEP_LABELS[step - 1]}`}
        >
          <div
            className="h-full bg-teal-700 rounded-full transition-all duration-500"
            style={{ width: `${(step / TOTAL_STEPS) * 100}%` }}
          />
        </div>
      </div>

      <form onSubmit={handleSubmit}>
        {step === 1 && (
          <div className="space-y-4 animate-in fade-in slide-in-from-right-4 duration-300">
            <h2 className="text-lg font-semibold px-2">¿Qué necesitas arreglar?</h2>

            {isLoadingCats ? (
              <div className="flex justify-center py-12">
                <div className="w-8 h-8 border-4 border-teal-700 border-t-transparent rounded-full animate-spin" />
              </div>
            ) : error ? (
              <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700 border border-red-200">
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
                        ? 'border-teal-700 bg-teal-50 text-teal-700'
                        : 'border-gray-100 bg-white hover:border-gray-200'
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
            <h2 className="text-lg font-semibold">Cuéntanos más detalles</h2>

            {error && (
              <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700 border border-red-200">
                {error}
              </div>
            )}

            <div className="space-y-4 text-left">
              {tipos.length > 0 && (
                <div className="space-y-2" data-testid="tipos-trabajo">
                  <p className="text-sm font-medium text-gray-700">
                    Trabajos comunes en {categoriaNombre}
                    <span className="font-normal text-gray-400"> (opcional)</span>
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
                              ? 'bg-teal-700 border-teal-700 text-white'
                              : 'bg-white border-gray-300 text-gray-700 hover:border-teal-600 hover:text-teal-700'
                          }`}
                        >
                          {t.titulo}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-xs text-gray-500">
                    Completa el título y te deja preguntas guía en la descripción. Podés cambiar todo; para quitarlo, tocalo de nuevo.
                  </p>
                </div>
              )}

              <EstimacionRango estimacion={estimacion} rubro={categoriaNombre} cargando={cargandoEstimacion && !estimacion} />

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Título del pedido
                </label>
                <input
                  required
                  value={titulo}
                  onChange={(e) => setTitulo(e.target.value)}
                  placeholder="Ej: Reparación de gotera en baño"
                  className="w-full px-4 py-3 rounded-xl border border-gray-300 focus:ring-2 focus:ring-teal-600 focus:border-transparent"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Descripción del problema
                </label>
                <textarea
                  required
                  value={descripcion}
                  onChange={(e) => setDescripcion(e.target.value)}
                  placeholder="Ej: Tengo una gotera en el baño principal que moja el piso..."
                  className="w-full px-4 py-3 rounded-xl border border-gray-300 focus:ring-2 focus:ring-teal-600 focus:border-transparent min-h-[120px]"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Tu barrio
                </label>
                <select
                  required
                  value={barrio}
                  onChange={(e) => setBarrio(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-gray-300 focus:ring-2 focus:ring-teal-600 focus:border-transparent"
                >
                  <option value="">Selecciona tu barrio</option>
                  {BARRIOS.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="block text-sm font-medium text-gray-700">
                    Fotos <span className="font-normal text-gray-400">(opcional, hasta {LIMITE_FOTOS_PEDIDO})</span>
                  </span>
                  {fotos.length < LIMITE_FOTOS_PEDIDO && !isSubmitting && !creado && (
                    <BotonElegirFotos onElegidas={elegirFotos} label={fotos.length ? 'Agregar más' : 'Agregar fotos'} />
                  )}
                </div>
                <GrillaFotosLocales fotos={fotos} onQuitar={isSubmitting || creado ? undefined : quitarFoto} />
                {fotosError && <p className="text-xs text-red-600">{fotosError}</p>}
                {subiendoFotos && (
                  <p className="text-xs text-gray-600" aria-live="polite">
                    Subiendo fotos: {subidas} de {fotos.length}
                  </p>
                )}
              </div>
            </div>

            {creado ? (
              <div role="alert" className="rounded-xl bg-amber-50 border border-amber-200 p-4 space-y-3">
                <p className="text-sm text-amber-900">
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
              <Button
                type="submit"
                className="w-full"
                isLoading={isSubmitting}
                disabled={!titulo || !descripcion || !barrio}
              >
                Publicar Pedido
              </Button>
            )}
          </div>
        )}
      </form>
    </div>
  );
}
