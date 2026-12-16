import type { CountryCode } from "libphonenumber-js/max";
import { DEFAULT_PHONE_COUNTRY, normalizePhone } from "./phone";
import { PASSWORDS_MISMATCH, validateNewPassword } from "./passwordReset";
import { validateEmail, validateName, validatePhone } from "./validation";
import { providerCategoriesRequirements } from "./providerRequirements";
import { categoryPriceRange, categoryUsesHourlyPricing } from "./constants";

export const COMPANY_SIZES = ["1-10", "11-50", "51-200", "201-500", "501-1000", "1000+"] as const;

export type CompanySize = (typeof COMPANY_SIZES)[number];

export type SignupKind = "individual" | "enterprise" | "provider";

export type SignupCertification = { name: string; issuer: string; year: string };
export type SignupEducation = { degree: string; institution: string; year: string };
export type SignupExperience = { role: string; company: string; period: string; description: string };

/** The PDF resume sent with a talent signup, already read as base64. */
export type SignupResumeFile = {
  fileName: string;
  mimeType: string;
  size: number;
  dataBase64: string;
};

/** A provider profile picture, read as base64 for the signup request. */
export type SignupAvatarFile = {
  fileName: string;
  mimeType: "image/jpeg" | "image/png" | "image/webp";
  size: number;
  dataBase64: string;
  /** Data URL used only for the local preview. */
  previewUrl: string;
};

/** Providers must upload a profile picture before they can join. */
export function providerAvatarError(avatar: SignupAvatarFile | null) {
  if (!avatar?.dataBase64) return "Add a profile picture.";
  return undefined;
}

export type SignupDraft = {
  name: string;
  email: string;
  phone: string;
  password: string;
  confirm: string;
  companySize: string;
  skills: string;
  category: string;
  /** The one service category picked at signup; `category` mirrors it. */
  categories: string[];
  title: string;
  location: string;
  bio: string;
  subCategories: string[];
  certifications: SignupCertification[];
  education: SignupEducation[];
  experience: SignupExperience[];
  portfolioUrl: string;
  githubUrl: string;
  hourlyEnabled: boolean;
  hourlyRate: string;
  projectEnabled: boolean;
  /** Own starting price for range-priced categories. */
  projectPrice: string;
  yearsOfExperience: string;
  employmentPreference: string;
  availabilityStatus: string;
  expectedSalary: string;
};

export type SignupField = keyof SignupDraft;
/** The resume is tracked as a file, not a text field, but it still has an inline error. */
export type SignupErrorField = SignupField | "resume" | "avatar";

export function toSignupDraft(input: SignupDraft): SignupDraft {
  return {
    name: input.name,
    email: input.email,
    phone: input.phone,
    password: input.password,
    confirm: input.confirm,
    companySize: input.companySize,
    skills: input.skills,
    category: input.category,
    categories: [...(input.categories ?? [])],
    title: input.title,
    location: input.location,
    bio: input.bio,
    subCategories: [...input.subCategories],
    certifications: input.certifications.map((item) => ({ name: item.name, issuer: item.issuer, year: item.year })),
    education: input.education.map((item) => ({ degree: item.degree, institution: item.institution, year: item.year })),
    experience: input.experience.map((item) => ({
      role: item.role,
      company: item.company,
      period: item.period,
      description: item.description,
    })),
    portfolioUrl: input.portfolioUrl,
    githubUrl: input.githubUrl,
    hourlyEnabled: input.hourlyEnabled,
    hourlyRate: input.hourlyRate,
    projectEnabled: input.projectEnabled,
    projectPrice: input.projectPrice,
    yearsOfExperience: input.yearsOfExperience,
    employmentPreference: input.employmentPreference,
    availabilityStatus: input.availabilityStatus,
    expectedSalary: input.expectedSalary,
  };
}

/** The starting point for the multi-step signup wizard. */
export const EMPTY_SIGNUP_DRAFT: SignupDraft = {
  name: "",
  email: "",
  phone: "",
  password: "",
  confirm: "",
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
  projectPrice: "",
  yearsOfExperience: "",
  employmentPreference: "",
  availabilityStatus: "",
  expectedSalary: "",
};

/** The chosen category (providers offer exactly one), falling back to `category`. */
export function draftCategories(draft: Pick<SignupDraft, "category" | "categories">) {
  const picked = (draft.categories ?? []).length
    ? draft.categories
    : draft.category
      ? [draft.category]
      : [];
  const seen = new Set<string>();
  return picked
    .map((item) => String(item ?? "").trim())
    .filter((item) => {
      if (!item || seen.has(item)) return false;
      seen.add(item);
      return true;
    })
    .slice(0, 1);
}

export const SIGNUP_FOCUS_ORDER: SignupErrorField[] = [
  "name",
  "email",
  "phone",
  "avatar",
  "companySize",
  "category",
  "title",
  "location",
  "bio",
  "skills",
  "subCategories",
  "certifications",
  "education",
  "resume",
  "yearsOfExperience",
  "employmentPreference",
  "availabilityStatus",
  "expectedSalary",
  "experience",
  "portfolioUrl",
  "githubUrl",
  "hourlyRate",
  "password",
  "confirm",
];

export const TERMS_BLOCKED_HINT = "Complete every required field before you can accept the terms.";
export const TERMS_READY_HINT = "Accept the terms to continue.";
export const TERMS_ACCEPTED_HINT = "Terms accepted. You can join ShareWork.";
export const TERMS_REQUIRED = "Please accept the Terms and Privacy.";

const COMPANY_SIZE_SET = new Set<string>(COMPANY_SIZES);
const MAX_SUB_CATEGORIES = 10;

export function parseSkills(raw: string) {
  const seen = new Set<string>();
  return raw
    .split(",")
    .map((skill) => skill.trim())
    .filter((skill) => {
      const key = skill.toLowerCase();
      if (!skill || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map((skill) => skill.slice(0, 40))
    .slice(0, 15);
}

export function parseSubCategories(values: string[]) {
  const seen = new Set<string>();
  return values
    .map((value) => String(value ?? "").trim())
    .filter((value) => {
      const key = value.toLowerCase();
      if (!value || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map((value) => value.slice(0, 30))
    .slice(0, MAX_SUB_CATEGORIES);
}

const isHttpLink = (value: string) => /^https?:\/\/\S+$/i.test(value.trim());
const isYear = (value: string) => /^\d{4}$/.test(value.trim());

const certificationsComplete = (list: SignupCertification[]) =>
  list.filter((item) => item.name.trim() && item.issuer.trim() && isYear(item.year)).length;

const educationComplete = (list: SignupEducation[]) =>
  list.filter((item) => item.degree.trim() && item.institution.trim() && isYear(item.year)).length;

const experienceComplete = (list: SignupExperience[]) =>
  list.filter(
    (item) => item.role.trim() && item.company.trim() && item.period.trim() && item.description.trim(),
  ).length;

const hourlyRateValue = (raw: string) => {
  const value = Number(String(raw).trim());
  return Number.isFinite(value) ? value : 0;
};

export function signupFieldErrors(
  draft: SignupDraft,
  kind: SignupKind,
  country: CountryCode = DEFAULT_PHONE_COUNTRY,
  resume: SignupResumeFile | null = null,
): Partial<Record<SignupErrorField, string>> {
  const errors: Partial<Record<SignupErrorField, string>> = {};
  const nameError = validateName(draft.name);
  if (nameError) errors.name = nameError;
  const emailError = validateEmail(draft.email);
  if (emailError) errors.email = emailError;
  if (kind !== "enterprise") {
    const phoneError = validatePhone(draft.phone, { required: true, country });
    if (phoneError) errors.phone = phoneError;
  }
  if (kind === "enterprise" && !COMPANY_SIZE_SET.has(draft.companySize)) {
    errors.companySize = "Company size is required.";
  }
  if (kind === "provider") {
    const pickedCategories = draftCategories(draft);
    if (pickedCategories.length === 0) errors.category = "Choose a category for your services.";
    if (draft.title.trim().length < 2) errors.title = "Add your professional title.";
    if (draft.location.trim().length < 2) errors.location = "Add your location.";
    if (!draft.bio.trim()) errors.bio = "Add a short bio.";
    if (parseSkills(draft.skills).length === 0) errors.skills = "Add at least one skill.";
    const years = Number(draft.yearsOfExperience.trim());
    if (draft.yearsOfExperience.trim() === "" || !Number.isFinite(years) || years < 0) {
      errors.yearsOfExperience = "Enter your years of experience.";
    }
    if (parseSubCategories(draft.subCategories).length === 0) {
      errors.subCategories = "Pick at least one sub-category.";
    }
    if (draft.certifications.length === 0) {
      errors.certifications = "Add at least one certification.";
    } else if (certificationsComplete(draft.certifications) !== draft.certifications.length) {
      errors.certifications = "Fill in name, issuer and a 4-digit year for every certification.";
    }
    if (draft.education.length === 0) {
      errors.education = "Add at least one education entry.";
    } else if (educationComplete(draft.education) !== draft.education.length) {
      errors.education = "Fill in degree, institution and a 4-digit year for every education entry.";
    }

    const requirements = providerCategoriesRequirements(pickedCategories);
    if (requirements.isTalent) {
      if (!resume?.dataBase64) errors.resume = "Upload your resume as a PDF.";
      if (!draft.employmentPreference.trim()) {
        errors.employmentPreference = "Choose an employment preference.";
      }
      if (!draft.availabilityStatus.trim()) {
        errors.availabilityStatus = "Choose your availability.";
      }
      if (!(Number(draft.expectedSalary) > 0)) {
        errors.expectedSalary = "Enter your expected monthly salary.";
      }
      if (draft.experience.length === 0) {
        errors.experience = "Add at least one work experience entry.";
      } else if (experienceComplete(draft.experience) !== draft.experience.length) {
        errors.experience = "Fill in role, company, period and description for every work experience entry.";
      }
    } else if (categoryUsesHourlyPricing(pickedCategories[0])) {
      // Only Hourly Tech Talent is billed at the provider's own hourly rate.
      if (!(hourlyRateValue(draft.hourlyRate) >= 99)) {
        errors.hourlyRate = "Enter an hourly rate of at least ₹99.";
      }
    }

    // Portfolio and code links follow the category: SEO, social and operations
    // work does not need them, website/app/design/AI work does.
    if (requirements.requiresPortfolio && !isHttpLink(draft.portfolioUrl)) {
      errors.portfolioUrl = "Add a portfolio link starting with http:// or https://.";
    }
    if (requirements.requiresGithub && !isHttpLink(draft.githubUrl)) {
      errors.githubUrl = "Add your GitHub link starting with http:// or https://.";
    }
  }
  const passwordError = validateNewPassword(draft.password);
  if (passwordError) errors.password = passwordError;
  if (!draft.confirm) errors.confirm = "Confirm your password.";
  else if (draft.confirm !== draft.password) errors.confirm = PASSWORDS_MISMATCH;
  return errors;
}

/** Phase 1 provider account. Profile fields are collected after email verification. */
export function providerAccountFieldErrors(
  draft: SignupDraft,
): Partial<Record<SignupErrorField, string>> {
  const errors: Partial<Record<SignupErrorField, string>> = {};
  const nameError = validateName(draft.name);
  if (nameError) errors.name = nameError;
  const emailError = validateEmail(draft.email);
  if (emailError) errors.email = emailError;
  const passwordError = validateNewPassword(draft.password);
  if (passwordError) errors.password = passwordError;
  if (!draft.confirm) errors.confirm = "Confirm your password.";
  else if (draft.confirm !== draft.password) errors.confirm = PASSWORDS_MISMATCH;
  return errors;
}

/**
 * Profile answers on the four-section provider setup screen.
 * Password and confirm stay on the account signup screen.
 */
export function providerOnboardingFieldErrors(
  draft: SignupDraft,
  country: CountryCode = DEFAULT_PHONE_COUNTRY,
  resume: SignupResumeFile | null = null,
): Partial<Record<SignupErrorField, string>> {
  const errors: Partial<Record<SignupErrorField, string>> = {};
  const nameError = validateName(draft.name);
  if (nameError) errors.name = nameError;
  const phoneError = validatePhone(draft.phone, { required: true, country });
  if (phoneError) errors.phone = phoneError;

  const pickedCategories = draftCategories(draft);
  if (pickedCategories.length === 0) errors.category = "Choose a category for your services.";
  if (draft.title.trim().length < 2) errors.title = "Add your professional title.";
  if (draft.location.trim().length < 2) errors.location = "Add your location.";
  if (!draft.bio.trim()) errors.bio = "Add a short bio.";
  if (parseSkills(draft.skills).length === 0) errors.skills = "Add at least one skill.";
  const years = Number(draft.yearsOfExperience.trim());
  if (draft.yearsOfExperience.trim() === "" || !Number.isFinite(years) || years < 0) {
    errors.yearsOfExperience = "Enter your years of experience.";
  }
  if (parseSubCategories(draft.subCategories).length === 0) {
    errors.subCategories = "Pick at least one sub-category.";
  }
  if (draft.certifications.length === 0) {
    errors.certifications = "Add at least one certification.";
  } else if (certificationsComplete(draft.certifications) !== draft.certifications.length) {
    errors.certifications = "Fill in name, issuer and a 4-digit year for every certification.";
  }
  if (draft.education.length === 0) {
    errors.education = "Add at least one education entry.";
  } else if (educationComplete(draft.education) !== draft.education.length) {
    errors.education = "Fill in degree, institution and a 4-digit year for every education entry.";
  }

  const requirements = providerCategoriesRequirements(pickedCategories);
  if (requirements.isTalent) {
    if (!resume?.dataBase64) errors.resume = "Upload your resume as a PDF.";
    if (!draft.employmentPreference.trim()) {
      errors.employmentPreference = "Choose an employment preference.";
    }
    if (!draft.availabilityStatus.trim()) {
      errors.availabilityStatus = "Choose your availability.";
    }
    if (!(Number(draft.expectedSalary) > 0)) {
      errors.expectedSalary = "Enter your expected monthly salary.";
    }
    if (draft.experience.length === 0) {
      errors.experience = "Add at least one work experience entry.";
    } else if (experienceComplete(draft.experience) !== draft.experience.length) {
      errors.experience = "Fill in role, company, period and description for every work experience entry.";
    }
  } else if (categoryUsesHourlyPricing(pickedCategories[0]) && !(hourlyRateValue(draft.hourlyRate) >= 99)) {
    errors.hourlyRate = "Enter an hourly rate of at least ₹99.";
  }

  // Range-priced categories: the provider states the price, so it has to be
  // present and inside the range rather than silently adjusted later.
  const priceRange = categoryPriceRange(pickedCategories[0] ?? "");
  if (!requirements.isTalent && !requirements.isInfluencer && priceRange && draft.projectEnabled) {
    const min = priceRange.min.toLocaleString("en-IN");
    const max = priceRange.max.toLocaleString("en-IN");
    const raw = draft.projectPrice.trim();
    const price = Number(raw);
    if (raw === "") {
      errors.projectPrice = `Set your project price for ${pickedCategories[0]} (₹${min}–₹${max}).`;
    } else if (!Number.isFinite(price) || price < priceRange.min || price > priceRange.max) {
      errors.projectPrice = `Enter a price between ₹${min} and ₹${max}.`;
    }
  }

  if (requirements.requiresPortfolio && !isHttpLink(draft.portfolioUrl)) {
    errors.portfolioUrl = "Add a portfolio link starting with http:// or https://.";
  }
  if (requirements.requiresGithub && !isHttpLink(draft.githubUrl)) {
    errors.githubUrl = "Add your GitHub link starting with http:// or https://.";
  }
  return errors;
}

export function isSignupReady(
  draft: SignupDraft,
  kind: SignupKind,
  country: CountryCode = DEFAULT_PHONE_COUNTRY,
  resume: SignupResumeFile | null = null,
) {
  return Object.keys(signupFieldErrors(draft, kind, country, resume)).length === 0;
}

export function visibleSignupErrors(
  errors: Partial<Record<SignupErrorField, string>>,
  touched: Partial<Record<SignupErrorField, boolean>>,
  showAll: boolean,
) {
  if (showAll) return errors;
  const visible: Partial<Record<SignupErrorField, string>> = {};
  for (const key of SIGNUP_FOCUS_ORDER) {
    if (touched[key] && errors[key]) visible[key] = errors[key];
  }
  return visible;
}

export function firstSignupError(errors: Partial<Record<SignupErrorField, string>>) {
  return SIGNUP_FOCUS_ORDER.find((key) => errors[key]) ?? null;
}

type SignupCustomerPayload = {
  name: string;
  email: string;
  password: string;
  role: "customer";
  phone?: string;
  phoneCountry?: CountryCode;
  companySize?: CompanySize;
};

export type SignupProviderPayload = {
  name: string;
  email: string;
  password: string;
  role: "provider";
  phone: string;
  phoneCountry: CountryCode;
  skills: string[];
  categories: string[];
  subCategories: string[];
  title: string;
  location: string;
  bio: string;
  certifications?: SignupCertification[];
  education?: SignupEducation[];
  experience?: SignupExperience[];
  portfolioUrl?: string;
  githubUrl?: string;
  hourlyPricing?: { enabled: boolean; rate: number; currency: string };
  projectPricingEnabled?: boolean;
  yearsOfExperience?: number;
  employmentPreference?: string;
  availabilityStatus?: string;
  expectedSalary?: number;
  resume?: { fileName: string; mimeType: string; dataBase64: string };
  avatar?: { fileName: string; mimeType: string; dataBase64: string };
};

export type SignupPayload = SignupCustomerPayload | SignupProviderPayload;

export function buildSignupPayload(
  draft: SignupDraft,
  kind: SignupKind,
  country: CountryCode = DEFAULT_PHONE_COUNTRY,
  resume: SignupResumeFile | null = null,
  avatar: SignupAvatarFile | null = null,
): SignupPayload | null {
  if (!isSignupReady(draft, kind, country, resume)) return null;
  const name = draft.name.trim();
  const email = draft.email.trim();
  const password = draft.password;
  if (kind === "enterprise") {
    return {
      name,
      email,
      password,
      role: "customer",
      companySize: draft.companySize as CompanySize,
    };
  }
  const phone = normalizePhone(draft.phone, country);
  if (!phone.ok) return null;
  if (kind === "provider") {
    const pickedCategories = draftCategories(draft);
    const requirements = providerCategoriesRequirements(pickedCategories);
    const base: SignupProviderPayload = {
      name,
      email,
      password,
      role: "provider",
      phone: phone.e164,
      phoneCountry: country,
      skills: parseSkills(draft.skills),
      categories: pickedCategories,
      subCategories: parseSubCategories(draft.subCategories),
      title: draft.title.trim(),
      location: draft.location.trim(),
      bio: draft.bio.trim(),
      yearsOfExperience: Number(draft.yearsOfExperience),
      ...(avatar
        ? {
            avatar: {
              fileName: avatar.fileName,
              mimeType: avatar.mimeType,
              dataBase64: avatar.dataBase64,
            },
          }
        : {}),
      certifications: draft.certifications.map((item) => ({
        name: item.name.trim(),
        issuer: item.issuer.trim(),
        year: item.year.trim(),
      })),
      education: draft.education.map((item) => ({
        degree: item.degree.trim(),
        institution: item.institution.trim(),
        year: item.year.trim(),
      })),
    };
    if (requirements.requiresPortfolio) base.portfolioUrl = draft.portfolioUrl.trim();
    if (requirements.requiresGithub) base.githubUrl = draft.githubUrl.trim();

    if (requirements.isTalent) {
      return {
        ...base,
        employmentPreference: draft.employmentPreference.trim(),
        availabilityStatus: draft.availabilityStatus.trim(),
        expectedSalary: Number(draft.expectedSalary),
        experience: draft.experience.map((item) => ({
          role: item.role.trim(),
          company: item.company.trim(),
          period: item.period.trim(),
          description: item.description.trim(),
        })),
        resume: resume
          ? { fileName: resume.fileName, mimeType: "application/pdf", dataBase64: resume.dataBase64 }
          : undefined,
      };
    }

    const hourlyCategory = categoryUsesHourlyPricing(pickedCategories[0]);
    return {
      ...base,
      hourlyPricing: {
        enabled: hourlyCategory,
        rate: hourlyCategory ? hourlyRateValue(draft.hourlyRate) : 0,
        currency: "INR",
      },
      projectPricingEnabled: !hourlyCategory,
      ...(draft.projectPrice?.trim() ? { startingPrice: Number(draft.projectPrice) } : {}),
    };
  }
  return {
    name,
    email,
    password,
    role: "customer",
    phone: phone.e164,
    phoneCountry: country,
  };
}

export function canSubmitSignup(
  draft: SignupDraft,
  kind: SignupKind,
  country: CountryCode,
  agreed: boolean,
  submitting: boolean,
  resume: SignupResumeFile | null = null,
) {
  return agreed && !submitting && buildSignupPayload(draft, kind, country, resume) !== null;
}
