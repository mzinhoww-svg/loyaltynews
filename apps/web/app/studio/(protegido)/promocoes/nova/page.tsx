import type { Metadata } from 'next';
import '@ln/ui/estilo-ln.css';
import { BotaoLink, Caixa, CampoTexto, Painel, Selecao, TituloTela } from '@ln/ui';
import { PROGRAMS, diaSP } from '@ln/intelligence';
import { findModule } from '@/lib/studio/modules';
import { apiLn } from '@/lib/studio/rotas-ln';
import { ehErro } from '@/lib/studio/backend';
import { ROTULO_TIPO, TIPOS_CAMPANHA } from '@/lib/ln/campanhas';
import { requireModule, requireStudio } from '../../../_lib/guard';
import { Flash } from '../../../_components/Flash';
import { registrarAction } from '../actions';

export const metadata: Metadata = { title: 'Registrar campanha', robots: { index: false } };
export const dynamic = 'force-dynamic';

type Q = Partial<Record<'tipo' | 'aviso' | 'de' | 'repetida' | 'origem' | 'destino' | 'bonusMin' | 'bonusMax' | 'inicio' | 'fim' | 'fonte' | 'segmentos' | 'tipoCampanha', string>>;

/** Registro da campanha que o motor não leu. "Duplicar" (?de=) traz os dados de uma campanha anterior para agilizar. */
export default async function NovaPromocaoPage({ searchParams }: { searchParams: Promise<Q> }) {
  await requireModule(findModule('promocoes')!);
  await requireStudio(['admin', 'editor_chefe', 'editor']);
  const q = await searchParams;
  // Na volta de um erro, `tipo` é o do aviso (ok/err) e o da campanha vem em `tipoCampanha` (ou da campanha duplicada).
  let base: { tipo?: string; origem?: string; destino?: string; bonus?: string; fonte?: string; segmentos?: string } = {
    origem: q.origem, destino: q.destino, bonus: q.bonusMax ?? q.bonusMin, fonte: q.fonte, segmentos: q.segmentos,
  };
  if (q.de) {
    const r = await apiLn.promocoes.obter(q.de);
    if (!ehErro(r)) {
      const d = r.body.data;
      base = { tipo: d.tipo, origem: d.origem && d.origem !== '*' ? d.origem : undefined, destino: d.destino ?? undefined, bonus: d.bonus !== null ? String(d.bonus) : undefined, segmentos: d.curadoria?.segmentos.join(', ') };
    }
  }
  const tipoInicial = base.tipo ?? (q.tipoCampanha && (TIPOS_CAMPANHA as readonly string[]).includes(q.tipoCampanha) ? q.tipoCampanha : 'transfer_bonus');
  const programas = [{ valor: '', rotulo: 'Escolha' }, ...[...PROGRAMS].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')).map((p) => ({ valor: p.id, rotulo: p.name }))];
  const hoje = diaSP(new Date());
  return (
    <div data-estilo="ln" className="lnk-tela">
      <TituloTela titulo="Registrar campanha" subtitulo="Para a campanha que o motor não leu. Entra já conferida, com a fonte oficial. Datas no horário de Brasília." acao={<BotaoLink href="/studio/promocoes" variante="quieto" icone="arrow-left">Voltar</BotaoLink>} />
      <Flash tipo={q.tipo === 'ok' || q.tipo === 'err' ? q.tipo : undefined} aviso={q.aviso} />
      <Painel titulo={q.de ? 'Nova campanha a partir de uma anterior' : 'Nova campanha'}>
        <form action={registrarAction} className="lnk-form">
          <div className="lnk-campos-linha">
            <Selecao id="tipo" rotulo="Tipo" name="tipo" defaultValue={tipoInicial} opcoes={TIPOS_CAMPANHA.map((t) => ({ valor: t, rotulo: ROTULO_TIPO[t] }))} />
            <Selecao id="origem" rotulo="Origem (de onde saem os pontos)" name="origem" defaultValue={base.origem ?? ''} opcoes={programas} />
            <Selecao id="destino" rotulo="Destino (quem recebe ou faz a campanha)" name="destino" defaultValue={base.destino ?? ''} opcoes={programas} />
          </div>
          <Caixa rotulo="Vale para todos os parceiros (sem origem única)" name="todosOsParceiros" value="sim" />
          <div className="lnk-campos-linha">
            <CampoTexto id="bonusMin" rotulo="Bônus mínimo (%)" name="bonusMin" type="number" min={0} max={500} inputMode="numeric" defaultValue={q.de ? base.bonus : q.bonusMin} />
            <CampoTexto id="bonusMax" rotulo="Bônus máximo (%)" name="bonusMax" type="number" min={0} max={500} inputMode="numeric" defaultValue={base.bonus} ajuda="Igual ao mínimo se for um só." />
            <CampoTexto id="inicio" rotulo="Início (horário de Brasília)" name="inicio" type="date" required defaultValue={q.inicio ?? hoje} />
            <CampoTexto id="fim" rotulo="Fim (horário de Brasília)" name="fim" type="date" defaultValue={q.fim} ajuda="Vazio se a fonte não informa." />
          </div>
          <CampoTexto id="fonte" rotulo="Fonte oficial" name="fonte" type="url" pattern="https://.*" required maxLength={500} defaultValue={base.fonte} ajuda="Regulamento ou página do programa. Só https." />
          <Caixa rotulo="A fonte é do próprio programa" name="confirmada" value="sim" />
          <CampoTexto id="condicoes" rotulo="Condições" name="condicoes" multilinha rows={3} maxLength={2000} />
          <div className="lnk-campos-linha">
            <CampoTexto id="comoParticipar" rotulo="Como participar (link oficial)" name="comoParticipar" type="url" pattern="https://.*" maxLength={500} />
            <CampoTexto id="segmentos" rotulo="Segmentos" name="segmentos" maxLength={200} defaultValue={base.segmentos} ajuda="Separados por vírgula." />
          </div>
          {q.repetida ? <Caixa rotulo="Já conferi: é outra campanha na mesma chave e período" name="confirmarRepetida" value="sim" /> : null}
          <div className="lnk-barra-acoes">
            <span className="lnk-ajuda">Status e previsão são calculados pelas datas.</span>
            <button className="lnk-btn lnk-btn--acao" type="submit">Registrar campanha</button>
          </div>
        </form>
      </Painel>
    </div>
  );
}
