// Planilha da recuperação de barradas: a lógica vive em @ln/editorial (o worker grava a mesma planilha no servidor).
export {
  COLUNA_DECISAO, COLUNA_ID, decisaoDaCelula, decisoesDaPlanilha, lerCsv, planilhaReavaliacaoCsv,
  type DecisaoPlanilha, type LinhaPlanilhaReav,
} from '@ln/editorial';
