# Campanhas Pro: como o histórico foi montado

Pipeline usado para gerar `packages/intelligence/data/campanhas-historico.v1.json` (campanhas de jan/2022 em diante). Roda fora do repo, numa pasta de trabalho (`raw/`, `work/`), porque o texto dos blogs não pode ser versionado (DP-128: o repo guarda só fatos e links).

1. `baixar.py`: baixa, mês a mês, todos os posts de Passageiro de Primeira, Pontos pra Voar e Mestre das Milhas pela API pública do WordPress.
2. `extrair.py`: lê cada post e extrai tipo, programas (origem/destino), % e vigência do texto.
3. `agrupar.py`: junta posts da mesma campanha em lotes por mês (`work/lotes/AAAA-MM.json`).
4. Revisão humana/assistida mês a mês seguindo `REVISAO.md` (saída `work/rev/AAAA-MM.json`).
5. `consolidar.py`: une as revisões, consolida campanhas que atravessam meses e entre blogs.
6. `auditar.py` e `auditar_pct.py`: data de fim e % sem evidência no texto viram n/c.
7. `packages/intelligence/scripts/campanhas-pro-montar.ts`: calcula contra-ataques (motor do radar) e nota, e grava o JSON do site.

`ver.py <id>` mostra o texto limpo de um post para conferência.
