import { describe, expect, it } from "vitest";
import { campanhaDaEntrada } from "./campanhaEntrada";

describe("campanhaDaEntrada", () => {
  const entrada = "?utm_source=tiktok&utm_medium=paid&utm_campaign=cursos&ttclid=abc";
  it("devolve a origem quando a URL atual já a perdeu", () => {
    expect(campanhaDaEntrada(entrada, "")).toEqual({ campaign_source: "tiktok", campaign_medium: "paid", campaign_name: "cursos" });
  });
  it("não interfere quando a URL atual ainda tem UTM", () => {
    expect(campanhaDaEntrada(entrada, entrada)).toEqual({});
  });
  it("não inventa origem sem utm_source", () => {
    expect(campanhaDaEntrada("?utm_medium=paid", "")).toEqual({});
  });
});
