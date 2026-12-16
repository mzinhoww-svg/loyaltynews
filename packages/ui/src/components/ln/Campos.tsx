import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { Icone } from "./Icone";

interface Comum {
  id: string;
  rotulo: string;
  ajuda?: ReactNode;
  erro?: string;
}

function Moldura({ id, rotulo, ajuda, erro, children }: Comum & { children: ReactNode }) {
  return (
    <div className="lnk-campo">
      <label className="lnk-campo__rotulo" htmlFor={id}>{rotulo}</label>
      {children}
      {ajuda ? <p className="lnk-campo__ajuda" id={`${id}-ajuda`}>{ajuda}</p> : null}
      {erro ? <p className="lnk-campo__erro" id={`${id}-erro`}><Icone nome="circle-x" tamanho={14} />{erro}</p> : null}
    </div>
  );
}

const descr = ({ id, ajuda, erro }: Comum) => [ajuda ? `${id}-ajuda` : "", erro ? `${id}-erro` : ""].filter(Boolean).join(" ") || undefined;

/** Campo de texto com rótulo visível, ajuda e erro ligados por aria-describedby. */
export function CampoTexto({ id, rotulo, ajuda, erro, multilinha, ...rest }: Comum & { multilinha?: boolean } & InputHTMLAttributes<HTMLInputElement> & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const a11y = { id, "aria-describedby": descr({ id, rotulo, ajuda, erro }), "aria-invalid": erro ? true : undefined, className: "lnk-entrada" };
  return (
    <Moldura id={id} rotulo={rotulo} ajuda={ajuda} erro={erro}>
      {multilinha ? <textarea {...(rest as TextareaHTMLAttributes<HTMLTextAreaElement>)} {...a11y} /> : <input {...(rest as InputHTMLAttributes<HTMLInputElement>)} {...a11y} />}
    </Moldura>
  );
}

export function Selecao({ id, rotulo, ajuda, erro, opcoes, ...rest }: Comum & { opcoes: ReadonlyArray<{ valor: string; rotulo: string }> } & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <Moldura id={id} rotulo={rotulo} ajuda={ajuda} erro={erro}>
      <select {...rest} id={id} className="lnk-entrada" aria-describedby={descr({ id, rotulo, ajuda, erro })} aria-invalid={erro ? true : undefined}>
        {opcoes.map((o) => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}
      </select>
    </Moldura>
  );
}

/** Caixa de marcar. Nunca pré-marcada para consentimento (regra LN 2027): quem usa não passa defaultChecked em consentimentos. */
export function Caixa({ rotulo, ajuda, ...rest }: { rotulo: ReactNode; ajuda?: ReactNode } & Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  return (
    <label className="lnk-marca">
      <input type="checkbox" {...rest} />
      <span>
        {rotulo}
        {ajuda ? <span className="lnk-campo__ajuda" style={{ display: "block" }}>{ajuda}</span> : null}
      </span>
    </label>
  );
}

export function Radio({ rotulo, ajuda, ...rest }: { rotulo: ReactNode; ajuda?: ReactNode } & Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  return (
    <label className="lnk-marca">
      <input type="radio" {...rest} />
      <span>
        {rotulo}
        {ajuda ? <span className="lnk-campo__ajuda" style={{ display: "block" }}>{ajuda}</span> : null}
      </span>
    </label>
  );
}
