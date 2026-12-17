// "Little text" do LinkedIn: o formato do campo `commentary` da Posts API (versão 2026-11).
// Reservados (escapar com `\`): | { } @ [ ] ( ) < > # \ * _ ~. Menção a página: `@[Nome](urn:li:organization:ID)` (o nome entre colchetes
// precisa bater com o nome da página para o LinkedIn ligar a menção). Hashtag: `#Palavra` (elemento nativo, não se escapa).
// Referência: learn.microsoft.com/linkedin/marketing/community-management/shares/little-text-format

const RESERVED = /[|{}@[\]()<>#\\*_~]/g;

/** Escapa um trecho de texto puro (sem menção nem hashtag). */
export function escapeLittleText(text: string): string {
  return text.replace(RESERVED, (c) => `\\${c}`);
}

/** Texto com hashtags `#Palavra` preservadas e todo o resto escapado. */
export function escapeKeepingHashtags(text: string): string {
  const out: string[] = [];
  let last = 0;
  for (const m of text.matchAll(/(^|[\s(])#([\p{L}\p{N}_]+)/gu)) {
    const start = (m.index ?? 0) + m[1]!.length;
    out.push(escapeLittleText(text.slice(last, start)), `#${m[2]!.replace(/_/g, '\\_')}`);
    last = start + 1 + m[2]!.length;
  }
  out.push(escapeLittleText(text.slice(last)));
  return out.join('');
}

export interface OrgMention {
  /** Nome exato da página no LinkedIn (aparece no post). */
  name: string;
  /** Id numérico da página (`urn:li:organization:<id>`). */
  orgId: string;
}

export function mentionElement(m: OrgMention): string {
  if (!/^\d{1,20}$/.test(m.orgId)) throw new RangeError('orgId inválido');
  // o nome também é texto: escapar os reservados dentro dos colchetes
  return `@[${escapeLittleText(m.name)}](urn:li:organization:${m.orgId})`;
}
