// Campos do cadastro de fornecedor (criação e edição): marca, endereço, descrição, soluções, cases, site e destaque pago.
import { Caixa, CampoTexto, Selecao } from '@ln/ui';
import { MAX_CASES, ROTULO_SOLUCAO, SOLUCOES_FORNECEDOR } from '@/app/api/_lib/ln-fornecedores';
import type { FornecedorDetalhe } from '@/lib/studio/rotas-fornecedores';

export const ROTULO_STATUS = { rascunho: 'Rascunho', publicado: 'Publicado', despublicado: 'Despublicado' } as const;
export const COR_STATUS = { rascunho: 'is-encerrada', publicado: 'is-ativa', despublicado: 'is-encerrada' } as const;

export function CamposFornecedor({ marcas, f, prefixo }: { marcas: { id: string; nome: string; status: string }[]; f?: FornecedorDetalhe; prefixo: string }) {
  const cases = f?.cases ?? [];
  return (
    <>
      <div className="lnk-campos-linha">
        <Selecao id={`${prefixo}-marca`} rotulo="Marca" name="brandId" required defaultValue={f?.brandId ?? ''}
          ajuda="O nome e o logo vêm do módulo Marcas. Marca sem logo aprovado aparece com o monograma."
          opcoes={[{ valor: '', rotulo: 'Escolha a marca' }, ...marcas.map((m) => ({ valor: m.id, rotulo: m.status === 'aprovado' ? m.nome : `${m.nome} (logo pendente)` }))]} />
        <CampoTexto id={`${prefixo}-slug`} rotulo={f ? 'Endereço' : 'Endereço (opcional)'} name="slug" required={Boolean(f)} defaultValue={f?.slug} pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={60}
          ajuda={f ? `Página: /pro/fornecedores/${f.slug}` : 'Sem acento, com hífen. Vazio: usa o endereço da marca.'} />
      </div>
      <CampoTexto id={`${prefixo}-descricao`} rotulo="Descrição" name="descricao" multilinha rows={6} required minLength={10} maxLength={4000} defaultValue={f?.descricao}
        ajuda="O que o fornecedor faz e para quem. As primeiras frases aparecem no card do diretório." />
      <fieldset className="lnk-pilha" style={{ gap: 8, border: 0, padding: 0, margin: 0 }}>
        <legend className="lnk-campo__rotulo">Soluções</legend>
        <p className="lnk-ajuda">Marque pelo menos uma para publicar. O diretório filtra por estas soluções.</p>
        <div className="lnk-linha" style={{ gap: 8, flexWrap: 'wrap' }}>
          {SOLUCOES_FORNECEDOR.map((s) => <Caixa key={s} name="solucoes" value={s} defaultChecked={f?.solucoes.includes(s)} rotulo={ROTULO_SOLUCAO[s]} />)}
        </div>
      </fieldset>
      <fieldset className="lnk-pilha" style={{ gap: 12, border: 0, padding: 0, margin: 0 }}>
        <legend className="lnk-campo__rotulo">Cases (até {MAX_CASES})</legend>
        {Array.from({ length: MAX_CASES }, (_, i) => (
          <div key={i} className="lnk-campos-linha">
            <CampoTexto id={`${prefixo}-case-t-${i}`} rotulo={`Case ${i + 1}: título`} name={`case_titulo_${i}`} maxLength={120} defaultValue={cases[i]?.titulo} />
            <CampoTexto id={`${prefixo}-case-r-${i}`} rotulo="Resumo" name={`case_resumo_${i}`} maxLength={600} defaultValue={cases[i]?.resumo} />
            <CampoTexto id={`${prefixo}-case-u-${i}`} rotulo="Link (opcional)" name={`case_url_${i}`} type="url" placeholder="https://" maxLength={500} defaultValue={cases[i]?.url} />
          </div>
        ))}
      </fieldset>
      <CampoTexto id={`${prefixo}-site`} rotulo="Site (opcional)" name="site" type="url" placeholder="https://" maxLength={500} defaultValue={f?.site ?? undefined} />
      <Caixa name="destaquePago" defaultChecked={f?.destaquePago} rotulo="Destaque pago"
        ajuda='Mostra o selo "Patrocinado" no diretório. Nunca muda a ordem, que é sempre alfabética.' />
    </>
  );
}
