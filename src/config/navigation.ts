import {
  Briefcase,
  Compass,
  FileSearch,
  GraduationCap,
  LayoutDashboard,
  LineChart,
  MessageSquareCode,
  ShieldCheck,
  Users,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  id: string;
  label: string;
  path: string;
  icon: LucideIcon;
  sectionGroup: "Workspace" | "Intelligence";
  description: string;
}

export const NAVIGATION_ITEMS: NavItem[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    path: "/",
    icon: LayoutDashboard,
    sectionGroup: "Workspace",
    description: "Unified readiness overview, active roster metrics, and module entry points.",
  },
  {
    id: "students",
    label: "Student Management",
    path: "/students",
    icon: Users,
    sectionGroup: "Workspace",
    description: "Manage student profiles, academic tracks, and target career objectives.",
  },
  {
    id: "performance",
    label: "Performance Analysis",
    path: "/performance",
    icon: LineChart,
    sectionGroup: "Intelligence",
    description: "Track academic momentum, subject mastery trends, and competency trajectories.",
  },
  {
    id: "resume",
    label: "Resume Analyzer",
    path: "/resume",
    icon: FileSearch,
    sectionGroup: "Intelligence",
    description: "Evaluate resume structure, keyword alignment, and impact clarity with Gemini.",
  },
  {
    id: "career",
    label: "Career Recommendations",
    path: "/career",
    icon: Briefcase,
    sectionGroup: "Intelligence",
    description: "Match student strengths and academic backgrounds to high-fit career paths.",
  },
  {
    id: "roadmap",
    label: "Learning Roadmap",
    path: "/roadmap",
    icon: Compass,
    sectionGroup: "Intelligence",
    description: "Build sequenced skill milestones, coursework plans, and project timelines.",
  },
  {
    id: "admission",
    label: "Admission Assistant",
    path: "/admission",
    icon: GraduationCap,
    sectionGroup: "Intelligence",
    description: "Organize target programs, application readiness, and statement reviews.",
  },
  {
    id: "interview",
    label: "Interview Coach",
    path: "/interview",
    icon: MessageSquareCode,
    sectionGroup: "Intelligence",
    description: "Prepare for technical and behavioral interviews with structured feedback.",
  },
  {
    id: "career-trust",
    label: "Career Trust & Simulation",
    path: "/career-trust",
    icon: ShieldCheck,
    sectionGroup: "Intelligence",
    description: "Verify skill proof passports and run real-time What-If career simulations.",
  },
];

export const VALIDATION_LIMITS = {
  DISPLAY_NAME_MAX: 100,
  EMAIL_MAX: 160,
  INSTITUTION_MAX: 120,
  STUDENT_NAME_MAX: 120,
  MAJOR_MAX: 120,
  TARGET_GOAL_MAX: 240,
  ASSESSMENT_NOTES_MAX: 500,
  SESSION_TITLE_MAX: 160,
  SESSION_SUMMARY_MAX: 4000,
} as const;
