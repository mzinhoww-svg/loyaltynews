# Pacote único de ratificação (para assinatura raiz do proprietário)

Preparado em 08/12/2026. **Este arquivo não é uma assinatura e não marca aceite.** A assinatura é do proprietário, com a chave raiz, na sessão do Mac.

## Texto a assinar

> Eu, proprietário do Loyalty News, ratifico como estão, sem reabrir nenhuma delas:
> 1. as decisões DP-115 a DP-135 registradas em `governance/decisions.yaml`, identificadas pelos hashes do inventário;
> 2. todas as entradas na `main` de `e2f7dd24` (exclusive) até `09aa3352f0285fa0b639f041ca1d223b38eb2a86` (inclusive), listadas no inventário;
> 3. a regra da DP-135: as regras em vigor na produção prevalecem; o fechamento não cria bloqueio novo sobre o que funciona.
>
> Inventário: `docs/fechamento/inventario-atos-20261208.md`, SHA-256 `5d92b6217ca388aa865fcaf942b6093c4c951f68a8599bb2a977c03904e0ab93`.

## O que a assinatura cobre e o que não cobre

- Cobre: o conteúdo já mesclado e as decisões já tomadas. Depois dela, o texto "Registro NÃO assinado" de cada DP é trocado por referência ao ato, por PR.
- Não cobre: commits posteriores a `09aa3352`. Se a `main` andar até a sessão, basta regenerar o inventário até a nova ponta; o texto não muda.
- Não altera regra nenhuma em vigor.

## Pontos que contrariam decisões anteriores (ratificados como estão, por DP-135)

| Decisão nova | Contraria | Como fica |
|---|---|---|
| DP-129: trecho copiado não barra matéria | DP-29 e DP-124 (nunca reproduzir o texto da fonte; limite de palavras seguidas) | Vale a DP-129. As duas reescritas guiadas continuam. O risco de direito autoral vai para a lista de pontos sem parecer jurídico (R0-10). |
| Sem rótulo nem menção a IA ao leitor (DP-115, 05/12) | Rotulagem prevista no blueprint (flag `rotulagemIa`) | Vale a decisão de 05/12. A flag segue desligada. |
| DP-123: sem teto diário de matérias | Teto de 4 publicações por dia (L-01) | Vale a DP-123. O freio é o teto de US$ 50/mês. |
| DP-116: independência por modelo distinto | Independência por provedor distinto | Vale a DP-116. |
| DP-127: leitura via provedor de sites que barram IP de nuvem | DP-103 (coleta de sites que bloqueiam agentes) | Vale a DP-127. Entra na lista de pontos sem parecer jurídico (R0-10). |

## Commits cobertos (SHA completo e PR)

```
4460d5c04af1bb893fb8ee2afbdbbdd5c6d3bff5  #90
592abace18f98822e4c37178348a5ff972d00a02  #91
092ecd21bd5d1ff9cf8ba756487024b919872ab5  #92
023057e55f297ece3f17a392c6e5540faf989d9f  direto
df3372e1fc4e2d68105e8fda5e00895644387a5b  #95
343c43553c28e5eb00d1d56fd2750154f4e5a8fa  #97
d3a750099b23e485eb98593ac890896f362e674c  #96
50e7d728cd7424861351625774cd3e02ee185edf  #98
d674ae5c43be699ceb36b6cd048c7981877b482b  #100
f059f9fe996936b6a1b52f1b64dd604814261f47  #55
3f6680d4d743479de9a9cad44b2c1b6d3f1a47ae  #61
f486c2fcca8ef6748797e29029a8493610cc1068  #102
6c92913da1bc26435fc1c575cfec7fae9419cb1d  #103
87bf77f376b5ffab7b8acb189a041ca9279756ad  #104
83c6f3dccdea7fa1b31faea10d06ae865781f569  #106
eb4591379b54d62979f8134a02c6ffa2173d616b  #105
2b9311ae33a7034de90ba606e07b87848c5ca5e5  #107
c883d9f93bd854e15e5130a0495ef958febd7fa7  #108
0bfc7f12484a140b10bb50656f1c57041ffba18e  #109
387feeb97a1525830b85f555223068c3d97ec284  #110
4ec43b7c765d69bd4991820398730392c60f0c58  #111
db06c4d063d74159f4eac5f7a2121d1c35a5bc51  #112
5165fb3fa3c5a22d39c36a042109a8b493a06425  #113
d3e720eabedb073f8647a601a005b37a64ec660d  #114
8920d20a303a6f04c050c2181d466338522e02c9  #115
342ce08da8eaaa46a8659e895b758884f859edaa  #117
1e5b9b8acd1c9307834135ed4e0a5b0c3837d4e5  direto
0d5c11a8ad1cea71148fd344483707a524d6d755  #118
5195879cbe76775950fefb4647e1c52a22f61761  #119
f7abb1b2e382989af812ac00ea8e50b428de24de  #120
3420a6537a96f65321f8c9c195d67500e39d8dba  #121
8a31da07c42a0c99f96b1be55ac8545ec2a7557e  #122
90e41ab1adac02fc6b05fb5695de48011d53d1c3  #123
f603e31e109804af2ec443fb9f637c3a5d7bb6a2  #124
0c7c84e583e03f908c2bdd5337fd2eed7f523cc7  #125
2c8cd477e3e567fd3eec84d02da055b31a147185  #126
6ae4088ae1689c92853eb812bbc0877944c1e542  #127
347d224a7e38432c697bee4d172d0b246a9142e1  #128
97d62acd020e6a80b9c0da2860a823bea5e28264  #129
086ec8ab0edb6a65fd3e56d1b1c1d6165ee36050  #130
6cda82f3498ae85b68d458daa6cb658bed398be1  #132
05ad6446400c14a1e3552a254a2c96a4e0fbded5  #133
c57f764c5f0d5665711339334fcea16911709c26  #134
9ee47bcdfa924845e8ecb427640a79e61f6a2f33  #135
a2f67d70dac9789399348829a0f937e942e06135  #136
0d1c0736b5ce57fab8bca1dd8c652f003237f6f2  #137
325b8bf4879add7795e08ffd7945dd153f634457  #138
ac932a5ad792a364f16fd7801f7508481761809c  #140
0c7a3684a5f63110e0a3e9f1925398aa58b517b7  #139
dcdccb884161cec685d5dbb748e3099b7ba3f620  #141
91b72070773c6e90b1da26eb615907d2f2077d81  #142
41a090da2d18484756dbc8c83256691291096dd2  #143
03c96408ab3b83f34fa220443e085de3621f57e4  #144
061a8e87fea3942e2fe8b5369b08534836b05f52  #145
b38bb37dffc054ebe3cf887c6a8195c889292af7  #146
8a8fe8c471f569148039fc1e31d6544ad3b32112  #147
eace87cf4a8f8da5e2f572ca77a3c72aa669452e  #148
a4076accd5adafbbaf6acdf744598715a27ec659  #149
7b1f82549a3f3bceb7f46e752ef3c959b2ec0f9f  #150
add1d281e10c53d4ddd8a7bbb2a6759f46c86c53  #151
27caca644ae422ec0ad179aea53864244606ffb5  #152
c1a61b565547d7937c289b10b1c2066ce09713c1  #153
abc56d808e5c91b810f55ba118597c0360fe1042  #154
be909d57e418aa52d6198e2840431afcf926d617  #155
8d7e5be984296e051496772752db73c7617c257d  #156
3962416de3c63d6d7376413b725c868d1aaac3b1  #157
0e4f0e1c10d56511f85b6ab5f87c693af054a304  #158
708852411c1eb860e6a580d011cbddb51618b635  #159
9f2515725fd56efd2bbe8fad3fc6f875456030a1  #160
ec3200f031235a6d783f8bc12859bd535043b846  #161
6a11ad4b1a5835ed89ce8d8aaaaae4b83ddf4059  #162
f03312aa834a74a05e070aa3286706314d24db8a  #163
ecb86ff327e9794078869022989f46f5a03195b3  #164
f29ea2854cb25217f77a8b8e18699342f152559a  #165
b7453afd598b9028c6f68394a1057a0754011ada  #166
6751b505df7f9d44855d16e9c85738c7f24cb0a4  #167
d736e629cf42b991057a11d6ab108bc69e351cbb  #168
d85973996ec84fe32dd01089b9b5c1012fa11bc7  #169
617cfa149efa292b12cd99e28589e9ef0d491e15  #170
aaeeae23242070f987c38aefcc528ce8320acacc  #171
9a16d965f0d52d2219a57cd9bfbbdd1c2415755f  #172
28ec879e7a40005986c8c01fb29e812f28e6c478  #173
94e05ed2cdc2f067c0bf39b0be82568b505f762b  #174
81a336cf8328153700f8781852273b16c732dd76  #175
09aa3352f0285fa0b639f041ca1d223b38eb2a86  #176
```
