// Estados da campanha comercial em português, para as telas do Studio. O valor gravado e as rotas seguem em inglês (contrato do Backend).
export const ESTADO_CAMPANHA: Record<string, string> = {
  draft: 'Rascunho', reserved: 'Reservada', approved: 'Aprovada', active: 'Ativa', paused: 'Pausada', completed: 'Concluída', cancelled: 'Cancelada',
};
export const estadoCampanha = (e: string): string => ESTADO_CAMPANHA[e] ?? e;

const ISO = /\d{4}-\d{2}-\d{2}T[\d:.]+Z/g;
/** Ponto de atenção do painel em palavras: datas no horário de Brasília e sem código interno. */
export const atencaoCampanha = (msg: string): string =>
  msg
    .replace(ISO, (d) => new Date(d).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }))
    .replace(/ \(dedupe_\w+\)/, ' (a contagem reiniciou)')
    .replace(/^Entrega não auditável de/, 'Contagem de anúncios incompleta de');
