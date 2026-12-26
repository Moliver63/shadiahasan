import { describe, expect, it } from "vitest";
import { getTrialValidDays } from "./trial";
import { DIAS_DE_ACESSO } from "./cursosSeo";

describe("aula de entrada continua com 7 dias", () => {
  it("o teste de 1 aula vale 7 dias, não 12 meses", () => {
    delete process.env.TRIAL_VALID_DAYS;
    expect(getTrialValidDays()).toBe(7);
    expect(DIAS_DE_ACESSO).toBe(7);
  });
});
