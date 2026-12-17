# Eventos de analytics

Use a ferramenta que o projeto já tem. Nomes em `snake_case`, propriedades sem dado pessoal (sem e-mail, nome ou empresa). Respeitar o consentimento de cookies.

| Evento | Quando | Propriedades |
| --- | --- | --- |
| `programas_lista_vista` | Abre `/programas` | `filtros_ativos`, `ordenacao`, `n_resultados` |
| `programas_filtro_aplicado` | Muda filtro | `filtro`, `valor`, `n_resultados` |
| `programa_aberto` | Abre `/programas/<slug>` | `program_slug`, `origem` (lista, busca, noticia, campanha) |
| `comparar_adicionado` | Marca "Comparar" | `program_slug`, `n_selecionados` |
| `comparacao_vista` | Abre `/programas/comparar` | `program_slugs`, `n` |
| `so_diferencas_alternado` | Liga/desliga | `ativo` |
| `fonte_clicada` | Clica em fonte | `entidade`, `bloco` |
| `campanhas_lista_vista` | Abre `/campanhas` | `aba`, `visao` (lista, mes), `filtros_ativos` |
| `campanha_aberta` | Abre `/campanhas/<slug>` | `campaign_slug`, `status`, `tipo`, `patrocinado` |
| `previsao_vista` | Medidor de previsão entra na tela | `chave`, `n_ocorrencias` |
| `alerta_criado` / `alerta_removido` | Conta | `program_slug`, `tipo` |
| `programa_seguido` / `programa_desseguido` | Conta | `program_slug` |
| `cadastro_etapa_vista` | Cada etapa | `etapa` (1–4), `perfil` |
| `cadastro_concluido` | Fim do cadastro | `perfil`, `n_favoritos`, `newsletters` |
| `cadastro_abandonado` | Sai no meio (heurística) | `ultima_etapa` |
| `newsletter_assinada` / `newsletter_cancelada` | Bloco ou conta | `newsletter`, `origem` |
| `patrocinado_impressao` | Espaço patrocinado visível ≥ 50% por 1 s | `espaco_id`, `local` |
| `patrocinado_clique` | Clique no espaço | `espaco_id`, `local` |
| `afiliado_clique` | Clique em link de afiliado | `link_id`, `pagina` |
| `webinar_inscricao` | Inscrição | `webinar_slug`, `consentiu_patrocinador` |
| `estudo_download` | Download | `estudo_slug`, `perfil` |
| `pro_paywall_visto` | Bate em conteúdo Pro | `recurso` |
| `pro_vitrine_vista` | Abre `/pro` | — |
| `pro_produto_clicado` | Clica no link de um produto em `/pro` | `produto` |
| `premium_recurso_visto` | Recurso Pro (aberto por enquanto) entra na tela | `recurso`, `produto` |

**Painéis mínimos para o relatório de fase:** funil de cadastro por etapa · programas mais vistos · comparações por semana · campanhas mais abertas · inscritos por newsletter · cliques e impressões por espaço patrocinado.
