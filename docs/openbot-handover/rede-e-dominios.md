# Rede e domínios que a operação precisa alcançar

Decisão do proprietário (16/12/2026): "coloque todos os sites possíveis já para o sistema funcionar e, quando fizermos o handover para o OpenBot, isso tudo precisa ir junto na lógica".

## O que vale hoje

- **Produção (Vertra, `ln-prod-workers` e o site):** saída de rede aberta. A Fábrica, o coletor, o motor do Intelligence e o auto-post do LinkedIn já alcançam qualquer site; nada desta página muda a produção.
- **Sessões do Claude Code na nuvem (ambiente `loyaltynews-monid`):** em 16/12/2026 o ambiente passou de lista fechada para **acesso aberto à internet**, com aprovação do proprietário. Motivo: as fotos das matérias vêm do `og:image` de qualquer fonte (oficial ou não, com crédito), e uma lista fixa nunca cobre todas.
- **OpenBot:** o ambiente em que ele rodar precisa do mesmo acesso aberto. Se o ambiente dele só aceitar lista fechada, use [dominios-usados.txt](dominios-usados.txt) como ponto de partida e acrescente o domínio da foto sempre que uma matéria nova trouxer imagem de um site fora da lista.

## O que está em `dominios-usados.txt`

Um domínio por linha, levantado em 16/12/2026 a partir de:

1. Todos os endereços citados no código e nos dados versionados (fontes do coletor, seeds do Intelligence, programas, provedores).
2. Os endereços das 154 matérias públicas em `/api/publico/materias` (fontes e fotos).
3. Serviços da operação: LinkedIn (`www.linkedin.com`, `api.linkedin.com`, `media.licdn.com`, `static.licdn.com`), mLabs (`mcp.mlabs.io`, `publish.mlabs.io`, `ajuda.mlabs.com.br`), Vertra (`api.vertracloud.app`), Monid (`api.monid.ai`), provedores de leitura (`api.tavily.com`, `api.firecrawl.dev`, `api.exa.ai`), modelos (`api.anthropic.com`, `openrouter.ai`), analytics do Google e o próprio portal.

Ficaram de fora endereços de exemplo e de teste (`*.invalid`, `example.*`), documentação técnica e rastreadores. O upload de mídia da mLabs usa `*.s3.us-east-1.amazonaws.com`.

## Como atualizar

Ao habilitar uma fonte nova no Banco de fontes ou ligar um provedor novo, acrescente o domínio em `dominios-usados.txt` no mesmo PR.
