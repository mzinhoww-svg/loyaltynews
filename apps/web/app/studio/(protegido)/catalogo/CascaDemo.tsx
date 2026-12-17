import { CascaLogada, Botao, Indicador, LinhaDeIndicadores, Logo } from '@ln/ui';

/** Casca logada dentro de uma moldura (iframe não é preciso: a moldura limita a largura e a altura). */
export function CascaDemo() {
  return (
    <div style={{ height: 560, overflow: 'hidden', border: '1px solid var(--linha)', borderRadius: 20, maxWidth: 1100, transform: 'translateZ(0)' }}>
      <CascaLogada
        marca={<Logo height={28} decorative />}
        titulo="Minha conta"
        data="16 dez"
        acao={<Botao variante="acao" icone="bell-ring">Criar alerta</Botao>}
        itens={[
          { href: '#', rotulo: 'Visão geral', icone: 'layout-dashboard', ativo: true },
          { href: '#', rotulo: 'Favoritos', icone: 'star' },
          { href: '#', rotulo: 'Alertas', icone: 'bell-ring', contador: 2 },
          { href: '#', rotulo: 'Newsletters', icone: 'mail' },
          { href: '#', rotulo: 'Privacidade', icone: 'lock' },
        ]}
        rodapeMenu={<span className="lnk-campo__ajuda">Exemplo de pessoa</span>}
      >
        <LinhaDeIndicadores rotulo="Resumo de exemplo">
          <Indicador rotulo="Programas seguidos" valor="5" icone="star" />
          <Indicador rotulo="Alertas ativos" valor="2" icone="bell-ring" />
        </LinhaDeIndicadores>
      </CascaLogada>
    </div>
  );
}
