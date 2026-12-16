"use client";

import { useState, useRef, useEffect } from "react";
import { useUnsavedChangesGroup } from "@/navigation/useUnsavedChangesGroup";
import { api } from "@/lib/api";
import type { PublicUser } from "@/models/User";
import { ErrorNote, Loader } from "@/components/app/ui";
import { logout, refreshSession } from "@/lib/auth";
import { useSpaNav } from "@/components/app/SpaNav";
import { useAsync } from "@/lib/use-async";
import { fetchActiveCategories } from "@/lib/categories";
import {
  AVATAR_OPTIONS,
  formatInr,
  GIG_CATEGORIES,
  initials,
  MAX_SUB_CATEGORIES,
  presetAvatar,
  SUB_CATEGORIES,
  TALENT_AVAILABILITY_STATUSES,
  TALENT_CATEGORY,
  TALENT_EMPLOYMENT_PREFERENCES,
} from "@/lib/express";
import type {
  ExpressCertification,
  ExpressEducation,
  ExpressExperience,
  ExpressProviderProfile,
  ExpressTalentResume,
  ExpressUser,
} from "@/lib/express";
import { removeTalentResume, uploadTalentResume, validateResumeFile } from "@/lib/talent";
import { ChangeRequestBanner } from "@/components/app/ChangeRequestBanner";
import AvatarUploader from "@/components/common/AvatarUploader";
import { CHANGE_SUBMITTED, providerProfileIsLocked, submitProviderChange } from "@/lib/providerChange";
import ShareProfileLink from "@/components/app/ShareProfileLink";
import { validateSkill } from "@/lib/validation";
import { providerCategoryRequirements } from "@/lib/providerRequirements";
import { HOURLY_PRICING_CATEGORY } from "@/lib/constants";

type MeResponse = {
  user: ExpressUser & { email?: string };
  profile: ExpressProviderProfile | null;
};

const REQ = <span className="text-red-600"> *</span>;

export default function ProfileForm({ onSaved }: { onSaved?: (profile: PublicUser) => void }) {
  const spa = useSpaNav();
  const me = useAsync<MeResponse>(() => api("/api/users/me"), []);
  const categoryList = useAsync(fetchActiveCategories, []);
  const user = me.data?.user;
  const profile = me.data?.profile;
  const role = user?.role;
  const isCustomer = role === "customer";
  const accent = isCustomer ? "#2563EB" : "#16A34A";
  type Draft = {
    name: string;
    title: string;
    location: string;
    bio: string;
    country: string;
    skills: string;
    category: string;
    subCategories: string[];
  };
  const [draft, setDraft] = useState<Draft | null>(null);
  const [subInput, setSubInput] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [certDraft, setCertDraft] = useState<ExpressCertification[] | null>(null);
  const [eduDraft, setEduDraft] = useState<ExpressEducation[] | null>(null);
  // Engagement pricing: hourly and project-based can be offered together or alone.
  const [hourlyEnabled, setHourlyEnabled] = useState<boolean | null>(null);
  const [hourlyRate, setHourlyRate] = useState<string | null>(null);
  const [projectEnabled, setProjectEnabled] = useState<boolean | null>(null);
  type TalentDraft = {
    yearsOfExperience: string;
    employmentPreference: string;
    availabilityStatus: string;
    expectedSalary: string;
    portfolioUrl: string;
    githubUrl: string;
  };
  const [talentDraft, setTalentDraft] = useState<TalentDraft | null>(null);
  const [expDraft, setExpDraft] = useState<ExpressExperience[] | null>(null);
  const [resumeMeta, setResumeMeta] = useState<ExpressTalentResume | null | undefined>(undefined);
  const [uploadingResume, setUploadingResume] = useState(false);
  const [resumeError, setResumeError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<Error | null>(null);
  const [saved, setSaved] = useState(false);
  useUnsavedChangesGroup("profile-fields", draft !== null, () => setDraft(null));
  useUnsavedChangesGroup("profile-certifications", certDraft !== null, () => setCertDraft(null));
  useUnsavedChangesGroup("profile-education", eduDraft !== null, () => setEduDraft(null));
  useUnsavedChangesGroup(
    "profile-pricing",
    hourlyEnabled !== null || hourlyRate !== null || projectEnabled !== null,
    () => {
      setHourlyEnabled(null);
      setHourlyRate(null);
      setProjectEnabled(null);
    },
  );
  useUnsavedChangesGroup("profile-talent", talentDraft !== null, () => setTalentDraft(null));
  useUnsavedChangesGroup("profile-experience", expDraft !== null, () => setExpDraft(null));
  const name = draft?.name ?? user?.name ?? "";
  // Shown on the search card: the provider's own headline and where they are based.
  const title = draft?.title ?? profile?.title ?? "";
  const location = draft?.location ?? profile?.location ?? "";
  const bio = draft?.bio ?? profile?.bio ?? "";
  const country = draft?.country ?? profile?.country ?? "";
  const skillsStr = draft?.skills ?? (profile?.skills ?? []).join(", ");
  const baseCategoryOptions = categoryList.data?.length ? categoryList.data : [...GIG_CATEGORIES];
  const storedCategory = profile?.categories?.[0] ?? "";
  // Providers pick from the categories the marketplace offers; nothing custom.
  const category = draft?.category ?? (baseCategoryOptions.includes(storedCategory) ? storedCategory : "");
  const subCategories = draft?.subCategories ?? profile?.subCategories ?? [];
  const categoryOptions = baseCategoryOptions;
  const suggestedSubs = [...(SUB_CATEGORIES[category] ?? [])];
  const isTalent = !isCustomer && category === TALENT_CATEGORY;
  const categoryRequirements = isCustomer ? null : providerCategoryRequirements(category);
  const talentValues: TalentDraft = talentDraft ?? {
    yearsOfExperience:
      profile?.yearsOfExperience !== null && profile?.yearsOfExperience !== undefined
        ? String(profile.yearsOfExperience)
        : "",
    employmentPreference: profile?.employmentPreference ?? "",
    availabilityStatus: profile?.availabilityStatus ?? "",
    expectedSalary:
      profile?.expectedSalary !== null && profile?.expectedSalary !== undefined
        ? String(profile.expectedSalary)
        : "",
    portfolioUrl: profile?.portfolioUrl ?? "",
    githubUrl: profile?.githubUrl ?? "",
  };
  const resume = resumeMeta === undefined ? (profile?.resume ?? null) : resumeMeta;
  const patchTalent = (change: Partial<TalentDraft>) =>
    setTalentDraft({ ...talentValues, ...change });
  // The 12 shared presets are pickable any time; the default shows until then.
  const [pickedAvatar, setPickedAvatar] = useState<string | null>(null);
  const [showAvatarPicker, setShowAvatarPicker] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const avatarSectionRef = useRef<HTMLDivElement>(null);
  const avatar =
    pickedAvatar ?? (presetAvatar(user?.avatar) || (isCustomer ? AVATAR_OPTIONS[0].url : ""));
  useEffect(() => {
    if (showAvatarPicker && avatarSectionRef.current) {
      avatarSectionRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [showAvatarPicker]);

  // Uploads the picture and previews it right away. It is stored on the profile
  // only when the form is saved, so approved providers still go through review.
  const uploadAvatar = async (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setAvatarError("Choose an image file (JPG, PNG, GIF or WebP).");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setAvatarError("That picture is larger than 5 MB.");
      return;
    }
    setAvatarError(null);
    setUploadingAvatar(true);
    setSaved(false);
    try {
      const form = new FormData();
      form.append("avatar", file);
      const res = await api<{ avatar: string }>("/api/users/me/avatar", {
        method: "POST",
        body: form,
      });
      setPickedAvatar(res.avatar);
    } catch (err) {
      setAvatarError(err instanceof Error ? err.message : "Could not upload that picture.");
    } finally {
      setUploadingAvatar(false);
    }
  };
  const uploadResume = async (file?: File) => {
    if (!file) return;
    const problem = validateResumeFile(file);
    if (problem) {
      setResumeError(problem);
      return;
    }
    setResumeError(null);
    setUploadingResume(true);
    try {
      const next = await uploadTalentResume(file);
      setResumeMeta(next);
      await me.reload();
    } catch (err) {
      setResumeError(err instanceof Error ? err.message : "Could not upload that resume.");
    } finally {
      setUploadingResume(false);
    }
  };

  const deleteResume = async () => {
    setResumeError(null);
    setUploadingResume(true);
    try {
      await removeTalentResume();
      setResumeMeta(null);
      await me.reload();
    } catch (err) {
      setResumeError(err instanceof Error ? err.message : "Could not remove that resume.");
    } finally {
      setUploadingResume(false);
    }
  };

  const certifications = certDraft ?? profile?.certifications ?? [];
  const education = eduDraft ?? profile?.education ?? [];
  const experience = expDraft ?? profile?.experience ?? [];
  const isHourlyCategory = category === HOURLY_PRICING_CATEGORY;
  // Hourly pricing is offered by Hourly Tech Talent only; every other category is fixed price.
  const hourlyOn = isHourlyCategory;
  const projectOn = !isHourlyCategory;
  const hourlyRateText = hourlyRate ?? (profile?.hourlyPricing?.rate ? String(profile.hourlyPricing.rate) : "");
  const hourlyRateNumber = Number(hourlyRateText);

  const patch = (change: Partial<Draft>) =>
    setDraft({ name, title, location, bio, country, skills: skillsStr, category, subCategories, ...change });

  const toggleSub = (value: string) => {
    if (subCategories.includes(value)) {
      patch({ subCategories: subCategories.filter((x) => x !== value) });
    } else if (subCategories.length < MAX_SUB_CATEGORIES) {
      patch({ subCategories: [...subCategories, value] });
    }
  };
  const addCustomSub = () => {
    const value = subInput.trim().slice(0, 30);
    if (!value) return;
    if (!subCategories.some((x) => x.toLowerCase() === value.toLowerCase()) && subCategories.length < MAX_SUB_CATEGORIES) {
      patch({ subCategories: [...subCategories, value] });
    }
    setSubInput("");
  };

  // Every field on the profile is mandatory.
  const errors: Record<string, string> = {};
  if (name.trim().length < 2) errors.name = "Name is required.";
  if (!bio.trim()) errors.bio = "Bio is required.";
  if (!isCustomer && !avatar) errors.avatar = "Upload a profile picture.";
  if (isCustomer) {
    if (country.trim().length < 2) errors.country = "Country is required.";
  } else {
    if (title.trim().length < 2) errors.title = "Add a professional title.";
    if (location.trim().length < 2) errors.location = "Add your location.";
    if (!category) errors.category = "Choose a category.";
    if (subCategories.length === 0) errors.subCategories = "Pick at least one sub-category.";
    const skills = skillsStr.split(",").map((x) => x.trim()).filter(Boolean);
    if (skills.length === 0) {
      errors.skills = "Add at least one skill.";
    } else if (skills.some((skill) => validateSkill(skill))) {
      errors.skills = "Skills may contain only letters, numbers, and spaces.";
    }
    if (isTalent) {
      if (!resume) errors.resume = "Upload a PDF resume before publishing your talent profile.";
      if (
        talentValues.yearsOfExperience.trim() === "" ||
        !Number.isFinite(Number(talentValues.yearsOfExperience)) ||
        Number(talentValues.yearsOfExperience) < 0
      ) {
        errors.yearsOfExperience = "Enter your years of experience.";
      }
      if (!talentValues.employmentPreference) {
        errors.employmentPreference = "Choose an employment preference.";
      }
      if (!talentValues.availabilityStatus) {
        errors.availabilityStatus = "Choose your availability.";
      }
      if (!talentValues.expectedSalary.trim() || !(Number(talentValues.expectedSalary) > 0)) {
        errors.expectedSalary = "Enter your expected monthly salary.";
      }
      if (!talentValues.portfolioUrl.trim() || !talentValues.githubUrl.trim()) {
        errors.talentLinks = "Add both your portfolio and GitHub links.";
      } else {
        const badLink = [talentValues.portfolioUrl, talentValues.githubUrl].find(
          (value) => !/^https?:\/\//i.test(value.trim()),
        );
        if (badLink) errors.talentLinks = "Links must start with http:// or https://.";
      }
      const incompleteExperience = experience.some(
        (item) =>
          !item.role.trim() ||
          !(item.company ?? "").trim() ||
          !(item.period ?? "").trim() ||
          !(item.description ?? "").trim(),
      );
      if (experience.length === 0) {
        errors.experience = "Add at least one work experience entry.";
      } else if (incompleteExperience) {
        errors.experience = "Fill in role, company, period and description for every work experience entry.";
      }
    } else {
      if (isHourlyCategory && !(hourlyRateNumber >= 99)) {
        errors.hourlyRate = "Enter an hourly rate of at least ₹99.";
      }
      if (categoryRequirements?.requiresPortfolio && !/^https?:\/\/\S+$/i.test(talentValues.portfolioUrl.trim())) {
        errors.portfolioUrl = "Add a portfolio link starting with http:// or https://.";
      }
      if (categoryRequirements?.requiresGithub && !/^https?:\/\/\S+$/i.test(talentValues.githubUrl.trim())) {
        errors.githubUrl = "Add your GitHub link starting with http:// or https://.";
      }
    }
    if (certifications.length === 0) errors.certifications = "Add at least one certification.";
    else if (certifications.some((c) => !c.name.trim() || !(c.issuer ?? "").trim() || !/^\d{4}$/.test((c.year ?? "").trim()))) {
      errors.certifications = "Fill in name, issuer and a 4-digit year for every certification.";
    }
    if (education.length === 0) errors.education = "Add at least one education entry.";
    else if (education.some((e) => !e.degree.trim() || !(e.institution ?? "").trim() || !/^\d{4}$/.test((e.year ?? "").trim()))) {
      errors.education = "Fill in degree, institution and a 4-digit year for every education entry.";
    }
  }
  const showError = (key: string) => (submitted && errors[key] ? <span className="mt-1 block text-[11px] text-red-600">{errors[key]}</span> : null);

  const save = async () => {
    setSubmitted(true);
    if (Object.keys(errors).length > 0) {
      setSaveError(new Error("Please complete all required fields."));
      return;
    }
    setSaving(true);
    setSaveError(null);
    setSaved(false);
    try {
      const body: {
        name: string;
        bio: string;
        title?: string;
        location?: string;
        avatar?: string;
        country?: string;
        skills?: string[];
        categories?: string[];
        subCategories?: string[];
        certifications?: ExpressCertification[];
        education?: ExpressEducation[];
        hourlyPricing?: { enabled: boolean; rate: number; currency: string };
        projectPricingEnabled?: boolean;
        yearsOfExperience?: number;
        employmentPreference?: string;
        availabilityStatus?: string;
        expectedSalary?: number;
        portfolioUrl?: string;
        githubUrl?: string;
        experience?: ExpressExperience[];
      } = { name: name.trim(), bio: bio.trim() };
      // Always send the resolved avatar so legacy pictures are replaced too.
      body.avatar = avatar;
      if (isCustomer && country.trim().length >= 2) body.country = country.trim();
      if (!isCustomer) {
        const picked = category.trim();
        if (!picked) {
          setSaveError(new Error("Choose a category for your services."));
          return;
        }
        body.title = title.trim();
        body.location = location.trim();
        body.skills = skillsStr.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 20);
        body.categories = [picked];
        body.subCategories = subCategories;
        body.certifications = certifications
          .filter((c) => c.name.trim())
          .map((c) => ({ name: c.name.trim(), issuer: c.issuer?.trim() ?? "", year: c.year?.trim() ?? "" }));
        body.education = education
          .filter((e) => e.degree.trim())
          .map((e) => ({ degree: e.degree.trim(), institution: e.institution?.trim() ?? "", year: e.year?.trim() ?? "" }));
        if (isTalent) {
          body.yearsOfExperience = Number(talentValues.yearsOfExperience);
          body.employmentPreference = talentValues.employmentPreference;
          body.availabilityStatus = talentValues.availabilityStatus;
          body.expectedSalary = Number(talentValues.expectedSalary);
          body.portfolioUrl = talentValues.portfolioUrl.trim();
          body.githubUrl = talentValues.githubUrl.trim();
          body.experience = experience
            .filter((item) => item.role.trim())
            .map((item) => ({
              role: item.role.trim(),
              company: item.company?.trim() ?? "",
              period: item.period?.trim() ?? "",
              description: item.description?.trim() ?? "",
            }));
        } else {
          body.hourlyPricing = {
            enabled: isHourlyCategory,
            rate: isHourlyCategory && hourlyRateNumber > 0 ? hourlyRateNumber : 0,
            currency: "INR",
          };
          body.projectPricingEnabled = !isHourlyCategory;
          if (categoryRequirements?.requiresPortfolio) body.portfolioUrl = talentValues.portfolioUrl.trim();
          if (categoryRequirements?.requiresGithub) body.githubUrl = talentValues.githubUrl.trim();
        }
      }
      if (providerProfileIsLocked(user)) {
        await submitProviderChange({ profile: body });
        setDraft(null);
        setCertDraft(null);
        setEduDraft(null);
        setHourlyEnabled(null);
        setHourlyRate(null);
        setProjectEnabled(null);
        setTalentDraft(null);
        setExpDraft(null);
        setResumeMeta(undefined);
        setSubmitted(false);
        setSaved(true);
        return;
      }
      const res = await api<MeResponse>("/api/users/me", { method: "PUT", body: JSON.stringify(body) });
      await refreshSession();
      setDraft(null);
      setCertDraft(null);
      setEduDraft(null);
      setHourlyEnabled(null);
      setHourlyRate(null);
      setProjectEnabled(null);
      setTalentDraft(null);
      setExpDraft(null);
      setResumeMeta(undefined);
      me.reload();
      if (res.user && onSaved) {
        onSaved({
          id: res.user.id,
          name: res.user.name,
          email: res.user.email ?? "",
          role: res.user.role,
          status: "active",
          bio: res.profile?.bio,
          skills: res.profile?.skills ?? [],
          createdAt: res.user.createdAt ?? "",
        });
      }
      setSubmitted(false);
      setSaved(true);
    } catch (err) {
      setSaveError(err instanceof Error ? err : new Error("Could not save profile."));
    } finally {
      setSaving(false);
    }
  };

  const signOut = async () => {
    await logout();
    spa.goLanding();
  };

  if (me.loading && !user) return <Loader label="Loading profile…" />;
  if (me.error && !user) return <ErrorNote error={me.error} />;
  if (!user) return <Loader label="Loading profile…" />;

  return (
    <div className="rounded-[12px] border border-zinc-200 bg-white p-5">
      <ChangeRequestBanner active={providerProfileIsLocked(user)} />
      <div className="mt-4">
        <ShareProfileLink id={user.id} categories={profile?.categories} />
      </div>
      <div className="flex gap-4">
        <div className="relative shrink-0">
          <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-full text-[26px] font-bold text-white" style={{ background: accent }}>
            {avatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={avatar} alt="Your profile picture" className="h-full w-full object-cover" />
            ) : (
              <span>{initials(user.name)}</span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setShowAvatarPicker((v) => !v)}
            className="absolute -bottom-1 -right-1 rounded-full border border-zinc-200 bg-white px-2 py-0.5 text-[10px] font-medium text-zinc-700 shadow-sm hover:bg-zinc-50"
          >
            Edit
          </button>
        </div>
        <div>
          <div className="font-semibold">{user.name}</div>
          <div className="text-[12px] text-zinc-600">{user.email}</div>
          <div className="mt-2 w-fit rounded-full bg-zinc-900 px-2 py-0.5 text-[11px] text-white">
            {(role || "customer").toUpperCase()}
          </div>
        </div>
      </div>
      <p className="mt-4 text-[11px] text-zinc-500">
        {isCustomer
          ? "Pick one of your three avatars or upload your own photo with Edit — you can change it whenever you like."
          : "Upload a profile picture with Edit. A picture is required on provider profiles."}
      </p>
      {showError("avatar")}
      {showAvatarPicker ? (
        <div ref={avatarSectionRef} className="mt-4 rounded-[10px] border border-zinc-200 bg-zinc-50 p-4">
          <div className="mb-2 flex items-center justify-between">
            <div className="text-[13px] font-semibold text-zinc-800">Choose avatar</div>
            <button type="button" onClick={() => setShowAvatarPicker(false)} className="text-[11px] text-zinc-500 hover:text-zinc-800">
              Close
            </button>
          </div>
          <p className="mb-3 text-[11px] text-zinc-500">
            {isCustomer
              ? "Three avatars are available. One is selected for you and you can change it whenever you like."
              : "Upload a clear photo of yourself. A profile picture is required."}
          </p>
          {isCustomer ? (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {AVATAR_OPTIONS.map((opt) => {
              const selected = avatar === opt.url;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPickedAvatar(opt.url)}
                  className={`relative aspect-square overflow-hidden rounded-full border-2 transition ${
                    selected ? "border-blue-600 ring-2 ring-blue-200" : "border-transparent hover:border-zinc-300"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={opt.url} alt={opt.id} className="h-full w-full object-cover" />
                  </button>
                );
            })}
          </div>
          ) : null}
          <div className="mt-4 border-t border-zinc-200 pt-3">
            <AvatarUploader
              title={isCustomer ? "Upload your own photo" : "Upload your profile picture"}
              imageUrl={avatar || null}
              busy={uploadingAvatar}
              error={avatarError}
              hint="JPG, PNG or WebP up to 5 MB. The picture is saved with your profile."
              onFile={(file) => void uploadAvatar(file)}
            />
          </div>
        </div>
      ) : null}
      <div className="mt-6 grid grid-cols-1 gap-x-6 gap-y-4 md:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-[12px] font-medium text-zinc-700">Name{REQ}</span>
          <input
            value={name}
            onChange={(e) => patch({ name: e.target.value })}
            className="h-10 w-full rounded-[8px] border border-zinc-300 px-3 text-[14px] outline-none focus:border-zinc-900"
          />
          {showError("name")}
        </label>
        {!isCustomer ? (
          <>
            <label className="block">
              <span className="mb-1 block text-[12px] font-medium text-zinc-700">Professional title{REQ}</span>
              <input
                value={title}
                onChange={(e) => patch({ title: e.target.value })}
                placeholder="Web Developer | React.js | Node.js"
                maxLength={80}
                className="h-10 w-full rounded-[8px] border border-zinc-300 px-3 text-[14px] outline-none focus:border-zinc-900"
              />
              {showError("title")}
            </label>
            <label className="block">
              <span className="mb-1 block text-[12px] font-medium text-zinc-700">Location{REQ}</span>
              <input
                value={location}
                onChange={(e) => patch({ location: e.target.value })}
                placeholder="India"
                maxLength={60}
                className="h-10 w-full rounded-[8px] border border-zinc-300 px-3 text-[14px] outline-none focus:border-zinc-900"
              />
              {showError("location")}
            </label>
          </>
        ) : null}
        <label className="block md:col-span-2">
          <span className="mb-1 block text-[12px] font-medium text-zinc-700">Bio{REQ}</span>
          <textarea
            value={bio}
            onChange={(e) => patch({ bio: e.target.value })}
            rows={3}
            className="w-full rounded-[8px] border border-zinc-300 px-3 py-2 text-[14px] outline-none focus:border-zinc-900"
          />
          {showError("bio")}
        </label>
        {isCustomer ? (
          <label className="block">
            <span className="mb-1 block text-[12px] font-medium text-zinc-700">Country{REQ}</span>
            <input
              value={country}
              onChange={(e) => patch({ country: e.target.value })}
              className="h-10 w-full rounded-[8px] border border-zinc-300 px-3 text-[14px] outline-none focus:border-zinc-900"
            />
            {showError("country")}
          </label>
        ) : (
          <>
            <label className="block">
              <span className="mb-1 block text-[12px] font-medium text-zinc-700">Category{REQ}</span>
              <select
                value={category}
                onChange={(e) => patch({ category: e.target.value, subCategories: [] })}
                className="h-10 w-full rounded-[8px] border border-zinc-300 px-3 text-[14px] outline-none focus:border-zinc-900"
              >
                <option value="">Select a category</option>
                {categoryOptions.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
              {showError("category")}
            </label>
            {category ? (
              <div className="block md:col-span-2">
                <span className="mb-1 block text-[12px] font-medium text-zinc-700">Sub-categories{REQ}</span>
                <div className="flex flex-wrap gap-2">
                  {[...suggestedSubs, ...subCategories.filter((x) => !suggestedSubs.includes(x))].map((item) => {
                    const on = subCategories.includes(item);
                    return (
                      <button
                        key={item}
                        type="button"
                        aria-pressed={on}
                        onClick={() => toggleSub(item)}
                        className="rounded-full border px-3 py-1 text-[12px] transition"
                        style={on ? { background: accent, borderColor: accent, color: "#fff" } : { background: "#fff", borderColor: "#D4D4D8", color: "#3F3F46" }}
                      >
                        {item}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-2 flex gap-2">
                  <input
                    value={subInput}
                    onChange={(e) => setSubInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addCustomSub();
                      }
                    }}
                    maxLength={30}
                    placeholder="Add your own sub-category"
                    className="h-9 min-w-0 flex-1 rounded-[8px] border border-zinc-300 px-3 text-[13px] outline-none focus:border-zinc-900"
                  />
                  <button type="button" onClick={addCustomSub} className="h-9 rounded-[8px] border border-zinc-300 px-3 text-[12px] font-medium text-zinc-700">
                    + Add
                  </button>
                </div>
                <span className="mt-1 block text-[11px] text-zinc-500">Select up to {MAX_SUB_CATEGORIES} ({subCategories.length} selected)</span>
                {showError("subCategories")}
              </div>
            ) : null}
            <label className="block">
              <span className="mb-1 block text-[12px] font-medium text-zinc-700">Skill set{REQ}</span>
              <input
                value={skillsStr}
                onChange={(e) => patch({ skills: e.target.value })}
                placeholder="e.g. React, Node JS, Python, Figma"
                className="h-10 w-full rounded-[8px] border border-zinc-300 px-3 text-[14px] outline-none focus:border-zinc-900"
              />
              <span className="mt-1 block text-[11px] text-zinc-500">Comma-separated skills (max 20); use letters, numbers, and spaces only.</span>
              {showError("skills")}
            </label>
            {isTalent ? (
              <div className="block space-y-4 md:col-span-2">
                <div className="rounded-[10px] border border-zinc-200 bg-zinc-50/60 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-[13px] font-semibold text-zinc-800">Talent profile</div>
                      <p className="mt-0.5 text-[11px] text-zinc-500">
                        Candidates appear in Hire Tech Talent with resumes and hiring details — never service or hourly pricing.
                      </p>
                    </div>
                    <span className="rounded-full border border-zinc-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-zinc-600">
                      Recruitment
                    </span>
                  </div>

                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <label className="block">
                      <span className="mb-1 block text-[12px] font-medium text-zinc-700">Years of experience{REQ}</span>
                      <input
                        value={talentValues.yearsOfExperience}
                        onChange={(e) => patchTalent({ yearsOfExperience: e.target.value })}
                        inputMode="numeric"
                        placeholder="e.g. 4"
                        className="h-10 w-full rounded-[8px] border border-zinc-300 px-3 text-[14px] outline-none focus:border-zinc-900"
                      />
                      {showError("yearsOfExperience")}
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-[12px] font-medium text-zinc-700">Expected salary (INR/month){REQ}</span>
                      <input
                        value={talentValues.expectedSalary}
                        onChange={(e) => patchTalent({ expectedSalary: e.target.value })}
                        inputMode="numeric"
                        placeholder="e.g. 1200000"
                        className="h-10 w-full rounded-[8px] border border-zinc-300 px-3 text-[14px] outline-none focus:border-zinc-900"
                      />
                      {showError("expectedSalary")}
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-[12px] font-medium text-zinc-700">Employment preference{REQ}</span>
                      <select
                        value={talentValues.employmentPreference}
                        onChange={(e) => patchTalent({ employmentPreference: e.target.value })}
                        className="h-10 w-full rounded-[8px] border border-zinc-300 px-3 text-[14px] outline-none focus:border-zinc-900"
                      >
                        <option value="">Select preference</option>
                        {TALENT_EMPLOYMENT_PREFERENCES.map((item) => (
                          <option key={item} value={item}>{item}</option>
                        ))}
                      </select>
                      {showError("employmentPreference")}
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-[12px] font-medium text-zinc-700">Availability{REQ}</span>
                      <select
                        value={talentValues.availabilityStatus}
                        onChange={(e) => patchTalent({ availabilityStatus: e.target.value })}
                        className="h-10 w-full rounded-[8px] border border-zinc-300 px-3 text-[14px] outline-none focus:border-zinc-900"
                      >
                        <option value="">Select availability</option>
                        {TALENT_AVAILABILITY_STATUSES.map((item) => (
                          <option key={item} value={item}>{item}</option>
                        ))}
                      </select>
                      {showError("availabilityStatus")}
                    </label>
                    <label className="block sm:col-span-2">
                      <span className="mb-1 block text-[12px] font-medium text-zinc-700">Portfolio URL{REQ}</span>
                      <input
                        value={talentValues.portfolioUrl}
                        onChange={(e) => patchTalent({ portfolioUrl: e.target.value })}
                        placeholder="https://your-portfolio.com"
                        className="h-10 w-full rounded-[8px] border border-zinc-300 px-3 text-[14px] outline-none focus:border-zinc-900"
                      />
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-[12px] font-medium text-zinc-700">GitHub URL{REQ}</span>
                      <input
                        value={talentValues.githubUrl}
                        onChange={(e) => patchTalent({ githubUrl: e.target.value })}
                        placeholder="https://github.com/you"
                        className="h-10 w-full rounded-[8px] border border-zinc-300 px-3 text-[14px] outline-none focus:border-zinc-900"
                      />
                    </label>

                  </div>
                  {showError("talentLinks")}
                </div>

                <div className="rounded-[10px] border border-zinc-200 bg-white p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="text-[13px] font-semibold text-zinc-800">Work experience{REQ}</div>
                      <p className="mt-0.5 text-[11px] text-zinc-500">
                        Add previous roles to help customers understand your background.
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 space-y-2">
                    {experience.map((item, i) => (
                      <div key={i} className="space-y-2 rounded-[8px] border border-zinc-200 p-3">
                        <div className="flex flex-wrap gap-2">
                          <input
                            value={item.role}
                            onChange={(e) =>
                              setExpDraft(experience.map((x, j) => (j === i ? { ...x, role: e.target.value } : x)))
                            }
                            placeholder="Role / job title"
                            maxLength={120}
                            className="h-10 min-w-0 flex-1 rounded-[8px] border border-zinc-300 px-3 text-[14px] outline-none focus:border-zinc-900"
                          />
                          <input
                            value={item.company ?? ""}
                            onChange={(e) =>
                              setExpDraft(experience.map((x, j) => (j === i ? { ...x, company: e.target.value } : x)))
                            }
                            placeholder="Company"
                            maxLength={120}
                            className="h-10 min-w-0 flex-1 rounded-[8px] border border-zinc-300 px-3 text-[14px] outline-none focus:border-zinc-900"
                          />
                          <input
                            value={item.period ?? ""}
                            onChange={(e) =>
                              setExpDraft(experience.map((x, j) => (j === i ? { ...x, period: e.target.value } : x)))
                            }
                            placeholder="e.g. 2021 - Present"
                            maxLength={60}
                            className="h-10 w-full rounded-[8px] border border-zinc-300 px-3 text-[14px] outline-none focus:border-zinc-900 sm:w-44"
                          />
                          <button
                            type="button"
                            onClick={() => setExpDraft(experience.filter((_, j) => j !== i))}
                            className="h-10 rounded-[8px] border border-zinc-300 px-3 text-[12px] text-red-600"
                          >
                            Remove
                          </button>
                        </div>
                        <textarea
                          value={item.description ?? ""}
                          onChange={(e) =>
                            setExpDraft(experience.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))
                          }
                          rows={2}
                          maxLength={500}
                          placeholder="What you worked on *"
                          className="w-full rounded-[8px] border border-zinc-300 px-3 py-2 text-[14px] outline-none focus:border-zinc-900"
                        />
                      </div>
                    ))}
                  </div>
                  {experience.length < 10 ? (
                    <button
                      type="button"
                      onClick={() => setExpDraft([...experience, { role: "", company: "", period: "", description: "" }])}
                      className="mt-2 h-9 rounded-[8px] border border-zinc-300 px-3 text-[12px] font-medium text-zinc-700"
                    >
                      + Add experience
                    </button>
                  ) : null}
                  <span className="mt-1 block text-[11px] text-zinc-500">Max 10 entries</span>
                  {showError("experience")}
                </div>

                <div className="rounded-[10px] border border-zinc-200 bg-white p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="text-[13px] font-semibold text-zinc-800">Resume (PDF){REQ}</div>
                      <p className="mt-0.5 text-[11px] text-zinc-500">
                        Required before your profile is published. Customers can view it after signing in.
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        resume ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"
                      }`}
                    >
                      {resume ? "Uploaded" : "Required"}
                    </span>
                  </div>

                  {resume ? (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-zinc-200 bg-zinc-50 px-3 py-2">
                      <span className="min-w-0 truncate text-[12px] text-zinc-700">{resume.originalName}</span>
                      <div className="flex items-center gap-3">
                        <span className="text-[11px] text-zinc-500">
                          {Math.max(1, Math.round(resume.size / 1024))} KB
                        </span>
                        <button
                          type="button"
                          onClick={() => void deleteResume()}
                          disabled={uploadingResume}
                          className="text-[11px] font-semibold text-red-600 disabled:opacity-50"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ) : null}

                  <input
                    type="file"
                    accept="application/pdf,.pdf"
                    disabled={uploadingResume}
                    onChange={(e) => {
                      void uploadResume(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                    className="mt-3 block w-full text-[12px] text-zinc-700 file:mr-3 file:rounded-full file:border-0 file:bg-zinc-900 file:px-3 file:py-1.5 file:text-[12px] file:font-semibold file:text-white hover:file:bg-zinc-800 disabled:opacity-60"
                  />
                  <p className="mt-1 text-[11px] text-zinc-500">PDF only, up to 5 MB. Upload a new file to replace it.</p>
                  {uploadingResume ? <p className="mt-2 text-[11px] text-zinc-500">Working…</p> : null}
                  {resumeError ? <p className="mt-2 text-[11px] text-red-600">{resumeError}</p> : null}
                  {showError("resume")}
                </div>
              </div>
            ) : null}

            {categoryRequirements?.requiresPortfolio || categoryRequirements?.requiresGithub ? (
              <div className="block md:col-span-2">
                <div className="grid gap-3 sm:grid-cols-2">
                  {categoryRequirements?.requiresPortfolio ? (
                    <label className="block">
                      <span className="mb-1 block text-[12px] font-medium text-zinc-700">Portfolio URL{REQ}</span>
                      <input
                        value={talentValues.portfolioUrl}
                        onChange={(e) => patchTalent({ portfolioUrl: e.target.value })}
                        placeholder="https://your-portfolio.com"
                        className="h-10 w-full rounded-[8px] border border-zinc-300 px-3 text-[14px] outline-none focus:border-zinc-900"
                      />
                      {showError("portfolioUrl")}
                    </label>
                  ) : null}
                  {categoryRequirements?.requiresGithub ? (
                    <label className="block">
                      <span className="mb-1 block text-[12px] font-medium text-zinc-700">GitHub URL{REQ}</span>
                      <input
                        value={talentValues.githubUrl}
                        onChange={(e) => patchTalent({ githubUrl: e.target.value })}
                        placeholder="https://github.com/you"
                        className="h-10 w-full rounded-[8px] border border-zinc-300 px-3 text-[14px] outline-none focus:border-zinc-900"
                      />
                      {showError("githubUrl")}
                    </label>
                  ) : null}
                </div>
              </div>
            ) : null}
            {!isTalent ? (
            <div className="block md:col-span-2">
              <div className="rounded-[10px] border border-zinc-200 bg-zinc-50/60 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[13px] font-semibold text-zinc-800">Engagement pricing</div>
                    <p className="mt-0.5 text-[11px] text-zinc-500">
                      {isHourlyCategory
                        ? "Hourly Tech Talent bills per approved hour at your own rate."
                        : "Your category is fixed price. No hourly rate is needed."}
                    </p>
                  </div>
                  <span className="rounded-full border border-zinc-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-zinc-600">
                    Currency: INR
                  </span>
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-[8px] border border-zinc-200 bg-zinc-50 p-3">
                    <span className="block text-[12px] font-semibold text-zinc-800">
                      {isHourlyCategory ? "Hourly hiring" : "Project-based hiring"}
                    </span>
                    <span className="mt-0.5 block text-[11px] text-zinc-500">
                      {isHourlyCategory
                        ? "Billed per approved hour at the rate below."
                        : "Fixed price per project, set by the category."}
                    </span>
                  </div>
                </div>
                <div className={`mt-3 max-w-[260px] ${isHourlyCategory ? "" : "hidden"}`}>
                  <label className="block">
                    <span className="mb-1 block text-[12px] font-medium text-zinc-700">Hourly rate (INR)</span>
                    <input
                      value={hourlyRateText}
                      onChange={(e) => setHourlyRate(e.target.value)}
                      inputMode="decimal"
                      disabled={!hourlyOn}
                      placeholder="e.g. 800"
                      className="h-10 w-full rounded-[8px] border border-zinc-300 px-3 text-[14px] outline-none focus:border-zinc-900 disabled:bg-zinc-100 disabled:text-zinc-400"
                    />
                    <span className="mt-1 block text-[11px] text-zinc-500">
                      {hourlyOn && hourlyRateNumber >= 99 ? `${formatInr(hourlyRateNumber)}/hour` : "Minimum ₹99 per hour"}
                    </span>
                    {showError("hourlyRate")}
                  </label>
                </div>
                {showError("engagement")}
              </div>
            </div>
            ) : null}
            <div className="block md:col-span-2">
              <span className="mb-1 block text-[12px] font-medium text-zinc-700">Certifications{REQ}</span>
              <div className="space-y-2">
                {certifications.map((c, i) => (
                  <div key={i} className="flex flex-wrap gap-2">
                    <input
                      value={c.name}
                      onChange={(e) => setCertDraft(certifications.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
                      placeholder="Certification name *"
                      className="h-10 w-full rounded-[8px] border border-zinc-300 px-3 text-[14px] outline-none focus:border-zinc-900"
                    />
                    <input
                      value={c.issuer ?? ""}
                      onChange={(e) => setCertDraft(certifications.map((x, j) => (j === i ? { ...x, issuer: e.target.value } : x)))}
                      placeholder="Issued by *"
                      className="h-10 min-w-0 flex-1 rounded-[8px] border border-zinc-300 px-3 text-[14px] outline-none focus:border-zinc-900"
                    />
                    <input
                      value={c.year ?? ""}
                      onChange={(e) => setCertDraft(certifications.map((x, j) => (j === i ? { ...x, year: e.target.value } : x)))}
                      placeholder="Year *"
                      maxLength={4}
                      className="h-10 w-20 rounded-[8px] border border-zinc-300 px-3 text-[14px] outline-none focus:border-zinc-900"
                    />
                    <button
                      type="button"
                      onClick={() => setCertDraft(certifications.filter((_, j) => j !== i))}
                      className="h-10 rounded-[8px] border border-zinc-300 px-3 text-[12px] text-red-600"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
              {certifications.length < 10 ? (
                <button
                  type="button"
                  onClick={() => setCertDraft([...certifications, { name: "", issuer: "", year: "" }])}
                  className="mt-2 h-9 rounded-[8px] border border-zinc-300 px-3 text-[12px] font-medium text-zinc-700"
                >
                  + Add certification
                </button>
              ) : null}
              <span className="mt-1 block text-[11px] text-zinc-500">Max 10 certifications</span>
              {showError("certifications")}
            </div>
            <div className="block md:col-span-2">
              <span className="mb-1 block text-[12px] font-medium text-zinc-700">Education{REQ}</span>
              <div className="space-y-2">
                {education.map((ed, i) => (
                  <div key={i} className="flex flex-wrap gap-2">
                    <input
                      value={ed.degree}
                      onChange={(e) => setEduDraft(education.map((x, j) => (j === i ? { ...x, degree: e.target.value } : x)))}
                      placeholder="Degree / course *"
                      className="h-10 w-full rounded-[8px] border border-zinc-300 px-3 text-[14px] outline-none focus:border-zinc-900"
                    />
                    <input
                      value={ed.institution ?? ""}
                      onChange={(e) => setEduDraft(education.map((x, j) => (j === i ? { ...x, institution: e.target.value } : x)))}
                      placeholder="Institution *"
                      className="h-10 min-w-0 flex-1 rounded-[8px] border border-zinc-300 px-3 text-[14px] outline-none focus:border-zinc-900"
                    />
                    <input
                      value={ed.year ?? ""}
                      onChange={(e) => setEduDraft(education.map((x, j) => (j === i ? { ...x, year: e.target.value } : x)))}
                      placeholder="Year *"
                      maxLength={4}
                      className="h-10 w-20 rounded-[8px] border border-zinc-300 px-3 text-[14px] outline-none focus:border-zinc-900"
                    />
                    <button
                      type="button"
                      onClick={() => setEduDraft(education.filter((_, j) => j !== i))}
                      className="h-10 rounded-[8px] border border-zinc-300 px-3 text-[12px] text-red-600"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
              {education.length < 10 ? (
                <button
                  type="button"
                  onClick={() => setEduDraft([...education, { degree: "", institution: "", year: "" }])}
                  className="mt-2 h-9 rounded-[8px] border border-zinc-300 px-3 text-[12px] font-medium text-zinc-700"
                >
                  + Add education
                </button>
              ) : null}
              <span className="mt-1 block text-[11px] text-zinc-500">Max 10 education entries</span>
              {showError("education")}
            </div>
          </>
        )}

        <div className="space-y-3 md:col-span-2">
          {saveError ? <ErrorNote error={saveError} /> : null}
          {saved ? (
            <p className="text-[12px] text-green-700">
              {providerProfileIsLocked(user) ? CHANGE_SUBMITTED : "Profile saved."}
            </p>
          ) : null}
          <button
            type="button"
            onClick={() => void save()}
            disabled={saving}
            className="h-9 w-full rounded-[8px] text-[12px] font-medium text-white disabled:opacity-60"
            style={{ background: accent }}
          >
            {saving ? "Saving…" : providerProfileIsLocked(user) ? "Save & submit for review" : "Save profile"}
          </button>
          <button type="button" onClick={signOut} className="h-10 w-full rounded-[4px] border border-[#E4E5E7] text-[13px] hover:bg-red-100 font-semibold text-red-600">
            Sign out
          </button>
        </div>
      </div>
    </div>
  );
}
