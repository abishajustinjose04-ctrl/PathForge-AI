import { ChevronRight, Menu, UserPlus } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { NAVIGATION_ITEMS } from "../../config/navigation";
import { useAuth } from "../../contexts/AuthContext";
import { useNotifications } from "../../contexts/NotificationContext";
import { useStudents } from "../../contexts/StudentsContext";

interface TopBarProps {
  onOpenMobileMenu: () => void;
}

export function TopBar({ onOpenMobileMenu }: TopBarProps) {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const { notifyInfo } = useNotifications();
  const { students, selectedStudentId, setSelectedStudentId } = useStudents();

  const currentNav =
    NAVIGATION_ITEMS.find((item) => item.path === pathname) ?? NAVIGATION_ITEMS[0];

  const initials = (user?.displayName || user?.email || "PF")
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <header className="sticky top-0 z-30 h-16 bg-[#0E0E12]/90 backdrop-blur-md border-b border-white/[0.08] px-4 sm:px-8 flex items-center justify-between gap-6">
      {/* Zone 1: Menu toggle & Breadcrumb trail */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden p-2 -ml-2 rounded-lg text-[#A1A1AA] hover:text-[#F4F4F6] hover:bg-white/[0.06] transition-colors cursor-pointer shrink-0"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 text-sm min-w-0">
          <Link
            to="/"
            className="text-[#71717A] hover:text-[#F4F4F6] transition-colors whitespace-nowrap shrink-0 hidden sm:inline"
          >
            PathForge AI
          </Link>
          <ChevronRight className="w-3.5 h-3.5 text-[#52525B] shrink-0 hidden sm:inline" />
          <span className="font-medium text-[#F4F4F6] truncate">{currentNav.label}</span>
        </div>
      </div>

      {/* Zone 2 & 3: Active Student Context & Primary Action */}
      <div className="flex items-center gap-3 shrink-0">
        {students.length > 0 && (
          <label className="hidden md:flex items-center gap-2">
            <span className="sr-only">Active student profile</span>
            <select
              value={selectedStudentId ?? ""}
              onChange={(e) => {
                const nextId = e.target.value || null;
                setSelectedStudentId(nextId);
                const chosen = students.find((s) => s.id === nextId);
                if (chosen) {
                  notifyInfo(
                    `Switched active workspace student to ${chosen.fullName}.`,
                    "Active Student",
                    "active-student"
                  );
                }
              }}
              className="bg-[#15151C] border border-white/[0.1] rounded-lg px-3 py-1.5 text-xs font-medium text-[#F4F4F6] focus:outline-none focus:border-[#7C3AED] max-w-[200px] truncate cursor-pointer"
            >
              {students.map((student) => (
                <option key={student.id} value={student.id}>
                  {student.fullName}
                </option>
              ))}
            </select>
          </label>
        )}

        <Link
          to="/students"
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
        >
          <UserPlus className="w-3.5 h-3.5" />
          <span>Students</span>
        </Link>

        {user && (
          <div
            className="w-8 h-8 rounded-full bg-[#1C1C26] border border-white/[0.12] overflow-hidden flex items-center justify-center shrink-0"
            title={user.displayName || user.email || "Account"}
          >
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName || "User avatar"}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-xs font-semibold text-[#D4AF37]">{initials}</span>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
