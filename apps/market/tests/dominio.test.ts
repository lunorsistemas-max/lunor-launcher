import { describe, expect, it } from "vitest";
import { deMilesimos, paraMilesimos, quantidadePositiva } from "@/domain/quantidade";
import { gtinValido, tipoImagem } from "@/domain/produtos";

describe("quantidade em milésimos", () => {
  it("converte sem erro de ponto flutuante", () => {
    expect(paraMilesimos(0.1 + 0.2)).toBe(300);
    expect(paraMilesimos("1.25")).toBe(1250);
    expect(deMilesimos(1250)).toBe("1.250");
    expect(deMilesimos(-5)).toBe("-0.005");
  });
  it("recusa mais de 3 casas, texto inválido e quantidade não positiva", () => {
    expect(() => paraMilesimos("1.2345")).toThrow();
    expect(() => paraMilesimos("abc")).toThrow();
    expect(() => quantidadePositiva(0)).toThrow();
    expect(() => quantidadePositiva(-1)).toThrow();
    expect(quantidadePositiva("2")).toBe(2000);
  });
});

describe("GTIN", () => {
  it("aceita códigos com dígito verificador correto", () => {
    expect(gtinValido("7891000315507")).toBe(true);
    expect(gtinValido("96385074")).toBe(true);
  });
  it("recusa dígito errado e tamanhos inválidos", () => {
    expect(gtinValido("7891000315508")).toBe(false);
    expect(gtinValido("12345")).toBe(false);
    expect(gtinValido("78910003155a7")).toBe(false);
  });
});

describe("tipo de imagem pelo conteúdo", () => {
  it("reconhece jpeg, png e webp e recusa o resto", () => {
    expect(tipoImagem(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(tipoImagem(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBe("image/png");
    const webp = new TextEncoder().encode("RIFF____WEBP");
    expect(tipoImagem(webp)).toBe("image/webp");
    expect(tipoImagem(new TextEncoder().encode("<svg>"))).toBeNull();
  });
});
