import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = readFileSync(path.join(root, "src/lib/provider-link.ts"), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { providerProfilePath, providerIdFromSearch, parseProviderTarget, providerShareUrl } =
  await import(`data:text/javascript,${encodeURIComponent(compiled)}`);

const id = "507f1f77bcf86cd799439011";
let failed = 0;

const check = (name, fn) => {
  try {
    fn();
    console.log(`ok ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`fail ${name}`);
    console.error(error?.stack || error?.message || "failed");
  }
};

check("profile path is only built from a real provider id", () => {
  assert.equal(providerProfilePath(id), `/providers/${id}`);
  assert.equal(providerProfilePath("nope"), "");
  assert.equal(providerProfilePath(""), "");
});

check("the shared link is read from the provider query only when valid", () => {
  assert.equal(providerIdFromSearch(`?provider=${id}`), id);
  assert.equal(providerIdFromSearch(`?q=x&provider=${id}&page=2`), id);
  assert.equal(providerIdFromSearch("?provider=nope"), "");
  assert.equal(providerIdFromSearch(""), "");
  assert.equal(providerIdFromSearch("?q=x"), "");
});

check("the stored target rejects anything that is not an id", () => {
  assert.equal(parseProviderTarget(id), id);
  assert.equal(parseProviderTarget("nope"), "");
  assert.equal(parseProviderTarget(null), "");
  assert.equal(parseProviderTarget({ providerId: id }), "");
});

check("share urls are absolute and survive a trailing slash", () => {
  assert.equal(providerShareUrl(id, "https://sharework.test/"), `https://sharework.test/providers/${id}`);
  assert.equal(providerShareUrl(id, "https://sharework.test"), `https://sharework.test/providers/${id}`);
  assert.equal(providerShareUrl(id, ""), `/providers/${id}`);
  assert.equal(providerShareUrl("nope", "https://sharework.test"), "");
});

check("the search route resumes a chat with the shared provider after auth", () => {
  const search = readFileSync(path.join(root, "src/components/search/SearchPageClient.tsx"), "utf8");
  const modal = search.indexOf("<ProviderQuickViewModal");
  const signIn = search.indexOf("onRequestSignIn", modal);
  const push = search.indexOf('router.push("/?auth=login")', signIn);
  assert.equal(signIn > 0, true);
  assert.equal(push > signIn, true);
  assert.equal(search.indexOf("rememberChatTarget({ providerId })", signIn) < push, true);
  const spa = readFileSync(path.join(root, "src/components/app/ShareWorkSpa.tsx"), "utf8");
  assert.equal(spa.includes('spa.setView("freelancer", { expertName: sharedProvider })'), true);
  const route = readFileSync(path.join(root, "src/app/providers/[id]/page.tsx"), "utf8");
  assert.equal(route.includes("ProviderDeepLink"), true);
});

if (failed > 0) {
  console.error(`${failed} failed`);
  process.exit(1);
}

console.log("provider link tests passed");
