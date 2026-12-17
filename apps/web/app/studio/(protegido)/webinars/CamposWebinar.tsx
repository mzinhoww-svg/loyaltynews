// Campos do webinar (novo e edição). Horário digitado em Brasília; a ação converte para ISO com fuso.
import { CampoTexto, Selecao } from '@ln/ui';
import { paraLocalSP, type MarcaEscolha, type WebinarStudio } from '@/lib/studio/rotas-webinars';

export function CamposWebinar({ w, marcas }: { w?: WebinarStudio; marcas: MarcaEscolha[] }) {
  return (
    <>
      <CampoTexto id="titulo" rotulo="Título" name="titulo" required minLength={3} maxLength={160} defaultValue={w?.titulo} />
      <CampoTexto id="slug" rotulo="Endereço no site" name="slug" required maxLength={80} pattern="[a-z0-9]+(-[a-z0-9]+)*" defaultValue={w?.slug} ajuda="Letras minúsculas, números e hífen. Fica em /webinars/endereco." />
      <CampoTexto id="descricao" rotulo="Descrição" name="descricao" multilinha rows={6} required minLength={10} maxLength={4000} defaultValue={w?.descricao} ajuda="Linha em branco separa parágrafos." />
      <div className="lnk-campos-linha">
        <CampoTexto id="inicio" rotulo="Início (horário de Brasília)" name="inicio" type="datetime-local" required defaultValue={w ? paraLocalSP(w.inicio) : undefined} />
        <CampoTexto id="duracaoMin" rotulo="Duração (minutos)" name="duracaoMin" type="number" min={5} max={600} required inputMode="numeric" defaultValue={w ? String(w.duracaoMin) : '60'} />
        <Selecao id="patrocinadorBrandId" rotulo="Patrocinador" name="patrocinadorBrandId" defaultValue={w?.patrocinador?.id ?? ''} opcoes={[{ valor: '', rotulo: 'Sem patrocinador' }, ...marcas.map((m) => ({ valor: m.id, rotulo: m.nome }))]} ajuda="Marca cadastrada no módulo Marcas. Com patrocinador, o site mostra o selo Patrocinado e pede o consentimento separado." />
      </div>
      <div className="lnk-campos-linha">
        <CampoTexto id="urlTransmissao" rotulo="Link da transmissão" name="urlTransmissao" type="url" pattern="https://.*" maxLength={500} defaultValue={w?.urlTransmissao ?? undefined} ajuda="Só https. Aparece apenas para quem acabou de se inscrever." />
        <CampoTexto id="urlGravacao" rotulo="Link da gravação" name="urlGravacao" type="url" pattern="https://.*" maxLength={500} defaultValue={w?.urlGravacao ?? undefined} ajuda="Só https. Liberado depois da inscrição, quando o webinar está como gravado." />
      </div>
    </>
  );
}
