import { ArrowRight, ShieldCheck } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { NAVIGATION_ITEMS } from "../../config/navigation";
import { isFirebaseConfigured } from "../../lib/firebase";
import { ErrorState } from "./ErrorState";

export function AuthGateView() {
  const { signInWithGoogle, authBusy, authError, clearAuthError } = useAuth();

  return (
    <div className="min-h-screen bg-[#0E0E12] text-[#F4F4F6] flex flex-col justify-between px-6 py-10 sm:px-10">
      <header className="max-w-6xl w-full mx-auto flex items-center justify-between gap-6">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-[#15151C] border border-white/[0.1] flex items-center justify-center">
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" aria-hidden="true">
              <path
                d="M4 17L10 6L15 13L20 5"
                stroke="#8B5CF6"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="20" cy="5" r="2" fill="#D4AF37" />
            </svg>
          </div>
          <span className="font-display text-lg font-semibold tracking-tight text-[#F4F4F6] whitespace-nowrap shrink-0">
            PathForge AI
          </span>
        </div>
        <span className="text-xs text-[#71717A] whitespace-nowrap shrink-0">
          Education & Career Intelligence
        </span>
      </header>

      <main className="max-w-6xl w-full mx-auto my-12 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-7 space-y-6">
          <p className="text-sm font-medium text-[#D4AF37]">
            PathForge AI Workspace
          </p>
          <h1 className="text-3xl sm:text-5xl font-semibold tracking-tight text-[#F4F4F6] leading-[1.12]">
            From student potential to career readiness.
          </h1>
          <p className="text-base text-[#A1A1AA] max-w-xl leading-relaxed">
            A unified intelligence workspace for managing student trajectories, academic performance
            analytics, resume reviews, roadmaps, admissions preparation, and interview coaching.
          </p>

          {authError && (
            <div className="max-w-xl">
              <ErrorState
                title={
                  isFirebaseConfigured
                    ? "Authentication could not complete"
                    : "Firebase configuration required"
                }
                message={authError}
                onRetry={
                  isFirebaseConfigured
                    ? () => {
                        clearAuthError();
                        void signInWithGoogle();
                      }
                    : undefined
                }
              />
            </div>
          )}

          <div className="pt-2 flex flex-wrap items-center gap-4">
            <button
              type="button"
              disabled={authBusy || !isFirebaseConfigured}
              onClick={() => void signInWithGoogle()}
              className="inline-flex items-center gap-2.5 px-5 py-2.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>
                {!isFirebaseConfigured
                  ? "Configure Firebase in .env"
                  : authBusy
                    ? "Connecting Google Account..."
                    : "Sign in with Google"}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-xs text-[#71717A]">
              <ShieldCheck className="w-4 h-4 text-[#D4AF37]" />
              <span>Scoped Cloud Firestore persistence</span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 bg-[#15151C] border border-white/[0.08] rounded-xl p-6">
          <h2 className="text-sm font-semibold text-[#F4F4F6] pb-3 border-b border-white/[0.06]">
            Nine Integrated Modules
          </h2>
          <ul className="divide-y divide-white/[0.06]">
            {NAVIGATION_ITEMS.map((item, idx) => {
              const Icon = item.icon;
              return (
                <li key={item.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon className="w-4 h-4 text-[#A78BFA] shrink-0" />
                    <span className="text-sm text-[#F4F4F6] truncate">{item.label}</span>
                  </div>
                  <span className="font-mono-tabular text-xs text-[#71717A] shrink-0">
                    0{idx + 1}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </main>

      <footer className="max-w-6xl w-full mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-[#71717A] border-t border-white/[0.06] pt-6">
        <span>PathForge AI</span>
        <span>Firebase Authentication · Cloud Firestore · Server-Side Gemini API</span>
      </footer>
    </div>
  );
}
