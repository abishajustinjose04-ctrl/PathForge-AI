import { useEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { AppShell } from "./components/layout/AppShell";
import { AuthGateView } from "./components/ui/AuthGateView";
import { ErrorBoundary } from "./components/ui/ErrorBoundary";
import { LoadingState } from "./components/ui/LoadingState";
import { SmokeCursor } from "./components/ui/SmokeCursor";
import { ToastContainer } from "./components/ui/ToastContainer";
import { AdmissionAssistantProvider } from "./contexts/AdmissionAssistantContext";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import { AssessmentsProvider } from "./contexts/AssessmentsContext";
import { CareerRecommendationsProvider } from "./contexts/CareerRecommendationsContext";
import { InterviewProvider } from "./contexts/InterviewContext";
import { LearningRoadmapsProvider } from "./contexts/LearningRoadmapsContext";
import { NotificationProvider } from "./contexts/NotificationContext";
import { ResumeAnalysesProvider } from "./contexts/ResumeAnalysesContext";
import { StudentsProvider } from "./contexts/StudentsContext";
import { AdmissionAssistantPage } from "./pages/AdmissionAssistantPage";
import { CareerRecommendationsPage } from "./pages/CareerRecommendationsPage";
import { CareerTrustPage } from "./pages/CareerTrustPage";
import { DashboardPage } from "./pages/DashboardPage";
import { InterviewCoachPage } from "./pages/InterviewCoachPage";
import { LearningRoadmapPage } from "./pages/LearningRoadmapPage";
import { PerformancePage } from "./pages/PerformancePage";
import { ResumeAnalyzerPage } from "./pages/ResumeAnalyzerPage";
import { StudentsPage } from "./pages/StudentsPage";

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [pathname]);
  return null;
}

function AppRoutes() {
  const { authReady, user } = useAuth();

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#0E0E12] flex items-center justify-center p-6">
        <div className="w-full max-w-lg space-y-4">
          <div className="flex items-center justify-between">
            <span className="font-display text-lg font-semibold text-[#F4F4F6]">
              PathForge AI
            </span>
            <span className="text-xs text-[#71717A]">Initializing session</span>
          </div>
          <LoadingState rows={3} label="Initializing PathForge AI authentication..." />
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthGateView />;
  }

  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/students" element={<StudentsPage />} />
        <Route path="/performance" element={<PerformancePage />} />
        <Route path="/resume" element={<ResumeAnalyzerPage />} />
        <Route path="/career" element={<CareerRecommendationsPage />} />
        <Route path="/career-trust" element={<CareerTrustPage />} />
        <Route path="/roadmap" element={<LearningRoadmapPage />} />
        <Route path="/admission" element={<AdmissionAssistantPage />} />
        <Route path="/interview" element={<InterviewCoachPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <NotificationProvider>
        <AuthProvider>
          <StudentsProvider>
            <AssessmentsProvider>
              <ResumeAnalysesProvider>
                <CareerRecommendationsProvider>
                  <LearningRoadmapsProvider>
                    <AdmissionAssistantProvider>
                      <InterviewProvider>
                        <BrowserRouter>
                          <ScrollToTop />
                          <AppRoutes />
                        </BrowserRouter>
                        <SmokeCursor />
                        <ToastContainer />
                      </InterviewProvider>
                    </AdmissionAssistantProvider>
                  </LearningRoadmapsProvider>
                </CareerRecommendationsProvider>
              </ResumeAnalysesProvider>
            </AssessmentsProvider>
          </StudentsProvider>
        </AuthProvider>
      </NotificationProvider>
    </ErrorBoundary>
  );
}

