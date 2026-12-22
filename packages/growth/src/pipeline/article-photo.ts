import { lookup as dnsLookup } from 'node:dns/promises';
import https from 'node:https';
import { BlockList, isIP, type LookupFunction } from 'node:net';
import sharp from 'sharp';
import { T01_PHOTO_BOX, type T01Photo } from '../creative/news-gradient';

// Carregador da foto da matéria para o card T01 (SÓ Node; não é exportado pelo índice do pacote). Busca a imagem oficial da matéria
// (og:image da fonte oficial com base de direito, DP-119) com proteção anti-SSRF e recorta no tamanho da área de foto do T01.
// - Só HTTPS, porta 443, sem credencial na URL, sem host local/IP literal; o host é resolvido e TODOS os IPs têm de ser públicos;
//   a conexão vai no IP validado (sem nova resolução: anti DNS rebinding); cada redirecionamento (até 3) é revalidado.
// - Prazo total, teto de bytes, `content-type` image/jpeg|png|webp, formato conferido pelo decodificador, dimensão mínima.
// - Recorte "cover" com foco por saliência (preserva rosto/logo no centro de interesse), orientação EXIF aplicada, metadados removidos,
//   JPEG com parâmetros fixos: os mesmos bytes de origem dão o mesmo recorte (determinístico na mesma versão do sharp).
// Quem chama decide se a foto PODE ser usada (base de direito + crédito); aqui só se busca e recorta.

export type PhotoRefusalReason =
  | 'url_invalida' | 'host_privado' | 'dns_falhou' | 'ip_nao_publico' | 'http' | 'redirecionamentos' | 'tipo_nao_imagem' | 'grande_demais'
  | 'tempo_esgotado' | 'formato_invalido' | 'foto_pequena' | 'sem_credito' | 'rede';

export class PhotoRefusal extends Error {
  constructor(readonly reason: PhotoRefusalReason, detail?: string) {
    super(`foto da matéria recusada: ${reason}${detail ? ` (${detail})` : ''}`);
    this.name = 'PhotoRefusal';
  }
}

export interface ResolvedAddress {
  address: string;
  family: 4 | 6;
}

export interface PhotoHttpResponse {
  status: number;
  headers: Record<string, string>;
  body: Uint8Array;
}

/** GET num IP já validado (sem resolver de novo). Injetável nos testes; o padrão abre o socket com `https` e lookup fixado. */
export type PinnedGet = (url: URL, pinned: ResolvedAddress, o: { timeoutMs: number; maxBytes: number }) => Promise<PhotoHttpResponse>;

export interface ArticlePhotoOptions {
  resolve?: (host: string) => Promise<ResolvedAddress[]>;
  get?: PinnedGet;
  /** Prazo total (todas as etapas de rede). Padrão 10 s. */
  timeoutMs?: number;
  /** Teto do corpo. Padrão 8 MB. */
  maxBytes?: number;
  maxRedirects?: number;
  /** Dimensão mínima da imagem de origem (menor que isso ficaria borrada ampliada). Padrão 600×300. */
  minWidth?: number;
  minHeight?: number;
}

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const ALLOWED_FORMATS = new Set(['jpeg', 'png', 'webp']);
const BLOCK = new BlockList();
for (const [net, p] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3],
] as const) BLOCK.addSubnet(net, p, 'ipv4');
for (const [net, p] of [
  ['::', 96], ['64:ff9b::', 96], ['2001::', 32], ['2001:db8::', 32], ['2002::', 16], ['fc00::', 7], ['fe80::', 10], ['fec0::', 10], ['ff00::', 8],
] as const) BLOCK.addSubnet(net, p, 'ipv6');

/** true só para IP público roteável (IPv4 fora das faixas reservadas; IPv6 unicast global 2000::/3 fora das faixas especiais). */
export function isPublicAddress(ip: string): boolean {
  const clean = ip.replace(/^\[|\]$/g, '');
  const v = isIP(clean);
  if (v === 4) return !BLOCK.check(clean, 'ipv4');
  if (v !== 6) return false;
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(clean);
  if (mapped) return isPublicAddress(mapped[1]!);
  const first = parseInt(clean.split(':')[0] || '0', 16);
  if ((first & 0xe000) !== 0x2000) return false;
  return !BLOCK.check(clean, 'ipv6');
}

/** Valida a forma da URL (antes de qualquer rede). */
export function assertPhotoUrl(raw: string): URL {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new PhotoRefusal('url_invalida');
  }
  if (u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443')) throw new PhotoRefusal('url_invalida', 'só https na porta 443, sem credencial');
  const h = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!h.includes('.') || isIP(h) || h === 'localhost' || /\.(localhost|local|internal|invalid|test|example)$/.test(h) || /^(0x[0-9a-f]+|\d+)(\.(0x[0-9a-f]+|\d+)){0,3}$/i.test(h)) {
    throw new PhotoRefusal('host_privado');
  }
  return u;
}

const systemResolve = async (host: string): Promise<ResolvedAddress[]> =>
  (await dnsLookup(host, { all: true, verbatim: true })).map((a) => ({ address: a.address, family: a.family === 6 ? 6 : 4 }));

function pinnedLookup(p: ResolvedAddress): LookupFunction {
  return (_host, options, cb) => {
    if (!isPublicAddress(p.address)) {
      cb(Object.assign(new Error('endereço não público'), { code: 'EPRIVATE' }), '', p.family);
      return;
    }
    if ((options as { all?: boolean }).all) (cb as unknown as (e: null, a: { address: string; family: number }[]) => void)(null, [{ address: p.address, family: p.family }]);
    else cb(null, p.address, p.family);
  };
}

/** GET padrão: socket novo (sem keep-alive) no IP fixado, SNI/Host = hostname original, sem seguir redirecionamento, com teto e prazo. */
export const pinnedHttpsGet: PinnedGet = (url, pinned, o) =>
  new Promise((resolve, reject) => {
    const req = https.request(url, {
      method: 'GET',
      headers: { 'user-agent': 'LoyaltyNewsBot/1.0 (+https://www.loyaltynews.com.br)', accept: 'image/jpeg,image/png,image/webp;q=0.9', 'accept-encoding': 'identity' },
      lookup: pinnedLookup(pinned),
      agent: false,
      timeout: o.timeoutMs,
    }, (res) => {
      const chunks: Buffer[] = [];
      let size = 0;
      res.on('data', (c: Buffer) => {
        size += c.length;
        if (size > o.maxBytes) {
          req.destroy(new PhotoRefusal('grande_demais'));
          return;
        }
        chunks.push(c);
      });
      res.on('end', () => {
        const headers: Record<string, string> = {};
        for (const [k, v] of Object.entries(res.headers)) if (typeof v === 'string') headers[k.toLowerCase()] = v;
        const b = Buffer.concat(chunks);
        resolve({ status: res.statusCode ?? 0, headers, body: new Uint8Array(b.buffer, b.byteOffset, b.byteLength) });
      });
      res.on('error', reject);
    });
    req.on('timeout', () => req.destroy(new PhotoRefusal('tempo_esgotado')));
    req.on('error', reject);
    req.end();
  });

/** Busca os bytes da imagem com as proteções acima. */
export async function fetchPhotoBytes(raw: string, o: ArticlePhotoOptions = {}): Promise<Uint8Array> {
  const resolve = o.resolve ?? systemResolve;
  const get = o.get ?? pinnedHttpsGet;
  const deadline = Date.now() + (o.timeoutMs ?? 10_000);
  const maxBytes = o.maxBytes ?? 8 * 1024 * 1024;
  const maxRedirects = o.maxRedirects ?? 3;
  let cur = raw;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const u = assertPhotoUrl(cur);
    const left = deadline - Date.now();
    if (left <= 0) throw new PhotoRefusal('tempo_esgotado');
    let addrs: ResolvedAddress[];
    try {
      addrs = await resolve(u.hostname);
    } catch {
      throw new PhotoRefusal('dns_falhou');
    }
    if (!addrs.length) throw new PhotoRefusal('dns_falhou');
    if (addrs.some((a) => !isPublicAddress(a.address))) throw new PhotoRefusal('ip_nao_publico');
    let res: PhotoHttpResponse;
    try {
      res = await get(u, addrs[0]!, { timeoutMs: Math.max(1, deadline - Date.now()), maxBytes });
    } catch (e) {
      throw e instanceof PhotoRefusal ? e : new PhotoRefusal('rede');
    }
    if ([301, 302, 303, 307, 308].includes(res.status)) {
      const loc = res.headers.location;
      if (!loc) throw new PhotoRefusal('http', `HTTP ${res.status} sem location`);
      cur = new URL(loc, u).toString();
      continue;
    }
    if (res.status !== 200) throw new PhotoRefusal('http', `HTTP ${res.status}`);
    const type = (res.headers['content-type'] ?? '').split(';')[0]!.trim().toLowerCase();
    if (!ALLOWED_TYPES.has(type)) throw new PhotoRefusal('tipo_nao_imagem', type || 'sem content-type');
    if (res.body.byteLength === 0) throw new PhotoRefusal('formato_invalido', 'corpo vazio');
    if (res.body.byteLength > maxBytes) throw new PhotoRefusal('grande_demais');
    return res.body;
  }
  throw new PhotoRefusal('redirecionamentos');
}

/** Recorta (cover, foco por saliência) para `T01_PHOTO_BOX` e devolve como data URI JPEG. Determinístico para os mesmos bytes. */
export async function cropPhotoForT01(bytes: Uint8Array, credit: string, o: Pick<ArticlePhotoOptions, 'minWidth' | 'minHeight'> = {}): Promise<T01Photo> {
  if (!credit.trim()) throw new PhotoRefusal('sem_credito');
  let meta: Awaited<ReturnType<ReturnType<typeof sharp>['metadata']>>;
  try {
    meta = await sharp(Buffer.from(bytes), { limitInputPixels: 50_000_000, failOn: 'error' }).metadata();
  } catch {
    throw new PhotoRefusal('formato_invalido');
  }
  if (!meta.format || !ALLOWED_FORMATS.has(meta.format)) throw new PhotoRefusal('formato_invalido', meta.format ?? '?');
  const swap = (meta.orientation ?? 1) >= 5;
  const w = (swap ? meta.height : meta.width) ?? 0;
  const h = (swap ? meta.width : meta.height) ?? 0;
  if (w < (o.minWidth ?? 600) || h < (o.minHeight ?? 300)) throw new PhotoRefusal('foto_pequena', `${w}×${h}`);
  let out: Buffer;
  try {
    out = await sharp(Buffer.from(bytes), { limitInputPixels: 50_000_000, failOn: 'error' })
      .rotate()
      .resize(T01_PHOTO_BOX.width, T01_PHOTO_BOX.height, { fit: 'cover', position: sharp.strategy.attention })
      .flatten({ background: '#153C3C' })
      .jpeg({ quality: 84, chromaSubsampling: '4:4:4', mozjpeg: false, progressive: false })
      .toBuffer();
  } catch {
    throw new PhotoRefusal('formato_invalido');
  }
  return { dataUri: `data:image/jpeg;base64,${out.toString('base64')}`, width: T01_PHOTO_BOX.width, height: T01_PHOTO_BOX.height, credit: credit.trim() };
}

/** Miniatura JPEG (lado maior até `lado` px) para o juiz de relevância. Lança `PhotoRefusal` se os bytes não forem uma imagem legível. */
export async function miniaturaJpeg(bytes: Uint8Array, lado = 1024): Promise<Uint8Array> {
  try {
    return await sharp(bytes).rotate().resize(lado, lado, { fit: 'inside', withoutEnlargement: true }).flatten({ background: '#ffffff' }).jpeg({ quality: 80 }).toBuffer();
  } catch {
    throw new PhotoRefusal('formato_invalido');
  }
}

/** Foto da prévia de compartilhamento: recorte para caber em `largura`×`altura`, JPEG. Lança `PhotoRefusal` se os bytes não forem uma imagem legível. */
export async function fotoDeCompartilhamento(bytes: Uint8Array, largura: number, altura: number): Promise<Uint8Array> {
  try {
    return await sharp(Buffer.from(bytes), { limitInputPixels: 50_000_000 })
      .rotate().resize(largura, altura, { fit: 'cover', position: sharp.strategy.attention }).flatten({ background: '#ffffff' }).jpeg({ quality: 82 }).toBuffer();
  } catch {
    throw new PhotoRefusal('formato_invalido');
  }
}

/** Busca + recorte. Lança `PhotoRefusal` em qualquer problema (quem chama cai na ilustração da marca). */
export async function loadArticlePhoto(url: string, credit: string, o: ArticlePhotoOptions = {}): Promise<T01Photo> {
  if (!credit.trim()) throw new PhotoRefusal('sem_credito');
  const bytes = await fetchPhotoBytes(url, o);
  return cropPhotoForT01(bytes, credit, o);
}
