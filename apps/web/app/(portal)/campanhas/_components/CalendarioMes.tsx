// Calendário do mês de /campanhas (pedido do dono, 17/12/2026): cada campanha é uma barra contínua pelos dias em que esteve no ar,
// na cor do programa (lib/ln/cores-marcas.ts), com texto em contraste AA. Grade própria (classes lnc-mes*, ../campanhas-ln.css):
// a tabela antiga herdava as regras do calendário da agenda (.lnk-cal em grade) e desalinhava cabeçalho e dias.
// Reaproveitável: recebe o mês (AAAA-MM), a lista de campanhas já filtrada e a data de referência.
import { barrasDaSemana, gradeDoMes, type CampanhaPublica } from '@/lib/ln/campanhas';
import { corDoPrograma, COR_PROGRAMA } from '@/lib/ln/cores-marcas';
import { programasDa, statusVisual, textoPeriodo } from './Campanhas';
import '../campanhas-ln.css';

const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

/** Programa que dá a cor: o destino (quem faz a campanha); sem ele, a origem. */
const idDaCor = (c: CampanhaPublica) => c.destino?.id ?? c.origem?.id ?? null;

export function CalendarioMes({ mes, campanhas, agora, maxFaixas = 4, rotulo }: {
  mes: string;
  campanhas: CampanhaPublica[];
  agora: Date | string;
  maxFaixas?: number;
  rotulo?: string;
}) {
  const grade = gradeDoMes(mes, campanhas, agora);
  const presentes = new Map<string, string>();
  for (const c of campanhas) {
    const id = idDaCor(c);
    if (!id || !COR_PROGRAMA[id] || presentes.has(id)) continue;
    if (grade.some((s) => s.some((d) => d.campanhas.includes(c)))) presentes.set(id, programasDa(c).find((p) => p.id === id)?.nome ?? id);
  }
  return (
    <div className="lnc-mes-bloco">
      <div className="lnc-mes" role="group" aria-label={rotulo ?? 'Calendário do mês'}>
        <div className="lnc-mes__cab" aria-hidden="true">{DIAS.map((d) => <span key={d}>{d}</span>)}</div>
        {grade.map((semana, i) => {
          const { barras, ocultas, faixas } = barrasDaSemana(semana, maxFaixas);
          return (
            <div key={i} className="lnc-mes__semana" style={{ ['--faixas' as string]: Math.max(faixas, 1) }}>
              {semana.map((cel, j) => (
                <div key={`d${j}`} className={`lnc-mes__dia${cel.dia ? '' : ' is-fora'}${cel.hoje ? ' is-hoje' : ''}`} style={{ gridColumn: j + 1 }} aria-hidden="true" />
              ))}
              {semana.map((cel, j) => cel.dia ? (
                <span key={`n${j}`} className={`lnc-mes__num${cel.hoje ? ' is-hoje' : ''}`} style={{ gridColumn: j + 1 }}>
                  <span>{Number(cel.dia.slice(8))}</span>{cel.hoje ? <span className="lnk-sr"> (hoje)</span> : null}
                </span>
              ) : null)}
              {barras.map((b) => {
                const c = b.campanha;
                const cor = corDoPrograma(idDaCor(c));
                const estilo = { gridColumn: `${b.de + 1} / ${b.ate + 2}`, gridRow: b.faixa + 2, ...(cor ? { ['--cor-fundo' as string]: cor.fundo, ['--cor-texto' as string]: cor.texto } : {}) };
                return (
                  <a key={c.slug} href={`/campanhas/${c.slug}`} style={estilo}
                    className={`lnc-barra is-${statusVisual(c.status)}${b.continuaAntes ? ' is-antes' : ''}${b.continuaDepois ? ' is-depois' : ''}`}
                    title={`${c.titulo} (${textoPeriodo(c)})`} aria-label={`${c.titulo}, ${textoPeriodo(c)}`}>
                    <span className="lnc-barra__texto">{c.titulo}</span>
                  </a>
                );
              })}
              {ocultas.map((n, j) => n > 0 ? (
                <span key={`m${j}`} className="lnc-mes__mais" style={{ gridColumn: j + 1, gridRow: Math.max(faixas, 1) + 2 }}>+{n} {n === 1 ? 'campanha' : 'campanhas'}</span>
              ) : null)}
            </div>
          );
        })}
      </div>
      {presentes.size ? (
        <ul className="lnc-legenda" aria-label="Cores dos programas">
          {[...presentes].map(([id, nome]) => <li key={id}><i style={{ ['--cor-fundo' as string]: COR_PROGRAMA[id] }} aria-hidden="true" />{nome}</li>)}
        </ul>
      ) : null}
    </div>
  );
}
