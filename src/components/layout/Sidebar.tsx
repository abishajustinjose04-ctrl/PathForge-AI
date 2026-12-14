import { LogOut, X } from "lucide-react";
import { NavLink } from "react-router-dom";
import { NAVIGATION_ITEMS } from "../../config/navigation";
import { useAuth } from "../../contexts/AuthContext";

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({ mobileOpen, onCloseMobile }: SidebarProps) {
  const { user, signOutUser, authBusy } = useAuth();

  const workspaceItems = NAVIGATION_ITEMS.filter((item) => item.sectionGroup === "Workspace");
  const intelligenceItems = NAVIGATION_ITEMS.filter(
    (item) => item.sectionGroup === "Intelligence"
  );

  const renderNavGroup = (heading: string, items: typeof NAVIGATION_ITEMS) => (
    <div className="space-y-1">
      <p className="px-3 pb-1.5 text-xs font-medium text-[#71717A]">{heading}</p>
      <nav aria-label={heading} className="space-y-0.5">
        {items.map((item) => {
          const Icon = item.icon;
          const isCareerTrust = item.id === "career-trust";
          return (
            <NavLink
              key={item.id}
              to={item.path}
              end={item.path === "/"}
              onClick={onCloseMobile}
              className={({ isActive }) =>
                `flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  isCareerTrust
                    ? isActive
                      ? "bg-[#D4AF37]/20 text-[#F4F4F6] border border-[#D4AF37] shadow-[0_0_15px_rgba(212,175,55,0.2)]"
                      : "bg-[#D4AF37]/10 text-[#E5C158] border border-[#D4AF37]/50 hover:bg-[#D4AF37]/15 shadow-[0_0_10px_rgba(212,175,55,0.12)]"
                    : isActive
                      ? "bg-[#7C3AED]/15 text-[#F4F4F6] border border-[#7C3AED]/30"
                      : "text-[#A1A1AA] hover:text-[#F4F4F6] hover:bg-white/[0.04] border border-transparent"
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isCareerTrust ? "text-[#D4AF37]" : isActive ? "text-[#D4AF37]" : "text-[#71717A]"
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </div>
                  {isCareerTrust && (
                    <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-[#D4AF37]/25 text-[#E5C158] border border-[#D4AF37]/40 shrink-0">
                      Trust
                    </span>
                  )}
                </>
              )}
            </NavLink>
          );
        })}
      </nav>
    </div>
  );

  const sidebarContent = (
    <div className="h-full flex flex-col bg-[#121218] border-r border-white/[0.08] w-[264px]">
      {/* Brand Lockup */}
      <div className="px-5 py-5 border-b border-white/[0.08] flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#1A1A24] border border-white/[0.1] flex items-center justify-center shrink-0">
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" aria-hidden="true">
              <path
                d="M4 17L10 6L15 13L20 5"
                stroke="#8B5CF6"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="20" cy="5" r="2" fill="#D4AF37" />
            </svg>
          </div>
          <div className="min-w-0">
            <span className="font-display text-base font-semibold tracking-tight text-[#F4F4F6] block truncate">
              PathForge AI
            </span>
            <span className="text-[11px] text-[#71717A] block truncate">
              Potential to Readiness
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 rounded-lg text-[#A1A1AA] hover:text-[#F4F4F6] hover:bg-white/[0.06] transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Navigation Links */}
      <div className="flex-1 overflow-y-auto sidebar-scroll px-3 py-5 space-y-6">
        {renderNavGroup("Workspace", workspaceItems)}
        {renderNavGroup("Intelligence Suite", intelligenceItems)}
      </div>

      {/* Account Footer */}
      {user && (
        <div className="p-3 border-t border-white/[0.08]">
          <div className="px-3 py-2.5 rounded-lg bg-[#16161F] border border-white/[0.06] flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#F4F4F6] truncate">
                {user.displayName || "Signed In"}
              </p>
              <p className="text-[11px] text-[#71717A] truncate">{user.email}</p>
            </div>
            <button
              type="button"
              disabled={authBusy}
              onClick={() => void signOutUser()}
              title="Sign out"
              aria-label="Sign out"
              className="p-2 rounded-lg text-[#A1A1AA] hover:text-[#F4F4F6] hover:bg-white/[0.06] transition-colors cursor-pointer shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop Permanent Sidebar */}
      <aside className="hidden lg:block shrink-0 h-screen sticky top-0">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}
