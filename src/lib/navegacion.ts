import { Role } from '@/types';

// Qué ítem de la Navbar y la TabBar queda activo en cada ruta, incluidas las
// subrutas (decisión de Juan, V-01): el detalle del pedido marca "Mis
// Pedidos" (cliente) o "Feed" (especialista); el chat marca "Área de
// contacto" (cliente) o "Mis Trabajos" (especialista); en el admin, Panel
// cubre /admin, /admin/usuarios/* y /admin/resenas, y Actividad /admin/actividad/*.
// Se compara contra el `to` del ítem.
const empieza = (path: string, prefijo: string) => path === prefijo || path.startsWith(`${prefijo}/`);

export function itemActivo(rol: Role | undefined, to: string, path: string): boolean {
  if (to === '/profile') return empieza(path, '/profile');

  if (rol === Role.ADMIN) {
    if (to === '/admin') return path === '/admin' || empieza(path, '/admin/usuarios') || empieza(path, '/admin/resenas');
    return empieza(path, to);
  }

  if (rol === Role.CLIENTE) {
    if (to === '/') return path === '/' || empieza(path, '/order') || empieza(path, '/new-order') || empieza(path, '/my-orders');
    if (to === '/contact') return empieza(path, '/contact') || empieza(path, '/chats');
  }

  if (rol === Role.ESPECIALISTA) {
    if (to === '/') return path === '/' || empieza(path, '/order') || empieza(path, '/feed');
    if (to === '/my-jobs') return empieza(path, '/my-jobs') || empieza(path, '/chats');
  }

  return path === to;
}
