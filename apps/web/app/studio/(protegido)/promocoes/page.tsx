import type { Metadata } from 'next';
import '@ln/ui/estilo-ln.css';
import { BotaoLink, EstadoErro, EstadoVazio, Indicador, LinhaDeIndicadores, Painel, SegmentadoLinks, TituloTela } from '@ln/ui';
import { checkAccess, findModule } from '@/lib/studio/modules';
import { apiLn, type ItemPromocao } from '@/lib/studio/rotas-ln';
import { ehErro, mensagemErro, naoConfigurado } from '@/lib/studio/backend';
import { ROTULO_ESTADO, ROTULO_STATUS, ROTULO_TIPO, type TipoCampanha } from '@/lib/ln/campanhas';
import { dataCurta } from '@/lib/ln/programas';
import { requireModule } from '../../_lib/guard';
import { Flash } from '../../_components/Flash';
import { SemBanco } from '../../_components/SemBanco';

export const metadata: Metadata = { title: 'Promoções dos programas' };
export const dynamic = 'force-dynamic';

const ABAS = { ativas: 'Ativas', proximas: 'Próximas', verificar: 'Para verificar', encerradas: 'Encerradas', descartadas: 'Descartadas', todas: 'Todas' } as const;
type Aba = keyof typeof ABAS;
const valida = (p: ItemPromocao) => p.conhecido && p.estado !== 'descartada';
const filtro: Record<Aba, (p: ItemPromocao) => boolean> = {
  ativas: (p) => valida(p) && p.status === 'ativa',
  proximas: (p) => valida(p) && p.status === 'proxima',
  verificar: (p) => valida(p) && p.estado === 'para_verificar' && p.status !== 'encerrada',
  encerradas: (p) => valida(p) && p.status === 'encerrada',
  descartadas: (p) => p.estado === 'descartada',
  todas: () => true,
};
const COR_STATUS = { ativa: 'is-ativa', proxima: 'is-prevista', encerrada: 'is-encerrada' } as const;
const COR_ESTADO = { verificada: 'is-ativa', para_verificar: 'is-prevista', descartada: 'is-encerrada' } as const;

const periodo = (p: ItemPromocao) => `${dataCurta(p.inicio)}${p.fim ? ` a ${dataCurta(p.fim)}` : ' (sem fim informado)'}`;

export default async function PromocoesPage({ searchParams }: { searchParams: Promise<{ tipo?: string; aviso?: string; aba?: string }> }) {
  const { session } = await requireModule(findModule('promocoes')!);
  const { tipo, aviso, aba: abaQ } = await searchParams;
  const aba: Aba = abaQ && abaQ in ABAS ? (abaQ as Aba) : 'ativas';
  const r = await apiLn.promocoes.listar();
  const cabeca = (
    <TituloTela
      titulo="Promoções dos programas"
      subtitulo="Campanhas lidas pelo motor do Intelligence, a mesma base de /indicadores. Confira na fonte, descarte leitura errada e complete as condições. Status e previsão são calculados."
    />
  );
  if (naoConfigurado(r)) return <div data-estilo="ln">{cabeca}<SemBanco modulo="As promoções dos programas" /></div>;
  if (ehErro(r)) return <div data-estilo="ln">{cabeca}<EstadoErro href="/studio/promocoes">Não foi possível carregar as campanhas. {mensagemErro(r)}</EstadoErro></div>;
  const { itens, indicadores } = r.body.data;
  const lista = itens.filter(filtro[aba]);
  const podeRegistrar = checkAccess(session, ['admin', 'editor_chefe', 'editor']).ok;
  return (
    <div data-estilo="ln" className="lnk-tela">
      {cabeca}
      <Flash tipo={tipo} aviso={aviso} />
      <LinhaDeIndicadores rotulo="Situação das campanhas">
        <Indicador rotulo="Ativas" valor={String(indicadores.ativas)} href="/studio/promocoes?aba=ativas" />
        <Indicador rotulo="Próximas" valor={String(indicadores.proximas)} href="/studio/promocoes?aba=proximas" />
        <Indicador rotulo="Para verificar" valor={String(indicadores.paraVerificar)} contexto="ativas ou próximas sem conferência" href="/studio/promocoes?aba=verificar" />
        <Indicador rotulo="Encerradas na semana" valor={String(indicadores.encerradasNaSemana)} href="/studio/promocoes?aba=encerradas" />
      </LinhaDeIndicadores>
      <Painel titulo="Campanhas" acoes={podeRegistrar ? <BotaoLink href="/studio/promocoes/nova" variante="acao" icone="plus">Registrar campanha</BotaoLink> : undefined}>
        <SegmentadoLinks
          rotulo="Filtrar campanhas"
          ativa={aba}
          abas={(Object.keys(ABAS) as Aba[]).map((k) => ({ id: k, rotulo: ABAS[k], contagem: itens.filter(filtro[k]).length }))}
          hrefs={Object.fromEntries((Object.keys(ABAS) as Aba[]).map((k) => [k, k === 'ativas' ? '/studio/promocoes' : `/studio/promocoes?aba=${k}`]))}
        />
        {lista.length === 0 ? (
          <EstadoVazio titulo={itens.length ? 'Nada nesta aba' : 'Nenhuma campanha lida ainda'}>
            {itens.length ? 'Troque de aba para ver as outras campanhas.' : 'O motor do Intelligence ainda não consolidou campanhas. Registre uma pelo botão acima, com a fonte oficial.'}
          </EstadoVazio>
        ) : (
          <div className="lnk-tabela-rolagem" tabIndex={0} role="region" aria-label="Campanhas (role para o lado para ver todas as colunas)">
            <table className="lnk-tabela">
              <caption className="lnk-sr">Campanhas: {ABAS[aba]}</caption>
              <thead><tr><th scope="col" className="is-fixa">Campanha</th><th scope="col">Tipo</th><th scope="col">Bônus</th><th scope="col">Período</th><th scope="col">Status</th><th scope="col">Conferência</th><th scope="col">Ações</th></tr></thead>
              <tbody>
                {lista.map((p) => (
                  <tr key={p.id}>
                    <th scope="row" className="is-fixa">
                      {p.titulo}
                      {p.daRedacao ? <div className="lnk-ajuda">Registrada pela redação</div> : null}
                      {p.patrocinio !== 'nao' ? <div className="lnk-ajuda">Patrocínio {p.patrocinio === 'aprovado' ? 'aprovado' : 'aguardando a chefia'}</div> : null}
                    </th>
                    <td>{p.conhecido ? ROTULO_TIPO[p.tipo as TipoCampanha] : 'Outro (fora do site)'}</td>
                    <td className="lnk-num">{p.bonus !== null ? `${p.bonus}%` : '—'}</td>
                    <td>{periodo(p)}</td>
                    <td><span className={`lnk-status ${COR_STATUS[p.status]}`}>{ROTULO_STATUS[p.status]}</span></td>
                    <td>
                      <span className={`lnk-status ${COR_ESTADO[p.estado]}`}>{ROTULO_ESTADO[p.estado]}</span>
                      {p.verificadaEm ? <div className="lnk-ajuda">em {dataCurta(p.verificadaEm)}</div> : null}
                    </td>
                    <td><BotaoLink href={`/studio/promocoes/${encodeURIComponent(p.id)}`} variante="quieto">Abrir</BotaoLink></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Painel>
    </div>
  );
}
