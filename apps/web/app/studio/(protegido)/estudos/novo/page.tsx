import type { Metadata } from 'next';
import '@ln/ui/estilo-ln.css';
import { CampoTexto, Painel, Selecao, TituloTela } from '@ln/ui';
import { findModule } from '@/lib/studio/modules';
import { apiEstudos } from '@/lib/studio/rotas-estudos';
import { ehErro } from '@/lib/studio/backend';
import { requireModule, requireStudio } from '../../../_lib/guard';
import { Flash } from '../../../_components/Flash';
import { criarEstudoAction } from '../actions';
import { OPCOES_ACESSO } from '../_rotulos';

export const metadata: Metadata = { title: 'Novo estudo' };
export const dynamic = 'force-dynamic';

export default async function NovoEstudoPage({ searchParams }: { searchParams: Promise<{ tipo?: string; aviso?: string }> }) {
  await requireModule(findModule('estudos')!);
  await requireStudio(['admin', 'editor_chefe', 'editor']);
  const { tipo, aviso } = await searchParams;
  const m = await apiEstudos.marcas();
  const marcas = ehErro(m) ? [] : m.body.data.filter((x) => x.status !== 'retirado');
  return (
    <div data-estilo="ln" className="lnk-tela">
      <TituloTela titulo="Novo estudo" subtitulo="O estudo nasce como rascunho. A chefia publica depois de conferir o PDF." />
      <Flash tipo={tipo} aviso={aviso} />
      <Painel titulo="Dados e arquivo">
        <form action={criarEstudoAction} className="lnk-form">
          <CampoTexto id="es-titulo" rotulo="Título" name="titulo" required minLength={3} maxLength={200} />
          <CampoTexto id="es-slug" rotulo="Endereço (opcional)" name="slug" maxLength={80} pattern="[a-z0-9]+(-[a-z0-9]+)*" ajuda="Letras minúsculas, números e hífen. Em branco, sai do título." />
          <CampoTexto id="es-resumo" rotulo="Resumo" name="resumo" multilinha required minLength={10} maxLength={2000} ajuda="Aparece na lista e na página do estudo." />
          <div className="lnk-campos-linha">
            <Selecao id="es-acesso" rotulo="Acesso" name="acesso" defaultValue="aberto_com_cadastro" opcoes={OPCOES_ACESSO} />
            <Selecao id="es-patrocinador" rotulo="Patrocinador (opcional)" name="patrocinadorBrandId" defaultValue="" opcoes={[{ valor: '', rotulo: 'Sem patrocinador' }, ...marcas.map((x) => ({ valor: x.id, rotulo: x.nome }))]} ajuda="Marcas do módulo Marcas. Com patrocinador, o site mostra o selo Patrocinado e pede o consentimento separado." />
          </div>
          <div className="lnk-campo">
            <label htmlFor="es-arquivo" className="lnk-campo__rotulo">PDF do estudo (até 20 MB)</label>
            <input id="es-arquivo" name="arquivo" type="file" accept=".pdf,application/pdf" required className="lnk-entrada" />
          </div>
          <div className="lnk-barra-acoes">
            <button type="submit" className="lnk-btn lnk-btn--acao">Salvar rascunho</button>
            <a className="lnk-btn lnk-btn--quieto" href="/studio/estudos">Cancelar</a>
          </div>
        </form>
      </Painel>
    </div>
  );
}
