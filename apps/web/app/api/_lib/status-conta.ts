// GET /api/status/conta: rota PÚBLICA para o vigia. A entrada da Conta depende do wa-gateway, um app à parte: de 19 a 21/12/2026 ele ficou
// fora do ar e ninguém soube, porque nenhuma sonda olhava para ele. Responde só { estado }: 200 em 'ok'; 424 em 'fora' (gateway sem
// resposta), 'desconectado' (no ar, mas o número não está ligado ao WhatsApp) e 'desligado' (sem configuração). Não manda mensagem, não
// mostra número, endereço nem erro. A leitura é guardada por 60 s (falha: 10 s), com no máximo uma em curso por processo.
import { gatewayAtual, type Gateway } from './whatsapp-gateway';

export const CACHE_MS = 60_000;
export const CACHE_FALHA_MS = 10_000;

type Estado = 'ok' | 'desconectado' | 'fora' | 'desligado';
let guardado: { ate: number; valor: Promise<Estado> } | null = null;
export function limparCacheDaContaParaTeste(): void { guardado = null; }

export async function statusDaConta(gw: Gateway | null = gatewayAtual(), agora: Date = new Date()): Promise<Response> {
  let estado: Estado = 'desligado';
  if (gw) {
    const t = agora.getTime();
    if (!guardado || t >= guardado.ate) {
      const novo: { ate: number; valor: Promise<Estado> } = { ate: t + CACHE_MS, valor: gw.situacao().catch((): Estado => 'fora') };
      void novo.valor.then((v) => { if (v !== 'ok') novo.ate = t + CACHE_FALHA_MS; });
      guardado = novo;
    }
    estado = await guardado.valor;
  }
  return Response.json({ estado }, { status: estado === 'ok' ? 200 : 424, headers: { 'cache-control': 'no-store' } });
}
