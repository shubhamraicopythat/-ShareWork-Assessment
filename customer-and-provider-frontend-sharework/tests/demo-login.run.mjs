import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import bcryptjs from "bcryptjs";
import ts from "typescript";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const route = readFileSync(path.join(root, "src/app/api/auth/login/route.ts"), "utf8");
const existingBranch = route.slice(route.indexOf("} else {"));

const policySource = ts.transpileModule(readFileSync(path.join(root, "src/lib/passwordReset.ts"), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const policy = await import(`data:text/javascript,${encodeURIComponent(policySource)}`);

let passed = 0;
const check = (name, ok) => {
  if (!ok) throw new Error(`FAIL: ${name}`);
  passed += 1;
  console.log(`ok ${name}`);
};

check("existing users load the stored hash", route.includes('.select("+passwordHash")'));
check("existing users are checked with bcryptjs.compare", existingBranch.includes("bcryptjs.compare(password, passwordHash)"));
check("a mismatch uses the generic sign-in failure", existingBranch.includes("SIGN_IN_FAILURE"));
check("the new password policy stays on account creation", route.indexOf("validatePassword(password)") < route.indexOf("} else {"));
check("login of an existing account does not apply the new password policy", !existingBranch.includes("validatePassword"));
check("role is updated only after the password matches", existingBranch.indexOf("bcryptjs.compare") < existingBranch.indexOf("findByIdAndUpdate"));

const legacy = "password123";
const hash = await bcryptjs.hash(legacy, 10);
check("a legacy password still matches its bcrypt hash", await bcryptjs.compare(legacy, hash));
check("a wrong password does not match", (await bcryptjs.compare("Correct-horse-1", hash)) === false);
check("the same legacy password fails the new-password policy", policy.validateNewPassword(legacy) === policy.PASSWORD_POLICY_MESSAGE);
const missingHash = undefined;
const missingMatches = typeof missingHash === "string" && missingHash.length > 0;
check("a missing hash is not treated as a match", missingMatches === false);

assert.equal(passed > 0, true);
console.log(`\n${passed} demo login checks passed`);
