import {
  AlertTriangle,
  ArrowRight,
  Bot,
  CheckCircle2,
  Compass,
  Info,
  MessageSquarePlus,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  User,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { SUGGESTED_ADMISSION_QUESTIONS } from "../../data/admissionData";
import { useAdmissionAssistant } from "../../contexts/AdmissionAssistantContext";
import { useNotifications } from "../../contexts/NotificationContext";
import { buildDeterministicAdmissionFallback } from "../../lib/admissionEngine";
import { AdmissionApiError, askAdmissionQuestion } from "../../lib/api";
import type {
  AdmissionConversationTurn,
  StudentAdmissionConversation,
  StudentProfile,
} from "../../types/domain";

interface AdmissionChatPanelProps {
  student: StudentProfile;
  studentContextSummary: string;
  aiConfigured: boolean | null;
  activeConversationId: string | null;
  onSelectConversationId: (id: string | null) => void;
  prefilledQuestion?: string | null;
  onConsumePrefilledQuestion?: () => void;
}

export function AdmissionChatPanel({
  student,
  studentContextSummary,
  aiConfigured,
  activeConversationId,
  onSelectConversationId,
  prefilledQuestion,
  onConsumePrefilledQuestion,
}: AdmissionChatPanelProps) {
  const {
    getConversationsForStudent,
    createConversation,
    updateConversation,
    deleteConversation,
  } = useAdmissionAssistant();
  const { notify } = useNotifications();

  const conversations = getConversationsForStudent(student.id);
  const activeConversation: StudentAdmissionConversation | null =
    conversations.find((c) => c.id === activeConversationId) ?? null;

  const [draftMessages, setDraftMessages] = useState<AdmissionConversationTurn[]>([]);
  const [questionInput, setQuestionInput] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  // Sync draft messages when switching students or selecting a saved conversation
  useEffect(() => {
    if (activeConversation) {
      setDraftMessages(activeConversation.messages);
    } else {
      setDraftMessages([]);
    }
    setChatError(null);
    setConfirmDeleteId(null);
  }, [student.id, activeConversation?.id]);

  // Accept prefilled question (e.g., from FAQ panel)
  useEffect(() => {
    if (prefilledQuestion && prefilledQuestion.trim()) {
      setQuestionInput(prefilledQuestion.trim());
      onConsumePrefilledQuestion?.();
    }
  }, [prefilledQuestion, onConsumePrefilledQuestion]);

  useEffect(() => {
    if (draftMessages.length > 0) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [draftMessages.length]);

  const handleStartNewChat = () => {
    onSelectConversationId(null);
    setDraftMessages([]);
    setChatError(null);
    setConfirmDeleteId(null);
  };

  const handleSubmitQuestion = async (rawQuestion?: string) => {
    const q = (rawQuestion ?? questionInput).trim();
    if (!q || isSending) return;

    setChatError(null);
    setIsSending(true);
    if (!rawQuestion) {
      setQuestionInput("");
    }

    const studentTurn: AdmissionConversationTurn = {
      id: `turn-s-${Date.now()}`,
      role: "student",
      text: q,
      timestampMs: Date.now(),
    };

    const historyForServer = draftMessages.slice(-6).map((m) => ({
      role: m.role,
      text: m.role === "assistant" && m.answer ? m.answer.answerSummary : m.text,
    }));

    const optimisticTurns = [...draftMessages, studentTurn];
    setDraftMessages(optimisticTurns);

    let answerPayload;
    try {
      answerPayload = await askAdmissionQuestion({
        question: q,
        studentContext: studentContextSummary,
        conversationHistory: historyForServer,
      });
    } catch (err) {
      const reason =
        err instanceof AdmissionApiError
          ? `HTTP ${err.status}: ${err.message}`
          : err instanceof Error
            ? err.message
            : "Live Gemini counselor unreachable.";
      answerPayload = buildDeterministicAdmissionFallback({
        question: q,
        studentContext: studentContextSummary,
        fallbackReason: reason,
      });
    }

    const assistantTurn: AdmissionConversationTurn = {
      id: `turn-a-${Date.now() + 1}`,
      role: "assistant",
      text: answerPayload.answerSummary,
      answer: answerPayload,
      timestampMs: Date.now(),
    };

    const updatedTurns = [...optimisticTurns, assistantTurn];
    setDraftMessages(updatedTurns);

    // Persist conversation to Firestore
    const title =
      activeConversation?.title ||
      (q.length > 72 ? `${q.slice(0, 69)}...` : q);

    try {
      if (activeConversation) {
        await updateConversation(student.id, activeConversation.id, title, updatedTurns);
      } else {
        const newId = await createConversation(student.id, title, updatedTurns);
        onSelectConversationId(newId);
      }
    } catch (saveErr) {
      const msg =
        saveErr instanceof Error
          ? saveErr.message
          : "Could not persist conversation to Firestore.";
      setChatError(msg);
      notify({
        type: "warning",
        title: "Response generated locally",
        message: "Answer is visible below, but saving to Firestore failed. Check rules or connection.",
      });
    } finally {
      setIsSending(false);
    }
  };

  const handleDeleteConversation = async (conversationId: string) => {
    try {
      await deleteConversation(student.id, conversationId);
      if (activeConversationId === conversationId) {
        onSelectConversationId(null);
        setDraftMessages([]);
      }
      setConfirmDeleteId(null);
      notify({
        type: "success",
        title: "Conversation deleted",
        message: "Removed conversation from student history.",
      });
    } catch (err) {
      notify({
        type: "error",
        title: "Delete failed",
        message: err instanceof Error ? err.message : "Could not delete conversation.",
      });
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left rail: Recent Saved Conversations + Suggested Starters */}
      <aside className="lg:col-span-4 space-y-5">
        <div className="bg-[#15151C] border border-white/[0.08] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] pb-3">
            <div>
              <h3 className="text-sm font-semibold text-[#F4F4F6]">
                Recent Conversations
              </h3>
              <p className="text-xs text-[#71717A] mt-0.5">
                Saved per student in Firestore
              </p>
            </div>
            <button
              type="button"
              onClick={handleStartNewChat}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
              <span>New Chat</span>
            </button>
          </div>

          {conversations.length === 0 ? (
            <p className="text-xs text-[#71717A] py-4 text-center">
              No saved admission conversations for {student.fullName} yet. Ask a question to begin.
            </p>
          ) : (
            <ul className="divide-y divide-white/[0.06] max-h-72 overflow-y-auto -mx-2 px-2">
              {conversations.map((conv) => {
                const isSelected = conv.id === activeConversationId;
                return (
                  <li key={conv.id} className="py-2.5">
                    <div
                      className={`rounded-lg px-2.5 py-2 transition-colors ${
                        isSelected
                          ? "bg-[#7C3AED]/15 border border-[#7C3AED]/35"
                          : "hover:bg-white/[0.03] border border-transparent"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectConversationId(conv.id)}
                        className="w-full text-left cursor-pointer"
                      >
                        <p className="text-xs font-medium text-[#F4F4F6] truncate">
                          {conv.title}
                        </p>
                        <p className="text-[11px] text-[#71717A] truncate mt-0.5">
                          {conv.messageCount} messages · {conv.lastMessagePreview}
                        </p>
                      </button>

                      <div className="mt-2 flex items-center justify-end gap-2">
                        {confirmDeleteId === conv.id ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleDeleteConversation(conv.id)}
                              className="text-[11px] font-medium text-red-400 hover:text-red-300 cursor-pointer"
                            >
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="text-[11px] text-[#71717A] hover:text-[#F4F4F6] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(conv.id)}
                            aria-label={`Delete conversation ${conv.title}`}
                            className="inline-flex items-center gap-1 text-[11px] text-[#71717A] hover:text-red-400 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Remove</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="bg-[#15151C] border border-white/[0.08] rounded-xl p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#D4AF37]" />
            <h3 className="text-sm font-semibold text-[#F4F4F6]">
              Suggested Questions
            </h3>
          </div>
          <div className="space-y-1.5">
            {SUGGESTED_ADMISSION_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                disabled={isSending}
                onClick={() => handleSubmitQuestion(q)}
                className="w-full text-left px-3 py-2 rounded-lg bg-[#0E0E12] hover:bg-white/[0.05] border border-white/[0.08] text-xs text-[#E4E4E7] flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:opacity-50"
              >
                <span className="leading-snug">{q}</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#71717A] shrink-0" />
              </button>
            ))}
          </div>
        </div>
      </aside>

      {/* Main Conversational Workspace */}
      <section className="lg:col-span-8 bg-[#15151C] border border-white/[0.08] rounded-xl flex flex-col min-h-[540px]">
        <div className="px-6 py-4 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h3 className="text-base font-semibold text-[#F4F4F6]">
              AI Admission Counsellor
            </h3>
            <p className="text-xs text-[#A1A1AA]">
              Grounded in verified student records &amp; standard admission FAQs · Never invents cutoffs or deadlines
            </p>
          </div>
          <span className="text-[11px] font-medium px-2.5 py-1 rounded-md border border-white/[0.1] bg-[#0E0E12] text-[#A1A1AA]">
            {aiConfigured === true
              ? "Gemini Live Grounding"
              : aiConfigured === false
                ? "Verified FAQ Fallback Active"
                : "Checking AI Status"}
          </span>
        </div>

        {/* Message Feed */}
        <div className="flex-1 p-6 space-y-5 overflow-y-auto max-h-[600px]">
          {draftMessages.length === 0 ? (
            <div className="py-12 text-center max-w-lg mx-auto space-y-3">
              <div className="mx-auto w-11 h-11 rounded-lg bg-[#7C3AED]/12 border border-[#7C3AED]/30 flex items-center justify-center">
                <Bot className="w-5 h-5 text-[#A78BFA]" />
              </div>
              <h4 className="text-base font-semibold text-[#F4F4F6]">
                Ask any admission question for {student.fullName}
              </h4>
              <p className="text-xs text-[#A1A1AA] leading-relaxed">
                Ask about course pathways, aggregate percentage calculations, required documents, entrance tests, or step-by-step admission procedures. Verified profile context is automatically included.
              </p>
            </div>
          ) : (
            draftMessages.map((turn) => (
              <div
                key={turn.id}
                className={`flex gap-3 ${
                  turn.role === "student" ? "justify-end" : "justify-start"
                }`}
              >
                {turn.role === "assistant" && (
                  <div className="w-8 h-8 rounded-lg bg-[#7C3AED]/15 border border-[#7C3AED]/30 flex items-center justify-center shrink-0 mt-0.5">
                    <Bot className="w-4 h-4 text-[#A78BFA]" />
                  </div>
                )}

                {turn.role === "student" ? (
                  <div className="max-w-[82%] bg-[#7C3AED]/18 border border-[#7C3AED]/35 rounded-xl px-4 py-3 space-y-1">
                    <div className="flex items-center gap-2 text-[11px] text-[#A78BFA]">
                      <User className="w-3 h-3" />
                      <span>Counselor / Student Query</span>
                    </div>
                    <p className="text-sm text-[#F4F4F6] leading-relaxed">
                      {turn.text}
                    </p>
                  </div>
                ) : (
                  <div className="flex-1 max-w-full bg-[#0E0E12] border border-white/[0.08] rounded-xl p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] pb-2.5">
                      <span className="text-xs font-semibold text-[#F4F4F6]">
                        Admission Guidance Response
                      </span>
                      <span
                        className={`text-[11px] font-medium px-2 py-0.5 rounded border ${
                          turn.answer?.generationMode === "gemini"
                            ? "border-[#7C3AED]/40 bg-[#7C3AED]/12 text-[#A78BFA]"
                            : "border-[#D4AF37]/35 bg-[#D4AF37]/10 text-[#E5C158]"
                        }`}
                      >
                        {turn.answer?.generationMode === "gemini"
                          ? `Gemini (${turn.answer.model})`
                          : "Verified FAQ Fallback"}
                      </span>
                    </div>

                    {turn.answer?.fallbackReason && (
                      <div className="flex items-start gap-2 rounded-lg bg-[#D4AF37]/[0.08] border border-[#D4AF37]/25 px-3 py-2 text-xs text-[#E5C158]">
                        <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>
                          Answered via deterministic FAQ matching because live Gemini was unavailable ({turn.answer.fallbackReason}).
                        </span>
                      </div>
                    )}

                    <p className="text-sm text-[#F4F4F6] leading-relaxed">
                      {turn.answer?.answerSummary ?? turn.text}
                    </p>

                    {turn.answer && (
                      <>
                        {turn.answer.keyPoints.length > 0 && (
                          <div className="space-y-1.5">
                            <p className="text-xs font-medium text-[#A1A1AA]">
                              Key Takeaways
                            </p>
                            <ul className="space-y-1 text-xs text-[#E4E4E7]">
                              {turn.answer.keyPoints.map((pt, i) => (
                                <li key={i} className="flex items-start gap-2">
                                  <span className="text-[#A78BFA] mt-0.5">•</span>
                                  <span>{pt}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                          <div className="rounded-lg bg-[#15151C] border border-emerald-500/20 p-3.5 space-y-2">
                            <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                              <ShieldCheck className="w-3.5 h-3.5" />
                              <span>Verified Context &amp; Standards</span>
                            </div>
                            {turn.answer.verifiedInformation.length > 0 ? (
                              <ul className="space-y-1.5 text-xs text-[#E4E4E7]">
                                {turn.answer.verifiedInformation.map((item, idx) => (
                                  <li key={idx} className="flex items-start gap-1.5">
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                                    <span>{item}</span>
                                  </li>
                                ))}
                              </ul>
                            ) : (
                              <p className="text-xs text-[#71717A]">
                                No institution-specific criteria verified in this session.
                              </p>
                            )}
                          </div>

                          <div className="rounded-lg bg-[#15151C] border border-white/[0.08] p-3.5 space-y-2">
                            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#A78BFA]">
                              <Compass className="w-3.5 h-3.5" />
                              <span>General Admission Guidance</span>
                            </div>
                            {turn.answer.generalGuidance.length > 0 ? (
                              <ul className="space-y-1.5 text-xs text-[#A1A1AA]">
                                {turn.answer.generalGuidance.map((item, idx) => (
                                  <li key={idx} className="flex items-start gap-1.5">
                                    <span className="text-[#A78BFA]">•</span>
                                    <span>{item}</span>
                                  </li>
                                ))}
                              </ul>
                            ) : (
                              <p className="text-xs text-[#71717A]">
                                Confirm specific workflows directly with the admissions office.
                              </p>
                            )}
                          </div>
                        </div>

                        {turn.answer.actionSteps.length > 0 && (
                          <div className="space-y-1.5">
                            <p className="text-xs font-medium text-[#D4AF37]">
                              Recommended Next Steps
                            </p>
                            <ol className="space-y-1 text-xs text-[#E4E4E7] list-decimal list-inside">
                              {turn.answer.actionSteps.map((step, idx) => (
                                <li key={idx}>{step}</li>
                              ))}
                            </ol>
                          </div>
                        )}

                        {turn.answer.uncertaintyNote && (
                          <div className="flex items-start gap-2 rounded-lg bg-white/[0.03] border border-white/[0.08] px-3 py-2 text-xs text-[#A1A1AA]">
                            <AlertTriangle className="w-3.5 h-3.5 text-[#D4AF37] shrink-0 mt-0.5" />
                            <span>{turn.answer.uncertaintyNote}</span>
                          </div>
                        )}

                        {turn.answer.followUpSuggestions &&
                          turn.answer.followUpSuggestions.length > 0 && (
                            <div className="pt-1 flex flex-wrap gap-2">
                              {turn.answer.followUpSuggestions.map((followUp) => (
                                <button
                                  key={followUp}
                                  type="button"
                                  disabled={isSending}
                                  onClick={() => handleSubmitQuestion(followUp)}
                                  className="px-2.5 py-1 rounded-md bg-[#15151C] hover:bg-white/[0.06] border border-white/[0.1] text-[11px] text-[#A78BFA] transition-colors cursor-pointer disabled:opacity-50"
                                >
                                  + {followUp}
                                </button>
                              ))}
                            </div>
                          )}
                      </>
                    )}
                  </div>
                )}
              </div>
            ))
          )}

          {isSending && (
            <div className="flex items-center gap-3 text-xs text-[#A1A1AA] px-2">
              <div className="w-4 h-4 rounded-full border-2 border-[#7C3AED] border-t-transparent animate-spin" />
              <span>Preparing grounded admission guidance...</span>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {chatError && (
          <div className="mx-6 mb-3 rounded-lg border border-red-500/30 bg-red-500/[0.08] px-3.5 py-2 text-xs text-red-300">
            {chatError}
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSubmitQuestion();
          }}
          className="p-4 border-t border-white/[0.08] bg-[#111117] rounded-b-xl"
        >
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={questionInput}
              onChange={(e) => setQuestionInput(e.target.value)}
              placeholder={`Ask an admission question for ${student.fullName}...`}
              maxLength={2000}
              disabled={isSending}
              className="flex-1 bg-[#0E0E12] border border-white/[0.11] rounded-lg px-3.5 py-2.5 text-sm text-[#F4F4F6] placeholder:text-[#71717A] focus:outline-none focus:border-[#7C3AED] disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={!questionInput.trim() || isSending}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Send className="w-4 h-4" />
              <span>{isSending ? "Asking..." : "Ask Counsellor"}</span>
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
