'use client';

import { useState } from 'react';
import { AvisosFlutuantes, Botao, Gaveta, GrupoDeChips, Janela, Segmentado, useAviso } from '@ln/ui';

const TIPOS = [
  { valor: 'aerea', rotulo: 'Aérea' },
  { valor: 'banco', rotulo: 'Banco' },
  { valor: 'coalizao', rotulo: 'Coalizão' },
  { valor: 'varejo', rotulo: 'Varejo e cashback' },
];

/** Peças interativas do catálogo (estado no cliente). */
export function DemoChips() {
  const [ativos, setAtivos] = useState<string[]>(['aerea']);
  return (
    <GrupoDeChips
      legenda="Tipo de programa"
      opcoes={TIPOS}
      ativos={ativos}
      aoAlternar={(v) => setAtivos((a) => (a.includes(v) ? a.filter((x) => x !== v) : [...a, v]))}
      aoLimpar={() => setAtivos([])}
    />
  );
}

export function DemoSegmentado({ prefixo }: { prefixo: string }) {
  const [aba, setAba] = useState('ativas');
  return (
    <div className="lnk-pilha">
      <Segmentado
        prefixo={prefixo}
        rotulo="Campanhas"
        ativa={aba}
        aoMudar={setAba}
        abas={[
          { id: 'ativas', rotulo: 'Ativas agora', icone: 'circle-check', contagem: 3 },
          { id: 'proximas', rotulo: 'Próximas', icone: 'calendar-clock', contagem: 1 },
          { id: 'historico', rotulo: 'Histórico', icone: 'history' },
        ]}
      />
      <div role="tabpanel" id={`${prefixo}-painel-${aba}`} aria-labelledby={`${prefixo}-${aba}`} className="lnk-campo__ajuda">
        Painel da aba &ldquo;{aba}&rdquo;. Use as setas do teclado para trocar.
      </div>
    </div>
  );
}

function BotaoAviso() {
  const aviso = useAviso();
  return (
    <Botao icone="star" onClick={() => aviso('Programa adicionado aos favoritos', () => aviso('Favorito removido'))}>
      Mostrar aviso flutuante
    </Botao>
  );
}

export function DemoFeedback() {
  const [janela, setJanela] = useState(false);
  const [gaveta, setGaveta] = useState(false);
  const [baixo, setBaixo] = useState(false);
  return (
    <AvisosFlutuantes>
      <div className="lnk-linha">
        <BotaoAviso />
        <Botao onClick={() => setJanela(true)}>Abrir janela</Botao>
        <Botao onClick={() => setGaveta(true)}>Abrir gaveta lateral</Botao>
        <Botao onClick={() => setBaixo(true)}>Abrir gaveta de filtros (celular)</Botao>
      </div>
      <Janela
        aberta={janela}
        aoFechar={() => setJanela(false)}
        titulo="Excluir a campanha?"
        rodape={
          <>
            <Botao onClick={() => setJanela(false)}>Cancelar</Botao>
            <Botao variante="perigo" onClick={() => setJanela(false)}>Excluir</Botao>
          </>
        }
      >
        <p style={{ margin: 0 }}>Janela só para ação destrutiva ou decisão. Esc fecha e o foco volta para o botão que abriu.</p>
      </Janela>
      <Gaveta aberta={gaveta} aoFechar={() => setGaveta(false)} titulo="Detalhes do programa">
        <p style={{ margin: 0 }}>Gaveta lateral para detalhes e edição rápida no Studio.</p>
      </Gaveta>
      <Gaveta deBaixo aberta={baixo} aoFechar={() => setBaixo(false)} titulo="Filtros" rodape={<Botao variante="acao" onClick={() => setBaixo(false)}>Ver resultados</Botao>}>
        <DemoChips />
      </Gaveta>
    </AvisosFlutuantes>
  );
}
