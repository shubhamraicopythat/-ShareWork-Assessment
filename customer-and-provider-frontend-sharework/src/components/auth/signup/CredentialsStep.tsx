"use client";

import { Plus, Trash2 } from "lucide-react";
import type {
  SignupCertification,
  SignupDraft,
  SignupEducation,
  SignupErrorField,
  SignupResumeFile,
} from "@/lib/signupForm";

const inputClass =
  "h-11 w-full rounded-xl border border-[#E4E5E7] bg-white px-3.5 text-[13.5px] text-[#222325] outline-none placeholder:text-[#A0A0A5] transition focus:border-[#222325] focus:ring-2 focus:ring-[#222325]/5";
const labelClass = "mb-1.5 block text-[12px] font-semibold text-[#444]";

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="mt-1.5 min-w-0 break-words text-[12px] text-red-600">
      {message}
    </p>
  );
}

/**
 * Provider step 4. Both lists start collapsed behind an "Add" action so the
 * page stays short until the provider needs to enter something.
 */
export default function CredentialsStep({
  draft,
  errors,
  isTalent,
  resume,
  resumeError,
  onPatch,
  onResume,
}: {
  draft: SignupDraft;
  errors: Partial<Record<SignupErrorField, string>>;
  isTalent: boolean;
  resume: SignupResumeFile | null;
  resumeError: string | null;
  onPatch: (change: Partial<SignupDraft>) => void;
  onResume: (file?: File) => void;
}) {
  const patchCertification = (index: number, change: Partial<SignupCertification>) =>
    onPatch({
      certifications: draft.certifications.map((item, i) =>
        i === index ? { ...item, ...change } : item,
      ),
    });

  const patchEducation = (index: number, change: Partial<SignupEducation>) =>
    onPatch({
      education: draft.education.map((item, i) => (i === index ? { ...item, ...change } : item)),
    });

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-[#E4E5E7] bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-[14px] font-bold text-[#222325]">Certifications</h3>
            <p className="mt-0.5 text-[11.5px] text-[#62646A]">
              Add at least one professional certification.
            </p>
          </div>
          {draft.certifications.length > 0 ? (
            <span className="text-[11px] text-[#929292]">
              {draft.certifications.length} added
            </span>
          ) : null}
        </div>

        <div className="mt-3 space-y-3">
          {draft.certifications.map((item, index) => (
            <div
              key={index}
              className="rounded-xl border border-[#E4E5E7] bg-[#FAFAFA] p-3"
            >
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_84px]">
                <label className="block">
                  <span className={labelClass}>Certification name</span>
                  <input
                    value={item.name}
                    onChange={(event) => patchCertification(index, { name: event.target.value })}
                    placeholder="Google Analytics Certification"
                    maxLength={120}
                    className={inputClass}
                  />
                </label>
                <label className="block">
                  <span className={labelClass}>Issuing organization</span>
                  <input
                    value={item.issuer}
                    onChange={(event) => patchCertification(index, { issuer: event.target.value })}
                    placeholder="Google"
                    maxLength={120}
                    className={inputClass}
                  />
                </label>
                <label className="block">
                  <span className={labelClass}>Year</span>
                  <input
                    value={item.year}
                    onChange={(event) =>
                      patchCertification(index, {
                        year: event.target.value.replace(/\D/g, "").slice(0, 4),
                      })
                    }
                    placeholder="2024"
                    maxLength={4}
                    inputMode="numeric"
                    className={inputClass}
                  />
                </label>
              </div>
              <button
                type="button"
                onClick={() =>
                  onPatch({
                    certifications: draft.certifications.filter((_, i) => i !== index),
                  })
                }
                className="mt-2 inline-flex items-center gap-1 text-[11.5px] font-medium text-[#929292] transition hover:text-red-600"
              >
                <Trash2 size={12} /> Remove
              </button>
            </div>
          ))}
        </div>

        {draft.certifications.length < 10 ? (
          <button
            type="button"
            onClick={() =>
              onPatch({
                certifications: [
                  ...draft.certifications,
                  { name: "", issuer: "", year: "" },
                ],
              })
            }
            className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-dashed border-[#C9C9CF] px-3.5 py-2 text-[12px] font-semibold text-[#222325] transition hover:border-[#222325] hover:bg-[#F5F5F6]"
          >
            <Plus size={13} /> Add certification
          </button>
        ) : null}
        <FieldError message={errors.certifications} />
      </section>

      <section className="rounded-2xl border border-[#E4E5E7] bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-[14px] font-bold text-[#222325]">Education</h3>
            <p className="mt-0.5 text-[11.5px] text-[#62646A]">
              Add at least one degree or course.
            </p>
          </div>
          {draft.education.length > 0 ? (
            <span className="text-[11px] text-[#929292]">{draft.education.length} added</span>
          ) : null}
        </div>

        <div className="mt-3 space-y-3">
          {draft.education.map((item, index) => (
            <div key={index} className="rounded-xl border border-[#E4E5E7] bg-[#FAFAFA] p-3">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_84px]">
                <label className="block">
                  <span className={labelClass}>Degree</span>
                  <input
                    value={item.degree}
                    onChange={(event) => patchEducation(index, { degree: event.target.value })}
                    placeholder="B.Tech Computer Science"
                    maxLength={120}
                    className={inputClass}
                  />
                </label>
                <label className="block">
                  <span className={labelClass}>Institution</span>
                  <input
                    value={item.institution}
                    onChange={(event) =>
                      patchEducation(index, { institution: event.target.value })
                    }
                    placeholder="IIT Bombay"
                    maxLength={120}
                    className={inputClass}
                  />
                </label>
                <label className="block">
                  <span className={labelClass}>Year</span>
                  <input
                    value={item.year}
                    onChange={(event) =>
                      patchEducation(index, {
                        year: event.target.value.replace(/\D/g, "").slice(0, 4),
                      })
                    }
                    placeholder="2020"
                    maxLength={4}
                    inputMode="numeric"
                    className={inputClass}
                  />
                </label>
              </div>
              <button
                type="button"
                onClick={() =>
                  onPatch({ education: draft.education.filter((_, i) => i !== index) })
                }
                className="mt-2 inline-flex items-center gap-1 text-[11.5px] font-medium text-[#929292] transition hover:text-red-600"
              >
                <Trash2 size={12} /> Remove
              </button>
            </div>
          ))}
        </div>

        {draft.education.length < 10 ? (
          <button
            type="button"
            onClick={() =>
              onPatch({
                education: [...draft.education, { degree: "", institution: "", year: "" }],
              })
            }
            className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-dashed border-[#C9C9CF] px-3.5 py-2 text-[12px] font-semibold text-[#222325] transition hover:border-[#222325] hover:bg-[#F5F5F6]"
          >
            <Plus size={13} /> Add education
          </button>
        ) : null}
        <FieldError message={errors.education} />
      </section>

      {isTalent ? (
        <section className="rounded-2xl border border-[#E4E5E7] bg-white p-4 sm:p-5">
          <h3 className="text-[14px] font-bold text-[#222325]">Resume</h3>
          <p className="mt-0.5 text-[11.5px] text-[#62646A]">
            Customers can view it after signing in. PDF only, up to 5 MB.
          </p>
          <label className="mt-3 flex cursor-pointer flex-col items-start gap-1.5 rounded-xl border border-dashed border-[#C9C9CF] bg-[#FAFAFA] px-4 py-4 transition hover:border-[#222325] hover:bg-[#F5F5F6]">
            <span className="text-[12px] font-semibold text-[#222325]">
              {resume ? "Replace resume" : "Upload your resume"}
            </span>
            <span className="break-all text-[11px] text-[#62646A]">
              {resume ? resume.fileName : "PDF up to 5 MB"}
            </span>
            <input
              type="file"
              accept="application/pdf,.pdf"
              onChange={(event) => {
                onResume(event.target.files?.[0]);
                event.target.value = "";
              }}
              className="sr-only"
            />
          </label>
          {resumeError ? (
            <p role="alert" className="mt-1.5 text-[12px] text-red-600">
              {resumeError}
            </p>
          ) : null}
          <FieldError message={errors.resume} />
        </section>
      ) : null}
    </div>
  );
}
