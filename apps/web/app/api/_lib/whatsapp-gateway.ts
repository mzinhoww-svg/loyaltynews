// LN 2027, Fase 3: envio do código de entrada da Conta LN pelo wa-gateway (Baileys) que já roda na Vertra (dono, 17/12/2026).
// O gateway só manda mensagem a quem deu o primeiro passo (opt-in): a pessoa abre o WhatsApp por um link wa.me e manda uma
// mensagem pronta; depois disso o gateway pode mandar o código ao número DELA. O código sempre vai ao telefone digitado no site,
// nunca a quem mandou a mensagem, então alguém que digite o número de outra pessoa não recebe o código dela.
// Sem LN_WA_URL, LN_WA_API_KEY e LN_WA_INSTANCIA o gateway fica desligado: o código fica retido (e aparece na tela fora da produção).
// A chave nunca vai a log nem ao navegador.

export interface ConfigGateway { url: string; chave: string; instancia: string }

export function configGateway(env: Record<string, string | undefined> = process.env): ConfigGateway | null {
  const url = env.LN_WA_URL?.replace(/\/+$/, '');
  const chave = env.LN_WA_API_KEY;
  const instancia = env.LN_WA_INSTANCIA;
  if (!url || !/^https:\/\//.test(url) || !chave || !instancia || !/^[a-z0-9-]{2,32}$/.test(instancia)) return null;
  return { url, chave, instancia };
}

export type ResultadoEnvio = 'enviado' | 'sem_optin' | 'falhou';

export interface Gateway {
  enviar(telefoneDigitos: string, texto: string): Promise<ResultadoEnvio>;
  /** Link wa.me com a mensagem pronta que dá o opt-in. null se o número do gateway estiver fora do ar. */
  linkOptin(pedidoId: string, resposta: string): Promise<string | null>;
  /** O número da LN está conectado ao WhatsApp? 'fora' = o gateway não respondeu; 'desconectado' = respondeu, mas sem número ativo. */
  situacao(): Promise<'ok' | 'desconectado' | 'fora'>;
}

export function criarGateway(cfg: ConfigGateway, f: typeof fetch = fetch): Gateway {
  const chamar = (caminho: string, corpo: unknown) =>
    f(`${cfg.url}${caminho}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': cfg.chave },
      body: JSON.stringify(corpo),
      signal: AbortSignal.timeout(8000),
    });
  return {
    async situacao() {
      try {
        const r = await f(`${cfg.url}/v1/instances/${cfg.instancia}`, { headers: { 'x-api-key': cfg.chave }, signal: AbortSignal.timeout(8000) });
        if (!r.ok) return 'fora';
        const j = (await r.json()) as { phone?: unknown };
        return typeof j.phone === 'string' && j.phone !== '' ? 'ok' : 'desconectado';
      } catch {
        return 'fora';
      }
    },
    async enviar(telefoneDigitos, texto) {
      try {
        const r = await chamar('/v1/messages', { instanceId: cfg.instancia, phone: telefoneDigitos, text: texto });
        if (r.status === 202 || r.ok) return 'enviado';
        if (r.status === 409) return 'sem_optin';
        return 'falhou';
      } catch {
        return 'falhou';
      }
    },
    async linkOptin(pedidoId, resposta) {
      try {
        const r = await chamar('/v1/optin/codes', {
          instanceId: cfg.instancia, project: 'loyaltynews', subjectId: `login.${pedidoId}`, prefix: 'LN', ttlMinutes: 15,
          replyText: resposta, messageTemplate: 'Quero receber meu código de acesso da LoyaltyNews. Código: {{code}}',
        });
        if (!r.ok) return null;
        const j = (await r.json()) as { waLink?: unknown };
        return typeof j.waLink === 'string' && j.waLink.startsWith('https://wa.me/') ? j.waLink : null;
      } catch {
        return null;
      }
    },
  };
}

let teste: Gateway | null | undefined;
/** Testes injetam um gateway falso (null = desligado). */
export function setGatewayParaTeste(g: Gateway | null | undefined): void { teste = g; }
export function gatewayAtual(): Gateway | null {
  if (teste !== undefined) return teste;
  const cfg = configGateway();
  return cfg ? criarGateway(cfg) : null;
}
