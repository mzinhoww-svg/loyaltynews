#!/usr/bin/env python3
"""Rascunho do teste da R0-11: confere dependências e ausência de ciclos no backlog.

Uso: python3 docs/fechamento/preparo-r0/conferir_dependencias.py [governance/backlog.yaml]
Sai com 0 se toda dependência existe, não há ciclo e nenhuma tarefa depende de onda posterior.
Só leitura. Não é evidência enviada: a R0-11 só começa depois do aceite da R0-08.
"""
import json, sys, pathlib

def carregar(caminho):
    texto = pathlib.Path(caminho).read_text(encoding='utf-8')
    try:
        dados = json.loads(texto)
    except json.JSONDecodeError:
        import yaml
        dados = yaml.safe_load(texto)
    return dados if isinstance(dados, list) else dados['tasks']

def main():
    caminho = sys.argv[1] if len(sys.argv) > 1 else 'governance/backlog.yaml'
    tarefas = {t['id']: t for t in carregar(caminho)}
    ordem = ['R0', 'R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'P']
    erros = []
    for i, t in tarefas.items():
        for d in t.get('dependencies', []):
            if d not in tarefas:
                erros.append(f'{i}: dependência inexistente {d}')
            elif t['gate'] in ordem and tarefas[d]['gate'] in ordem and ordem.index(tarefas[d]['gate']) > ordem.index(t['gate']):
                erros.append(f'{i} ({t["gate"]}) depende de {d}, de onda posterior ({tarefas[d]["gate"]})')
    cor = {}
    def visita(i, caminho_atual):
        cor[i] = 1
        for d in tarefas[i].get('dependencies', []):
            if d not in tarefas:
                continue
            if cor.get(d) == 1:
                erros.append('ciclo: ' + ' -> '.join(caminho_atual + [i, d]))
            elif d not in cor:
                visita(d, caminho_atual + [i])
        cor[i] = 2
    for i in tarefas:
        if i not in cor:
            visita(i, [])
    print(json.dumps({'tarefas': len(tarefas), 'arestas': sum(len(t.get('dependencies', [])) for t in tarefas.values()), 'erros': erros}, ensure_ascii=False, indent=2))
    sys.exit(1 if erros else 0)

if __name__ == '__main__':
    main()
