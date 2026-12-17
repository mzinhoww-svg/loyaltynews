// Submenu de /campanhas: o calendário (aberto) e o Campanhas Pro (histórico mês a mês desde jan/2022, contra-ataques).
import './submenu-campanhas.css';

export function SubmenuCampanhas({ ativo }: { ativo: 'calendario' | 'pro' }) {
  return (
    <nav className="lnp-sub" aria-label="Campanhas">
      <a href="/campanhas" aria-current={ativo === 'calendario' ? 'page' : undefined}>Calendário</a>
      <a href="/campanhas/pro" aria-current={ativo === 'pro' ? 'page' : undefined}>Campanhas Pro <span className="lnp-sub__desde">desde 2022</span></a>
    </nav>
  );
}
