# Pedidos ao OpenBot e ao proprietário para destravar o fechamento

Versão de 08/12/2026. Texto pronto para colar no OpenBot. O que está aqui não pode ser feito pelo executor no GitHub: os arquivos e as chaves ficam na máquina do OpenBot e no Mac do proprietário.

## Texto para colar no OpenBot

```
Fechamento do Loyalty News, plano docs/fechamento/PLANO-FECHAMENTO-100.md na main. Regra: DP-135 (as regras em vigor na produção prevalecem; nada novo pode barrar o que funciona).

1) Robô aprovador: publique no GitHub uma branch com o commit da8914c0 (por exemplo ft/robo-aprovador-origem), sem mesclar e sem rebase. O executor traz o código para a main como observador (só leitura do publicado e resumo diário; a parada fica atrás de flag, desligada).

2) Troca de chaves do verificador (P7): termine a revisão independente do pacote troca-chave-verificador-20261208-r2-security. Fixe o alvo num commit congelado no dia da sessão do Mac, não na ponta da main. Se o roteiro precisar de um commit da main, use dea9e391 ou posterior e registre qual.

3) Ratificação: o texto único está em docs/fechamento/ratificacao-dp115-dp135-20261208.md e o inventário em docs/fechamento/inventario-atos-20261208.md. Security revisa, QA confere os hashes. Se a main andar até a sessão, regenere o inventário até a nova ponta; o texto não muda. Não reabra nenhuma decisão: a DP-129 é ratificada como está.

4) Depois da sessão do Mac: rode o verificador sobre a R0-02 (evidência em 83c6f3dc) e sobre a R0-06. Com a R0-02 aceita, avise: o executor envia R0-08, R0-10 (rascunho em docs/fechamento/preparo-r0/legal.rascunho.yaml) e R0-11 (script em docs/fechamento/preparo-r0/conferir_dependencias.py).

5) Fila operacional: feche ou cancele com motivo T05, T06, T18, T18b, T19-R303, PUB-VOLUME-PROD, M-CICLO-LIMPA e DEP-MARCA-GROWTH-R2. O F-B32-A4 fica fora da main e fora do fechamento até os achados A4-S1, A4-S2 e A4-S3 da Security fecharem.

6) Não ligue CI como bloqueio, não crie teto, limite ou portão sobre a Fábrica, não mude regra editorial.
```

## Só o proprietário

| O quê | Quando | Tempo |
|---|---|---|
| Sessão no Mac: troca de chaves do verificador e assinatura da ratificação | Assim que a revisão do pacote terminar | cerca de 30 min |
| Assinatura da lista de regras do robô | Quando o robô observador estiver no staging | cerca de 5 min |
| CNPJ e responsável legal (R1-01) | Qualquer momento | informação |
| Segredo HMAC de produção do OpenBot na Vertra | Só se quiser ligar a redação do OpenBot | cerca de 10 min |
