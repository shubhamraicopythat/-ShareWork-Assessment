"use client";

import { useEffect, useRef, useState } from "react";
import type { CountryCode } from "libphonenumber-js/max";
import PhoneField from "@/components/auth/PhoneField";
import CredentialsStep from "@/components/auth/signup/CredentialsStep";
import AvatarUploader from "@/components/common/AvatarUploader";
import ServiceCategoriesStep from "@/components/auth/signup/ServiceCategoriesStep";
import SignupProgress from "@/components/auth/signup/SignupProgress";
import { ApiError, api } from "@/lib/api";
import { DEFAULT_PHONE_COUNTRY } from "@/lib/phone";
import { validateName, validatePhone } from "@/lib/validation";
import { TALENT_AVAILABILITY_STATUSES, TALENT_EMPLOYMENT_PREFERENCES } from "@/lib/express";
import { providerCategoriesRequirements } from "@/lib/providerRequirements";
import { categoryPriceRange, categoryUsesHourlyPricing } from "@/lib/constants";
import {
  EMPTY_SIGNUP_DRAFT,
  parseSkills,
  providerAvatarError,
  providerOnboardingFieldErrors,
  type SignupDraft,
  type SignupResumeFile,
} from "@/lib/signupForm";

const SECTIONS = ["service", "profile", "credentials", "pricing", "performance", "resume"] as const;
type SectionId = (typeof SECTIONS)[number];

const LABELS: Record<SectionId, string> = {
  service: "Basic details",
  profile: "Role & skills",
  credentials: "Work history",
  pricing: "Job preferences",
  performance: "Performance",
  resume: "Resume",
};

const GENERIC_LABELS: Record<SectionId, string> = {
  service: "Basic & service",
  profile: "Professional",
  credentials: "Experience",
  pricing: "Pricing",
  performance: "Performance",
  resume: "Resume",
};

const INFLUENCER_LABELS: Record<SectionId, string> = {
  service: "Basic details",
  profile: "Social accounts",
  credentials: "Portfolio",
  pricing: "Pricing",
  performance: "Performance",
  resume: "Resume",
};

const SECTION_FIELDS: Record<SectionId, string[]> = {
  service: ["name", "phone", "avatar", "location", "category", "subCategories"],
  profile: ["title", "bio", "skills", "yearsOfExperience", "portfolioUrl", "githubUrl", "platforms", "niche"],
  credentials: ["certifications", "education", "resume", "experience", "pastCompanies"],
  pricing: [
    "hourlyRate",
    "projectPrice",
    "employmentPreference",
    "availabilityStatus",
    "expectedSalary",
    "noticePeriod",
    "workMode",
    "pricing",
    "barterPreferences",
  ],
  performance: ["engagementRate", "avgReelViews"],
  resume: ["resume"],
};

/** Which step shows a given field, so a server error can open the right step. */
const FIELD_SECTION: Record<string, SectionId> = {
  name: "service",
  phone: "service",
  avatar: "service",
  location: "service",
  category: "service",
  subCategories: "service",
  title: "profile",
  bio: "profile",
  skills: "profile",
  yearsOfExperience: "profile",
  portfolioUrl: "profile",
  githubUrl: "profile",
  platforms: "profile",
  niche: "profile",
  certifications: "credentials",
  education: "credentials",
  experience: "credentials",
  pastCompanies: "credentials",
  resume: "resume",
  pricing: "pricing",
  barterPreferences: "pricing",
  hourlyRate: "pricing",
  projectPrice: "pricing",
  employmentPreference: "pricing",
  availabilityStatus: "pricing",
  expectedSalary: "pricing",
  noticePeriod: "pricing",
  workMode: "pricing",
};

const inputClass =
  "h-12 w-full rounded-xl border border-[#E4E5E7] bg-white px-4 text-[14px] text-[#222325] outline-none placeholder:text-[#A0A0A5] transition focus:border-[#222325] focus:ring-2 focus:ring-[#222325]/5";
const labelClass = "mb-1.5 block text-[12px] font-semibold text-[#444]";
const hintClass = "mt-1.5 block text-[11.5px] leading-snug text-[#929292]";

type DraftResponse = {
  section?: string;
  draft?: Record<string, unknown>;
  account?: { name?: string; email?: string };
  avatar?: { id?: string; url?: string } | null;
  resume?: { id?: string; originalName?: string } | null;
};

type Platform = { platform: string; handle: string; followers: string };

type Extra = {
  languages: string;
  niche: string;
  platforms: Platform[];
  post: string;
  reel: string;
  story: string;
  ugc: string;
  live: string;
  barter: boolean;
  barterPreferences: string;
  engagementRate: string;
  avgReelViews: string;
  brandCollaborations: string;
  aiSkills: string;
  startupReady: boolean;
  laidOff: boolean;
  currentCompany: string;
  currentDesignation: string;
  pastCompanies: string;
  noticePeriod: string;
  workMode: string;
  preferredCities: string;
  openToRelocate: boolean;
};

const EMPTY_EXTRA: Extra = {
  languages: "",
  niche: "",
  platforms: [],
  post: "",
  reel: "",
  story: "",
  ugc: "",
  live: "",
  barter: false,
  barterPreferences: "",
  engagementRate: "",
  avgReelViews: "",
  brandCollaborations: "",
  aiSkills: "",
  startupReady: false,
  laidOff: false,
  currentCompany: "",
  currentDesignation: "",
  pastCompanies: "",
  noticePeriod: "",
  workMode: "",
  preferredCities: "",
  openToRelocate: false,
};

const WORK_MODES = ["Office", "Remote", "Hybrid"] as const;

function asSection(value: unknown): SectionId {
  return SECTIONS.includes(value as SectionId) ? (value as SectionId) : "service";
}

function text(value: unknown) {
  return typeof value === "string" ? value : "";
}

function numberText(value: unknown) {
  return value === null || value === undefined || value === 0 || value === "" ? "" : String(value);
}

function listText(value: unknown) {
  return Array.isArray(value) ? value.map(text).filter(Boolean).join(", ") : "";
}

function commaList(value: string) {
  const seen = new Set<string>();
  return value
    .split(",")
    .map((item) => item.trim())
    .filter((item) => {
      const key = item.toLowerCase();
      if (!item || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

function fromServer(body: DraftResponse): { draft: SignupDraft; extra: Extra; section: SectionId } {
  const saved = body.draft ?? {};
  const categories = Array.isArray(saved.categories) ? saved.categories.map(text).filter(Boolean).slice(0, 1) : [];
  const skills = Array.isArray(saved.skills) ? saved.skills.map(text).filter(Boolean) : [];
  const influencer = (saved.influencer ?? {}) as Record<string, unknown>;
  const pricing = (influencer.pricing ?? {}) as Record<string, unknown>;
  return {
    section: asSection(saved.section ?? body.section),
    draft: {
      ...EMPTY_SIGNUP_DRAFT,
      name: text(saved.name) || text(body.account?.name),
      email: text(body.account?.email),
      phone: text(saved.phone),
      location: text(saved.location),
      categories,
      category: categories[0] ?? "",
      subCategories: Array.isArray(saved.subCategories) ? saved.subCategories.map(text) : [],
      title: text(saved.title),
      bio: text(saved.bio),
      skills: skills.join(", "),
      yearsOfExperience: numberText(saved.yearsOfExperience),
      portfolioUrl: text(saved.portfolioUrl),
      githubUrl: text(saved.githubUrl),
      certifications: Array.isArray(saved.certifications) ? (saved.certifications as SignupDraft["certifications"]) : [],
      education: Array.isArray(saved.education) ? (saved.education as SignupDraft["education"]) : [],
      experience: Array.isArray(saved.experience) ? (saved.experience as SignupDraft["experience"]) : [],
      hourlyEnabled: Boolean(saved.hourlyEnabled),
      hourlyRate: numberText(saved.hourlyRate),
      projectEnabled: saved.projectEnabled == null ? !saved.hourlyEnabled : Boolean(saved.projectEnabled),
      projectPrice: numberText(saved.startingPrice),
      employmentPreference: text(saved.employmentPreference),
      availabilityStatus: text(saved.availabilityStatus),
      expectedSalary: numberText(saved.expectedSalary),
    },
    extra: {
      ...EMPTY_EXTRA,
      languages: listText(saved.languages),
      niche: listText(influencer.niche),
      platforms: Array.isArray(influencer.platforms)
        ? (influencer.platforms as Record<string, unknown>[]).map((item) => ({
            platform: text(item.platform),
            handle: text(item.handle),
            followers: numberText(item.followers),
          }))
        : [],
      post: numberText(pricing.post),
      reel: numberText(pricing.reel),
      story: numberText(pricing.story),
      ugc: numberText(pricing.ugc),
      live: numberText(pricing.live),
      barter: Boolean(influencer.barter),
      barterPreferences: text(influencer.barterPreferences),
      engagementRate: numberText(influencer.engagementRate),
      avgReelViews: numberText(influencer.avgReelViews),
      brandCollaborations: text(influencer.brandCollaborations),
      aiSkills: listText(saved.aiSkills),
      startupReady: Boolean(saved.startupReady),
      laidOff: Boolean(saved.laidOff),
      currentCompany: text(saved.currentCompany),
      currentDesignation: text(saved.currentDesignation),
      pastCompanies: listText(saved.pastCompanies),
      noticePeriod: text(saved.noticePeriod),
      workMode: text(saved.workMode),
      preferredCities: listText(saved.preferredCities),
      openToRelocate: Boolean(saved.openToRelocate),
    },
  };
}

export default function ProviderOnboarding({ onComplete }: { onComplete: () => void }) {
  const [section, setSection] = useState<SectionId>("service");
  const [draft, setDraft] = useState<SignupDraft>(EMPTY_SIGNUP_DRAFT);
  const [extra, setExtra] = useState<Extra>(EMPTY_EXTRA);
  const [phoneCountry, setPhoneCountry] = useState<CountryCode>(DEFAULT_PHONE_COUNTRY);
  const [avatarFileId, setAvatarFileId] = useState<string | null>(null);
  const [avatarUrl, setAvatarUrl] = useState("");
  const [resumeFileId, setResumeFileId] = useState<string | null>(null);
  const [resumeName, setResumeName] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const ready = useRef(false);
  const snapshot = useRef("");
  const submittingRef = useRef(false);

  const requirements = providerCategoriesRequirements(draft.categories);
  const isTalent = requirements.isTalent;
  const isInfluencer = requirements.isInfluencer;
  const isHourly = categoryUsesHourlyPricing(draft.categories[0] ?? draft.category);
  const nicheMode = isTalent || isInfluencer;

  const resumeFile: SignupResumeFile | null = resumeFileId
    ? { fileName: resumeName || "resume.pdf", mimeType: "application/pdf", size: 1, dataBase64: "stored" }
    : null;

  // Step order follows the category: influencer and talent profiles collect
  // their own fields, everyone else keeps the generic provider flow.
  const visibleSections: SectionId[] = (() => {
    if (isInfluencer) return ["service", "profile", "credentials", "pricing", "performance"];
    if (isTalent) return ["service", "profile", "credentials", "pricing", "resume"];
    return isHourly
      ? ["service", "profile", "credentials", "pricing"]
      : ["service", "profile", "credentials"];
  })();
  const currentSection = visibleSections.includes(section)
    ? section
    : visibleSections[visibleSections.length - 1];
  const labels = isInfluencer ? INFLUENCER_LABELS : genericLabels();

  function genericLabels() {
    return isTalent ? LABELS : GENERIC_LABELS;
  }

  const patchExtra = (change: Partial<Extra>) => setExtra((current) => ({ ...current, ...change }));

  const collectErrors = (): Record<string, string> => {
    const fieldErrors: Record<string, string> = {};
    if (nicheMode) {
      const nameError = validateName(draft.name);
      if (nameError) fieldErrors.name = nameError;
      const phoneError = validatePhone(draft.phone, { required: true, country: phoneCountry });
      if (phoneError) fieldErrors.phone = phoneError;
      if (!avatarFileId) fieldErrors.avatar = "Add a profile picture.";
      if (draft.location.trim().length < 2) fieldErrors.location = "Add your city.";
      if (!draft.categories[0]) fieldErrors.category = "Choose your category.";
      if (draft.subCategories.length === 0) fieldErrors.subCategories = "Pick at least one sub-category.";

      if (isInfluencer) {
        if (extra.platforms.length === 0) {
          fieldErrors.platforms = "Add at least one social account.";
        } else if (extra.platforms.some((item) => !item.platform.trim() || !item.handle.trim())) {
          fieldErrors.platforms = "Add a platform and handle for every account.";
        }
        if (commaList(extra.niche).length === 0) fieldErrors.niche = "Add at least one niche.";
        const prices = [extra.post, extra.reel, extra.story, extra.ugc, extra.live].map(Number);
        if (!extra.barter && !prices.some((price) => price > 0)) {
          fieldErrors.pricing = "Set a price for at least one deliverable, or choose barter.";
        }
        if (extra.barter && !extra.barterPreferences.trim()) {
          fieldErrors.barterPreferences = "List what you accept in barter.";
        }
      }

      if (isTalent) {
        if (draft.title.trim().length < 2) fieldErrors.title = "Add your role.";
        const years = Number(draft.yearsOfExperience.trim());
        if (draft.yearsOfExperience.trim() === "" || !Number.isFinite(years) || years < 0) {
          fieldErrors.yearsOfExperience = "Enter your total experience.";
        }
        if (parseSkills(draft.skills).length === 0) fieldErrors.skills = "Add at least one skill.";
        if (!extra.currentCompany.trim() && !extra.pastCompanies.trim()) {
          fieldErrors.pastCompanies = "Add your current or past companies.";
        }
        if (draft.education.length === 0) {
          fieldErrors.education = "Add at least one education entry.";
        } else if (
          draft.education.some(
            (item) => !item.degree.trim() || !item.institution.trim() || !/^\d{4}$/.test(item.year.trim()),
          )
        ) {
          fieldErrors.education = "Fill in degree, institution and a 4-digit year.";
        }
        if (!(Number(extra.noticePeriod) >= 0) || extra.noticePeriod.trim() === "") {
          fieldErrors.noticePeriod = "Enter your notice period in days (0 for immediate).";
        }
        if (!extra.workMode.trim()) fieldErrors.workMode = "Choose a work mode.";
        if (!(Number(draft.expectedSalary) > 0)) {
          fieldErrors.expectedSalary = "Enter your expected monthly salary.";
        }
        if (!resumeFileId) fieldErrors.resume = "Upload your resume as a PDF.";
      }
      return fieldErrors;
    }

    const generic = providerOnboardingFieldErrors(draft, phoneCountry, resumeFile);
    for (const [key, value] of Object.entries(generic)) {
      if (value) fieldErrors[key] = value;
    }
    if (isHourly && !(Number(draft.hourlyRate) >= 99)) {
      fieldErrors.hourlyRate = "Enter an hourly rate of at least ₹99.";
    }
    return fieldErrors;
  };

  /** Server field names use the API's shape; map them onto this form's names. */
  const normalizeErrorFields = (fields: Record<string, string>) => {
    const aliases: Record<string, string> = {
      resumeFileId: "resume",
      avatarFileId: "avatar",
      categories: "category",
      startingPrice: "projectPrice",
      hourlyPricing: "hourlyRate",
      "influencer.platforms": "platforms",
      "influencer.niche": "niche",
      "influencer.pricing": "pricing",
      "influencer.barterPreferences": "barterPreferences",
      "influencer.engagementRate": "engagementRate",
      "influencer.avgReelViews": "avgReelViews",
    };
    const mapped: Record<string, string> = {};
    for (const [rawPath, message] of Object.entries(fields)) {
      if (!message) continue;
      let path = rawPath;
      while (path && !aliases[path] && path.includes(".")) {
        path = path.slice(0, path.lastIndexOf("."));
      }
      const key = aliases[path] ?? rawPath.split(".")[0];
      if (!mapped[key]) mapped[key] = message;
    }
    return mapped;
  };

  const sectionForField = (field: string): SectionId | undefined =>
    FIELD_SECTION[field] ??
    (SECTIONS.find((item) => SECTION_FIELDS[item].includes(field)) as SectionId | undefined);

  /** Fields a step actually shows: only these may block Continue. */
  const fieldsForSection = (target: SectionId): string[] => {
    const fields = SECTION_FIELDS[target];
    if (!nicheMode) return fields;
    // The resume has its own step in the influencer and talent flows, so it
    // must not block the credentials step where it is not shown.
    if (target === "credentials") return fields.filter((field) => field !== "resume");
    return fields;
  };

  const collectAllErrors = (): Record<string, string> => {
    const fieldErrors = collectErrors();
    const avatarError = providerAvatarError(
      avatarFileId
        ? {
            fileName: "avatar.jpg",
            mimeType: "image/jpeg",
            size: 1,
            dataBase64: "stored",
            previewUrl: avatarUrl,
          }
        : null,
    );
    if (avatarError) fieldErrors.avatar = avatarError;
    return fieldErrors;
  };

  const toPatch = (current: SignupDraft, nextSection: SectionId) => {
    const years = current.yearsOfExperience.trim();
    const salary = current.expectedSalary.trim();
    const rate = current.hourlyRate.trim();
    const niche = commaList(extra.niche);
    const influencerTitle = niche[0] ? `${niche[0]} creator` : "Content creator";
    const talentExperience = isTalent
      ? [
          ...(extra.currentCompany.trim()
            ? [
                {
                  role: extra.currentDesignation.trim() || current.title.trim() || "Current role",
                  company: extra.currentCompany.trim(),
                  period: "Present",
                  description: extra.currentDesignation.trim() || current.title.trim() || "Current role",
                },
              ]
            : []),
          ...commaList(extra.pastCompanies).map((company) => ({
            role: current.title.trim() || "Role",
            company,
            period: "Past",
            description: current.title.trim() || "Previous role",
          })),
        ]
      : current.experience;

    return {
      section: nextSection,
      name: current.name,
      phone: current.phone,
      phoneCountry,
      location: current.location,
      categories: current.categories.slice(0, 1),
      subCategories: current.subCategories,
      title: isInfluencer ? influencerTitle : current.title,
      bio: current.bio || (isInfluencer ? `${niche.join(", ") || "Content"} creator on ShareWork.` : ""),
      skills: isInfluencer ? niche : parseSkills(current.skills),
      yearsOfExperience: years === "" ? 0 : Number(years),
      portfolioUrl: current.portfolioUrl,
      githubUrl: current.githubUrl,
      certifications: current.certifications,
      education: current.education,
      experience: talentExperience,
      hourlyEnabled: isHourly,
      hourlyRate: isHourly && rate !== "" ? Number(rate) : 0,
      projectEnabled: !isHourly && !isTalent,
      ...(!isInfluencer && current.projectPrice.trim() ? { startingPrice: Number(current.projectPrice) } : {}),
      languages: commaList(extra.languages),
      employmentPreference: isTalent
        ? current.employmentPreference || "Full-time"
        : current.employmentPreference,
      availabilityStatus: isTalent
        ? current.availabilityStatus ||
          (Number(extra.noticePeriod) === 0 ? "Available Immediately" : "Notice Period")
        : current.availabilityStatus,
      expectedSalary: salary === "" ? null : Number(salary),
      aiSkills: commaList(extra.aiSkills),
      startupReady: extra.startupReady,
      laidOff: extra.laidOff,
      currentCompany: extra.currentCompany,
      currentDesignation: extra.currentDesignation,
      pastCompanies: commaList(extra.pastCompanies),
      noticePeriod: extra.noticePeriod,
      workMode: extra.workMode,
      preferredCities: commaList(extra.preferredCities),
      openToRelocate: extra.openToRelocate,
      ...(isInfluencer
        ? {
            influencer: {
              platforms: extra.platforms.map((item) => ({
                platform: item.platform.trim(),
                handle: item.handle.trim(),
                followers: Number(item.followers) || 0,
              })),
              niche,
              pricing: {
                post: Number(extra.post) || 0,
                reel: Number(extra.reel) || 0,
                story: Number(extra.story) || 0,
                ugc: Number(extra.ugc) || 0,
                live: Number(extra.live) || 0,
              },
              barter: extra.barter,
              barterPreferences: extra.barterPreferences,
              engagementRate: Number(extra.engagementRate) || 0,
              avgReelViews: Number(extra.avgReelViews) || 0,
              brandCollaborations: extra.brandCollaborations,
            },
          }
        : {}),
      ...(avatarFileId ? { avatarFileId } : {}),
      ...(resumeFileId ? { resumeFileId } : {}),
    };
  };

  const save = async (current = draft, nextSection = currentSection, report = true) => {
    const body = toPatch(current, nextSection);
    const key = JSON.stringify(body);
    if (key === snapshot.current) return;
    setSaving(true);
    try {
      const saved = await api<DraftResponse>("/api/provider/onboarding/draft", {
        method: "PUT",
        body: JSON.stringify(body),
      });
      snapshot.current = key;
      const resumeId = saved.draft?.resumeFileId;
      if (!resumeId) {
        setResumeFileId(null);
        setResumeName("");
      }
      setMessage(null);
    } catch (err) {
      const apiError = err as ApiError;
      const firstFieldMessage = apiError.fields ? Object.values(apiError.fields)[0] : undefined;
      if (report) {
        setMessage(firstFieldMessage ?? apiError.message ?? "Could not save your progress.");
      }
      throw err;
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    let active = true;
    api<DraftResponse>("/api/provider/onboarding/draft")
      .then((body) => {
        if (!active) return;
        const restored = fromServer(body);
        if (body.draft?.phoneCountry && /^[A-Za-z]{2}$/.test(String(body.draft.phoneCountry))) {
          setPhoneCountry(String(body.draft.phoneCountry).toUpperCase() as CountryCode);
        }
        setDraft(restored.draft);
        setExtra(restored.extra);
        setSection(restored.section);
        const avatarId = body.avatar?.id ?? (text(body.draft?.avatarFileId) || null);
        const resumeId = body.resume?.id ?? (text(body.draft?.resumeFileId) || null);
        setAvatarFileId(avatarId);
        setAvatarUrl(body.avatar?.url ?? "");
        setResumeFileId(resumeId);
        setResumeName(body.resume?.originalName ?? "");
        ready.current = true;
      })
      .catch((err: ApiError) => {
        if (!active) return;
        setMessage(err.message ?? "Could not load your saved profile.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!ready.current || submittingRef.current) return undefined;
    const timer = window.setTimeout(() => {
      void save().catch(() => undefined);
    }, 800);
    return () => window.clearTimeout(timer);
    // save closes over the latest draft, section, and country listed here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, extra, section, phoneCountry, submitting]);

  const showSectionErrors = () => {
    const fieldErrors = collectAllErrors();
    const visible: Record<string, string> = {};
    for (const field of fieldsForSection(currentSection)) {
      if (fieldErrors[field]) visible[field] = fieldErrors[field];
    }
    if (currentSection === "profile" && nicheMode) {
      for (const key of ["platforms", "niche", "title", "yearsOfExperience", "skills"]) {
        if (fieldErrors[key]) visible[key] = fieldErrors[key];
      }
    }
    if (currentSection === "pricing" && nicheMode) {
      for (const key of ["pricing", "barterPreferences", "noticePeriod", "workMode", "expectedSalary", "hourlyRate"]) {
        if (fieldErrors[key]) visible[key] = fieldErrors[key];
      }
    }
    if (currentSection === "credentials" && isTalent && fieldErrors.pastCompanies) {
      visible.pastCompanies = fieldErrors.pastCompanies;
    }
    setErrors(visible);
    return Object.keys(visible).length === 0;
  };

  const go = async (next: SectionId) => {
    if (SECTIONS.indexOf(next) > SECTIONS.indexOf(currentSection)) {
      if (!showSectionErrors()) {
        setMessage("Please fix the highlighted fields before continuing.");
        return;
      }
    }
    try {
      await save(draft, next);
      setSection(next);
      setErrors({});
    } catch {
      /* save already set the message */
    }
  };

  const revealErrors = (rawFields: Record<string, string>) => {
    const fieldErrors = normalizeErrorFields(rawFields);
    setErrors(fieldErrors);
    const keys = Object.keys(fieldErrors);
    const first = SECTIONS.find(
      (item) =>
        visibleSections.includes(item) && keys.some((field) => sectionForField(field) === item),
    );
    if (first) setSection(first);
    return first;
  };

  const finish = async () => {
    if (submittingRef.current) return;
    const fieldErrors = collectAllErrors();
    if (Object.keys(fieldErrors).length > 0) {
      const sectionWithError = revealErrors(fieldErrors);
      setMessage(
        sectionWithError
          ? "Please fix the highlighted fields before finishing your profile."
          : Object.values(fieldErrors)[0],
      );
      return;
    }
    submittingRef.current = true;
    setSubmitting(true);
    setMessage(null);
    try {
      try {
        await save(draft, currentSection, false);
      } catch (err) {
        const apiError = err as ApiError;
        if (apiError.status !== 409 || apiError.message !== "Provider profile already exists.") throw err;
      }
      await api("/api/provider/onboarding/complete", { method: "POST", body: JSON.stringify({}) });
      onComplete();
    } catch (err) {
      const apiError = err as ApiError;
      const mapped: Record<string, string> = {};
      for (const [path, value] of Object.entries(apiError.fields ?? {})) {
        if (value && !mapped[path]) mapped[path] = value;
      }
      const sectionWithError = revealErrors(mapped);
      setMessage(
        sectionWithError
          ? apiError.message ?? "Profile could not be created."
          : apiError.message ?? Object.values(mapped)[0] ?? "Profile could not be created.",
      );
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const chooseCategory = (category: string) => {
    setDraft((current) => {
      if (current.categories[0] === category) return current;
      const nextRequirements = providerCategoriesRequirements([category]);
      const nextHourly = categoryUsesHourlyPricing(category);
      return {
        ...current,
        categories: [category],
        category,
        subCategories: [],
        portfolioUrl: nextRequirements.requiresPortfolio ? current.portfolioUrl : "",
        githubUrl: nextRequirements.requiresGithub ? current.githubUrl : "",
        hourlyEnabled: nextHourly,
        projectEnabled: !nextRequirements.isTalent && !nextHourly,
      };
    });
  };

  const uploadAvatar = async (file?: File) => {
    if (!file) return;
    setAvatarUploading(true);
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setErrors((current) => ({ ...current, avatar: "Upload a JPG, PNG or WebP picture." }));
      return;
    }
    const form = new FormData();
    form.append("avatar", file);
    try {
      const uploaded = await api<{ avatar: string; fileId: string }>("/api/users/me/avatar", {
        method: "POST",
        body: form,
      });
      await api("/api/provider/onboarding/draft", {
        method: "PUT",
        body: JSON.stringify({ avatarFileId: uploaded.fileId }),
      });
      setAvatarFileId(uploaded.fileId);
      setAvatarUrl(uploaded.avatar);
      setErrors((current) => ({ ...current, avatar: "" }));
    } catch (err) {
      const apiError = err as ApiError;
      setErrors((current) => ({
        ...current,
        avatar: apiError.message ?? "Could not upload that picture.",
      }));
    } finally {
      setAvatarUploading(false);
    }
  };

  const uploadResume = async (file?: File) => {
    if (!file) {
      setResumeFileId(null);
      setResumeName("");
      await api("/api/provider/onboarding/draft", {
        method: "PUT",
        body: JSON.stringify({ resumeFileId: null }),
      }).catch(() => undefined);
      return;
    }
    if (file.type !== "application/pdf" || file.size > 5 * 1024 * 1024) {
      setErrors((current) => ({ ...current, resume: "Upload a PDF resume up to 5 MB." }));
      return;
    }
    const form = new FormData();
    form.append("resume", file);
    try {
      const uploaded = await api<{ resume: { resumeFileId: string; originalName: string } }>(
        "/api/provider/onboarding/resume",
        { method: "POST", body: form },
      );
      setResumeFileId(uploaded.resume.resumeFileId);
      setResumeName(uploaded.resume.originalName);
      setErrors((current) => ({ ...current, resume: "" }));
    } catch (err) {
      const apiError = err as ApiError;
      setErrors((current) => ({
        ...current,
        resume: apiError.message ?? "Could not upload that resume.",
      }));
    }
  };

  if (loading) {
    return <p className="p-8 text-[13px] text-zinc-500">Loading your profile setup…</p>;
  }

  const index = visibleSections.indexOf(currentSection);
  const priceRange = categoryPriceRange(draft.categories[0] ?? draft.category);

  return (
    <div className="mx-auto w-full max-w-[760px] p-6">
      <SignupProgress labels={visibleSections.map((item) => labels[item])} current={index} />
      <h1 className="mb-6 text-[26px] font-extrabold tracking-tight text-[#222325]">
        {labels[currentSection]}
      </h1>
      {message ? (
        <p role="alert" className="mb-4 rounded-xl border border-red-100 bg-red-50 px-4 py-2.5 text-[12.5px] text-red-700">
          {message}
        </p>
      ) : null}

      {currentSection === "service" ? (
        <div className="space-y-4">
          <label className="block max-w-[560px]">
            <span className={labelClass}>Full name</span>
            <input className={inputClass} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
            {errors.name ? <p className="mt-1.5 text-[12px] text-red-600">{errors.name}</p> : null}
          </label>
          <label className="block max-w-[560px]">
            <span className={labelClass}>Email</span>
            <input className={`${inputClass} bg-[#FAFAFA]`} value={draft.email} readOnly />
          </label>
          <div className="max-w-[560px]">
            <PhoneField
              country={phoneCountry}
              onCountry={setPhoneCountry}
              value={draft.phone}
              onValue={(phone) => setDraft({ ...draft, phone })}
              error={errors.phone}
            />
          </div>
          <div className="max-w-[560px]">
            <AvatarUploader
              imageUrl={avatarUrl || null}
              error={errors.avatar}
              required
              busy={avatarUploading}
              hint="Customers see this on your profile. JPG, PNG or WebP up to 5 MB."
              onFile={(file) => void uploadAvatar(file)}
            />
          </div>
          <label className="block max-w-[560px]">
            <span className={labelClass}>City</span>
            <input className={inputClass} value={draft.location} onChange={(event) => setDraft({ ...draft, location: event.target.value })} />
            {errors.location ? <p className="mt-1.5 text-[12px] text-red-600">{errors.location}</p> : null}
          </label>
          <label className="block max-w-[560px]">
            <span className={labelClass}>Languages</span>
            <input
              className={inputClass}
              placeholder="English, Hindi, Marathi"
              value={extra.languages}
              onChange={(event) => patchExtra({ languages: event.target.value })}
            />
            <span className={hintClass}>Separate each language with a comma.</span>
          </label>
          <ServiceCategoriesStep
            selected={draft.categories}
            subCategories={draft.subCategories}
            errors={{ category: errors.category, subCategories: errors.subCategories }}
            onToggle={chooseCategory}
            onToggleSub={(value) =>
              setDraft((current) => ({
                ...current,
                subCategories: current.subCategories.includes(value)
                  ? current.subCategories.filter((item) => item !== value)
                  : [...current.subCategories, value].slice(0, 10),
              }))
            }
            onAddSub={(value) =>
              setDraft((current) =>
                current.subCategories.includes(value)
                  ? current
                  : { ...current, subCategories: [...current.subCategories, value].slice(0, 10) },
              )
            }
          />
        </div>
      ) : null}

      {currentSection === "profile" && isInfluencer ? (
        <div className="max-w-[620px] space-y-4">
          <div>
            <span className={labelClass}>Platforms &amp; handles</span>
            <div className="space-y-2">
              {extra.platforms.map((item, index) => (
                <div key={index} className="grid gap-2 rounded-xl border border-[#E4E5E7] p-3 sm:grid-cols-[1fr_1fr_120px_auto]">
                  <input
                    className={inputClass}
                    placeholder="Instagram"
                    value={item.platform}
                    onChange={(event) =>
                      patchExtra({
                        platforms: extra.platforms.map((row, i) =>
                          i === index ? { ...row, platform: event.target.value } : row,
                        ),
                      })
                    }
                  />
                  <input
                    className={inputClass}
                    placeholder="@handle"
                    value={item.handle}
                    onChange={(event) =>
                      patchExtra({
                        platforms: extra.platforms.map((row, i) =>
                          i === index ? { ...row, handle: event.target.value } : row,
                        ),
                      })
                    }
                  />
                  <input
                    className={inputClass}
                    inputMode="numeric"
                    placeholder="Followers"
                    value={item.followers}
                    onChange={(event) =>
                      patchExtra({
                        platforms: extra.platforms.map((row, i) =>
                          i === index ? { ...row, followers: event.target.value.replace(/\D/g, "") } : row,
                        ),
                      })
                    }
                  />
                  <button
                    type="button"
                    className="text-[12px] font-semibold text-red-600"
                    onClick={() => patchExtra({ platforms: extra.platforms.filter((_, i) => i !== index) })}
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
            <button
              type="button"
              className="mt-2 rounded-full border border-dashed border-[#C9C9CF] px-3.5 py-2 text-[12px] font-semibold text-[#222325]"
              onClick={() => patchExtra({ platforms: [...extra.platforms, { platform: "", handle: "", followers: "" }] })}
            >
              Add platform
            </button>
            {errors.platforms ? <p className="mt-1.5 text-[12px] text-red-600">{errors.platforms}</p> : null}
          </div>
          <label className="block">
            <span className={labelClass}>Niche</span>
            <input
              className={inputClass}
              placeholder="Beauty, Fashion, Tech"
              value={extra.niche}
              onChange={(event) => patchExtra({ niche: event.target.value })}
            />
            <span className={hintClass}>Shown as tags on your profile.</span>
            {errors.niche ? <p className="mt-1.5 text-[12px] text-red-600">{errors.niche}</p> : null}
          </label>
        </div>
      ) : null}

      {currentSection === "profile" && isTalent ? (
        <div className="max-w-[560px] space-y-4">
          <label className="block">
            <span className={labelClass}>Role</span>
            <input className={inputClass} value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} />
            {errors.title ? <p className="mt-1.5 text-[12px] text-red-600">{errors.title}</p> : null}
          </label>
          <label className="block">
            <span className={labelClass}>Total experience (years)</span>
            <input
              className={inputClass}
              inputMode="numeric"
              value={draft.yearsOfExperience}
              onChange={(event) => setDraft({ ...draft, yearsOfExperience: event.target.value.replace(/\D/g, "").slice(0, 2) })}
            />
            {errors.yearsOfExperience ? <p className="mt-1.5 text-[12px] text-red-600">{errors.yearsOfExperience}</p> : null}
          </label>
          <label className="block">
            <span className={labelClass}>Skills / tech stack</span>
            <input className={inputClass} placeholder="React, Node.js, MongoDB" value={draft.skills} onChange={(event) => setDraft({ ...draft, skills: event.target.value })} />
            {errors.skills ? <p className="mt-1.5 text-[12px] text-red-600">{errors.skills}</p> : null}
          </label>
          <label className="block">
            <span className={labelClass}>AI-skill tags</span>
            <input className={inputClass} placeholder="LLM, RAG, AI Agents" value={extra.aiSkills} onChange={(event) => patchExtra({ aiSkills: event.target.value })} />
            <span className={hintClass}>Highlighted as tags in your Skills section.</span>
          </label>
        </div>
      ) : null}

      {currentSection === "profile" && !nicheMode ? (
        <div className="max-w-[560px] space-y-4">
          <label className="block">
            <span className={labelClass}>Professional title</span>
            <input className={inputClass} value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} />
            {errors.title ? <p className="mt-1.5 text-[12px] text-red-600">{errors.title}</p> : null}
          </label>
          <label className="block">
            <span className={labelClass}>Years of experience</span>
            <input
              className={inputClass}
              inputMode="numeric"
              value={draft.yearsOfExperience}
              onChange={(event) => setDraft({ ...draft, yearsOfExperience: event.target.value.replace(/\D/g, "").slice(0, 2) })}
            />
            {errors.yearsOfExperience ? <p className="mt-1.5 text-[12px] text-red-600">{errors.yearsOfExperience}</p> : null}
          </label>
          <label className="block">
            <span className={labelClass}>Bio</span>
            <textarea className={`${inputClass} h-28 py-3`} value={draft.bio} onChange={(event) => setDraft({ ...draft, bio: event.target.value })} />
            {errors.bio ? <p className="mt-1.5 text-[12px] text-red-600">{errors.bio}</p> : null}
          </label>
          <label className="block">
            <span className={labelClass}>Skills</span>
            <input className={inputClass} value={draft.skills} placeholder="Figma, Flutter" onChange={(event) => setDraft({ ...draft, skills: event.target.value })} />
            {errors.skills ? <p className="mt-1.5 text-[12px] text-red-600">{errors.skills}</p> : null}
          </label>
          {requirements.requiresPortfolio ? (
            <label className="block">
              <span className={labelClass}>Portfolio URL</span>
              <input className={inputClass} value={draft.portfolioUrl} onChange={(event) => setDraft({ ...draft, portfolioUrl: event.target.value })} />
              {errors.portfolioUrl ? <p className="mt-1.5 text-[12px] text-red-600">{errors.portfolioUrl}</p> : null}
            </label>
          ) : null}
          {requirements.requiresGithub ? (
            <label className="block">
              <span className={labelClass}>GitHub URL</span>
              <input className={inputClass} value={draft.githubUrl} onChange={(event) => setDraft({ ...draft, githubUrl: event.target.value })} />
              {errors.githubUrl ? <p className="mt-1.5 text-[12px] text-red-600">{errors.githubUrl}</p> : null}
            </label>
          ) : null}
        </div>
      ) : null}

      {currentSection === "credentials" && isInfluencer ? (
        <div className="max-w-[620px] space-y-4">
          <label className="block">
            <span className={labelClass}>Past brand collaborations</span>
            <textarea
              className={`${inputClass} h-36 py-3`}
              placeholder="Brand names, campaign types and results"
              value={extra.brandCollaborations}
              onChange={(event) => patchExtra({ brandCollaborations: event.target.value })}
            />
            <span className={hintClass}>Shown in the Work section of your profile.</span>
          </label>
        </div>
      ) : null}

      {currentSection === "credentials" && isTalent ? (
        <div className="max-w-[620px] space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className={labelClass}>Current company (optional)</span>
              <input className={inputClass} value={extra.currentCompany} onChange={(event) => patchExtra({ currentCompany: event.target.value })} />
            </label>
            <label className="block">
              <span className={labelClass}>Current designation (optional)</span>
              <input className={inputClass} value={extra.currentDesignation} onChange={(event) => patchExtra({ currentDesignation: event.target.value })} />
            </label>
          </div>
          <label className="block">
            <span className={labelClass}>Past companies</span>
            <input className={inputClass} placeholder="Infosys, TCS" value={extra.pastCompanies} onChange={(event) => patchExtra({ pastCompanies: event.target.value })} />
            {errors.pastCompanies ? <p className="mt-1.5 text-[12px] text-red-600">{errors.pastCompanies}</p> : null}
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              aria-pressed={extra.startupReady}
              onClick={() => patchExtra({ startupReady: !extra.startupReady })}
              className={`h-10 rounded-full px-4 text-[12px] font-semibold ${extra.startupReady ? "bg-[#222325] text-white" : "border border-[#E4E5E7]"}`}
            >
              Startup-ready
            </button>
            <button
              type="button"
              aria-pressed={extra.laidOff}
              onClick={() => patchExtra({ laidOff: !extra.laidOff })}
              className={`h-10 rounded-full px-4 text-[12px] font-semibold ${extra.laidOff ? "bg-[#222325] text-white" : "border border-[#E4E5E7]"}`}
            >
              Laid-off talent (optional)
            </button>
          </div>
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[13px] font-bold text-[#222325]">Education</span>
              <button
                type="button"
                className="text-[12px] font-semibold"
                onClick={() =>
                  setDraft((current) => ({
                    ...current,
                    education: [...current.education, { degree: "", institution: "", year: "" }],
                  }))
                }
              >
                Add
              </button>
            </div>
            {draft.education.map((item, index) => (
              <div key={index} className="mb-2 grid gap-2 rounded-xl border border-[#E4E5E7] p-3 sm:grid-cols-3">
                {(["degree", "institution", "year"] as const).map((field) => (
                  <input
                    key={field}
                    className={inputClass}
                    placeholder={field}
                    value={item[field]}
                    onChange={(event) =>
                      setDraft((current) => ({
                        ...current,
                        education: current.education.map((row, i) =>
                          i === index ? { ...row, [field]: event.target.value } : row,
                        ),
                      }))
                    }
                  />
                ))}
                <button
                  type="button"
                  className="text-left text-[12px] text-red-600"
                  onClick={() =>
                    setDraft((current) => ({
                      ...current,
                      education: current.education.filter((_, i) => i !== index),
                    }))
                  }
                >
                  Remove
                </button>
              </div>
            ))}
            {errors.education ? <p className="text-[12px] text-red-600">{errors.education}</p> : null}
          </div>
        </div>
      ) : null}

      {currentSection === "credentials" && !nicheMode ? (
        <div className="space-y-4">
          <CredentialsStep
            draft={draft}
            errors={errors}
            isTalent={false}
            resume={resumeFile}
            resumeError={errors.resume ?? null}
            onPatch={(change) => setDraft((current) => ({ ...current, ...change }))}
            onResume={(file) => void uploadResume(file)}
          />
        </div>
      ) : null}

      {currentSection === "pricing" && isInfluencer ? (
        <div className="max-w-[620px] space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            {([
              ["post", "Post"],
              ["reel", "Reel"],
              ["story", "Story"],
              ["ugc", "UGC video"],
              ["live", "Live"],
            ] as const).map(([key, label]) => (
              <label key={key} className="block">
                <span className={labelClass}>Price per {label} (₹)</span>
                <input
                  className={inputClass}
                  inputMode="numeric"
                  value={extra[key]}
                  onChange={(event) => patchExtra({ [key]: event.target.value.replace(/\D/g, "") } as Partial<Extra>)}
                />
              </label>
            ))}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              aria-pressed={!extra.barter}
              onClick={() => patchExtra({ barter: false })}
              className={`h-11 rounded-full px-4 text-[13px] font-semibold ${!extra.barter ? "bg-[#222325] text-white" : "border border-[#E4E5E7]"}`}
            >
              Paid only
            </button>
            <button
              type="button"
              aria-pressed={extra.barter}
              onClick={() => patchExtra({ barter: true })}
              className={`h-11 rounded-full px-4 text-[13px] font-semibold ${extra.barter ? "bg-[#222325] text-white" : "border border-[#E4E5E7]"}`}
            >
              Open to barter
            </button>
          </div>
          {extra.barter ? (
            <label className="block">
              <span className={labelClass}>Barter preferences</span>
              <input
                className={inputClass}
                placeholder="Products, travel, services"
                value={extra.barterPreferences}
                onChange={(event) => patchExtra({ barterPreferences: event.target.value })}
              />
              {errors.barterPreferences ? <p className="mt-1.5 text-[12px] text-red-600">{errors.barterPreferences}</p> : null}
            </label>
          ) : null}
          {errors.pricing ? <p className="text-[12px] text-red-600">{errors.pricing}</p> : null}
        </div>
      ) : null}

      {currentSection === "pricing" && isTalent ? (
        <div className="max-w-[560px] space-y-4">
          <label className="block">
            <span className={labelClass}>Expected salary (₹/month)</span>
            <input
              className={inputClass}
              inputMode="numeric"
              value={draft.expectedSalary}
              onChange={(event) => setDraft({ ...draft, expectedSalary: event.target.value.replace(/\D/g, "") })}
            />
            {errors.expectedSalary ? <p className="mt-1.5 text-[12px] text-red-600">{errors.expectedSalary}</p> : null}
          </label>
          <label className="block">
            <span className={labelClass}>Notice period (days)</span>
            <input
              className={inputClass}
              inputMode="numeric"
              value={extra.noticePeriod}
              onChange={(event) => patchExtra({ noticePeriod: event.target.value.replace(/\D/g, "") })}
            />
            {errors.noticePeriod ? <p className="mt-1.5 text-[12px] text-red-600">{errors.noticePeriod}</p> : null}
          </label>
          <div>
            <span className={labelClass}>Work mode</span>
            <div className="flex gap-2">
              {WORK_MODES.map((mode) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={extra.workMode === mode}
                  onClick={() => patchExtra({ workMode: mode })}
                  className={`h-11 rounded-full px-4 text-[13px] font-semibold ${extra.workMode === mode ? "bg-[#222325] text-white" : "border border-[#E4E5E7]"}`}
                >
                  {mode}
                </button>
              ))}
            </div>
            {errors.workMode ? <p className="mt-1.5 text-[12px] text-red-600">{errors.workMode}</p> : null}
          </div>
          <label className="block">
            <span className={labelClass}>Preferred cities</span>
            <input
              className={inputClass}
              placeholder="Bengaluru, Pune"
              value={extra.preferredCities}
              onChange={(event) => patchExtra({ preferredCities: event.target.value })}
            />
          </label>
          <label className="flex items-center gap-2 text-[13px] font-medium text-[#444]">
            <input
              type="checkbox"
              checked={extra.openToRelocate}
              onChange={(event) => patchExtra({ openToRelocate: event.target.checked })}
            />
            Open to relocate
          </label>
        </div>
      ) : null}

      {currentSection === "pricing" && !isInfluencer && !isTalent ? (
        <div className="max-w-[560px] space-y-4">
          {isHourly ? (
            <label className="block">
              <span className={labelClass}>Your hourly rate (₹)</span>
              <input
                className={inputClass}
                inputMode="numeric"
                value={draft.hourlyRate}
                onChange={(event) => setDraft({ ...draft, hourlyRate: event.target.value.replace(/\D/g, "") })}
              />
              <p className="mt-1.5 text-[12px] text-[#62646A]">
                Hourly Tech Talent is billed at your own rate, minimum ₹99 per hour.
              </p>
              {errors.hourlyRate ? <p className="mt-1.5 text-[12px] text-red-600">{errors.hourlyRate}</p> : null}
            </label>
          ) : priceRange ? (
            <label className="block">
              <span className={labelClass}>Your project price (₹)</span>
              <input
                className={inputClass}
                inputMode="numeric"
                value={draft.projectPrice}
                onChange={(event) => setDraft({ ...draft, projectPrice: event.target.value.replace(/\D/g, "") })}
              />
              <p className="mt-1.5 text-[12px] text-[#62646A]">
                {draft.categories[0] ?? draft.category} is range-priced: set your own starting price
                between ₹{priceRange.min.toLocaleString("en-IN")} and ₹{priceRange.max.toLocaleString("en-IN")}.
              </p>
              {errors.projectPrice ? <p className="mt-1.5 text-[12px] text-red-600">{errors.projectPrice}</p> : null}
            </label>
          ) : (
            <p className="text-[12px] text-[#62646A]">
              Category starting price is set automatically. It is not edited here.
            </p>
          )}
        </div>
      ) : null}

      {currentSection === "performance" && isInfluencer ? (
        <div className="max-w-[560px] space-y-4">
          <label className="block">
            <span className={labelClass}>Engagement rate (%)</span>
            <input
              className={inputClass}
              inputMode="decimal"
              value={extra.engagementRate}
              onChange={(event) => patchExtra({ engagementRate: event.target.value.replace(/[^\d.]/g, "") })}
            />
            <span className={hintClass}>Shown at the top of your Stats section.</span>
          </label>
          <label className="block">
            <span className={labelClass}>Average reel views (last 10)</span>
            <input
              className={inputClass}
              inputMode="numeric"
              value={extra.avgReelViews}
              onChange={(event) => patchExtra({ avgReelViews: event.target.value.replace(/\D/g, "") })}
            />
            <span className={hintClass}>Shown next to your engagement rate.</span>
          </label>
        </div>
      ) : null}

      {currentSection === "resume" && isTalent ? (
        <div className="max-w-[560px] space-y-4">
          <label className="block">
            <span className={labelClass}>Resume (PDF)</span>
            <input type="file" accept="application/pdf" onChange={(event) => void uploadResume(event.target.files?.[0])} />
            {resumeName ? <span className={hintClass}>{resumeName}</span> : null}
            {errors.resume ? <p className="mt-1.5 text-[12px] text-red-600">{errors.resume}</p> : null}
          </label>
          <p className="text-[12px] leading-relaxed text-[#62646A]">
            Your resume is shown as a Download Resume button on your public profile.
          </p>
        </div>
      ) : null}

      <div className="mt-7 flex items-center justify-between border-t border-[#EFEFF1] pt-5">
        <button
          type="button"
          disabled={index === 0 || saving || submitting}
          className="h-11 rounded-full px-4 text-[13px] font-semibold text-[#62646A] disabled:opacity-40"
          onClick={() => void go(visibleSections[index - 1])}
        >
          Back
        </button>
        {index < visibleSections.length - 1 ? (
          <button
            type="button"
            disabled={saving || submitting}
            className="h-12 rounded-full bg-[#222325] px-6 text-[14px] font-semibold text-white disabled:opacity-50"
            onClick={() => void go(visibleSections[index + 1])}
          >
            {saving ? "Saving…" : "Continue"}
          </button>
        ) : (
          <button
            type="button"
            disabled={saving || submitting}
            className="h-12 rounded-full bg-[#222325] px-6 text-[14px] font-semibold text-white disabled:opacity-50"
            onClick={() => void finish()}
          >
            {submitting ? "Finishing…" : saving ? "Saving…" : "Finish profile"}
          </button>
        )}
      </div>
    </div>
  );
}
