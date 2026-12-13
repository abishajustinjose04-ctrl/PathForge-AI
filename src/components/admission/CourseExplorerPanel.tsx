import { ArrowRight, BookOpen, Briefcase, Info, Layers, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { SAMPLE_ADMISSION_COURSES } from "../../data/admissionData";
import { searchSampleCourses } from "../../lib/admissionEngine";
import type { AdmissionSampleCourse } from "../../types/domain";
import { CustomSelect, type CustomSelectOption } from "../ui/CustomSelect";

interface CourseExplorerPanelProps {
  onSelectCourseForEligibility: (courseId: string) => void;
}

export function CourseExplorerPanel({
  onSelectCourseForEligibility,
}: CourseExplorerPanelProps) {
  const [query, setQuery] = useState("");
  const [qualificationFilter, setQualificationFilter] = useState("all");
  const [streamFilter, setStreamFilter] = useState("all");
  const [selectedCourseId, setSelectedCourseId] = useState<string>(
    SAMPLE_ADMISSION_COURSES[0]?.id ?? ""
  );

  const qualificationOptions: CustomSelectOption[] = useMemo(
    () => [
      { value: "all", label: "All Qualification Levels" },
      { value: "Undergraduate", label: "Undergraduate" },
      { value: "Graduate", label: "Graduate" },
      { value: "Diploma / Certificate", label: "Diploma / Certificate" },
    ],
    []
  );

  const streamOptions: CustomSelectOption[] = useMemo(() => {
    const streams = Array.from(new Set(SAMPLE_ADMISSION_COURSES.map((c) => c.stream)));
    return [
      { value: "all", label: "All Academic Streams" },
      ...streams.map((stream) => ({ value: stream, label: stream })),
    ];
  }, []);

  const filteredCourses = useMemo(
    () =>
      searchSampleCourses({
        query,
        qualificationFilter,
        streamFilter,
      }),
    [query, qualificationFilter, streamFilter]
  );

  const selectedCourse: AdmissionSampleCourse | null =
    filteredCourses.find((c) => c.id === selectedCourseId) ??
    filteredCourses[0] ??
    null;

  return (
    <div className="space-y-5">
      {/* Sample catalogue disclaimer */}
      <div className="rounded-xl bg-[#D4AF37]/[0.07] border border-[#D4AF37]/25 px-4 py-3 flex items-start gap-2.5 text-xs text-[#E5C158]">
        <Info className="w-4 h-4 shrink-0 mt-0.5" />
        <span>
          <strong>Sample Course Catalogue:</strong> These programs are curated sample academic pathways for student exploration—not official offerings, seat matrices, or eligibility rules of any specific university.
        </span>
      </div>

      {/* Search & CustomSelect Filters */}
      <div className="bg-[#15151C] border border-white/[0.08] rounded-xl p-4 grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="md:col-span-6 relative flex items-center">
          <Search className="w-4 h-4 text-[#71717A] absolute left-3 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search courses, subjects, skills, or career paths..."
            aria-label="Search sample courses"
            className="w-full bg-[#0E0E12] border border-white/[0.11] rounded-lg pl-9 pr-3.5 py-2.5 text-sm text-[#F4F4F6] placeholder:text-[#71717A] focus:outline-none focus:border-[#7C3AED]"
          />
        </div>

        <div className="md:col-span-3">
          <CustomSelect
            ariaLabel="Filter by qualification level"
            value={qualificationFilter}
            onChange={setQualificationFilter}
            options={qualificationOptions}
          />
        </div>

        <div className="md:col-span-3">
          <CustomSelect
            ariaLabel="Filter by academic stream"
            value={streamFilter}
            onChange={setStreamFilter}
            options={streamOptions}
          />
        </div>
      </div>

      {/* Editorial Split: Course List + Selected Details */}
      {filteredCourses.length === 0 ? (
        <div className="bg-[#15151C] border border-white/[0.08] rounded-xl px-6 py-12 text-center space-y-2">
          <BookOpen className="w-6 h-6 text-[#A78BFA] mx-auto" />
          <p className="text-sm font-semibold text-[#F4F4F6]">
            No sample courses match your filters
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setQualificationFilter("all");
              setStreamFilter("all");
            }}
            className="text-xs text-[#A78BFA] hover:underline cursor-pointer"
          >
            Reset search and filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 bg-[#15151C] border border-white/[0.08] rounded-xl divide-y divide-white/[0.06] overflow-hidden">
            {filteredCourses.map((course) => {
              const isSelected = selectedCourse?.id === course.id;
              return (
                <button
                  key={course.id}
                  type="button"
                  onClick={() => setSelectedCourseId(course.id)}
                  className={`w-full px-5 py-4 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? "bg-[#7C3AED]/14 border-l-2 border-l-[#7C3AED]"
                      : "hover:bg-white/[0.03]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-[#F4F4F6] leading-snug">
                      {course.title}
                    </p>
                    <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-[#0E0E12] border border-white/[0.1] text-[#D4AF37] shrink-0">
                      {course.qualificationLevel}
                    </span>
                  </div>
                  <p className="text-xs text-[#A1A1AA] mt-1">{course.stream}</p>
                </button>
              );
            })}
          </div>

          {selectedCourse && (
            <section className="lg:col-span-7 bg-[#15151C] border border-white/[0.08] rounded-xl p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-white/[0.06] pb-4">
                <div className="space-y-1">
                  <p className="text-xs font-medium text-[#D4AF37]">
                    Sample Pathway · {selectedCourse.stream}
                  </p>
                  <h3 className="text-lg font-semibold text-[#F4F4F6]">
                    {selectedCourse.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectCourseForEligibility(selectedCourse.id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span>Check Eligibility</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <p className="text-sm text-[#E4E4E7] leading-relaxed">
                {selectedCourse.overview}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-lg bg-[#0E0E12] border border-white/[0.08] p-4 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#A78BFA]">
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>Typical Subject Requirements</span>
                  </div>
                  <ul className="space-y-1 text-xs text-[#E4E4E7]">
                    {selectedCourse.subjectRequirements.map((req, idx) => (
                      <li key={idx}>• {req}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-lg bg-[#0E0E12] border border-white/[0.08] p-4 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#D4AF37]">
                    <Briefcase className="w-3.5 h-3.5" />
                    <span>Career Pathways</span>
                  </div>
                  <ul className="space-y-1 text-xs text-[#E4E4E7]">
                    {selectedCourse.careerPathways.map((path, idx) => (
                      <li key={idx}>• {path}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-[#A1A1AA]">
                    Typical Foundation Skills
                  </p>
                  <ul className="space-y-1 text-xs text-[#E4E4E7]">
                    {selectedCourse.typicalSkillsRequired.map((sk, idx) => (
                      <li key={idx}>• {sk}</li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-[#A1A1AA]">
                    <Layers className="w-3.5 h-3.5" />
                    <span>Related Academic Streams</span>
                  </div>
                  <p className="text-xs text-[#E4E4E7] leading-relaxed">
                    {selectedCourse.relatedStreams.join(" · ")}
                  </p>
                </div>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
