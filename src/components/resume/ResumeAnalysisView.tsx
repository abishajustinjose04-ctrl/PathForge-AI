import {
  AlertTriangle,
  Award,
  BookOpen,
  Briefcase,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileText,
  FolderGit2,
  GraduationCap,
  Info,
  Lightbulb,
  Mail,
  MapPin,
  Phone,
  Sparkles,
  User,
  Wrench,
} from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useNotifications } from "../../contexts/NotificationContext";
import type { ResumeAnalysisPayload } from "../../types/domain";
import { CustomSelect } from "../ui/CustomSelect";

interface ResumeAnalysisViewProps {
  fileName: string;
  fileType: "pdf" | "docx";
  fileSizeBytes: number;
  extractedCharCount: number;
  targetRole?: string;
  createdAtLabel?: string;
  analysis: ResumeAnalysisPayload;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function normalizeSafeHttpUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const candidate =
    trimmed.startsWith("http://") || trimmed.startsWith("https://")
      ? trimmed
      : trimmed.includes(".") && !trimmed.includes(" ")
        ? `https://${trimmed}`
        : null;
  if (!candidate) return null;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function ResumeAnalysisView({
  fileName,
  fileType,
  fileSizeBytes,
  extractedCharCount,
  targetRole,
  createdAtLabel,
  analysis,
}: ResumeAnalysisViewProps) {
  const { notifySuccess } = useNotifications();
  const [selectedSkillCategory, setSelectedSkillCategory] = useState<string>("All");
  const [copiedProjectIdx, setCopiedProjectIdx] = useState<number | null>(null);

  const categoryChartData = useMemo(
    () =>
      (analysis.skillCategories ?? []).map((item, idx) => ({
        category: item.category,
        shortCategory:
          item.category.length > 18 ? `${item.category.slice(0, 16)}…` : item.category,
        count: item.count,
        skillsPreview: item.skills.join(", "),
        fill: idx % 2 === 0 ? "#7C3AED" : "#D4AF37",
      })),
    [analysis.skillCategories]
  );

  const technicalCategories = useMemo(() => {
    const set = new Set<string>();
    for (const s of analysis.technicalSkills) {
      if (s.category) set.add(s.category);
    }
    return ["All", ...Array.from(set)];
  }, [analysis.technicalSkills]);

  const filteredTechnicalSkills = useMemo(() => {
    if (selectedSkillCategory === "All") return analysis.technicalSkills;
    return analysis.technicalSkills.filter(
      (s) => s.category === selectedSkillCategory
    );
  }, [analysis.technicalSkills, selectedSkillCategory]);

  const handleCopyBullet = async (text: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedProjectIdx(idx);
      notifySuccess("Improved project phrasing copied to clipboard.", "Copied", "copy-bullet");
      setTimeout(() => {
        setCopiedProjectIdx((cur) => (cur === idx ? null : cur));
      }, 1800);
    } catch {
      // Clipboard unavailable in restricted context; fail silently without throwing
    }
  };

  return (
    <div className="space-y-8">
      {/* Grounding & Scope Notice */}
      <div className="bg-[#15151C] border border-white/[0.08] rounded-xl px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <Info className="w-4 h-4 text-[#D4AF37] shrink-0 mt-0.5" />
          <p className="text-xs text-[#A1A1AA] leading-relaxed">
            <span className="text-[#F4F4F6] font-medium">Grounded Extraction:</span>{" "}
            All extracted skills, experience, and project refinements are grounded strictly in the
            uploaded document text without invented qualifications or synthetic ATS scores.
          </p>
        </div>
        <Link
          to="/career"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A78BFA] hover:underline whitespace-nowrap shrink-0"
        >
          <span>Use Skills in Career Engine</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* Document Summary & Key Counts Strip */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileText className="w-4 h-4 text-[#A78BFA] shrink-0" />
            <h2 className="text-base font-semibold text-[#F4F4F6] truncate">{fileName}</h2>
            <span className="text-xs text-[#71717A] font-mono-tabular uppercase shrink-0">
              · {fileType} · {formatBytes(fileSizeBytes)}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-[#A1A1AA]">
            {targetRole && (
              <span>
                Target Role: <span className="text-[#D4AF37] font-medium">{targetRole}</span>
              </span>
            )}
            {createdAtLabel && (
              <span className="font-mono-tabular text-[#71717A]">· {createdAtLabel}</span>
            )}
          </div>
        </div>

        <div className="bg-[#15151C] border border-white/[0.08] rounded-xl grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.08]">
          <div className="px-4 py-4">
            <p className="text-xs text-[#A1A1AA]">Technical Skills</p>
            <p className="font-mono-tabular text-2xl font-semibold text-[#F4F4F6] mt-1">
              {analysis.technicalSkills.length}
            </p>
            <p className="text-[11px] text-[#71717A] mt-0.5">with text evidence</p>
          </div>

          <div className="px-4 py-4">
            <p className="text-xs text-[#A1A1AA]">Soft Skills</p>
            <p className="font-mono-tabular text-2xl font-semibold text-[#F4F4F6] mt-1">
              {analysis.softSkills.length}
            </p>
            <p className="text-[11px] text-[#71717A] mt-0.5">demonstrated traits</p>
          </div>

          <div className="px-4 py-4">
            <p className="text-xs text-[#A1A1AA]">Projects</p>
            <p className="font-mono-tabular text-2xl font-semibold text-[#D4AF37] mt-1">
              {analysis.projects.length}
            </p>
            <p className="text-[11px] text-[#71717A] mt-0.5">with bullet rewrites</p>
          </div>

          <div className="px-4 py-4">
            <p className="text-xs text-[#A1A1AA]">Experience</p>
            <p className="font-mono-tabular text-2xl font-semibold text-[#F4F4F6] mt-1">
              {analysis.workExperience.length}
            </p>
            <p className="text-[11px] text-[#71717A] mt-0.5">roles extracted</p>
          </div>

          <div className="px-4 py-4">
            <p className="text-xs text-[#A1A1AA]">Recommendations</p>
            <p className="font-mono-tabular text-2xl font-semibold text-[#A78BFA] mt-1">
              {analysis.recommendations.length}
            </p>
            <p className="text-[11px] text-[#71717A] mt-0.5">targeted actions</p>
          </div>

          <div className="px-4 py-4">
            <p className="text-xs text-[#A1A1AA]">Text Extracted</p>
            <p className="font-mono-tabular text-2xl font-semibold text-[#F4F4F6] mt-1">
              {extractedCharCount.toLocaleString()}
            </p>
            <p className="text-[11px] text-[#71717A] mt-0.5">characters</p>
          </div>
        </div>
      </section>

      {/* Extracted Candidate Profile + Executive Overview */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 bg-[#15151C] border border-white/[0.08] rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2 border-b border-white/[0.06] pb-3">
            <User className="w-4 h-4 text-[#A78BFA]" />
            <h3 className="text-base font-semibold text-[#F4F4F6]">Extracted Profile</h3>
          </div>

          <div className="space-y-3 text-sm">
            <div>
              <p className="text-xs text-[#71717A]">Candidate Name</p>
              <p className="text-base font-semibold text-[#F4F4F6] mt-0.5">
                {analysis.profile.fullName || "Not detected in document"}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2.5 pt-1 text-xs">
              <div className="flex items-center gap-2 text-[#E4E4E7]">
                <Mail className="w-3.5 h-3.5 text-[#71717A] shrink-0" />
                <span className="truncate">
                  {analysis.profile.email || "No email detected"}
                </span>
              </div>
              <div className="flex items-center gap-2 text-[#E4E4E7]">
                <Phone className="w-3.5 h-3.5 text-[#71717A] shrink-0" />
                <span className="font-mono-tabular">
                  {analysis.profile.phone || "No phone detected"}
                </span>
              </div>
              <div className="flex items-center gap-2 text-[#E4E4E7]">
                <MapPin className="w-3.5 h-3.5 text-[#71717A] shrink-0" />
                <span>{analysis.profile.location || "No location detected"}</span>
              </div>
            </div>

            {analysis.profile.links.length > 0 && (
              <div className="pt-2 border-t border-white/[0.06] space-y-1.5">
                <p className="text-xs text-[#71717A]">Detected Links</p>
                <ul className="space-y-1">
                  {analysis.profile.links.map((link, idx) => {
                    const safeHref = normalizeSafeHttpUrl(link);
                    return (
                      <li key={`${link}-${idx}`} className="text-xs truncate">
                        {safeHref ? (
                          <a
                            href={safeHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[#A78BFA] hover:underline"
                          >
                            <span className="truncate">{link}</span>
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>
                        ) : (
                          <span className="text-[#A1A1AA]">{link}</span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-7 bg-[#15151C] border border-white/[0.08] rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2 border-b border-white/[0.06] pb-3">
            <Sparkles className="w-4 h-4 text-[#D4AF37]" />
            <h3 className="text-base font-semibold text-[#F4F4F6]">Analysis Overview</h3>
          </div>

          <p className="text-sm text-[#E4E4E7] leading-relaxed">{analysis.overallSummary}</p>

          {analysis.strengths.length > 0 && (
            <div className="pt-2 border-t border-white/[0.06] space-y-3">
              <h4 className="text-xs font-semibold text-[#F4F4F6] uppercase tracking-wider">
                Demonstrated Strengths
              </h4>
              <div className="divide-y divide-white/[0.06]">
                {analysis.strengths.map((item, idx) => (
                  <div key={`${item.title}-${idx}`} className="py-2.5 first:pt-0 last:pb-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span className="text-sm font-medium text-[#F4F4F6]">{item.title}</span>
                    </div>
                    <p className="text-xs text-[#A1A1AA] leading-relaxed">{item.detail}</p>
                    {item.evidence && (
                      <p className="text-[11px] text-[#71717A]">
                        Evidence: <span className="text-[#E4E4E7]">{item.evidence}</span>
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Interactive Skill Breakdown Chart + Categorized Skills with Evidence */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 bg-[#15151C] border border-white/[0.08] rounded-xl p-6 space-y-4">
          <div className="border-b border-white/[0.06] pb-3">
            <h3 className="text-base font-semibold text-[#F4F4F6]">
              Skill Distribution by Category
            </h3>
            <p className="text-xs text-[#A1A1AA] mt-0.5">
              Count of extracted skills grouped across technical and soft competencies
            </p>
          </div>

          {categoryChartData.length === 0 ? (
            <p className="text-xs text-[#71717A] py-8 text-center">
              No categorized skills were identified in this document.
            </p>
          ) : (
            <div className="h-[270px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={categoryChartData}
                  layout="vertical"
                  margin={{ top: 6, right: 18, left: 6, bottom: 6 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    stroke="#71717A"
                    tick={{ fill: "#A1A1AA", fontSize: 12 }}
                  />
                  <YAxis
                    type="category"
                    dataKey="shortCategory"
                    width={126}
                    stroke="#71717A"
                    tick={{ fill: "#E4E4E7", fontSize: 11 }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#1C1C26",
                      border: "1px solid rgba(255,255,255,0.1)",
                      borderRadius: "8px",
                      color: "#F4F4F6",
                      fontSize: "12px",
                    }}
                    formatter={(value: unknown, _name: unknown, props: { payload?: { category?: string; skillsPreview?: string } }) => [
                      `${value} skills (${props?.payload?.skillsPreview ?? ""})`,
                      props?.payload?.category ?? "Category",
                    ]}
                  />
                  <Bar dataKey="count" radius={[0, 4, 4, 0]} maxBarSize={24}>
                    {categoryChartData.map((entry, idx) => (
                      <Cell key={`cell-${idx}`} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="lg:col-span-7 bg-[#15151C] border border-white/[0.08] rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-3">
            <div>
              <h3 className="text-base font-semibold text-[#F4F4F6]">
                Technical &amp; Soft Skills Evidence
              </h3>
              <p className="text-xs text-[#A1A1AA] mt-0.5">
                Every listed skill links back to explicit evidence inside the uploaded resume
              </p>
            </div>

            {technicalCategories.length > 2 && (
              <CustomSelect
                id="resume-skill-category-filter"
                ariaLabel="Filter technical skills by category"
                value={selectedSkillCategory}
                size="sm"
                align="right"
                searchable={technicalCategories.length >= 6}
                searchPlaceholder="Filter categories..."
                className="w-full sm:w-[210px]"
                panelClassName="sm:w-[240px]"
                options={technicalCategories.map((cat) => ({
                  value: cat,
                  label: cat === "All" ? "All Categories" : cat,
                }))}
                onChange={(nextCategory) => setSelectedSkillCategory(nextCategory)}
              />
            )}
          </div>

          <div className="space-y-4">
            <div>
              <h4 className="text-xs font-semibold text-[#A78BFA] uppercase tracking-wider mb-2.5">
                Technical Skills ({filteredTechnicalSkills.length})
              </h4>
              {filteredTechnicalSkills.length === 0 ? (
                <p className="text-xs text-[#71717A]">No technical skills extracted.</p>
              ) : (
                <div className="divide-y divide-white/[0.06] max-h-[280px] overflow-y-auto pr-1">
                  {filteredTechnicalSkills.map((skill, idx) => (
                    <div
                      key={`${skill.name}-${idx}`}
                      className="py-2.5 flex flex-col sm:flex-row sm:items-baseline justify-between gap-1.5"
                    >
                      <div className="flex items-baseline gap-2 min-w-0">
                        <span className="text-sm font-medium text-[#F4F4F6]">
                          {skill.name}
                        </span>
                        <span className="text-xs text-[#D4AF37]">· {skill.category}</span>
                      </div>
                      <p className="text-xs text-[#A1A1AA] sm:text-right sm:max-w-[56%]">
                        {skill.evidence}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-white/[0.06]">
              <h4 className="text-xs font-semibold text-[#D4AF37] uppercase tracking-wider mb-2.5">
                Soft &amp; Interpersonal Skills ({analysis.softSkills.length})
              </h4>
              {analysis.softSkills.length === 0 ? (
                <p className="text-xs text-[#71717A]">
                  No explicit soft skills or leadership examples detected.
                </p>
              ) : (
                <div className="divide-y divide-white/[0.06]">
                  {analysis.softSkills.map((skill, idx) => (
                    <div
                      key={`${skill.name}-${idx}`}
                      className="py-2.5 flex flex-col sm:flex-row sm:items-baseline justify-between gap-1.5"
                    >
                      <span className="text-sm font-medium text-[#F4F4F6]">{skill.name}</span>
                      <p className="text-xs text-[#A1A1AA] sm:text-right sm:max-w-[62%]">
                        {skill.evidence}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Education, Work Experience, Certifications & Achievements */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 bg-[#15151C] border border-white/[0.08] rounded-xl p-6 space-y-5">
          <div className="flex items-center gap-2 border-b border-white/[0.06] pb-3">
            <GraduationCap className="w-4 h-4 text-[#A78BFA]" />
            <h3 className="text-base font-semibold text-[#F4F4F6]">Education Summary</h3>
          </div>

          {analysis.education.length === 0 ? (
            <p className="text-xs text-[#71717A]">
              No formal education entries detected in this document.
            </p>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {analysis.education.map((edu, idx) => (
                <div key={`${edu.institution}-${idx}`} className="py-3 first:pt-0 last:pb-0 space-y-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-sm font-semibold text-[#F4F4F6]">
                      {edu.degree || edu.field || "Academic Program"}
                    </p>
                    {edu.period && (
                      <span className="text-xs font-mono-tabular text-[#D4AF37]">
                        {edu.period}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#E4E4E7]">
                    {edu.institution}
                    {edu.degree && edu.field ? ` · ${edu.field}` : ""}
                  </p>
                  {edu.details && (
                    <p className="text-xs text-[#A1A1AA] leading-relaxed">{edu.details}</p>
                  )}
                </div>
              ))}
            </div>
          )}

          {(analysis.certifications.length > 0 || analysis.achievements.length > 0) && (
            <div className="pt-4 border-t border-white/[0.06] grid grid-cols-1 sm:grid-cols-2 gap-4">
              {analysis.certifications.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#F4F4F6]">
                    <BookOpen className="w-3.5 h-3.5 text-[#A78BFA]" />
                    <span>Certifications</span>
                  </div>
                  <ul className="space-y-1">
                    {analysis.certifications.map((cert, idx) => (
                      <li key={idx} className="text-xs text-[#A1A1AA] leading-relaxed">
                        · {cert}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {analysis.achievements.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#F4F4F6]">
                    <Award className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>Achievements</span>
                  </div>
                  <ul className="space-y-1">
                    {analysis.achievements.map((ach, idx) => (
                      <li key={idx} className="text-xs text-[#A1A1AA] leading-relaxed">
                        · {ach}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 bg-[#15151C] border border-white/[0.08] rounded-xl p-6 space-y-5">
          <div className="flex items-center gap-2 border-b border-white/[0.06] pb-3">
            <Briefcase className="w-4 h-4 text-[#D4AF37]" />
            <h3 className="text-base font-semibold text-[#F4F4F6]">Work Experience</h3>
          </div>

          {analysis.workExperience.length === 0 ? (
            <p className="text-xs text-[#71717A]">
              No work experience or internship roles detected in this document.
            </p>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {analysis.workExperience.map((work, idx) => (
                <div key={`${work.role}-${idx}`} className="py-3.5 first:pt-0 last:pb-0 space-y-2">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-sm font-semibold text-[#F4F4F6]">
                      {work.role}
                      {work.organization ? (
                        <span className="font-normal text-[#A1A1AA]">
                          {" "}
                          · {work.organization}
                        </span>
                      ) : null}
                    </p>
                    {work.period && (
                      <span className="text-xs font-mono-tabular text-[#D4AF37]">
                        {work.period}
                      </span>
                    )}
                  </div>
                  {work.highlights.length > 0 && (
                    <ul className="space-y-1">
                      {work.highlights.map((bullet, bIdx) => (
                        <li key={bIdx} className="text-xs text-[#A1A1AA] leading-relaxed">
                          · {bullet}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Projects & Non-Fabricated Bullet Improvements */}
      <section className="bg-[#15151C] border border-white/[0.08] rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-3">
          <div className="flex items-center gap-2">
            <FolderGit2 className="w-4 h-4 text-[#A78BFA]" />
            <h3 className="text-base font-semibold text-[#F4F4F6]">
              Projects &amp; Phrasing Refinements
            </h3>
          </div>
          <span className="text-xs text-[#A1A1AA]">
            Rewritten for clarity using strictly existing facts
          </span>
        </div>

        {analysis.projects.length === 0 ? (
          <p className="text-xs text-[#71717A]">
            No project entries detected in this resume. Adding 2–3 concrete academic or personal
            projects can strengthen technical evidence.
          </p>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {analysis.projects.map((project, idx) => (
              <div key={`${project.name}-${idx}`} className="py-4 first:pt-0 last:pb-0 space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h4 className="text-sm font-semibold text-[#F4F4F6]">{project.name}</h4>
                  {project.technologies.length > 0 && (
                    <span className="text-xs text-[#A78BFA]">
                      {project.technologies.join(" · ")}
                    </span>
                  )}
                </div>

                {project.summary && (
                  <p className="text-xs text-[#A1A1AA] leading-relaxed">
                    <span className="text-[#71717A] font-medium">Extracted summary:</span>{" "}
                    {project.summary}
                  </p>
                )}

                {project.improvedBullet && (
                  <div className="bg-[#0E0E12] border border-[#7C3AED]/30 rounded-lg p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-[#D4AF37] uppercase tracking-wider">
                        Suggested Stronger Phrasing
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCopyBullet(project.improvedBullet, idx)}
                        className="inline-flex items-center gap-1 text-[11px] text-[#A1A1AA] hover:text-[#F4F4F6] cursor-pointer"
                      >
                        {copiedProjectIdx === idx ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-400" />
                            <span className="text-emerald-300">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                    <p className="text-xs sm:text-sm text-[#F4F4F6] leading-relaxed">
                      {project.improvedBullet}
                    </p>
                    {project.improvementRationale && (
                      <p className="text-[11px] text-[#71717A]">{project.improvementRationale}</p>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Recommendations, Gaps, Formatting Issues & Missing Information */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 bg-[#15151C] border border-white/[0.08] rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2 border-b border-white/[0.06] pb-3">
            <Lightbulb className="w-4 h-4 text-[#D4AF37]" />
            <h3 className="text-base font-semibold text-[#F4F4F6]">
              Improvement Recommendations
            </h3>
          </div>

          {analysis.recommendations.length === 0 ? (
            <p className="text-xs text-[#71717A]">No additional recommendations returned.</p>
          ) : (
            <ul className="divide-y divide-white/[0.06]">
              {analysis.recommendations.map((rec, idx) => (
                <li key={`${rec.area}-${idx}`} className="py-3 first:pt-0 last:pb-0 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-[#F4F4F6]">{rec.area}</span>
                    <span
                      className={`text-[11px] font-mono-tabular font-medium ${
                        rec.priority === "High"
                          ? "text-red-300"
                          : rec.priority === "Medium"
                            ? "text-[#E5C158]"
                            : "text-[#A78BFA]"
                      }`}
                    >
                      {rec.priority} Priority
                    </span>
                  </div>
                  <p className="text-xs text-[#A1A1AA] leading-relaxed">{rec.suggestion}</p>
                </li>
              ))}
            </ul>
          )}

          {analysis.missingOrUnderrepresentedSkills.length > 0 && (
            <div className="pt-3 border-t border-white/[0.06] space-y-2.5">
              <h4 className="text-xs font-semibold text-[#F4F4F6] uppercase tracking-wider">
                Missing or Underrepresented Skills
              </h4>
              <ul className="divide-y divide-white/[0.06]">
                {analysis.missingOrUnderrepresentedSkills.map((gap, idx) => (
                  <li key={`${gap.skill}-${idx}`} className="py-2 first:pt-0 last:pb-0 space-y-0.5">
                    <p className="text-xs font-medium text-[#E5C158]">{gap.skill}</p>
                    <p className="text-xs text-[#A1A1AA] leading-relaxed">{gap.reason}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="lg:col-span-6 bg-[#15151C] border border-white/[0.08] rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2 border-b border-white/[0.06] pb-3">
            <Wrench className="w-4 h-4 text-[#A78BFA]" />
            <h3 className="text-base font-semibold text-[#F4F4F6]">
              Formatting, Content Issues &amp; Missing Info
            </h3>
          </div>

          {analysis.formattingAndContentIssues.length === 0 ? (
            <p className="text-xs text-[#71717A]">
              No formatting or structural issues flagged.
            </p>
          ) : (
            <ul className="divide-y divide-white/[0.06]">
              {analysis.formattingAndContentIssues.map((item, idx) => (
                <li key={`${item.issue}-${idx}`} className="py-3 first:pt-0 last:pb-0 space-y-1">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-3.5 h-3.5 text-[#E5C158] shrink-0 mt-0.5" />
                    <p className="text-xs font-medium text-[#F4F4F6]">{item.issue}</p>
                  </div>
                  <p className="text-xs text-[#A1A1AA] pl-5 leading-relaxed">{item.fix}</p>
                </li>
              ))}
            </ul>
          )}

          <div className="pt-3 border-t border-white/[0.06] space-y-2">
            <h4 className="text-xs font-semibold text-[#F4F4F6] uppercase tracking-wider">
              Missing Information
            </h4>
            {analysis.missingInformation.length === 0 ? (
              <p className="text-xs text-[#71717A]">
                All standard contact and core resume sections are present.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {analysis.missingInformation.map((info, idx) => (
                  <li key={idx} className="text-xs text-[#A1A1AA] leading-relaxed">
                    · {info}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
