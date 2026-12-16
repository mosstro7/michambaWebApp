import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { getCategoryIcon } from '@/components/ui/CategoryIcon';
import { CATEGORIES } from '@/data/mockData';
import { Star, ShieldCheck, Zap, Users, Download } from 'lucide-react';
import { motion } from 'motion/react';

// Divisor decorativo: dos líneas finas y un rombo.
function Divisor({ className = '' }: { className?: string }) {
  return (
    <div className={`flex items-center gap-3 ${className}`} aria-hidden="true">
      <span className="h-px flex-1 bg-primario/25" />
      <span className="w-1.5 h-1.5 rotate-45 bg-primario/45" />
      <span className="h-px flex-1 bg-primario/25" />
    </div>
  );
}

export function Landing() {
  return (
    <>
    {/* Madera de fondo (solo landing y login). Va fuera del contenedor: adentro,
        space-y-10 le sumaba 40 px de margen inferior y, al ser fixed, dejaba una
        franja crema al pie de la ventana. */}
    <div className="fixed inset-0 -z-10 bg-madera-veta" aria-hidden="true" />
    {/* En mobile el margen de abajo ya lo pone Layout (pb-20). */}
    <div className="flex flex-col space-y-10 pt-6 md:pb-20">

      {/* Hero Section */}
      <section className="vidrio rounded-3xl mx-4 pt-10 pb-8 text-center space-y-6 shadow-sm">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <h1 className="text-4xl md:text-5xl font-semibold tracking-tight text-texto px-4">
            Solucioná tus problemas, <span className="text-primario-medio italic">encontrá a tu experto.</span>
          </h1>
          <Divisor className="max-w-xs mx-auto mt-5 px-4" />
          <p className="mt-4 text-lg text-texto-medio max-w-2xl mx-auto px-4">
            La plataforma para conectar especialistas verificados de Buenos Aires con clientes que necesitan soluciones hoy mismo.
          </p>
        </motion.div>
        
        <motion.div 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.3 }}
          className="flex flex-col sm:flex-row gap-4 justify-center px-4"
        >
          <Link to="/register">
            <Button size="lg" className="w-full sm:w-auto">
              Empezar ahora
            </Button>
          </Link>
          <Link to="/login">
            <Button size="lg" variant="accion" className="w-full sm:w-auto">
              Tengo una cuenta
            </Button>
          </Link>
          <a
            href="https://github.com/mosstro7/michambaWebApp/releases/latest"
            target="_blank"
            rel="noopener noreferrer"
          >
            <Button
              size="lg"
              leftIcon={<Download size={18} />}
              className="w-full sm:w-auto bg-acento hover:bg-primario-medio"
            >
              Descargar app
            </Button>
          </a>
        </motion.div>
      </section>

      {/* Categories Grid */}
      <section className="vidrio rounded-3xl mx-4 py-6 space-y-5 shadow-sm">
        <h2 className="text-2xl font-semibold px-4 md:px-6">¿Qué estás buscando?</h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 px-4 md:px-6">
          {CATEGORIES.slice(0, 8).map((cat, i) => {
            const Icon = getCategoryIcon(cat.nombre);
            return (
            <motion.div
              key={cat.id}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: i * 0.05 }}
            >
              <Card className="flex flex-col items-center justify-center py-6 bg-madera-calida border-primario/15 hover:border-primario-vivo transition-all cursor-pointer">
                <Icon size={32} className="text-primario mb-3" aria-hidden="true" />
                <span className="font-semibold text-sm">{cat.nombre}</span>
              </Card>
            </motion.div>
            );
          })}
        </div>
      </section>

      {/* Features */}
      <section className="bg-primario rounded-3xl p-8 text-texto-invertido mx-4 shadow-sm">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          <FeatureItem 
            icon={<ShieldCheck size={32} />} 
            title="Especialistas Verificados" 
            desc="Revisamos la documentación que suben los especialistas."
          />
          <FeatureItem 
            icon={<Zap size={32} />} 
            title="Respuesta Rápida" 
            desc="Recibí propuestas de especialistas de tu zona."
          />
          <FeatureItem 
            icon={<Star size={32} />}
            title="Reseñas en las dos direcciones"
            desc="Clientes y especialistas se califican después de cada trabajo."
          />
        </div>
      </section>

      {/* Specialist CTA */}
      <section className="vidrio rounded-3xl p-8 mx-4 text-center space-y-4 shadow-sm">
        <h2 className="text-2xl font-semibold">¿Sos especialista?</h2>
        <Divisor className="max-w-[10rem] mx-auto" />
        <p className="text-texto-medio max-w-md mx-auto">
          Unite a la red de prestadores de servicios de Buenos Aires y hacé crecer tu negocio.
        </p>
        <Link to="/register?role=especialista" className="inline-block">
          <Button variant="accion" className="whitespace-nowrap">
            Registrarme como especialista
          </Button>
        </Link>
      </section>
    </div>
    </>
  );
}

function FeatureItem({ icon, title, desc }: { icon: any, title: string, desc: string }) {
  return (
    <div className="flex flex-col items-center text-center space-y-2">
      <div className="p-3 bg-velo-claro/10 rounded-2xl mb-2">
        {icon}
      </div>
      <h3 className="font-bold text-lg">{title}</h3>
      <p className="text-boton-tenue text-sm">{desc}</p>
    </div>
  );
}
