import { createVerify, generateKeyPairSync } from "node:crypto";
import { describe, expect, it } from "vitest";
import { base64Url, mintAssertion, normalizePrivateKey } from "./token";

describe("base64Url", () => {
  it("strips padding and uses the url-safe alphabet", () => {
    const encoded = base64Url("subject?>");
    expect(encoded).not.toContain("+");
    expect(encoded).not.toContain("/");
    expect(encoded).not.toContain("=");
  });
});

describe("mintAssertion", () => {
  it("produces a verifiable RS256 JWT", () => {
    const { privateKey, publicKey } = generateKeyPairSync("rsa", {
      modulusLength: 2048,
    });
    const pem = privateKey.export({ type: "pkcs8", format: "pem" }) as string;

    const jwt = mintAssertion(
      { clientEmail: "svc@demo.iam.gserviceaccount.com", privateKey: pem, projectId: "demo" },
      1767225600,
    );

    const parts = jwt.split(".");
    expect(parts).toHaveLength(3);

    const header = JSON.parse(Buffer.from(parts[0], "base64url").toString());
    expect(header.alg).toBe("RS256");

    const verifier = createVerify("RSA-SHA256");
    verifier.update(parts[0] + "." + parts[1]);
    expect(verifier.verify(publicKey, Buffer.from(parts[2], "base64url"))).toBe(true);

    const claim = JSON.parse(Buffer.from(parts[1], "base64url").toString());
    expect(claim.iss).toBe("svc@demo.iam.gserviceaccount.com");
    expect(claim.aud).toBe("https://oauth2.googleapis.com/token");
    expect(claim.exp).toBe(1767225600 + 3600);
  });
});

describe("normalizePrivateKey", () => {
  it("turns escaped newlines into real ones", () => {
    expect(normalizePrivateKey("line1\\nline2")).toBe("line1\nline2");
  });
});