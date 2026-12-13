import { ChevronDown, HelpCircle, MessageSquare, Search, ShieldCheck } from "lucide-react";
import { useMemo, useState } from "react";
import { ADMISSION_FAQ_ITEMS } from "../../data/admissionData";
import type { AdmissionFaqCategory } from "../../types/domain";
import { CustomSelect, type CustomSelectOption } from "../ui/CustomSelect";

interface AdmissionFaqPanelProps {
  onAskInChat: (question: string) => void;
}

const FAQ_CATEGORIES: AdmissionFaqCategory[] = [
  "Application Process",
  "Eligibility",
  "Documents",
  "Entrance Examinations",
  "Course Selection",
  "Scholarships",
  "Admission Deadlines",
];

export function AdmissionFaqPanel({ onAskInChat }: AdmissionFaqPanelProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [expandedId, setExpandedId] = useState<string>(
    ADMISSION_FAQ_ITEMS[0]?.id ?? ""
  );

  const categoryOptions: CustomSelectOption[] = useMemo(
    () => [
      { value: "all", label: "All 7 FAQ Categories" },
      ...FAQ_CATEGORIES.map((cat) => ({ value: cat, label: cat })),
    ],
    []
  );

  const filteredFaqs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ADMISSION_FAQ_ITEMS.filter((item) => {
      if (categoryFilter !== "all" && item.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      const text = `${item.category} ${item.question} ${item.verifiedAnswer} ${item.keywords.join(" ")}`.toLowerCase();
      return text.includes(q);
    });
  }, [searchQuery, categoryFilter]);

  return (
    <div className="space-y-5">
      <div className="bg-[#15151C] border border-white/[0.08] rounded-xl p-4 grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="md:col-span-8 relative flex items-center">
          <Search className="w-4 h-4 text-[#71717A] absolute left-3 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search verified admission FAQs (documents, eligibility, exams, scholarships...)"
            aria-label="Search admission FAQs"
            className="w-full bg-[#0E0E12] border border-white/[0.11] rounded-lg pl-9 pr-3.5 py-2.5 text-sm text-[#F4F4F6] placeholder:text-[#71717A] focus:outline-none focus:border-[#7C3AED]"
          />
        </div>

        <div className="md:col-span-4">
          <CustomSelect
            ariaLabel="Filter FAQs by category"
            value={categoryFilter}
            onChange={setCategoryFilter}
            options={categoryOptions}
          />
        </div>
      </div>

      <section className="bg-[#15151C] border border-white/[0.08] rounded-xl divide-y divide-white/[0.06]">
        {filteredFaqs.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-2">
            <HelpCircle className="w-6 h-6 text-[#A78BFA] mx-auto" />
            <p className="text-sm font-medium text-[#F4F4F6]">
              No FAQ entries match your search
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setCategoryFilter("all");
              }}
              className="text-xs text-[#A78BFA] hover:underline cursor-pointer"
            >
              Show all verified FAQs
            </button>
          </div>
        ) : (
          filteredFaqs.map((faq) => {
            const isOpen = expandedId === faq.id;
            return (
              <div key={faq.id} className="px-6 py-4">
                <button
                  type="button"
                  onClick={() => setExpandedId(isOpen ? "" : faq.id)}
                  className="w-full flex items-start justify-between gap-4 text-left cursor-pointer"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-medium text-[#D4AF37]">
                        {faq.category}
                      </span>
                      <span className="text-[11px] text-[#71717A]">
                        · {faq.verificationScope}
                      </span>
                    </div>
                    <h4 className="text-sm font-semibold text-[#F4F4F6]">
                      {faq.question}
                    </h4>
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-[#A1A1AA] shrink-0 mt-1 transition-transform ${
                      isOpen ? "rotate-180 text-[#A78BFA]" : ""
                    }`}
                  />
                </button>

                {isOpen && (
                  <div className="mt-3 pt-3 border-t border-white/[0.06] space-y-3">
                    <p className="text-sm text-[#E4E4E7] leading-relaxed">
                      {faq.verifiedAnswer}
                    </p>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg bg-[#0E0E12] border border-white/[0.08] px-3.5 py-2.5">
                      <div className="flex items-start gap-2 text-xs text-emerald-400">
                        <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
                        <span className="text-[#A1A1AA]">
                          {faq.officialVerificationReminder}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onAskInChat(faq.question)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-center"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>Ask Counsellor</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </section>
    </div>
  );
}
