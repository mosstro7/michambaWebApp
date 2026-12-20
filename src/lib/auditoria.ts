import type { AccionAuditoria, ItemAuditoria, UsuarioAuditoria } from '@/lib/api';
import { formatCurrency, formatFechaAR } from '@/utils';

// ── Grupos de acciones: chips de filtro, ícono y color de cada registro ──

export type GrupoAuditoria =
  | 'cuentas'
  | 'pedidos'
  | 'propuestas'
  | 'resenas'
  | 'solicitudes'
  | 'documentos'
  | 'reportes';

export const GRUPOS_AUDITORIA: { id: GrupoAuditoria; label: string; acciones: AccionAuditoria[] }[] = [
  {
    id: 'pedidos',
    label: 'Pedidos',
    acciones: [
      'PEDIDO_CREADO',
      'PEDIDO_EDITADO',
      'PEDIDO_CANCELADO',
      'PEDIDO_DADO_DE_BAJA',
      'PEDIDO_FINALIZADO',
      'FOTO_SUBIDA',
      'FOTO_BORRADA',
      'FOTO_MODERADA',
    ],
  },
  {
    id: 'propuestas',
    label: 'Propuestas',
    acciones: [
      'PROPUESTA_ENVIADA',
      'PROPUESTA_EDITADA',
      'PROPUESTA_RETIRADA',
      'PROPUESTA_RECHAZADA',
      'PROPUESTA_REACTIVADA',
      'PROPUESTA_ACEPTADA',
      'PROPUESTA_DESISTIDA',
      'TRABAJO_ABANDONADO',
    ],
  },
  { id: 'resenas', label: 'Reseñas', acciones: ['RESENA_CREADA', 'RESENA_OCULTADA', 'RESENA_MOSTRADA'] },
  {
    id: 'solicitudes',
    label: 'Solicitudes',
    acciones: [
      'SOLICITUD_CREADA',
      'SOLICITUD_CANCELADA',
      'SOLICITUD_APROBADA',
      'SOLICITUD_RECHAZADA',
      // Tanda K: el plan Plus sin pasar por una solicitud.
      'PREMIUM_CANCELADO',
      'PREMIUM_REANUDADO',
      'PLAN_VENCIDO',
    ],
  },
  {
    id: 'documentos',
    label: 'Documentos',
    acciones: ['DOCUMENTO_SUBIDO', 'DOCUMENTO_BORRADO', 'DOCUMENTO_REVISADO', 'DOCUMENTO_VISTO'],
  },
  { id: 'reportes', label: 'Reportes', acciones: ['REPORTE_CREADO', 'REPORTE_REVISADO'] },
  {
    id: 'cuentas',
    label: 'Cuentas',
    acciones: [
      'USUARIO_REGISTRADO',
      'LOGIN',
      'LOGIN_FALLIDO',
      'LOGIN_BLOQUEADO',
      'OFICIOS_CARGADOS',
      'PLAN_CAMBIADO',
      'USUARIO_DESACTIVADO',
      'USUARIO_REACTIVADO',
      'AVISO_ENVIADO',
    ],
  },
];

export function grupoDe(accion: string): GrupoAuditoria | null {
  return GRUPOS_AUDITORIA.find((g) => (g.acciones as string[]).includes(accion))?.id ?? null;
}

// Acciones que se marcan como alerta (rojo) aunque su grupo tenga otro color.
export const ACCIONES_ALERTA = new Set<string>([
  'LOGIN_FALLIDO',
  'LOGIN_BLOQUEADO',
  'USUARIO_DESACTIVADO',
  'REPORTE_CREADO',
  'TRABAJO_ABANDONADO',
  'PEDIDO_DADO_DE_BAJA',
  'FOTO_MODERADA',
]);

// ── Frase ──
// Se arma como una lista de partes para que el componente pueda poner links
// en las personas y en el pedido.

export type ParteFrase =
  | string
  | { tipo: 'usuario'; usuario: UsuarioAuditoria }
  | { tipo: 'pedido'; id: string; titulo: string | null; eliminado: boolean }
  | { tipo: 'destacado'; texto: string };

const ROL_LABEL: Record<string, string> = {
  CLIENTE: 'cliente',
  ESPECIALISTA: 'especialista',
  ADMIN: 'administrador',
};

const DOC_LABEL: Record<string, string> = {
  DNI: 'DNI',
  MATRICULA: 'matrícula',
  CERTIFICADO: 'certificado',
  OTRO: 'documento',
};

const PLAN_LABEL: Record<string, string> = { GRATUITO: 'Gratuito', PREMIUM: 'Plus' };

const TIPO_SOLICITUD_TEXTO: Record<string, string> = {
  CAMBIO_OFICIOS: ' de cambio de oficios',
  CAMBIO_RUBRO_PEDIDO: ' de cambio de rubro',
  CAMBIO_PLAN: ' para pasar a Plus',
};

const DESENLACE_LABEL: Record<string, string> = {
  FINALIZADO: 'trabajo finalizado',
  CANCELADO_POR_CLIENTE: 'trabajo cancelado por el cliente',
  ESPECIALISTA_SE_RETIRO: 'el especialista se retiró',
};

export function nombreUsuario(u: UsuarioAuditoria | null | undefined): string {
  if (!u) return 'Alguien';
  if (u.eliminado || !u.nombre) {
    return `Usuario eliminado${u.rol ? ` (${ROL_LABEL[u.rol] ?? u.rol.toLowerCase()})` : ''}`;
  }
  return `${u.nombre} ${u.apellido ?? ''}`.trim();
}

// Lectores tolerantes de la metadata (JSON crudo del backend).
const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const num = (v: unknown): number | null => (typeof v === 'number' ? v : null);
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
const deA = (v: unknown): { de: unknown; a: unknown } | null =>
  v && typeof v === 'object' && 'a' in v ? (v as { de: unknown; a: unknown }) : null;

function plural(n: number, uno: string, varios: string) {
  return `${n} ${n === 1 ? uno : varios}`;
}

// Une nombres en castellano: "A", "A y B", "A, B y C".
function listaTexto(items: string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}`;
}

function listaUsuarios(us: UsuarioAuditoria[]): ParteFrase[] {
  const partes: ParteFrase[] = [];
  us.forEach((u, i) => {
    if (i > 0) partes.push(i === us.length - 1 ? ' y ' : ', ');
    partes.push({ tipo: 'usuario', usuario: u });
  });
  return partes;
}

const CAMPO_PEDIDO_LABEL: Record<string, string> = {
  titulo: 'título',
  descripcion: 'descripción',
  barrio: 'barrio',
  costoAproximado: 'costo aproximado',
};

// " · 2 especialistas afectados: A y B". Con los usuarios resueltos se listan;
// si no, solo la cantidad de ids de la metadata. Sin ninguno, nada.
function especialistasAfectados(resueltos: UsuarioAuditoria[] | undefined, ids: unknown, uno: string, varios: string): ParteFrase[] {
  const lista = resueltos ?? [];
  const cantidad = lista.length || strs(ids).length;
  if (!cantidad) return [];
  return [` · ${plural(cantidad, uno, varios)}`, ...(lista.length ? [': ', ...listaUsuarios(lista)] : [])];
}

// Tanda N: al reabrirse el pedido, las rechazadas automáticamente vuelven a PENDIENTE.
function propuestasRevividas(resueltos: UsuarioAuditoria[] | undefined, ids: unknown): ParteFrase[] {
  return especialistasAfectados(
    resueltos,
    ids,
    'propuesta volvió a estar en evaluación',
    'propuestas volvieron a estar en evaluación',
  );
}

export function armarFrase(item: ItemAuditoria, categoria: (id: string) => string): ParteFrase[] {
  const m = item.metadata ?? {};
  const u = item.usuarios ?? {};
  // Actor null: lo registró el sistema (por ahora solo PLAN_VENCIDO).
  const actor: ParteFrase = item.actor ? { tipo: 'usuario', usuario: item.actor } : { tipo: 'destacado', texto: 'Sistema' };
  const pedido: ParteFrase = item.pedido
    ? { tipo: 'pedido', id: item.pedido.id, titulo: item.pedido.titulo, eliminado: item.pedido.eliminado }
    : 'un pedido';
  const persona = (x?: UsuarioAuditoria | null, sinDato = 'alguien'): ParteFrase =>
    x ? { tipo: 'usuario', usuario: x } : sinDato;
  const afectado = persona(item.usuarioAfectado ?? item.actor, 'una cuenta');
  const precio = num(m.precio);
  const cats = (ids: string[]) => listaTexto(ids.map(categoria));

  switch (item.accion) {
    case 'USUARIO_REGISTRADO': {
      const rol = str(m.rol);
      return [actor, ` se registró${rol ? ` como ${ROL_LABEL[rol] ?? rol.toLowerCase()}` : ''}`];
    }
    case 'LOGIN':
      return [actor, ' inició sesión'];
    case 'LOGIN_FALLIDO': {
      const causa = str(m.causa);
      const detalle = causa === 'PASSWORD' ? ' (contraseña incorrecta)' : causa === 'INACTIVO' ? ' (cuenta desactivada)' : '';
      return ['Intento de inicio de sesión fallido en la cuenta de ', afectado, detalle];
    }
    case 'LOGIN_BLOQUEADO': {
      const intentos = num(m.intentos);
      const minutos = num(m.minutos);
      const causa = intentos !== null ? plural(intentos, 'intento fallido', 'intentos fallidos') : 'demasiados intentos fallidos';
      const espera = minutos !== null ? plural(minutos, 'minuto', 'minutos') : 'unos minutos';
      return ['Inicio de sesión bloqueado en la cuenta de ', afectado, `: ${causa}. Bloqueado por ${espera}.`];
    }
    case 'OFICIOS_CARGADOS': {
      const ids = strs(m.categoriaIds);
      return [actor, ' cargó sus oficios', ...(ids.length ? [': ', { tipo: 'destacado', texto: cats(ids) } as ParteFrase] : [])];
    }
    case 'PEDIDO_CREADO': {
      const cat = str(m.categoriaId);
      const barrio = str(m.barrio);
      return [
        actor,
        ' publicó el pedido ',
        pedido,
        cat ? ` en ${categoria(cat)}` : '',
        barrio ? ` · ${barrio}` : '',
      ];
    }
    case 'PEDIDO_EDITADO': {
      const campos = strs(m.campos).map((c) => CAMPO_PEDIDO_LABEL[c] ?? c);
      const costo = deA(m.costoAproximado);
      const costoTexto = (v: unknown) => (num(v) !== null ? formatCurrency(v as number) : 'sin costo');
      return [
        actor,
        ' editó el pedido ',
        pedido,
        ...(campos.length ? [': ', { tipo: 'destacado', texto: listaTexto(campos) } as ParteFrase] : []),
        ...(costo
          ? [' · costo ', { tipo: 'destacado', texto: `${costoTexto(costo.de)} → ${costoTexto(costo.a)}` } as ParteFrase]
          : []),
      ];
    }
    case 'PEDIDO_CANCELADO': {
      // de ABIERTO: lo canceló antes de asignarlo y se cerraron las pendientes.
      if (str(m.de) === 'ABIERTO') {
        return [
          actor,
          ' canceló el pedido ',
          pedido,
          ' antes de asignarlo',
          ...especialistasAfectados(u.especialistasAfectados, m.especialistasAfectados, 'propuesta cerrada', 'propuestas cerradas'),
          m.conMotivo === true ? ' · con motivo' : '',
        ];
      }
      return [
        actor,
        ' canceló el pedido ',
        pedido,
        ...(u.especialistaId ? [' que tenía asignado a ', persona(u.especialistaId)] : []),
        m.conMotivo === true ? ' · con motivo' : '',
      ];
    }
    case 'PEDIDO_DADO_DE_BAJA':
      return [
        actor,
        ' dio de baja el pedido ',
        pedido,
        ...(u.clienteId ? [' de ', persona(u.clienteId)] : []),
        ...especialistasAfectados(u.especialistasAfectados, m.especialistasAfectados, 'especialista afectado', 'especialistas afectados'),
        m.conMotivo === true ? ' · con motivo' : '',
        m.solicitudRubroCancelada ? ' · se canceló su solicitud de cambio de rubro' : '',
      ];
    case 'PEDIDO_FINALIZADO':
      return [
        actor,
        ' finalizó el pedido ',
        pedido,
        ...(u.especialistaId ? [' con ', persona(u.especialistaId)] : []),
      ];
    case 'FOTO_SUBIDA':
    case 'FOTO_BORRADA': {
      const formato = str(m.formato);
      const bytes = num(m.bytes);
      const detalle = [formato?.toUpperCase(), bytes !== null ? `${Math.max(1, Math.round(bytes / 1024))} KB` : null]
        .filter(Boolean)
        .join(', ');
      return [
        actor,
        item.accion === 'FOTO_SUBIDA' ? ' subió una foto a ' : ' borró una foto de ',
        pedido,
        detalle ? ` (${detalle})` : '',
      ];
    }
    case 'FOTO_MODERADA':
      return [actor, ' quitó una foto de ', pedido, ...(u.clienteId ? [' de ', persona(u.clienteId)] : [])];
    case 'TRABAJO_ABANDONADO': {
      const reabierto = str(deA(m.pedido)?.a) === 'ABIERTO';
      return [
        actor,
        ' se retiró del trabajo ',
        pedido,
        ' después de ser aceptado',
        reabierto ? ' · el pedido volvió a estar abierto' : '',
        ...propuestasRevividas(u.especialistasRevividos, m.propuestasRevividas),
      ];
    }
    case 'PROPUESTA_DESISTIDA':
      return [
        actor,
        ' desistió de la propuesta de ',
        persona(u.especialistaId, 'un especialista'),
        ' en ',
        pedido,
        ' · el pedido volvió a estar abierto',
        ...propuestasRevividas(u.especialistasRevividos, m.propuestasRevividas),
      ];
    case 'PROPUESTA_ENVIADA':
      return [
        actor,
        m.nuevaTrasAbandono === true ? ' envió una propuesta nueva en ' : ' envió una propuesta en ',
        pedido,
        precio !== null ? ' (' : '',
        precio !== null ? { tipo: 'destacado', texto: formatCurrency(precio) } : '',
        precio !== null ? ')' : '',
      ];
    case 'PROPUESTA_EDITADA': {
      const p = deA(m.precio);
      const v = deA(m.version);
      const cambioPrecio = p && num(p.de) !== null && num(p.a) !== null && p.de !== p.a;
      const extras: string[] = [];
      if (num(v?.a) !== null) extras.push(`v${v!.a}`);
      if (m.cambioMensaje === true) extras.push('cambió el mensaje');
      if (m.reactivada === true) extras.push('y la reactivó');
      return [
        actor,
        ' editó su propuesta en ',
        pedido,
        ...(cambioPrecio
          ? [' (', { tipo: 'destacado', texto: `${formatCurrency(p!.de as number)} → ${formatCurrency(p!.a as number)}` } as ParteFrase, ')']
          : []),
        extras.length ? ` · ${extras.join(' · ')}` : '',
      ];
    }
    case 'PROPUESTA_RETIRADA':
      return [actor, ' retiró su propuesta en ', pedido];
    case 'PROPUESTA_RECHAZADA':
      return [actor, ' rechazó la propuesta de ', persona(u.especialistaId, 'un especialista'), ' en ', pedido];
    case 'PROPUESTA_REACTIVADA':
      return [actor, ' reactivó su propuesta en ', pedido];
    case 'PROPUESTA_ACEPTADA': {
      const rechazados = u.especialistasRechazados ?? [];
      const sinResolver = strs(m.rechazadasAutomaticas).length;
      const partes: ParteFrase[] = [
        actor,
        ' aceptó la propuesta de ',
        persona(u.especialistaId, 'un especialista'),
        ' en ',
        pedido,
      ];
      if (precio !== null) partes.push(' (', { tipo: 'destacado', texto: formatCurrency(precio) }, ')');
      if (rechazados.length) {
        partes.push(` · rechazó automáticamente a ${plural(rechazados.length, 'especialista', 'especialistas')}: `);
        partes.push(...listaUsuarios(rechazados));
      } else if (sinResolver) {
        // Aceptaciones anteriores a especialistasRechazados: solo hay ids de propuesta.
        partes.push(` · rechazó automáticamente ${plural(sinResolver, 'propuesta', 'propuestas')}`);
      }
      if (m.solicitudRubroCancelada) partes.push(' · se canceló su solicitud de cambio de rubro');
      return partes;
    }
    case 'RESENA_CREADA': {
      const aEspecialista = str(m.direccion) === 'CLIENTE_A_ESPECIALISTA';
      const calificado = aEspecialista ? u.especialistaId : u.clienteId;
      const estrellas = num(m.puntuacion);
      const desenlace = str(m.desenlace);
      return [
        actor,
        ' calificó a ',
        persona(calificado, aEspecialista ? 'el especialista' : 'el cliente'),
        estrellas !== null ? ' con ' : '',
        estrellas !== null ? { tipo: 'destacado', texto: `${estrellas}/5 ★` } : '',
        ' en ',
        pedido,
        desenlace && DESENLACE_LABEL[desenlace] ? ` · ${DESENLACE_LABEL[desenlace]}` : '',
        m.conComentario === true ? ' · con comentario' : '',
      ];
    }
    case 'RESENA_OCULTADA':
    case 'RESENA_MOSTRADA': {
      const aEspecialista = str(m.direccion) === 'CLIENTE_A_ESPECIALISTA';
      const autor = aEspecialista ? u.clienteId : u.especialistaId;
      const calificado = aEspecialista ? u.especialistaId : u.clienteId;
      return [
        actor,
        item.accion === 'RESENA_OCULTADA' ? ' ocultó la reseña de ' : ' volvió a mostrar la reseña de ',
        persona(autor, aEspecialista ? 'un cliente' : 'un especialista'),
        ' sobre ',
        persona(calificado, aEspecialista ? 'el especialista' : 'el cliente'),
        ' en ',
        pedido,
      ];
    }
    case 'SOLICITUD_CREADA': {
      if (str(m.tipo) === 'CAMBIO_PLAN') {
        const a = str(deA(m.plan)?.a) ?? 'PREMIUM';
        return [actor, ' pidió pasar al plan ', { tipo: 'destacado', texto: PLAN_LABEL[a] ?? a }];
      }
      if (str(m.tipo) === 'CAMBIO_OFICIOS') {
        return [actor, ' pidió cambiar sus oficios a ', { tipo: 'destacado', texto: cats(strs(m.propuestas)) || '—' }];
      }
      const de = strs(m.actuales);
      const a = strs(m.propuestas);
      return [
        actor,
        ' pidió cambiar el rubro de ',
        pedido,
        de.length ? ` de ${cats(de)}` : '',
        a.length ? ' a ' : '',
        a.length ? { tipo: 'destacado', texto: cats(a) } : '',
      ];
    }
    case 'SOLICITUD_CANCELADA':
      return [
        m.automatica === true ? 'Se canceló automáticamente la solicitud de ' : '',
        ...(m.automatica === true ? [actor] : [actor, ' canceló su solicitud']),
        TIPO_SOLICITUD_TEXTO[str(m.tipo) ?? ''] ?? ' de cambio de rubro',
        item.pedido ? ' de ' : '',
        item.pedido ? pedido : '',
      ];
    case 'SOLICITUD_APROBADA':
    case 'SOLICITUD_RECHAZADA': {
      const verbo = item.accion === 'SOLICITUD_APROBADA' ? ' aprobó' : ' rechazó';
      if (str(m.tipo) === 'CAMBIO_PLAN') {
        return [actor, verbo, ' la solicitud de ', persona(u.solicitanteId, 'un especialista'), ' para pasar al plan ', { tipo: 'destacado', texto: 'Plus' }];
      }
      const oficios = str(m.tipo) === 'CAMBIO_OFICIOS';
      const aplicado = strs(m.aplicado);
      return [
        actor,
        verbo,
        ' la solicitud de ',
        persona(u.solicitanteId, 'un usuario'),
        oficios ? ' para cambiar sus oficios' : ' para cambiar el rubro de ',
        oficios ? '' : pedido,
        aplicado.length ? ' a ' : '',
        aplicado.length ? { tipo: 'destacado', texto: cats(aplicado) } : '',
      ];
    }
    case 'DOCUMENTO_SUBIDO': {
      const tipo = str(m.tipo);
      const formato = str(m.formato);
      return [actor, ` subió su ${DOC_LABEL[tipo ?? ''] ?? 'documento'}${formato ? ` (${formato.toUpperCase()})` : ''} para verificación`];
    }
    case 'DOCUMENTO_BORRADO':
      return [actor, ` borró su ${DOC_LABEL[str(m.tipo) ?? ''] ?? 'documento'}`];
    case 'DOCUMENTO_REVISADO': {
      const a = str(m.a);
      const verif = deA(m.docVerificado);
      const tipo = DOC_LABEL[str(m.tipo) ?? ''] ?? 'documento';
      return [
        actor,
        a === 'APROBADO' ? ' aprobó ' : a === 'RECHAZADO' ? ' rechazó ' : ' revisó ',
        `el ${tipo} de `,
        persona(u.especialistaId, 'un especialista'),
        verif && verif.de === false && verif.a === true ? ' · quedó verificado' : '',
        verif && verif.de === true && verif.a === false ? ' · dejó de estar verificado' : '',
      ];
    }
    case 'DOCUMENTO_VISTO':
      return [actor, ` abrió el ${DOC_LABEL[str(m.tipo) ?? ''] ?? 'documento'} de `, persona(u.especialistaId, 'un especialista')];
    case 'REPORTE_CREADO':
      return [actor, ' reportó a ', persona(u.reportadoId, 'la otra persona'), ' en el chat de ', pedido];
    case 'REPORTE_REVISADO':
      return [
        actor,
        m.a === false ? ' volvió a marcar como pendiente un reporte de ' : ' marcó como revisado un reporte de ',
        pedido,
      ];
    case 'PLAN_CAMBIADO': {
      const a = str(m.a);
      return [
        actor,
        ' pasó a ',
        afectado,
        ' al plan ',
        { tipo: 'destacado', texto: PLAN_LABEL[a ?? ''] ?? a ?? '—' },
        m.cancelacionLimpiada === true ? ' y quedó sin la cancelación' : '',
        str(m.solicitudId) ? ' · aprobando su solicitud' : '',
        str(m.solicitudPlanCancelada) ? ' · se canceló su solicitud pendiente' : '',
      ];
    }
    case 'PREMIUM_CANCELADO': {
      const hasta = str(m.premiumHasta);
      return [
        actor,
        ' canceló su plan ',
        { tipo: 'destacado', texto: 'Plus' },
        hasta ? ` · sigue activo hasta el ${formatFechaAR(hasta)}` : '',
      ];
    }
    case 'PREMIUM_REANUDADO':
      return [actor, ' reanudó su plan ', { tipo: 'destacado', texto: 'Plus' }];
    case 'PLAN_VENCIDO': {
      // El createdAt puede ser posterior al fin real, que va en la metadata.
      const hasta = str(m.premiumHasta);
      return [
        'Terminó el plan ',
        { tipo: 'destacado', texto: 'Plus' },
        ' de ',
        afectado,
        hasta ? ` el ${formatFechaAR(hasta)}` : '',
        ' · ',
        actor,
      ];
    }
    case 'USUARIO_DESACTIVADO':
      return [actor, ' desactivó a ', afectado, m.cuentaDePrueba === true ? ' · cuenta de prueba' : ''];
    case 'USUARIO_REACTIVADO':
      return [actor, ' reactivó a ', afectado, m.cuentaDePrueba === true ? ' · cuenta de prueba' : ''];
    case 'AVISO_ENVIADO': {
      const largo = num(m.largo);
      return [
        actor,
        ' le envió un aviso a ',
        persona(item.usuarioAfectado, 'un usuario'),
        largo !== null ? ` · ${plural(largo, 'carácter', 'caracteres')}` : '',
      ];
    }
    default:
      // Acción nueva que el front todavía no conoce: se muestra legible igual.
      return [actor, ` · ${item.accion.toLowerCase().replace(/_/g, ' ')}`, ...(item.pedido ? [' en ', pedido] : [])];
  }
}

// ── Hora relativa ──

const rtf = new Intl.RelativeTimeFormat('es-AR', { numeric: 'auto' });

export function haceCuanto(fecha: string, ahora = Date.now()): string {
  const seg = Math.round((new Date(fecha).getTime() - ahora) / 1000);
  const abs = Math.abs(seg);
  if (abs < 45) return 'recién';
  if (abs < 3600) return rtf.format(Math.round(seg / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(seg / 3600), 'hour');
  if (abs < 86400 * 30) return rtf.format(Math.round(seg / 86400), 'day');
  return rtf.format(Math.round(seg / (86400 * 30)), 'month');
}
