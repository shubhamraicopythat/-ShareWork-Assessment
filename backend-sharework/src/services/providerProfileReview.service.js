import { TALENT_CATEGORY } from '../constants/talent.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { AppError } from '../utils/AppError.js';

const text = (value) => String(value ?? '').trim();
const filledText = (value) => text(value).length > 0;
const validHttpUrl = (value) => /^https?:\/\/\S+$/i.test(text(value));
const formatMoney = (value) =>
  `₹${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;

const completeCertifications = (list) =>
  (list ?? []).filter(
    (item) =>
      filledText(item?.name) &&
      filledText(item?.issuer) &&
      /^\d{4}$/.test(text(item?.year)),
  );

const completeEducation = (list) =>
  (list ?? []).filter(
    (item) =>
      filledText(item?.degree) &&
      filledText(item?.institution) &&
      /^\d{4}$/.test(text(item?.year)),
  );

const completeExperience = (list) =>
  (list ?? []).filter(
    (item) =>
      filledText(item?.role) &&
      filledText(item?.company) &&
      filledText(item?.period) &&
      filledText(item?.description),
  );

const summary = (items, mapItem) =>
  (items ?? []).map(mapItem).filter((value) => filledText(value)).join('; ');

const field = ({ key, label, section, required = true, filled, value }) => ({
  key,
  label,
  section,
  required: Boolean(required),
  filled: Boolean(filled),
  value: text(value),
});

/**
 * One audit of every editable provider-profile field. Admin review and the
 * provider save path both use this so they can never disagree about what is
 * required. Legacy providers are still assessed, but the save path only
 * enforces this for accounts that are in the approval workflow.
 */
export const assessProviderProfile = (user, profile) => {
  const source = profile ?? {};
  const isTalent = (source.categories ?? []).includes(TALENT_CATEGORY);
  const certifications = source.certifications ?? [];
  const education = source.education ?? [];
  const experience = source.experience ?? [];
  const completeCerts = completeCertifications(certifications);
  const completeEducationEntries = completeEducation(education);
  const completeExperienceEntries = completeExperience(experience);
  const hourlyEnabled = Boolean(source.hourlyPricing?.enabled) && Number(source.hourlyPricing?.rate) >= 99;
  const projectEnabled = source.projectPricingEnabled !== false;

  const fields = [
    field({
      key: 'name',
      label: 'Full name',
      section: 'Account',
      filled: text(user?.name).length >= 2,
      value: user?.name,
    }),
    field({
      key: 'avatar',
      label: 'Profile picture',
      section: 'Account',
      filled: filledText(user?.avatar),
      value: user?.avatar ? 'Uploaded' : '',
    }),
    field({
      key: 'title',
      label: 'Professional title',
      section: 'Profile',
      filled: text(source.title).length >= 2,
      value: source.title,
    }),
    field({
      key: 'location',
      label: 'Location',
      section: 'Profile',
      filled: text(source.location).length >= 2,
      value: source.location,
    }),
    field({
      key: 'bio',
      label: 'Bio',
      section: 'Profile',
      filled: filledText(source.bio),
      value: source.bio,
    }),
    field({
      key: 'categories',
      label: 'Category',
      section: 'Profile',
      filled: (source.categories ?? []).some(filledText),
      value: (source.categories ?? []).join(', '),
    }),
    field({
      key: 'subCategories',
      label: 'Sub-categories',
      section: 'Profile',
      filled: (source.subCategories ?? []).filter(filledText).length > 0,
      value: (source.subCategories ?? []).join(', '),
    }),
    field({
      key: 'skills',
      label: 'Skill set',
      section: 'Profile',
      filled: (source.skills ?? []).filter(filledText).length > 0,
      value: (source.skills ?? []).join(', '),
    }),
    field({
      key: 'certifications',
      label: 'Certifications',
      section: 'Credentials',
      filled:
        certifications.length > 0 &&
        completeCerts.length === certifications.length,
      value: summary(
        certifications,
        (item) =>
          [item.name, item.issuer, item.year].filter(filledText).join(' · '),
      ),
    }),
    field({
      key: 'education',
      label: 'Education',
      section: 'Credentials',
      filled:
        education.length > 0 &&
        completeEducationEntries.length === education.length,
      value: summary(
        education,
        (item) =>
          [item.degree, item.institution, item.year].filter(filledText).join(' · '),
      ),
    }),
  ];

  if (isTalent) {
    fields.push(
      field({
        key: 'resume',
        label: 'Resume (PDF)',
        section: 'Talent details',
        filled: Boolean(source.resume?.fileId || source.resume?.id),
        value: source.resume?.originalName ?? '',
      }),
      field({
        key: 'yearsOfExperience',
        label: 'Years of experience',
        section: 'Talent details',
        filled:
          source.yearsOfExperience !== null &&
          source.yearsOfExperience !== undefined &&
          Number.isFinite(Number(source.yearsOfExperience)) &&
          Number(source.yearsOfExperience) >= 0,
        value:
          source.yearsOfExperience !== null &&
          source.yearsOfExperience !== undefined
            ? `${source.yearsOfExperience} years`
            : '',
      }),
      field({
        key: 'employmentPreference',
        label: 'Employment preference',
        section: 'Talent details',
        filled: filledText(source.employmentPreference),
        value: source.employmentPreference,
      }),
      field({
        key: 'availabilityStatus',
        label: 'Availability',
        section: 'Talent details',
        filled: filledText(source.availabilityStatus),
        value: source.availabilityStatus,
      }),
      field({
        key: 'expectedSalary',
        label: 'Expected salary',
        section: 'Talent details',
        filled: Number(source.expectedSalary) > 0,
        value:
          Number(source.expectedSalary) > 0
            ? `${formatMoney(source.expectedSalary)}/month`
            : '',
      }),
      field({
        key: 'portfolioUrl',
        label: 'Portfolio URL',
        section: 'Talent details',
        filled: validHttpUrl(source.portfolioUrl),
        value: source.portfolioUrl,
      }),
      field({
        key: 'githubUrl',
        label: 'GitHub URL',
        section: 'Talent details',
        filled: validHttpUrl(source.githubUrl),
        value: source.githubUrl,
      }),
      field({
        key: 'experience',
        label: 'Work experience',
        section: 'Talent details',
        filled:
          experience.length > 0 &&
          completeExperienceEntries.length === experience.length,
        value: summary(
          experience,
          (item) =>
            [item.role, item.company, item.period].filter(filledText).join(' · '),
        ),
      }),
    );
  } else {
    fields.push(
      field({
        key: 'engagement',
        label: 'Hiring model',
        section: 'Pricing',
        filled: projectEnabled || hourlyEnabled,
        value:
          [projectEnabled ? 'Project-based' : '', hourlyEnabled ? 'Hourly' : '']
            .filter(Boolean)
            .join(' + '),
      }),
      field({
        key: 'projectPricing',
        label: 'Project-based hiring',
        section: 'Pricing',
        required: false,
        filled: projectEnabled,
        value: projectEnabled
          ? `Enabled · from ${formatMoney(source.startingPrice)}`
          : 'Not offered',
      }),
      field({
        key: 'hourlyPricing',
        label: 'Hourly hiring',
        section: 'Pricing',
        required: false,
        filled: hourlyEnabled,
        value: hourlyEnabled
          ? `${formatMoney(source.hourlyPricing.rate)}/hour`
          : 'Not offered',
      }),
    );
  }

  const requiredFields = fields.filter((item) => item.required);
  const missingRequired = requiredFields
    .filter((item) => !item.filled)
    .map(({ key, label, section }) => ({ key, label, section }));

  return {
    complete: missingRequired.length === 0,
    completedRequired: requiredFields.length - missingRequired.length,
    totalRequired: requiredFields.length,
    missingRequired,
    fields,
  };
};

export const assertProviderProfileComplete = (user, profile) => {
  const review = assessProviderProfile(user, profile);
  if (review.complete) return review;

  const labels = review.missingRequired.map((item) => item.label);
  throw new AppError(
    `Complete these profile fields before saving: ${labels.join(', ')}.`,
    HTTP_STATUS.BAD_REQUEST,
    { missingFields: review.missingRequired },
  );
};

export default assessProviderProfile;