import { describe, it, expect } from "vitest";
import { signupSchema } from "../../../src/validations/auth.validation.js";

const validBody = {
  fullName: "Ali Rezaei",
  email: "Guest@Test.local",
  password: "Password123!",
  verificationToken: "token-123",
};

describe("auth.validation — signupSchema", () => {
  it("accepts a valid signup body and normalizes the email", () => {
    const result = signupSchema.body.safeParse(validBody);

    expect(result.success).toBe(true);
    expect(result.data).toMatchObject({
      fullName: "Ali Rezaei",
      email: "guest@test.local",
      password: "Password123!",
      verificationToken: "token-123",
    });
  });

  it("strips the unsupported name field so it is never forwarded to Prisma", () => {
    const result = signupSchema.body.safeParse({ ...validBody, name: "Ali" });

    expect(result.success).toBe(true);
    expect(result.data).not.toHaveProperty("name");
  });

  it("rejects a body without a verification token", () => {
    const { verificationToken: _ignored, ...withoutToken } = validBody;
    void _ignored;

    const result = signupSchema.body.safeParse(withoutToken);

    expect(result.success).toBe(false);
  });
});
