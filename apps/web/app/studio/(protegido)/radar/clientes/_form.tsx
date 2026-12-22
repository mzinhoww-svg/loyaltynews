import { PROGRAMS } from '@ln/intelligence';
import { salvarClienteAction } from './actions';

export function FormCliente({ c }: { c?: { id: string; nome: string; programas: string[]; concorrentes: string[]; ativo: boolean } }) {
  return (
    <form action={salvarClienteAction} className="st-card st-form" aria-label={c ? 'Editar cliente' : 'Novo cliente'}>
      <h2>{c ? 'Editar cliente' : 'Novo cliente do piloto'}</h2>
      {c ? <input type="hidden" name="id" value={c.id} /> : null}
      <label>Empresa <input type="text" name="nome" required minLength={2} maxLength={80} defaultValue={c?.nome} /></label>
      <fieldset><legend>Programas próprios</legend>
        {PROGRAMS.map((p) => <label key={p.id} className="st-opcao"><input type="checkbox" name="programas" value={p.id} defaultChecked={c?.programas.includes(p.id)} /> {p.name}</label>)}
      </fieldset>
      <fieldset><legend>Concorrentes acompanhados</legend>
        {PROGRAMS.map((p) => <label key={p.id} className="st-opcao"><input type="checkbox" name="concorrentes" value={p.id} defaultChecked={c?.concorrentes.includes(p.id)} /> {p.name}</label>)}
      </fieldset>
      <label>Situação <select name="ativo" defaultValue={c && !c.ativo ? 'nao' : 'sim'}><option value="sim">ativo</option><option value="nao">pausado</option></select></label>
      <button type="submit" className="st-btn">Salvar</button>
    </form>
  );
}
