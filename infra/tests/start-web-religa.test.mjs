// O web religa sozinho quando o Next é morto por sinal (31/12/2026: falta de memória derrubou o site por 34 minutos; a Vertra não o religou). Processos reais.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { test } from 'node:test';
import { manterNext } from '../scripts/start-web.mjs';

const morre = "process.kill(process.pid, 'SIGKILL')";
const vive = 'setInterval(() => {}, 1000)';
/** Roda os programas em sequência (o último se repete) e devolve o código de saída do pai e quantas vezes subiu. */
const rodar = (programas, opcoes = {}, aoSubir = () => {}) => new Promise((resolve) => {
  let subidas = 0;
  const linhas = [];
  const m = manterNext({
    criar: () => {
      const c = spawn(process.execPath, ['-e', programas[Math.min(subidas, programas.length - 1)]], { stdio: 'ignore' });
      subidas += 1;
      c.on('spawn', () => aoSubir(subidas, m));
      return c;
    },
    sair: (codigo) => resolve({ codigo, subidas, linhas }),
    log: (l) => linhas.push(l),
    esperaMs: 1,
    ...opcoes,
  });
});

test('Next morto por sinal (falta de memória) sobe de novo, e o log avisa', async () => {
  const r = await rodar([morre, 'process.exit(7)']);
  assert.equal(r.subidas, 2);
  assert.equal(r.codigo, 7);
  assert.match(r.linhas.join('\n'), /ALERTA.*SIGKILL/);
});

test('para de insistir no limite por hora e deixa o app cair', async () => {
  const r = await rodar([morre], { maxPorHora: 3 });
  assert.equal(r.subidas, 4);
  assert.equal(r.codigo, 1);
});

test('Next que sai por conta própria (erro de configuração) não é religado', async () => {
  const r = await rodar(['process.exit(3)']);
  assert.deepEqual([r.subidas, r.codigo], [1, 3]);
});

test('parada pedida pela hospedagem não religa', async () => {
  const r = await rodar([vive], {}, (_n, m) => m.parar('SIGTERM'));
  assert.equal(r.subidas, 1);
});

test('parada pedida durante a espera para religar também não religa', async () => {
  let m;
  let subidas = 0;
  const codigo = await new Promise((resolve) => {
    m = manterNext({
      criar: () => { subidas += 1; return spawn(process.execPath, ['-e', morre], { stdio: 'ignore' }); },
      sair: resolve, esperaMs: 60_000, log: () => m.parar('SIGTERM'),
    });
  });
  assert.deepEqual([subidas, codigo], [1, 1]);
});
