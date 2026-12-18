import { Moon, Sun } from "lucide-react";

interface TopBarProps {
  activeTab: "studio" | "history";
  onSelectTab: (tab: "studio" | "history") => void;
  savedCount: number;
  theme: "light" | "dark";
  onToggleTheme: () => void;
}

export function TopBar({
  activeTab,
  onSelectTab,
  savedCount,
  theme,
  onToggleTheme,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-[#0B0F17]/90 backdrop-blur-md">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4 sm:gap-8">
        <button
          type="button"
          onClick={() => onSelectTab("studio")}
          className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap shrink-0 hover:opacity-80 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-md"
        >
          Druto MCQ Studio
        </button>

        <nav className="flex items-center gap-5 sm:gap-7 text-sm font-medium">
          <button
            type="button"
            onClick={() => onSelectTab("studio")}
            className={`min-h-[44px] flex items-center whitespace-nowrap shrink-0 border-b-2 transition-colors ${
              activeTab === "studio"
                ? "border-emerald-600 dark:border-emerald-400 text-slate-900 dark:text-slate-50"
                : "border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
            }`}
          >
            Practice Studio
          </button>
          <button
            type="button"
            onClick={() => onSelectTab("history")}
            className={`min-h-[44px] flex items-center whitespace-nowrap shrink-0 border-b-2 transition-colors ${
              activeTab === "history"
                ? "border-emerald-600 dark:border-emerald-400 text-slate-900 dark:text-slate-50"
                : "border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
            }`}
          >
            Saved Sessions{savedCount > 0 ? ` (${savedCount})` : ""}
          </button>
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            className="min-h-[40px] min-w-[40px] px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex items-center justify-center gap-2 text-xs font-medium whitespace-nowrap shrink-0"
          >
            {theme === "dark" ? (
              <>
                <Sun className="w-4 h-4 text-amber-400" />
                <span className="hidden sm:inline">Light</span>
              </>
            ) : (
              <>
                <Moon className="w-4 h-4 text-slate-700" />
                <span className="hidden sm:inline">Dark</span>
              </>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
