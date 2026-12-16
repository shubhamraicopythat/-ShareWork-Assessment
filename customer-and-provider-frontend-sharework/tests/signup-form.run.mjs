import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relative) => readFileSync(path.join(root, relative), "utf8");

const dir = mkdtempSync(path.join(root, "tests", "signup-load-XXXXXX"));
const emit = (relative, outName) => {
  const compiled = ts.transpileModule(read(relative), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText.replaceAll(/from "\.\/([^"]+)"/g, 'from "./$1.js"');
  const file = path.join(dir, outName);
  writeFileSync(file, compiled);
  return file;
};

emit("src/lib/passwordReset.ts", "passwordReset.js");
emit("src/lib/phone.ts", "phone.js");
emit("src/lib/validation.ts", "validation.js");
emit("src/lib/providerRequirements.ts", "providerRequirements.js");
emit("src/lib/constants.ts", "constants.js");
const signupFile = emit("src/lib/signupForm.ts", "signupForm.js");

let passed = 0;
const check = (name, ok) => {
  if (!ok) throw new Error(`FAIL: ${name}`);
  passed += 1;
  console.log(`ok ${name}`);
};

try {
  const signup = await import(pathToFileURL(signupFile).href);
  const base = {
    name: "Aarav Sharma",
    email: "  User@Email.com ",
    phone: "9876543210",
    password: "Correct-horse-1",
    confirm: "Correct-horse-1",
    companySize: "",
    skills: "",
    category: "",
    categories: [],
    title: "",
    location: "",
    bio: "",
    subCategories: [],
    certifications: [],
    education: [],
    experience: [],
    portfolioUrl: "",
    githubUrl: "",
    hourlyEnabled: false,
    hourlyRate: "",
    projectEnabled: true,
    yearsOfExperience: "",
    employmentPreference: "",
    availabilityStatus: "",
    expectedSalary: "",
  };

  const emailErrors = signup.signupFieldErrors({ ...base, email: "not-an-email" }, "individual");
  check("invalid email shows inline message", emailErrors.email === "Enter a valid email address.");
  check(
    "invalid email stays hidden until the field is touched",
    signup.visibleSignupErrors(emailErrors, {}, false).email === undefined,
  );
  check(
    "touched invalid email becomes visible",
    signup.visibleSignupErrors(emailErrors, { email: true }, false).email === "Enter a valid email address.",
  );

  const missingPhone = signup.signupFieldErrors({ ...base, phone: "" }, "individual");
  check("missing phone shows inline message", missingPhone.phone === "Phone is required.");
  const badPhone = signup.signupFieldErrors({ ...base, phone: "12345" }, "individual");
  check("invalid phone shows inline message", badPhone.phone === "Enter a valid phone number.");
  check("country selection alone is not a phone number", signup.isSignupReady({ ...base, phone: " " }, "individual", "IN") === false);

  const policy = "Password does not meet the requirements.";
  const shortPassword = signup.signupFieldErrors({ ...base, password: "short", confirm: "short" }, "individual");
  check("short password shows inline message", shortPassword.password === policy);
  const commonPassword = signup.signupFieldErrors({ ...base, password: "Password123!", confirm: "Password123!" }, "individual");
  check("common password shows inline message", commonPassword.password === policy);
  const blankPassword = signup.signupFieldErrors({ ...base, password: "        ", confirm: "        " }, "individual");
  check("whitespace password is rejected", blankPassword.password === policy);
  const missingUpper = signup.signupFieldErrors({ ...base, password: "correct-horse-1", confirm: "correct-horse-1" }, "individual");
  check("password without uppercase is rejected", missingUpper.password === policy);
  const missingLower = signup.signupFieldErrors({ ...base, password: "CORRECT-HORSE-1", confirm: "CORRECT-HORSE-1" }, "individual");
  check("password without lowercase is rejected", missingLower.password === policy);
  const missingDigit = signup.signupFieldErrors({ ...base, password: "Correct-horse!", confirm: "Correct-horse!" }, "individual");
  check("password without a digit is rejected", missingDigit.password === policy);
  const missingSymbol = signup.signupFieldErrors({ ...base, password: "Correcthorse12", confirm: "Correcthorse12" }, "individual");
  check("password without a symbol is rejected", missingSymbol.password === policy);
  const longPassword = `Aa1!${"b".repeat(125)}`;
  check(
    "password over 128 characters is rejected",
    signup.signupFieldErrors({ ...base, password: longPassword, confirm: longPassword }, "individual").password === policy,
  );
  const widePassword = `Aa1!${"b".repeat(69)}`;
  check(
    "password over 72 UTF-8 bytes is rejected",
    signup.signupFieldErrors({ ...base, password: widePassword, confirm: widePassword }, "individual").password === policy,
  );

  const mismatch = signup.signupFieldErrors({ ...base, confirm: "Correct-horse-2" }, "individual");
  check("password mismatch shows inline message", mismatch.confirm === "Passwords do not match.");
  check("confirm password is not an API field", !("confirm" in (signup.buildSignupPayload(base, "individual") ?? {})));

  check("missing full name blocks readiness", signup.isSignupReady({ ...base, name: " " }, "individual") === false);
  check(
    "short full name blocks readiness",
    signup.signupFieldErrors({ ...base, name: "A" }, "individual").name === "Name must be at least 2 characters.",
  );

  check("missing company size blocks enterprise", signup.isSignupReady(base, "enterprise") === false);
  check(
    "enterprise company size message",
    signup.signupFieldErrors(base, "enterprise").companySize === "Company size is required.",
  );
  check("individual does not require company size or provider fields", signup.isSignupReady(base, "individual", "IN") === true);
  check("provider fields are not required for enterprise", signup.isSignupReady({ ...base, companySize: "11-50", phone: "" }, "enterprise") === true);

  const seoProvider = {
    ...base,
    category: "SEO & Analytics",
    title: "SEO Specialist",
    location: "Mumbai",
    bio: "Technical SEO for SaaS teams.",
    subCategories: ["Technical SEO"],
    skills: "SEO, Analytics",
    yearsOfExperience: "5",
    certifications: [{ name: "Google Analytics", issuer: "Google", year: "2023" }],
    education: [{ degree: "B.Tech", institution: "IIT Bombay", year: "2020" }],
    hourlyEnabled: true,
    hourlyRate: "800",
    projectEnabled: true,
  };

  check("missing category blocks provider", signup.isSignupReady({ ...seoProvider, category: "" }, "provider") === false);
  check("missing skills blocks provider", signup.isSignupReady({ ...seoProvider, skills: "" }, "provider") === false);
  check("missing bio blocks provider", signup.signupFieldErrors({ ...seoProvider, bio: "" }, "provider").bio !== undefined);
  check(
    "missing sub-categories block provider",
    signup.signupFieldErrors({ ...seoProvider, subCategories: [] }, "provider").subCategories !== undefined,
  );
  check(
    "incomplete certifications block provider",
    signup.signupFieldErrors(
      { ...seoProvider, certifications: [{ name: "GA4", issuer: "", year: "2023" }] },
      "provider",
    ).certifications !== undefined,
  );
  check(
    "missing education blocks provider",
    signup.signupFieldErrors({ ...seoProvider, education: [] }, "provider").education !== undefined,
  );
  check(
    "fixed-price categories do not ask for hourly pricing",
    signup.signupFieldErrors(
      { ...seoProvider, projectEnabled: false, hourlyEnabled: false },
      "provider",
    ).hourlyRate === undefined,
  );
  const hourlyProvider = { ...seoProvider, category: "Hourly Tech Talent" };
  check(
    "hourly rate below the floor is rejected for Hourly Tech Talent",
    signup.signupFieldErrors({ ...hourlyProvider, hourlyRate: "50" }, "provider").hourlyRate ===
      "Enter an hourly rate of at least ₹99.",
  );
  check(
    "fixed-price categories ignore a stray hourly rate",
    signup.signupFieldErrors({ ...seoProvider, hourlyRate: "50" }, "provider").hourlyRate === undefined,
  );
  check("SEO does not need a portfolio", signup.isSignupReady(seoProvider, "provider") === true);
  check(
    "years of experience is required for every provider",
    signup.signupFieldErrors({ ...seoProvider, yearsOfExperience: "" }, "provider").yearsOfExperience ===
      "Enter your years of experience.",
  );
  check(
    "SEO does not ask for a GitHub link",
    signup.signupFieldErrors(seoProvider, "provider").githubUrl === undefined,
  );

  const websiteProvider = { ...seoProvider, category: "Website Development" };
  check(
    "website needs a portfolio link",
    signup.signupFieldErrors(websiteProvider, "provider").portfolioUrl ===
      "Add a portfolio link starting with http:// or https://.",
  );
  check(
    "website needs a GitHub link",
    signup.signupFieldErrors(websiteProvider, "provider").githubUrl ===
      "Add your GitHub link starting with http:// or https://.",
  );
  check(
    "website becomes ready with both links",
    signup.isSignupReady(
      { ...websiteProvider, portfolioUrl: "https://portfolio.example.com", githubUrl: "https://github.com/me" },
      "provider",
    ) === true,
  );

  const talentBase = {
    ...seoProvider,
    category: "Hire Tech Talent",
    subCategories: ["Full Stack"],
    portfolioUrl: "https://portfolio.example.com",
    githubUrl: "https://github.com/me",
    yearsOfExperience: "4",
    employmentPreference: "Full-time",
    availabilityStatus: "Available Immediately",
    expectedSalary: "1200000",
    experience: [{ role: "Engineer", company: "Acme", period: "2021 - Present", description: "Built things." }],
  };
  const resume = { fileName: "resume.pdf", mimeType: "application/pdf", size: 1000, dataBase64: "JVBERi0xLjQ=" };
  check("talent signup needs a resume", signup.signupFieldErrors(talentBase, "provider").resume === "Upload your resume as a PDF.");
  check("talent signup is ready with a resume", signup.isSignupReady(talentBase, "provider", "IN", resume) === true);
  check(
    "talent needs work experience",
    signup.signupFieldErrors({ ...talentBase, experience: [] }, "provider", "IN", resume).experience !== undefined,
  );

  check("terms stay blocked while a required field is invalid", signup.canSubmitSignup({ ...base, email: "bad" }, "individual", "IN", true, false) === false);
  check("terms can be accepted only when every required field is valid", signup.isSignupReady(base, "individual") === true);
  check("join stays unavailable until terms are accepted", signup.canSubmitSignup(base, "individual", "IN", false, false) === false);
  check("join is allowed after terms are accepted", signup.canSubmitSignup(base, "individual", "IN", true, false) === true);
  check("unchecking terms blocks submit", signup.canSubmitSignup(base, "individual", "IN", false, false) === false);
  check(
    "a field becoming invalid after consent blocks submit",
    signup.canSubmitSignup({ ...base, phone: "123" }, "individual", "IN", true, false) === false,
  );
  check("submit stays blocked while a request is in progress", signup.canSubmitSignup(base, "individual", "IN", true, true) === false);

  check("invalid individual payload is not built", signup.buildSignupPayload({ ...base, email: "bad" }, "individual") === null);
  check("incomplete provider payload is not built", signup.buildSignupPayload(base, "provider") === null);
  check("invalid enterprise payload is not built", signup.buildSignupPayload(base, "enterprise") === null);

  const individual = signup.buildSignupPayload(base, "individual", "IN");
  check("individual payload keeps trimmed name and email", individual.name === "Aarav Sharma" && individual.email === "User@Email.com");
  check("individual email is not lowercased by the client", individual.email === "User@Email.com");
  check("individual password is sent unchanged", individual.password === "Correct-horse-1");
  check("individual payload is E.164 with India", individual.phone === "+919876543210" && individual.phoneCountry === "IN");
  check("individual payload omits enterprise and provider fields", individual.companySize === undefined && individual.skills === undefined && individual.role === "customer");

  const enterprise = signup.buildSignupPayload({ ...base, companySize: "11-50", phone: "123" }, "enterprise");
  check("enterprise payload sends company size and no phone", enterprise.companySize === "11-50" && enterprise.phone === undefined && enterprise.role === "customer");

  const avatarFixture = {
    fileName: "profile.png",
    mimeType: "image/png",
    size: 1200,
    dataBase64: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=",
    previewUrl: "data:image/png;base64,abc",
  };
  check(
    "provider signup requires a profile picture",
    signup.providerAvatarError(null) === "Add a profile picture." &&
      signup.providerAvatarError(avatarFixture) === undefined,
  );

  const providerPayload = signup.buildSignupPayload(seoProvider, "provider", "IN");
  check(
    "provider payload sends the full profile",
    providerPayload.role === "provider" &&
      providerPayload.phone === "+919876543210" &&
      providerPayload.categories?.[0] === "SEO & Analytics" &&
      providerPayload.skills?.[0] === "SEO" &&
      providerPayload.bio === "Technical SEO for SaaS teams." &&
      providerPayload.subCategories?.[0] === "Technical SEO" &&
      providerPayload.certifications?.[0]?.issuer === "Google" &&
      providerPayload.education?.[0]?.institution === "IIT Bombay" &&
      providerPayload.hourlyPricing?.enabled === false &&
      providerPayload.hourlyPricing?.rate === 0 &&
      providerPayload.projectPricingEnabled === true &&
      providerPayload.portfolioUrl === undefined &&
      providerPayload.githubUrl === undefined &&
      providerPayload.companySize === undefined,
  );
  check("provider payload never sends a password confirmation", !("confirm" in providerPayload));
  check(
    "provider payload includes the uploaded profile picture",
    signup.buildSignupPayload(seoProvider, "provider", "IN", null, avatarFixture)?.avatar
      ?.dataBase64 === avatarFixture.dataBase64,
  );

  const websitePayload = signup.buildSignupPayload(
    { ...websiteProvider, portfolioUrl: "https://portfolio.example.com", githubUrl: "https://github.com/me" },
    "provider",
    "IN",
  );
  check(
    "category links are sent when the category needs them",
    websitePayload.portfolioUrl === "https://portfolio.example.com" &&
      websitePayload.githubUrl === "https://github.com/me",
  );

  const talentPayload = signup.buildSignupPayload(talentBase, "provider", "IN", resume);
  const singleCategoryProvider = {
    ...websiteProvider,
    categories: ["Website Development"],
    portfolioUrl: "https://portfolio.example.com",
    githubUrl: "https://github.com/me",
  };
  const singlePayload = signup.buildSignupPayload(singleCategoryProvider, "provider", "IN");
  check(
    "provider payload sends exactly one category",
    singlePayload.categories?.length === 1 && singlePayload.categories[0] === "Website Development",
  );

  check(
    "talent payload sends hiring details and the resume",
    talentPayload.yearsOfExperience === 4 &&
      talentPayload.expectedSalary === 1200000 &&
      talentPayload.employmentPreference === "Full-time" &&
      talentPayload.experience?.[0]?.company === "Acme" &&
      talentPayload.resume?.dataBase64 === resume.dataBase64 &&
      talentPayload.hourlyPricing === undefined,
  );

  const international = signup.buildSignupPayload({ ...base, phone: "+14155552671" }, "individual", "IN");
  check("numbers starting with + keep a single country code", international?.phone === "+14155552671");

  const form = read("src/components/auth/SignupWizard.tsx");
  const authForm = read("src/components/auth/AuthForm.tsx");
  const categoriesStep = read("src/components/auth/signup/ServiceCategoriesStep.tsx");
  const credentialsStep = read("src/components/auth/signup/CredentialsStep.tsx");
  const progress = read("src/components/auth/signup/SignupProgress.tsx");
  const phoneField = read("src/components/auth/PhoneField.tsx");
  const submitStart = form.indexOf("const submit = async");
  const submitEnd = form.indexOf("const handleSubmit");
  const submit = form.slice(submitStart, submitEnd);
  const payloadAt = submit.indexOf("buildSignupPayload(");
  const guardAt = submit.indexOf("if (!payload)");
  const signUpAt = submit.indexOf("signUp(payload)");
  check("invalid signup returns before the API call", payloadAt > -1 && guardAt > payloadAt && signUpAt > guardAt);
  check("signup request uses the built payload only", submit.includes("signUp(payload)") && !submit.includes("confirm:"));
  check("fields validate on blur", form.includes("onBlur={() => touch(\"email\")}") && form.includes("onBlur={() => touch(\"phone\")}") && form.includes("onBlur={() => touch(\"password\")}"));
  check(
    "signup shows the compact password guidance",
    form.includes("PASSWORD_GUIDANCE") &&
      read("src/lib/passwordReset.ts").includes("12+ characters · Uppercase · Lowercase · Number · Symbol"),
  );
  check("sign-in failure stays under the password field", authForm.includes("SIGN_IN_FAILURE") && authForm.includes("apiError.status === 401"));
  check(
    "terms gate the create-account button on the final step",
    form.includes("disabled={loading || (isLastStep && !agreed)}") &&
      form.includes("Terms &amp; Conditions") &&
      form.includes("Privacy Policy") &&
      form.includes("TERMS_REQUIRED"),
  );
  check(
    "consent is cleared when the terms checkbox is unchecked",
    form.includes("setAgreed(event.target.checked)") && form.includes("setTermsError(null)"),
  );
  check("phone field keeps a compact country control and flexible number input", phoneField.includes("max-w-[min(11.5rem,58%)]") && phoneField.includes("flex-1 basis-0") && phoneField.includes("min-w-0"));
  check(
    "signup starts by asking how the person wants to use ShareWork",
    form.includes("How do you want to use ShareWork?") &&
      form.includes("I need a service") &&
      form.includes("I want to offer my services") &&
      form.includes("Select an option to continue"),
  );
  check(
    "customers get a short flow with no provider category step",
    form.includes('const CUSTOMER_STEPS: StepId[] = ["basic", "account", "review"]') &&
      !form.includes('const CUSTOMER_STEPS: StepId[] = ["basic", "categories"'),
  );
  check(
    "providers create the account first, then finish the profile after signup",
    form.includes('const PROVIDER_STEPS: StepId[] = ["account"]') &&
      read("src/components/auth/ProviderOnboarding.tsx").includes("visibleSections"),
  );
  check(
    "progress indicator is rendered with step labels",
    form.includes("<SignupProgress") &&
      progress.includes("Step {current + 1} of {labels.length}") &&
      progress.includes('aria-current={active ? "step" : undefined}'),
  );
  check(
    "service categories reuse the landing-page names and icons as a grid",
    categoriesStep.includes("GIG_CATEGORIES.map") &&
      categoriesStep.includes("categoryIconSrc(category)") &&
      categoriesStep.includes("grid-cols-2") &&
      categoriesStep.includes("aria-pressed={on}") &&
      form.includes("Choose the service you're qualified to provide."),
  );
  check(
    "a provider can select only one service category",
    categoriesStep.includes("SUB_CATEGORIES[selected[0]]") &&
      !categoriesStep.includes("selected.flatMap") &&
      form.includes("categories: [category]") &&
      !form.includes("slice(0, 5)"),
  );
  check(
    "skills are a removable chip input instead of a comma text field",
    form.includes("removeSkill") && form.includes("Press Enter or comma to add") && form.includes("skills.map"),
  );
  check(
    "certifications and education start behind add actions",
    credentialsStep.includes("Add certification") &&
      credentialsStep.includes("Add education") &&
      credentialsStep.includes("draft.certifications.map") &&
      credentialsStep.includes("draft.education.map"),
  );
  check(
    "provider profile step requires a profile photo upload",
    form.includes("Profile photo") &&
      form.includes("Upload photo") &&
      form.includes("accept=\"image/jpeg,image/png,image/webp\"") &&
      form.includes("handleAvatar") &&
      form.includes("buildSignupPayload(draft, kind, phoneCountry, resume, avatar)"),
  );
  check(
    "provider signup collects the full profile across steps",
    form.includes("Build your professional profile") &&
      form.includes("How do you charge?") &&
      form.includes("Work experience") &&
      credentialsStep.includes("Resume") &&
      form.includes("Review and create"),
  );
  check(
    "signup page is full height and width instead of a modal",
    read("src/components/auth/AuthDialog.tsx").includes("fixed inset-0 z-[100] flex min-h-screen w-full flex-col") &&
      read("src/components/app/ShareWorkSpa.tsx").includes('variant="page"'),
  );

  assert.equal(passed > 0, true);
  console.log(`\n${passed} signup validation checks passed`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
