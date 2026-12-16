import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";

const source = readFileSync(new URL("../src/lib/googleAuth.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
});
const outfile = path.join(tmpdir(), `sharework-google-auth-${process.pid}.mjs`);
writeFileSync(outfile, outputText);
const { interpretGooglePayload } = await import(pathToFileURL(outfile).href);

const user = { email: "ada@outlook.com" };

const session = interpretGooglePayload(
  { token: "access", refreshToken: "refresh", user },
  "account",
);
assert.equal(session.status, "session");

const verify = interpretGooglePayload(
  { requiresVerification: true, user, retryAfterSeconds: 45, message: "OTP sent" },
  "account",
);
assert.deepEqual(verify, {
  status: "verify",
  email: "ada@outlook.com",
  channel: "account",
  retryAfterSeconds: 45,
  message: "OTP sent",
});

const link = interpretGooglePayload({ linkRequired: true, email: "ada@outlook.com" }, "account");
assert.deepEqual(link, { status: "link", email: "ada@outlook.com" });

const linkOtp = interpretGooglePayload({ requiresVerification: true, user }, "link");
assert.equal(linkOtp.status, "verify");
assert.equal(linkOtp.channel, "link");
assert.equal(linkOtp.email, "ada@outlook.com");

const missing = interpretGooglePayload({}, "account");
assert.equal(missing.status, "invalid");

const tokenWithoutUser = interpretGooglePayload({ token: "access" }, "account");
assert.equal(tokenWithoutUser.status, "invalid");

console.log("6 Google response checks passed");
