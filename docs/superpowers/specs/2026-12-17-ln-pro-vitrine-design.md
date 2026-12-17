# LN Pro no portal: vitrine /pro, selos e corte de acesso desligado (17/12/2026)

Especificação técnica. Estratégia comercial, preços e modelo de produto ficam fora deste repositório (repo público).

## Intenção
Os recursos de maior profundidade do Market Data (/indicadores) e de Campanhas passam a ser identificados como LN Pro, ficam
abertos para todos por enquanto e já contam com o ponto de corte no servidor, desligado. Uma página /pro, com entrada no menu,
reúne e explica os produtos.

## Regras
- Nada some nem fica bloqueado: o corte (`CORTE_PREMIUM_LIGADO` em `apps/web/lib/ln/acesso-premium.ts`) está desligado e só liga por commit revisado.
- Verificação sempre no servidor (`acessoPremium(recurso, contexto)`); níveis `aberto` < `cadastro` < `pro`.
- Selo único `SeloPremium` (`app/(portal)/_components/SeloPremium.tsx`, CSS próprio `selo-premium.css`); não altera tokens nem classes de `estilo-ln.css`.
- Sem preço, checkout ou cobrança no código do portal.

## Peças
1. `acesso-premium.ts`: registro de recursos (rótulo, produto, nível), corte desligado, `recursosDoProduto()`.
2. Selos nas telas Pro de /indicadores: previsão ("Podem voltar em breve", "Quando costuma voltar"), histórico completo do par, milheiro, painel por programa.
3. Exportação CSV do histórico do par (recurso `md_exportacao`), só com dados públicos já exibidos na página (data, bônus, prazo, situação, link da fonte).
4. Página /pro (flag `lnPro`): um bloco por produto (Market Data Pro, Campanhas Pro, The Loyal Pro, Estudos, Fornecedores) com o que entrega, para quem, o que já está aberto e o link; bloco `#interesse` para a lista de interesse (ln_leads, entregue pela frente das Fases 4 e 5). Item "Pro" no menu do portal.
5. Eventos de produto (GA4 com consentimento): `pro_vitrine_vista`, `pro_produto_clicado`, `premium_recurso_visto` com as chaves `produto` e `recurso`, para medir uso de cada recurso antes de decidir o corte.

## Fora do escopo
Planos, assinaturas, lista de interesse e /pro/estudos, /pro/fornecedores (frente das Fases 4 e 5); /campanhas/pro (frente Campanhas Pro).
