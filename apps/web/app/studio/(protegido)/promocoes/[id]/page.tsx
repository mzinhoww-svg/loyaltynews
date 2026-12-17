import type { Metadata } from 'next';
import '@ln/ui/estilo-ln.css';
import { BotaoLink, CampoTexto, EstadoErro, Medidor, Painel, Selecao, Selo, TituloTela } from '@ln/ui';
import { textoAtraso, textoBase, textoJanela } from '@ln/intelligence';
import { checkAccess, findModule } from '@/lib/studio/modules';
import { apiLn } from '@/lib/studio/rotas-ln';
import { ehErro, mensagemErro } from '@/lib/studio/backend';
import { ROTULO_ESTADO, ROTULO_STATUS, ROTULO_TIPO, statusDe, type TipoCampanha } from '@/lib/ln/campanhas';
import { dataCurta } from '@/lib/ln/programas';
import { requireModule } from '../../../_lib/guard';
import { Flash } from '../../../_components/Flash';
import { conferirAction, editarAction, patrocinioAction } from '../actions';

export const metadata: Metadata = { title: 'Campanha', robots: { index: false } };
export const dynamic = 'force-dynamic';

const COR_STATUS = { ativa: 'is-ativa', proxima: 'is-prevista', encerrada: 'is-encerrada' } as const;
const COR_ESTADO = { verificada: 'is-ativa', para_verificar: 'is-prevista', descartada: 'is-encerrada' } as const;
const FAIXA = { baixa: 'baixa', media: 'média', alta: 'alta' } as const;

export default async function PromocaoPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tipo?: string; aviso?: string }> }) {
  const { session } = await requireModule(findModule('promocoes')!);
  const { id } = await params;
  const { tipo, aviso } = await searchParams;
  const r = await apiLn.promocoes.obter(decodeURIComponent(id));
  if (ehErro(r)) {
    return <div data-estilo="ln" className="lnk-tela"><TituloTela titulo="Campanha" /><EstadoErro href="/studio/promocoes">{r.status === 404 ? 'Campanha não encontrada.' : `Não foi possível carregar a campanha. ${mensagemErro(r)}`}</EstadoErro></div>;
  }
  const d = r.body.data;
  const redacao = checkAccess(session, ['admin', 'editor_chefe', 'editor']).ok;
  const chefia = checkAccess(session, ['admin', 'editor_chefe']).ok;
  const marcaPatrocinio = checkAccess(session, ['admin', 'editor_chefe', 'editor', 'comercial']).ok;
  const estado = d.curadoria?.estado ?? 'para_verificar';
  const status = d.publica?.status ?? statusDe({ inicio: d.inicio, fim: d.fim, encerradaNaFonte: false }, new Date());
  const titulo = d.publica?.titulo ?? d.rotulo;
  const p = d.previsao;
  const patrocinio = d.curadoria?.patrocinio ?? 'nao';
  const patrocinador = d.marcas.find((m) => m.id === d.curadoria?.patrocinadorId);
  return (
    <div data-estilo="ln" className="lnk-tela">
      <TituloTela
        titulo={titulo}
        subtitulo={<span className="lnk-linha"><span className={`lnk-status ${COR_STATUS[status]}`}>{ROTULO_STATUS[status]}</span><span className={`lnk-status ${COR_ESTADO[estado]}`}>{ROTULO_ESTADO[estado]}</span>{d.publica && estado !== 'descartada' ? <a href={`/campanhas/${d.publica.slug}`}>Ver no site</a> : null}</span>}
        acao={redacao ? <BotaoLink href={`/studio/promocoes/nova?de=${encodeURIComponent(d.id)}`} variante="quieto" icone="plus">Duplicar para nova campanha</BotaoLink> : undefined}
      />
      <Flash tipo={tipo} aviso={aviso} />

      <Painel titulo="Dados lidos">
        <dl className="lnk-dados">
          <div><dt>Tipo</dt><dd>{d.publica ? ROTULO_TIPO[d.tipo as TipoCampanha] : `Outro (${d.tipo}): não aparece no site`}</dd></div>
          <div><dt>Bônus</dt><dd>{d.bonus !== null ? `${d.bonus}%` : 'Não informado'}</dd></div>
          <div><dt>Período</dt><dd>{dataCurta(d.inicio)}{d.fim ? ` a ${dataCurta(d.fim)}` : ' (sem fim informado)'}</dd></div>
          <div><dt>Fonte</dt><dd><a href={d.link} target="_blank" rel="noopener noreferrer">{d.link.replace(/^https:\/\//, '').slice(0, 70)}</a>{d.confirmadaPeloPrograma ? ' · confirmada pelo programa' : ''}</dd></div>
          <div><dt>Vista em</dt><dd>{dataCurta(d.vistaEm)}{d.daRedacao ? ' · registrada pela redação' : ' · lida pelo motor do Intelligence'}</dd></div>
          {d.curadoria?.verificadaEm ? <div><dt>Conferida em</dt><dd>{dataCurta(d.curadoria.verificadaEm)}</dd></div> : null}
          {estado === 'descartada' && d.curadoria?.observacao ? <div><dt>Motivo do descarte</dt><dd>{d.curadoria.observacao}</dd></div> : null}
        </dl>
        {redacao ? (
          <div className="lnk-linha">
            {estado !== 'verificada' ? (
              <form action={conferirAction}><input type="hidden" name="id" value={d.id} /><input type="hidden" name="para" value="verificada" /><button className="lnk-btn lnk-btn--acao" type="submit">Conferi na fonte</button></form>
            ) : null}
            {estado !== 'para_verificar' ? (
              <form action={conferirAction}><input type="hidden" name="id" value={d.id} /><input type="hidden" name="para" value="para_verificar" /><button className="lnk-btn lnk-btn--quieto" type="submit">Voltar para verificar</button></form>
            ) : null}
            {estado !== 'descartada' ? (
              <details className="lnk-detalhes">
                <summary className="lnk-btn lnk-btn--perigo">Descartar</summary>
                <form action={conferirAction} className="lnk-form">
                  <input type="hidden" name="id" value={d.id} /><input type="hidden" name="para" value="descartada" />
                  <CampoTexto id="motivo" rotulo="Por que descartar?" name="motivo" required maxLength={300} ajuda="Ex.: leitura errada da fonte, campanha repetida. Sai do site e da previsão." />
                  <button className="lnk-btn lnk-btn--perigo" type="submit">Confirmar descarte</button>
                </form>
              </details>
            ) : null}
          </div>
        ) : null}
      </Painel>

      <Painel titulo="Para o leitor" subtitulo="O que aparece na página da campanha, além dos dados lidos.">
        <form action={editarAction} className="lnk-form">
          <input type="hidden" name="id" value={d.id} />
          <fieldset disabled={!redacao} className="lnk-form" style={{ border: 0, padding: 0, margin: 0 }}>
            <CampoTexto id="condicoes" rotulo="Condições" name="condicoes" multilinha rows={4} maxLength={2000} defaultValue={d.curadoria?.condicoes ?? ''} ajuda="Quem participa, limites e regras, escritos pela redação a partir do regulamento." />
            <div className="lnk-campos-linha">
              <CampoTexto id="comoParticipar" rotulo="Como participar (link oficial)" name="comoParticipar" type="url" pattern="https://.*" maxLength={500} defaultValue={d.curadoria?.comoParticipar ?? ''} />
              <CampoTexto id="segmentos" rotulo="Segmentos" name="segmentos" maxLength={200} defaultValue={d.curadoria?.segmentos.join(', ') ?? ''} ajuda="Separados por vírgula, até 8 (ex.: Clube, Cartão premium)." />
            </div>
            <CampoTexto id="observacao" rotulo="Observação interna" name="observacao" maxLength={1000} defaultValue={estado === 'descartada' ? '' : d.curadoria?.observacao ?? ''} />
            {redacao ? <button className="lnk-btn lnk-btn--acao" type="submit">Salvar</button> : <p className="lnk-ajuda">Seu papel só lê o conteúdo da campanha.</p>}
          </fieldset>
        </form>
      </Painel>

      <Painel titulo="Patrocínio" subtitulo="O comercial marca; só a chefia aprova o selo. Sem aprovação, nada aparece no site.">
        <p>
          {patrocinio === 'nao' ? 'Sem patrocínio.' : patrocinio === 'pendente' ? `Marcado para ${patrocinador?.nome ?? 'uma marca'}, aguardando a chefia.` : `Patrocinado por ${patrocinador?.nome ?? 'uma marca'} (aprovado).`}
          {patrocinio === 'aprovado' ? <> <Selo tipo="patrocinado" /></> : null}
        </p>
        <div className="lnk-linha">
          {marcaPatrocinio && patrocinio === 'nao' ? (
            <form action={patrocinioAction} className="lnk-linha">
              <input type="hidden" name="id" value={d.id} /><input type="hidden" name="acao" value="marcar" />
              <Selecao id="marcaId" rotulo="Marca patrocinadora" name="marcaId" required opcoes={[{ valor: '', rotulo: 'Escolha a marca' }, ...d.marcas.map((m) => ({ valor: m.id, rotulo: m.nome }))]} />
              <button className="lnk-btn lnk-btn--quieto" type="submit">Marcar patrocínio</button>
            </form>
          ) : null}
          {chefia && patrocinio === 'pendente' ? (
            <form action={patrocinioAction}><input type="hidden" name="id" value={d.id} /><input type="hidden" name="acao" value="aprovar" /><button className="lnk-btn lnk-btn--acao" type="submit">Aprovar patrocínio</button></form>
          ) : null}
          {patrocinio !== 'nao' && (chefia || (marcaPatrocinio && patrocinio === 'pendente')) ? (
            <form action={patrocinioAction}><input type="hidden" name="id" value={d.id} /><input type="hidden" name="acao" value="retirar" /><button className="lnk-btn lnk-btn--perigo" type="submit">Retirar patrocínio</button></form>
          ) : null}
        </div>
      </Painel>

      <Painel titulo="Previsão desta chave" subtitulo="Cálculo único do site (previsao-v2): o mesmo número vira só a faixa no site público.">
        {!p ? <p className="lnk-ajuda">Tipo fora do site: sem previsão.</p>
          : p.motivo === 'campanha_real' ? <p>Há campanha {p.campanhaReal?.status === 'ativa' ? 'ativa' : 'já cadastrada para o futuro'} nesta chave: o site mostra a campanha, não a previsão.</p>
          : !p.existe ? <p>Sem previsão: {p.n} ocorrência(s) em 24 meses (precisa de 3).</p>
          : (
            <div className="lnk-form">
              <p><Selo tipo="estimativa" /> {p.atrasada ? textoAtraso(p) : `Próxima provável ${textoJanela(p.janela!)}`}. Chance em 30 dias: {Math.round((p.chance30d ?? 0) * 100)}% (faixa {FAIXA[p.faixa!]}, {p.metodoChance === 'sobrevivencia' ? 'pelos intervalos' : 'pela frequência'}).</p>
              <Medidor valor={p.medidor ?? 0} rotulo="Dias desde a última campanha em relação ao intervalo típico" inicio={`${p.diasDesdeUltima} dias desde a última`} fim={`intervalo típico: ${Math.round(p.mediana ?? 0)} dias`} />
              <p className="lnk-ajuda">{textoBase(p)}.</p>
            </div>
          )}
      </Painel>

      <Painel titulo="Mesma chave (origem, destino e tipo)">
        {d.mesmaChave.length === 0 ? <p className="lnk-ajuda">Primeira campanha desta chave.</p> : (
          <ol className="lnk-linha-tempo">
            {d.mesmaChave.map((m) => (
              <li key={m.id}>
                <a href={`/studio/promocoes/${encodeURIComponent(m.id)}`}>{dataCurta(m.inicio)}{m.fim ? ` a ${dataCurta(m.fim)}` : ''}</a>
                {m.bonus !== null ? ` · ${m.bonus}%` : ''} · {ROTULO_ESTADO[m.estado as keyof typeof ROTULO_ESTADO] ?? m.estado}
              </li>
            ))}
          </ol>
        )}
      </Painel>
    </div>
  );
}
