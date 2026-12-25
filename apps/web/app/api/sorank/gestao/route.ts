import { executarGestao, listarGestao } from '@/lib/blog/servico';

// Gestão do que veio do Sorank: listar, excluir artigo e desfazer correção. Mesmo segredo do webhook.
export const dynamic = 'force-dynamic';
export const GET = (req: Request) => listarGestao(req);
export const POST = (req: Request) => executarGestao(req);
