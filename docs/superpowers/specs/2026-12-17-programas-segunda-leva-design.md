# Base de programas: segunda leva (desenho curto)

Data: 17/12/2026. Pedido do dono: cobrir em /programas todos os programas de fidelidade que Passageiro de Primeira e Mestre das Milhas publicaram desde 2022, em texto da LN, publicado direto. O dono dispensou perguntas: as escolhas abaixo são decisão da redação técnica.

## Objetivo
- /programas com cerca de 30 fichas além das 8 da primeira leva (PR 229).
- Cada bloco preenchido com fonte https; página oficial sempre que possível; blogs só no bloco de fontes (DP-128).
- Mudanças permanentes datadas desde 2022 (paridade, validade, regulamento, clube, nome). Promoções e bônus temporários ficam com a thread de Campanhas Pro.

## Fora do escopo
- Campanhas temporárias, preço de milheiro, cobrança, envio de e-mail.
- Editar fichas já cadastradas (a carga só cria o que não existe).

## Abordagens consideradas
1. **Ampliar o arquivo de dados da carga do worker (escolhida).** Reaproveita a validação, a trava e a transação já testadas; entra no próximo deploy sem migração. Custo: só cria programas novos, não atualiza os 8 já carregados.
2. Cadastrar manualmente pelo Studio. Descartada: 30 fichas com fontes por bloco levariam horas de clique e não há operador agora.
3. Extração automática por modelo a cada subida. Descartada: gasto de modelo e risco de cópia; o dono quer texto revisado.

## Desenho
- `apps/workers/data/programas.v1.json` passa a `versao: programas-v2` com as novas fichas no mesmo formato.
- Pesquisa em paralelo por lotes (aéreas estrangeiras, hotéis, bancos, varejo e combustível, cashback e outros), cada lote devolvendo fichas no formato do arquivo.
- Validação com `validarArquivoProgramas` e teste do worker antes do PR; publicação direta (autorização do dono, 17/12 03:04Z).
- Parceiros só por slug existente no arquivo; `motor` só com ids do catálogo do Intelligence (`packages/intelligence/src/campaigns/programs.ts`).
