---
status: complete
---

# UI Design: Redesenho completo

Referência: `docs/ln-2027/pacote/02-design/design-system.md`, em especial §3.16 e §3.17. As peças de `app/(portal)/_components/secao/Secao.tsx` vêm primeiro; peça nova só quando nenhuma serve.

- **Ritmo**: 24 px entre blocos no computador e 20 px no celular; 40 px só entre seções com título. Abertura com até 105 px de altura.
- **Linha em vez de cartão**: fio de 1 px, 12 a 14 px de respiro em cima e embaixo. Cartão só para formulário e para o que flutua.
- **Números**: serifa nos números de abertura do portal; Jakarta com algarismos tabulares no resto e no Studio inteiro.
- **Cor**: verde escuro da marca nas aberturas e ações; dourado só para distância da média e contra-ataque. Nada de caixa verde-clara de aviso; aviso é texto com fio à volta.
- **Vazia**: alinhada à esquerda, título 20 px, frase de até 60 caracteres por linha, ações como link ou botão secundário.
- **Movimento**: até 360 ms, só `transform` e `opacity`; nada com `prefers-reduced-motion`.
- **Proibido**: faixa colorida na borda de cartão, ícone dentro de círculo como enfeite, rótulo em caixa alta, seta no texto, travessão no texto da tela, texto abaixo de 12 px, dado inventado.
