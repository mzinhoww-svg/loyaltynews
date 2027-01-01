---
status: draft
---
# Quem está contratando em fidelidade (série no LinkedIn, 2 edições por semana)

## Visão
Dois carrosséis por semana (terça e quinta, 18h de Brasília) com as vagas abertas em fidelidade, uma empresa por tela, na página do Loyalty News. Traz público que volta toda semana e gente que marca colegas.
Pedido do dono (29/12/2026): carrossel com a identidade de CADA empresa, logo real, marcação de todos com o link da vaga e, quando alguém publicou a vaga no LinkedIn, comentário marcando a pessoa.

## Regras funcionais
1. **Vaga só entra se a página oficial de candidatura estiver aberta no dia.** Agregador (Indeed) serve para descobrir, nunca para confirmar. Na Gupy, `status` precisa ser `published` e `registerEndDate` não pode ter passado.
2. **Recorte:** o cargo é de loyalty/fidelidade ou o texto da vaga dá ao cargo um programa de fidelidade. Fica fora: retenção por telefone, cobrança, atendimento, banco de talentos e vaga de empresa não identificada.
3. **Ordem:** prazo mais curto primeiro; vagas sem prazo no fim, com "sem prazo informado".
4. **Texto:** só o que a página da vaga diz. Nada de salário estimado nem de motivo da contratação.
5. **Marcação:** páginas de empresa com id conferido na consulta do Postiz. Pessoas não podem ser marcadas por ferramenta: o comentário sai pronto para o dono colar.
6. **Pessoa só entra** se publicou a vaga em post aberto; o post é linkado. Quem só trabalha na empresa não é marcado.
7. **Reconferir** todas as vagas no máximo 2 horas antes de publicar. Vaga fechada sai da peça.
8. As edições de terça e quinta saem direto, sem ok prévio (dono, 29/12: "Saí direto"). Depois de publicar, ele recebe o link.
9. **Empresas sempre marcadas** na legenda (dono, 29/12). Depois de agendar, conferir no Postiz que todas as marcações entraram.
10. **CTA fixo** (dono, 29/12): pedir que marquem nos comentários quem pode se interessar. Vai no primeiro parágrafo, no fim da legenda e como título da última tela.
11. **Não repetir vaga** de `publicadas.json`. Ao publicar, acrescentar a edição lá.
12. **Mínimo de 2 vagas novas** (dono, 29/12: "Menos de 2"). Abaixo disso a edição não sai, e o dono é avisado. Com 2 ou 3 vagas, usar a capa de `modelo-poucas-vagas/` (blocos de logo com 316 px de altura). O mínimo não afrouxa o recorte da regra 2.

## Desenho
- 1080 x 1350, 1 capa + 1 tela por empresa + 1 fechamento.
- Cada tela usa cor, forma e logo oficiais da empresa. Fonte: a oficial quando é livre (Nunito, Montserrat, Ubuntu/Hanken, Mada/Poppins, Open Sans); quando é paga, a livre mais próxima.
- Faixa fixa do Loyalty News embaixo, com "Curadoria editorial, não é anúncio da empresa".
- Contraste mínimo 4,5:1 (3:1 acima de 100 px), margem de 60 px, nada abaixo de 24 px.

## Arquitetura
- `gerador/coletar.py`: procura termos na busca pública da Gupy e lê a página de cada vaga. Sem custo.
- `gerador/render.mjs` + `edicao-NN/carrossel.html`: HTML para PNG e PDF.
- `edicao-NN/legenda.txt` e `comentario.txt`.
- Publicação: Postiz, canal linkedin-page, `post_as_images_carousel`.
- Custo: Gupy grátis; busca de posts de quem publicou a vaga no Crustdata, 0,5 crédito por post lido.

## Fases
1. Edição 1 (esta): vagas conferidas, peças, legenda, comentário.
2. Publicar após o ok e colar o comentário com a pessoa.
3. Rotina: terça e quinta, preparo às 8h43 e publicação às 18h de Brasília, a partir de 05/01/2027.
