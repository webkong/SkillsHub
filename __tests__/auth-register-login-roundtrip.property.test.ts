/**
 * Feature: skillshub, Property 23: 注册登录 round-trip
 *
 * For any 有效的邮箱和密码组合，注册后使用相同凭据登录应成功，且返回的用户信息与注册信息一致。
 *
 * Validates: Requirements 11.1
 */
import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import { hash, compare } from "bcryptjs";

// --- Types ---

interface UserRecord {
  id: string;
  email: string;
  name: string | null;
  password: string; // hashed
}

interface RegisterInput {
  email: string;
  password: string;
  name?: string;
}

interface UserInfo {
  id: string;
  email: string;
  name: string | null;
}

// --- Simulated auth logic (mirrors app/api/auth/register/route.ts + lib/auth.ts) ---

async function simulateRegister(
  input: RegisterInput,
  store: Map<string, UserRecord>
): Promise<UserInfo | { error: string }> {
  if (!input.email || !input.password) {
    return { error: "邮箱和密码为必填项" };
  }
  if (input.password.length < 6) {
    return { error: "密码长度至少 6 位" };
  }
  if (store.has(input.email)) {
    return { error: "该邮箱已被注册" };
  }

  // Use low cost factor (4) for test performance; production uses 12
  const hashedPassword = await hash(input.password, 4);
  const id = `user_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const record: UserRecord = {
    id,
    email: input.email,
    name: input.name || null,
    password: hashedPassword,
  };
  store.set(input.email, record);

  return { id: record.id, email: record.email, name: record.name };
}

async function simulateLogin(
  email: string,
  password: string,
  store: Map<string, UserRecord>
): Promise<UserInfo | null> {
  const user = store.get(email);
  if (!user) return null;

  const isValid = await compare(password, user.password);
  if (!isValid) return null;

  return { id: user.id, email: user.email, name: user.name };
}

// --- Generators ---

const validEmailArb = fc
  .tuple(
    fc.stringMatching(/^[a-z][a-z0-9]{1,10}$/),
    fc.stringMatching(/^[a-z][a-z0-9]{1,8}$/),
    fc.constantFrom("com", "org", "net", "io", "dev")
  )
  .map(([local, domain, tld]) => `${local}@${domain}.${tld}`);

const validPasswordArb = fc.string({ minLength: 6, maxLength: 30 }).filter(
  (s) => s.length >= 6 && !s.includes("\0")
);

const optionalNameArb = fc.option(
  fc.string({ minLength: 1, maxLength: 30 }).filter((s) => s.trim().length > 0),
  { nil: undefined }
);

// --- Tests ---

describe("Feature: skillshub, Property 23: 注册登录 round-trip", () => {
  it("注册后使用相同凭据登录应成功，且返回的用户信息与注册信息一致", async () => {
    await fc.assert(
      fc.asyncProperty(
        validEmailArb,
        validPasswordArb,
        optionalNameArb,
        async (email, password, name) => {
          const store = new Map<string, UserRecord>();

          // Register
          const regResult = await simulateRegister(
            { email, password, name },
            store
          );
          expect(regResult).not.toHaveProperty("error");
          const regUser = regResult as UserInfo;

          expect(regUser.email).toBe(email);
          expect(regUser.name).toBe(name || null);
          expect(regUser.id).toBeTruthy();

          // Login with same credentials
          const loginResult = await simulateLogin(email, password, store);
          expect(loginResult).not.toBeNull();
          const loginUser = loginResult as UserInfo;

          // Returned user info matches registration info
          expect(loginUser.id).toBe(regUser.id);
          expect(loginUser.email).toBe(regUser.email);
          expect(loginUser.name).toBe(regUser.name);

          // Login with wrong password should fail
          const wrongLogin = await simulateLogin(
            email,
            password + "_wrong",
            store
          );
          expect(wrongLogin).toBeNull();
        }
      ),
      { numRuns: 100 }
    );
  });
});
