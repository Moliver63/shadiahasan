import { describe, expect, it } from "vitest";
import { conferirDocumentos, mesmoNome, slotsObrigatorios, type Declarado, type Leitura, type Slot } from "../../shared/afiliadosDocumentos";
import { CONFIG_PADRAO, lerConfigGravada } from "../../shared/afiliados";

const HOJE = "2026-11-30";
const eu: Declarado = { nome: "Ana Maria Souza", cpf: "11144477735", nascimento: "1990-05-20", tipoIdentidade: "cnh" };
const base = { legivel: true, cortado: false, nome: null, cpf: null, nascimento: null, validade: null, emissao: null, observacoes: [] as string[] };
const cnh = (x: Partial<Leitura> = {}): Leitura => ({ ...base, slot: "identidade_frente", tipo: "cnh", nome: "ANA MARIA DE SOUZA", cpf: "111.444.777-35", nascimento: "1990-05-20", validade: "2030-01-01", ...x });
const conta = (x: Partial<Leitura> = {}): Leitura => ({ ...base, slot: "endereco", tipo: "comprovante_endereco", nome: "Ana Souza", emissao: "2026-11-01", ...x });
const enviados: Slot[] = ["identidade_frente", "endereco"];
const conferir = (l: Leitura[], d: Declarado = eu, s: Slot[] = enviados) => conferirDocumentos(l, s, d, HOJE).join(" | ");

describe("conferência de documentos", () => {
  it("tudo certo não gera apontamento", () => expect(conferir([cnh(), conta()])).toBe(""));
  it("nomes: abreviação por omissão vale, outra pessoa não", () => {
    expect(mesmoNome("Ana Souza", "ANA MARIA DE SOUZA")).toBe(true);
    expect(mesmoNome("Maria Souza", "Ana Maria Souza")).toBe(false);
    expect(mesmoNome("Ana", "Ana Souza")).toBe(false);
  });
  it("aponta CPF, nome e nascimento diferentes", () => {
    const r = conferir([cnh({ cpf: "52998224725", nome: "Bruno Lima", nascimento: "1989-01-01" }), conta()]);
    expect(r).toMatch(/CPF dos documentos é diferente/);
    expect(r).toMatch(/nome do documento com foto é diferente/);
    expect(r).toMatch(/nascimento do documento é diferente/);
  });
  it("o que não foi lido conta como ponto, nunca como certo", () => {
    const r = conferir([cnh({ cpf: null, nome: null, nascimento: null, validade: null }), conta({ nome: null, emissao: "ontem" })]);
    expect(r).toMatch(/CPF não identificado/);
    expect(r).toMatch(/Nome não identificado/);
    expect(r).toMatch(/Data de nascimento não identificada/);
    expect(r).toMatch(/Validade da CNH não identificada/);
    expect(r).toMatch(/Titular do comprovante/);
    expect(r).toMatch(/Data do comprovante/);
    expect(conferir([])).toMatch(/não devolveu leitura/);
  });
  it("CNH vencida, comprovante antigo, de terceiro ou do futuro", () => {
    expect(conferir([cnh({ validade: "2026-11-29" }), conta()])).toMatch(/CNH vencida em 29\/11\/2026/);
    expect(conferir([cnh(), conta({ emissao: "2026-08-31" })])).toMatch(/mais de 90 dias/);
    expect(conferir([cnh(), conta({ emissao: "2026-09-01" })])).toBe("");
    expect(conferir([cnh(), conta({ emissao: "2027-03-01" })])).toMatch(/futuro/);
    expect(conferir([cnh(), conta({ nome: "Carlos Prado" })])).toMatch(/outra pessoa/);
  });
  it("arquivo errado, ilegível, cortado ou com observação", () => {
    const r = conferir([cnh({ tipo: "outro", legivel: false, cortado: true, observacoes: ["parece foto de tela"] }), conta()]);
    expect(r).toMatch(/não parece ser o documento esperado/);
    expect(r).toMatch(/pouco legível/);
    expect(r).toMatch(/cortado/);
    expect(r).toMatch(/foto de tela/);
  });
  it("empresa: não compara nome nem CPF com o cadastro e aceita comprovante do responsável", () => {
    const d = { ...eu, nome: "Souza Treinamentos Ltda", cpf: null };
    expect(conferir([cnh(), conta()], d)).toBe("");
    expect(conferir([cnh(), conta({ nome: "Carlos Prado" })], d)).toMatch(/outra pessoa/);
  });
  it("RG exige o verso", () => {
    expect(slotsObrigatorios("rg")).toContain("identidade_verso");
    expect(slotsObrigatorios("cnh")).not.toContain("identidade_verso");
  });
  it("configuração antiga com exigirDocumentos continua válida e o campo não existe mais", () => {
    const c = lerConfigGravada(JSON.stringify({ ativo: true, percentual: 20, exigirDocumentos: true }));
    expect(c.ativo).toBe(true);
    expect("exigirDocumentos" in { ...CONFIG_PADRAO }).toBe(false);
  });
});
