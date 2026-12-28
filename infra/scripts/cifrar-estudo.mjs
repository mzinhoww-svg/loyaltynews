#!/usr/bin/env node
// Cifra o PDF de um estudo com data marcada para apps/workers/data/estudos (quem abre é apps/workers/src/estudos-boot.ts) e imprime o sha256
// que vai na lista.json. A chave (64 caracteres hexadecimais, a mesma do worker) vem de LN_ESTUDOS_CHAVE e nunca entra no repositório.
// Uso: LN_ESTUDOS_CHAVE=... node infra/scripts/cifrar-estudo.mjs --slug <slug> --pdf <arquivo.pdf>
import { createCipheriv, createHash, randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fail, parseArgs } from './lib/util.mjs';

const args = parseArgs(process.argv.slice(2));
const slug = String(args.slug ?? '');
const chave = (process.env.LN_ESTUDOS_CHAVE ?? '').trim();
if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || !args.pdf || args.pdf === true) fail('use --slug <slug> --pdf <arquivo.pdf>', 2);
if (!/^[0-9a-f]{64}$/i.test(chave)) fail('LN_ESTUDOS_CHAVE precisa ter 64 caracteres hexadecimais', 2);
const pdf = readFileSync(String(args.pdf));
if (pdf.subarray(0, 5).toString('latin1') !== '%PDF-') fail('o arquivo não é um PDF', 2);
const iv = randomBytes(12);
const c = createCipheriv('aes-256-gcm', Buffer.from(chave, 'hex'), iv);
c.setAAD(Buffer.from(slug, 'utf8'));
const corpo = Buffer.concat([c.update(pdf), c.final()]);
const pasta = join(dirname(fileURLToPath(import.meta.url)), '../../apps/workers/data/estudos');
mkdirSync(pasta, { recursive: true });
writeFileSync(join(pasta, `${slug}.bin`), Buffer.concat([iv, c.getAuthTag(), corpo]));
console.log(`${slug} ${createHash('sha256').update(pdf).digest('hex')}`);
