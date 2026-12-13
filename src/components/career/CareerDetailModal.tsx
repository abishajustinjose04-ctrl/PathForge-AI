import {
  BookOpen,
  Briefcase,
  CheckCircle2,
  Compass,
  Layers,
  X,
} from "lucide-react";
import type {
  CareerComponentWeights,
  CareerProfile,
  CareerRecommendationItem,
} from "../../types/domain";

interface CareerDetailModalProps {
  open: boolean;
  recommendation: CareerRecommendationItem | null;
  careerProfile: CareerProfile | null;
  activeWeights: CareerComponentWeights;
  onClose: () => void;
}

export function CareerDetailModal({
  open,
  recommendation,
  careerProfile,
  activeWeights,
  onClose,
}: CareerDetailModalProps) {
  if (!open || !recommendation) return null;

  const scoreColor =
    recommendation.matchLevel === "Strong Match"
      ? "text-emerald-300"
      : recommendation.matchLevel === "Moderate Match"
        ? "text-[#E5C158]"
        : "text-[#A78BFA]";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="career-detail-title"
    >
      <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto bg-[#15151C] border border-white/[0.1] rounded-xl p-6 space-y-6">
        <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-[#D4AF37]">Career Role Exploration</p>
            <h2 id="career-detail-title" className="text-xl font-semibold text-[#F4F4F6]">
              {recommendation.title}
            </h2>
            <p className="text-xs sm:text-sm text-[#A1A1AA] leading-relaxed">
              {recommendation.description}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close career detail dialog"
            className="p-1.5 rounded-lg text-[#A1A1AA] hover:text-[#F4F4F6] hover:bg-white/[0.06] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Compatibility Score Strip */}
        <div className="bg-[#0E0E12] border border-white/[0.08] rounded-xl grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.08]">
          <div className="px-4 py-3.5 col-span-2 sm:col-span-1">
            <p className="text-[11px] text-[#A1A1AA]">Compatibility Score</p>
            <p className={`font-mono-tabular text-2xl font-semibold mt-0.5 ${scoreColor}`}>
              {recommendation.compatibilityScore}%
            </p>
            <p className="text-[11px] text-[#71717A]">{recommendation.matchLevel}</p>
          </div>

          <div className="px-4 py-3.5">
            <p className="text-[11px] text-[#A1A1AA]">Technical</p>
            <p className="font-mono-tabular text-lg font-semibold text-[#F4F4F6] mt-0.5">
              {recommendation.componentScores.technical !== null
                ? `${recommendation.componentScores.technical}%`
                : "N/A"}
            </p>
            <p className="text-[11px] text-[#71717A] font-mono-tabular">
              Weight {activeWeights.technical}%
            </p>
          </div>

          <div className="px-4 py-3.5">
            <p className="text-[11px] text-[#A1A1AA]">Academic</p>
            <p className="font-mono-tabular text-lg font-semibold text-[#F4F4F6] mt-0.5">
              {recommendation.componentScores.academic !== null
                ? `${recommendation.componentScores.academic}%`
                : "N/A"}
            </p>
            <p className="text-[11px] text-[#71717A] font-mono-tabular">
              Weight {activeWeights.academic}%
            </p>
          </div>

          <div className="px-4 py-3.5">
            <p className="text-[11px] text-[#A1A1AA]">Soft Skills</p>
            <p className="font-mono-tabular text-lg font-semibold text-[#F4F4F6] mt-0.5">
              {recommendation.componentScores.soft !== null
                ? `${recommendation.componentScores.soft}%`
                : "N/A"}
            </p>
            <p className="text-[11px] text-[#71717A] font-mono-tabular">
              Weight {activeWeights.soft}%
            </p>
          </div>

          <div className="px-4 py-3.5">
            <p className="text-[11px] text-[#A1A1AA]">Interests</p>
            <p className="font-mono-tabular text-lg font-semibold text-[#F4F4F6] mt-0.5">
              {recommendation.componentScores.interest !== null
                ? `${recommendation.componentScores.interest}%`
                : "N/A"}
            </p>
            <p className="text-[11px] text-[#71717A] font-mono-tabular">
              Weight {activeWeights.interest}%
            </p>
          </div>
        </div>

        {/* Why Recommended & Alignment Details */}
        <div className="space-y-3 bg-[#0E0E12] border border-white/[0.08] rounded-xl p-4">
          <p className="text-xs font-semibold text-[#F4F4F6]">Why This Career Matches</p>
          <p className="text-xs sm:text-sm text-[#E4E4E7] leading-relaxed">
            {recommendation.whyRecommended}
          </p>
          <div className="pt-2 border-t border-white/[0.06] grid grid-cols-1 md:grid-cols-3 gap-3 text-xs text-[#A1A1AA]">
            <div>
              <span className="text-[#F4F4F6] font-medium block mb-0.5">
                Academic Alignment
              </span>
              {recommendation.academicAlignmentSummary}
            </div>
            <div>
              <span className="text-[#F4F4F6] font-medium block mb-0.5">
                Soft Skill Alignment
              </span>
              {recommendation.softSkillAlignmentSummary}
            </div>
            <div>
              <span className="text-[#F4F4F6] font-medium block mb-0.5">
                Interest Alignment
              </span>
              {recommendation.interestAlignmentSummary}
            </div>
          </div>
        </div>

        {/* Matched vs Missing Technical & Soft Skills */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-[#0E0E12] border border-white/[0.08] rounded-xl p-4 space-y-3">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <h3 className="text-sm font-semibold text-[#F4F4F6]">Matched Skills</h3>
            </div>
            <div className="space-y-2 text-xs">
              <div>
                <p className="text-[#71717A]">Required Technical</p>
                <p className="text-[#E4E4E7] mt-0.5 leading-relaxed">
                  {recommendation.matchedRequiredSkills.length > 0
                    ? recommendation.matchedRequiredSkills.join(" · ")
                    : "None matched from current resume"}
                </p>
              </div>
              <div>
                <p className="text-[#71717A]">Important Optional</p>
                <p className="text-[#E4E4E7] mt-0.5 leading-relaxed">
                  {recommendation.matchedOptionalSkills.length > 0
                    ? recommendation.matchedOptionalSkills.join(" · ")
                    : "None matched from current resume"}
                </p>
              </div>
              <div>
                <p className="text-[#71717A]">Soft Skills</p>
                <p className="text-[#E4E4E7] mt-0.5 leading-relaxed">
                  {recommendation.matchedSoftSkills.length > 0
                    ? recommendation.matchedSoftSkills.join(" · ")
                    : "None matched yet"}
                </p>
              </div>
            </div>
          </div>

          <div className="bg-[#0E0E12] border border-white/[0.08] rounded-xl p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#D4AF37] shrink-0" />
              <h3 className="text-sm font-semibold text-[#F4F4F6]">
                Missing or Underrepresented Skills
              </h3>
            </div>
            <div className="space-y-2 text-xs">
              <div>
                <p className="text-[#71717A]">Priority Technical Gaps</p>
                <p className="text-[#E5C158] mt-0.5 leading-relaxed">
                  {recommendation.missingSkills.length > 0
                    ? recommendation.missingSkills.join(" · ")
                    : "All required and featured optional skills matched"}
                </p>
              </div>
              <div>
                <p className="text-[#71717A]">Soft Skill Gaps</p>
                <p className="text-[#A1A1AA] mt-0.5 leading-relaxed">
                  {recommendation.missingSoftSkills.length > 0
                    ? recommendation.missingSoftSkills.join(" · ")
                    : "All core role soft skills evidenced"}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Curated Role Responsibilities & Beginner Priorities */}
        {careerProfile && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-[#0E0E12] border border-white/[0.08] rounded-xl p-4 space-y-2.5">
              <div className="flex items-center gap-2">
                <Briefcase className="w-4 h-4 text-[#A78BFA]" />
                <h3 className="text-sm font-semibold text-[#F4F4F6]">
                  Typical Responsibilities
                </h3>
              </div>
              <ul className="space-y-1.5">
                {careerProfile.typicalResponsibilities.map((item, idx) => (
                  <li key={idx} className="text-xs text-[#A1A1AA] leading-relaxed">
                    · {item}
                  </li>
                ))}
              </ul>
            </div>

            <div className="bg-[#0E0E12] border border-white/[0.08] rounded-xl p-4 space-y-2.5">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#D4AF37]" />
                <h3 className="text-sm font-semibold text-[#F4F4F6]">
                  Beginner Learning Priorities
                </h3>
              </div>
              <ul className="space-y-1.5">
                {careerProfile.beginnerLearningPriorities.map((item, idx) => (
                  <li key={idx} className="text-xs text-[#A1A1AA] leading-relaxed">
                    · {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {/* Practical Next Steps */}
        <div className="bg-[#0E0E12] border border-white/[0.08] rounded-xl p-4 space-y-2.5">
          <div className="flex items-center gap-2">
            <Compass className="w-4 h-4 text-[#A78BFA]" />
            <h3 className="text-sm font-semibold text-[#F4F4F6]">
              Practical Steps to Improve Compatibility
            </h3>
          </div>
          <ul className="space-y-1.5">
            {recommendation.improvementSteps.map((step, idx) => (
              <li key={idx} className="text-xs sm:text-sm text-[#E4E4E7] leading-relaxed">
                <span className="font-mono-tabular text-xs text-[#D4AF37] mr-2">
                  0{idx + 1}.
                </span>
                {step}
              </li>
            ))}
          </ul>
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-sm font-medium transition-colors cursor-pointer"
          >
            Close Details
          </button>
        </div>
      </div>
    </div>
  );
}
