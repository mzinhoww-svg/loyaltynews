'use client';

/**
 * Filtro com muitas opções (ex.: dezenas de cidades): uma lista de seleção em vez de uma parede de botões.
 * É um formulário GET comum (funciona sem JavaScript, com o botão "Aplicar" do <noscript>); com JavaScript, trocar a
 * opção já aplica. Os outros filtros ativos vão em campos ocultos, para não se perderem.
 */
export interface GrupoSelect {
  rotulo?: string;
  opcoes: { valor: string; rotulo: string; n?: number }[];
}

export function SelectFiltro({
  acao,
  nome,
  rotulo,
  valor,
  todos,
  grupos,
  ocultos,
  id,
}: {
  acao: string;
  nome: string;
  rotulo: string;
  valor?: string;
  /** Texto da opção sem filtro (ex.: "Todas as cidades"). */
  todos: string;
  grupos: GrupoSelect[];
  ocultos: Record<string, string | undefined>;
  id: string;
}) {
  const opcao = (o: GrupoSelect['opcoes'][number]) => (
    <option key={o.valor} value={o.valor}>
      {typeof o.n === 'number' ? `${o.rotulo} (${o.n})` : o.rotulo}
    </option>
  );
  return (
    <form className={valor ? 'lnf-grupo lnf-select is-ativo' : 'lnf-grupo lnf-select'} method="get" action={acao}>
      <label className="lnf-rotulo" htmlFor={id}>{rotulo}</label>
      {Object.entries(ocultos).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
      <div className="lnf-select__linha">
        <select id={id} name={nome} defaultValue={valor ?? ''} onChange={(e) => e.currentTarget.form?.requestSubmit()}>
          <option value="">{todos}</option>
          {grupos.map((g) =>
            g.rotulo ? (
              <optgroup key={g.rotulo} label={g.rotulo}>
                {g.opcoes.map(opcao)}
              </optgroup>
            ) : (
              g.opcoes.map(opcao)
            ),
          )}
        </select>
        <noscript>
          <button type="submit">Aplicar</button>
        </noscript>
      </div>
    </form>
  );
}
