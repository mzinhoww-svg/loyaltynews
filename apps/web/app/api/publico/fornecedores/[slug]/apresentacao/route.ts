import { route } from '../../../../_lib/http';
import { pedirApresentacao } from '../../../../_lib/ln-fornecedores';

export const dynamic = 'force-dynamic';
// Formulário público (sem Conta LN): próprio site, limite por IP e e-mail, armadilha de robô. Responde 202 sem dado pessoal.
export const POST = route('public', pedirApresentacao);
