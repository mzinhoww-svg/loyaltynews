# Permissões do Studio e fluxo editorial

## Papéis
| Ação | Redator | Editor | Comercial | Admin |
| --- | --- | --- | --- | --- |
| Criar/editar rascunho de programa, mudança, campanha | Sim | Sim | Não | Sim |
| Enviar para revisão | Sim | Sim | Não | Sim |
| Publicar / despublicar | Não | Sim | Não | Sim |
| Cadastrar marca e logo (pendente) | Sim | Sim | Sim | Sim |
| Aprovar marca/logo | Não | Sim | Não | Sim |
| Marcar campanha como patrocinada | Não | Não | Sim (pede aprovação do editor) | Sim |
| Gerenciar espaços patrocinados e links de afiliado | Não | Ver | Sim | Sim |
| Montar e agendar newsletter | Sim | Sim | Só bloco de patrocínio | Sim |
| Exportar inscritos de webinar | Não | Não | Sim (só com consentimento) | Sim |
| Gerenciar usuários e papéis | Não | Não | Não | Sim |

Regra de independência: **o papel Comercial não edita conteúdo editorial** (programas, mudanças, campanhas não patrocinadas, texto de notícias).

## Fluxo
```
rascunho ──(enviar)──▶ em_revisao ──(editor publica)──▶ publicado ──(despublicar)──▶ despublicado
    ▲                       │                                  │
    └────(devolver c/ comentário)                              └──(editar) cria nova versão em rascunho; a publicada continua no ar até nova publicação
```
- Não pode enviar para revisão sem fonte em todos os blocos preenchidos.
- Não pode publicar programa com logo `pendente`: publica com monograma.
- Toda transição grava `Revisao` (quem, quando, de/para, comentário, diff).
- Programa sem verificação há mais de 90 dias aparece em "Desatualizados" no Studio.
