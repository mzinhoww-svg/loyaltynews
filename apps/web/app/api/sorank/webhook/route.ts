import { receberWebhook } from '@/lib/blog/servico';

// Webhook do Sorank (contrato versão 2): sem sessão; autenticação por segredo de servidor (SORANK_WEBHOOK_SECRET).
export const dynamic = 'force-dynamic';
export const maxDuration = 30;
export const POST = (req: Request) => receberWebhook(req);
