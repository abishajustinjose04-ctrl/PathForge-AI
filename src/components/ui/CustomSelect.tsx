import { Check, ChevronDown, Search, X, type LucideIcon } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";

export interface CustomSelectOption {
  value: string;
  label: string;
  description?: string;
  badge?: string;
  keywords?: string[];
  disabled?: boolean;
}

interface CustomSelectProps {
  id?: string;
  ariaLabel?: string;
  labelledBy?: string;
  value: string;
  options: CustomSelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  clearable?: boolean;
  clearLabel?: string;
  disabled?: boolean;
  hasError?: boolean;
  errorMessage?: string;
  size?: "sm" | "md";
  align?: "left" | "right";
  className?: string;
  panelClassName?: string;
  leadingIcon?: LucideIcon;
}

export function CustomSelect({
  id,
  ariaLabel,
  labelledBy,
  value,
  options,
  onChange,
  placeholder = "Select an option...",
  searchable = false,
  searchPlaceholder = "Search options...",
  clearable = false,
  clearLabel = "Clear selection",
  disabled = false,
  hasError = false,
  errorMessage,
  size = "md",
  align = "left",
  className = "",
  panelClassName = "",
  leadingIcon: LeadingIcon,
}: CustomSelectProps) {
  const generatedId = useId();
  const triggerId = id ?? `pf-select-${generatedId}`;
  const listboxId = `${triggerId}-listbox`;
  const errorId = `${triggerId}-error`;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const [open, setOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState<number>(0);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) ?? null,
    [options, value]
  );

  const filteredOptions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return options;
    return options.filter((opt) => {
      if (opt.label.toLowerCase().includes(q)) return true;
      if (opt.description?.toLowerCase().includes(q)) return true;
      if (opt.badge?.toLowerCase().includes(q)) return true;
      if (opt.keywords?.some((kw) => kw.toLowerCase().includes(q))) return true;
      return false;
    });
  }, [options, searchQuery]);

  const closeMenu = useCallback((restoreFocus = false) => {
    setOpen(false);
    setSearchQuery("");
    if (restoreFocus) {
      requestAnimationFrame(() => {
        triggerRef.current?.focus();
      });
    }
  }, []);

  const openMenu = useCallback(() => {
    if (disabled) return;
    const selectedIdx = options.findIndex((opt) => opt.value === value && !opt.disabled);
    const firstEnabledIdx = options.findIndex((opt) => !opt.disabled);
    setHighlightedIndex(selectedIdx >= 0 ? selectedIdx : Math.max(0, firstEnabledIdx));
    setSearchQuery("");
    setOpen(true);
  }, [disabled, options, value]);

  const selectOption = useCallback(
    (option: CustomSelectOption) => {
      if (option.disabled) return;
      onChange(option.value);
      closeMenu(true);
    },
    [onChange, closeMenu]
  );

  // Focus search input when searchable panel opens
  useEffect(() => {
    if (!open || !searchable) return;
    const frame = requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [open, searchable]);

  // Sync highlightedIndex when opening, searching, or selection changes
  useEffect(() => {
    if (!open) return;
    if (filteredOptions.length === 0) {
      setHighlightedIndex(-1);
      return;
    }
    const selectedIdx = filteredOptions.findIndex(
      (opt) => opt.value === value && !opt.disabled
    );
    if (selectedIdx >= 0) {
      setHighlightedIndex(selectedIdx);
    } else {
      const firstEnabled = filteredOptions.findIndex((opt) => !opt.disabled);
      setHighlightedIndex(firstEnabled);
    }
  }, [open, searchQuery, value, filteredOptions]);

  // Scroll highlighted option into view during keyboard navigation
  useEffect(() => {
    if (!open || highlightedIndex < 0) return;
    optionRefs.current[highlightedIndex]?.scrollIntoView({ block: "nearest" });
  }, [open, highlightedIndex]);

  // Dismiss on outside click or Escape key anywhere
  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (target && containerRef.current && !containerRef.current.contains(target)) {
        closeMenu(false);
      }
    };

    const handleDocumentKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeMenu(true);
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleDocumentKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleDocumentKeyDown);
    };
  }, [open, closeMenu]);

  const moveHighlight = useCallback(
    (delta: 1 | -1) => {
      if (filteredOptions.length === 0) return;
      let next = highlightedIndex < 0 ? 0 : highlightedIndex;
      for (let step = 0; step < filteredOptions.length; step++) {
        next = (next + delta + filteredOptions.length) % filteredOptions.length;
        if (!filteredOptions[next]?.disabled) {
          setHighlightedIndex(next);
          return;
        }
      }
    },
    [filteredOptions, highlightedIndex]
  );

  const jumpHighlight = useCallback(
    (toEnd: boolean) => {
      if (filteredOptions.length === 0) return;
      const indices = toEnd
        ? [...filteredOptions.keys()].reverse()
        : [...filteredOptions.keys()];
      const targetIdx = indices.find((idx) => !filteredOptions[idx]?.disabled);
      if (targetIdx !== undefined) {
        setHighlightedIndex(targetIdx);
      }
    },
    [filteredOptions]
  );

  const handleSharedNavigationKey = useCallback(
    (event: KeyboardEvent<HTMLElement>, fromSearchInput: boolean) => {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        if (!open) {
          openMenu();
        } else {
          moveHighlight(1);
        }
        return;
      }

      if (event.key === "ArrowUp") {
        event.preventDefault();
        if (!open) {
          openMenu();
        } else {
          moveHighlight(-1);
        }
        return;
      }

      if (event.key === "Home" && open && !fromSearchInput) {
        event.preventDefault();
        jumpHighlight(false);
        return;
      }

      if (event.key === "End" && open && !fromSearchInput) {
        event.preventDefault();
        jumpHighlight(true);
        return;
      }

      if (event.key === "Enter") {
        event.preventDefault();
        if (!open) {
          openMenu();
        } else if (highlightedIndex >= 0 && filteredOptions[highlightedIndex]) {
          selectOption(filteredOptions[highlightedIndex]);
        }
        return;
      }

      if (event.key === " " && !fromSearchInput) {
        event.preventDefault();
        if (!open) {
          openMenu();
        } else if (highlightedIndex >= 0 && filteredOptions[highlightedIndex]) {
          selectOption(filteredOptions[highlightedIndex]);
        }
        return;
      }

      if (event.key === "Tab" && open) {
        closeMenu(false);
      }
    },
    [
      open,
      openMenu,
      moveHighlight,
      jumpHighlight,
      highlightedIndex,
      filteredOptions,
      selectOption,
      closeMenu,
    ]
  );

  const activeDescendantId =
    open && highlightedIndex >= 0 && filteredOptions[highlightedIndex]
      ? `${listboxId}-opt-${highlightedIndex}`
      : undefined;

  const sizeClasses =
    size === "sm" ? "px-3 py-1.5 text-xs gap-2" : "px-3.5 py-2.5 text-sm gap-2.5";

  const showClear = Boolean(clearable && !disabled && value !== "");
  const invalidState = Boolean(hasError || errorMessage);

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <div className="relative flex items-center">
        <button
          ref={triggerRef}
          id={triggerId}
          type="button"
          disabled={disabled}
          role="combobox"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-activedescendant={activeDescendantId}
          aria-label={ariaLabel}
          aria-labelledby={labelledBy}
          aria-invalid={invalidState || undefined}
          aria-describedby={errorMessage ? errorId : undefined}
          onClick={() => {
            if (open) {
              closeMenu(false);
            } else {
              openMenu();
            }
          }}
          onKeyDown={(e) => handleSharedNavigationKey(e, false)}
          className={`w-full flex items-center justify-between rounded-lg border text-left transition-all duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${sizeClasses} ${
            showClear ? "pr-14" : ""
          } ${
            invalidState
              ? "bg-[#14141C] border-red-500/70 ring-2 ring-red-500/20"
              : open
                ? "bg-[#14141C] border-[#7C3AED] ring-2 ring-[#7C3AED]/25 shadow-[0_0_0_1px_rgba(124,58,237,0.3)]"
                : "bg-[#0E0E12] border-white/[0.11] hover:border-white/[0.22] hover:bg-[#14141C] focus:outline-none focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/20"
          }`}
        >
          <span className="flex items-center gap-2 min-w-0 flex-1">
            {LeadingIcon && (
              <LeadingIcon
                className={`shrink-0 ${
                  size === "sm" ? "w-3.5 h-3.5" : "w-4 h-4"
                } ${open ? "text-[#A78BFA]" : "text-[#D4AF37]"}`}
              />
            )}
            <span
              className={`truncate font-medium ${
                selectedOption ? "text-[#F4F4F6]" : "text-[#71717A]"
              }`}
            >
              {selectedOption ? selectedOption.label : placeholder}
            </span>
            {selectedOption?.badge && (
              <span className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded bg-[#D4AF37]/12 border border-[#D4AF37]/30 text-[10px] font-medium text-[#E5C158] whitespace-nowrap shrink-0">
                {selectedOption.badge}
              </span>
            )}
          </span>

          {!showClear && (
            <ChevronDown
              className={`shrink-0 transition-transform duration-150 ${
                size === "sm" ? "w-3.5 h-3.5" : "w-4 h-4"
              } ${open ? "rotate-180 text-[#A78BFA]" : "text-[#A1A1AA]"}`}
            />
          )}
        </button>

        {showClear && (
          <div className="absolute right-2.5 flex items-center gap-1">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChange("");
                closeMenu(true);
              }}
              aria-label={clearLabel}
              className="p-0.5 rounded text-[#71717A] hover:text-[#F4F4F6] hover:bg-white/[0.08] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
            <ChevronDown
              className={`pointer-events-none shrink-0 transition-transform duration-150 ${
                size === "sm" ? "w-3.5 h-3.5" : "w-4 h-4"
              } ${open ? "rotate-180 text-[#A78BFA]" : "text-[#A1A1AA]"}`}
            />
          </div>
        )}
      </div>

      {errorMessage && (
        <p id={errorId} className="mt-1 text-[11px] text-red-400">
          {errorMessage}
        </p>
      )}

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.985 }}
            transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
            className={`absolute z-[70] mt-2 w-full min-w-[220px] max-w-[calc(100vw-2rem)] rounded-xl bg-[#15151C] border border-white/[0.12] shadow-[0_20px_50px_rgba(0,0,0,0.72)] overflow-hidden ${
              align === "right" ? "right-0" : "left-0"
            } ${panelClassName}`}
          >
            <div className="h-[2px] w-full bg-gradient-to-r from-[#7C3AED]/80 via-[#A78BFA]/60 to-[#D4AF37]/75" />

            {searchable && (
              <div className="p-2 border-b border-white/[0.08] bg-[#111117]">
                <div className="relative flex items-center">
                  <Search className="w-3.5 h-3.5 text-[#71717A] absolute left-2.5 pointer-events-none" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => handleSharedNavigationKey(e, true)}
                    placeholder={searchPlaceholder}
                    aria-label={searchPlaceholder}
                    className="w-full bg-[#0E0E12] border border-white/[0.1] rounded-lg pl-8 pr-7 py-1.5 text-xs text-[#F4F4F6] placeholder:text-[#71717A] focus:outline-none focus:border-[#7C3AED]"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery("");
                        searchInputRef.current?.focus();
                      }}
                      aria-label="Clear search"
                      className="absolute right-2 p-0.5 text-[#71717A] hover:text-[#F4F4F6] cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            )}

            <div
              id={listboxId}
              role="listbox"
              aria-labelledby={labelledBy}
              aria-label={ariaLabel}
              className="max-h-64 overflow-y-auto p-1.5 space-y-0.5"
            >
              {filteredOptions.length === 0 ? (
                <div className="px-3 py-5 text-center text-xs text-[#71717A]">
                  No matching options found.
                </div>
              ) : (
                filteredOptions.map((opt, idx) => {
                  const isSelected = opt.value === value;
                  const isHighlighted = idx === highlightedIndex;
                  return (
                    <button
                      key={opt.value}
                      ref={(el) => {
                        optionRefs.current[idx] = el;
                      }}
                      id={`${listboxId}-opt-${idx}`}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      disabled={opt.disabled}
                      onMouseEnter={() => {
                        if (!opt.disabled) setHighlightedIndex(idx);
                      }}
                      onClick={() => selectOption(opt)}
                      className={`w-full flex items-start justify-between gap-2.5 px-3 py-2 rounded-lg text-left transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                        isSelected
                          ? "bg-[#7C3AED]/18 text-[#F4F4F6] border border-[#7C3AED]/40"
                          : isHighlighted
                            ? "bg-white/[0.06] text-[#F4F4F6] border border-transparent"
                            : "text-[#E4E4E7] hover:bg-white/[0.05] border border-transparent"
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`text-xs sm:text-sm leading-snug ${
                              isSelected ? "font-semibold text-white" : "font-medium"
                            }`}
                          >
                            {opt.label}
                          </span>
                          {opt.badge && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-[#D4AF37]/12 border border-[#D4AF37]/30 text-[10px] font-medium text-[#E5C158] whitespace-nowrap">
                              {opt.badge}
                            </span>
                          )}
                        </div>
                        {opt.description && (
                          <p className="text-[11px] text-[#71717A] line-clamp-2 leading-relaxed">
                            {opt.description}
                          </p>
                        )}
                      </div>

                      <span className="mt-0.5 w-4 h-4 flex items-center justify-center shrink-0">
                        {isSelected && <Check className="w-3.5 h-3.5 text-[#A78BFA]" />}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
