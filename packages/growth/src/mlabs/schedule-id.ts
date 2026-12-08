// Id do agendamento na resposta do `create_post` do mLabs. O formato exato não é documentado: o post do LinkedIn de 06/12/2026 foi
// criado, mas a resposta não tinha `scheduleId` no topo, e o recibo foi recusado. Procura, em ordem, as formas plausíveis
// (`scheduleId`, `id`, `schedules[0].id`, `scheduleIds[0]`, `scheduleLink.url` .../schedule/N) no topo e dentro de `data`, `schedule`,
// `result` e `post`. Sem nenhuma, devolve null e o chamador recusa (nunca inventa id).

const ok = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 200;
const obj = (v: unknown): Record<string, unknown> | null => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

function direct(o: Record<string, unknown>): string | null {
  if (ok(o.scheduleId)) return o.scheduleId;
  if (ok(o.id)) return o.id;
  const first = (a: unknown): unknown => (Array.isArray(a) ? a[0] : undefined);
  const s0 = obj(first(o.schedules));
  if (s0 && ok(s0.id)) return s0.id;
  if (ok(first(o.scheduleIds))) return first(o.scheduleIds) as string;
  const link = obj(o.scheduleLink);
  const m = link && typeof link.url === 'string' ? /\/schedule\/(\d{1,20})(?:\/|$)/.exec(link.url) : null;
  if (m) return m[1]!;
  return null;
}

export function findScheduleId(raw: unknown): string | null {
  const o = obj(raw);
  if (!o) return null;
  const top = direct(o);
  if (top) return top;
  for (const k of ['data', 'schedule', 'result', 'post']) {
    const inner = obj(o[k]);
    const id = inner ? direct(inner) : null;
    if (id) return id;
  }
  return null;
}
