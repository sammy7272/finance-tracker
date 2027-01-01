import { useEffect } from "react";
import { Link, Router, useLocation } from "wouter";
import { Dock, defaultDate } from "./components/Dock";
import { EntrySheetProvider, useEntrySheet } from "./components/EntrySheet";
import { Settings } from "./components/Settings";
import { SignIn } from "./components/SignIn";
import { Toasts } from "./components/Toasts";
import { Wordmark } from "./components/Wordmark";
import { MoneyProvider } from "./lib/money";
import { aroundNav, routeOf } from "./lib/navigation";
import { useSignedOut } from "./lib/session";
import { BudgetPage } from "./pages/BudgetPage";
import { EntriesPage } from "./pages/EntriesPage";
import { MonthPage } from "./pages/MonthPage";
import { YearPage } from "./pages/YearPage";

export function App() {
  if (useSignedOut()) return <SignIn />;
  return (
    <Router aroundNav={aroundNav}>
      <MoneyProvider>
        <EntrySheetProvider>
          <div className="dust" />
          <a href="#main" className="skip">Skip to content</a>
          <header className="shell flex items-center justify-between pt-6 pb-8">
            <Link href="/" className="wordmark" aria-label="Silt, this month">
              <Wordmark />
              Silt
            </Link>
            <Settings />
          </header>
          <main id="main" className="shell pb-52">
            <Page />
          </main>
          <Shortcuts />
          <Dock />
          <Toasts />
        </EntrySheetProvider>
      </MoneyProvider>
    </Router>
  );
}

/** One component per page rather than one per address, so changing month morphs the jar instead of starting over. */
function Page() {
  const [path] = useLocation();
  const { page, month, year } = routeOf(path);
  switch (page) {
    case "month":
      return <MonthPage month={month} />;
    case "entries":
      return <EntriesPage />;
    case "year":
      return <YearPage year={year} />;
    case "budget":
      return <BudgetPage month={month} />;
    default:
      return (
        <div className="glass mx-auto max-w-xl p-8">
          <h1 className="text-h2" tabIndex={-1}>There is no page here</h1>
          <p className="mt-2"><Link href="/" className="link">Go to this month</Link></p>
        </div>
      );
  }
}

const TYPING = "textarea, select, input:not([type=checkbox], [type=radio])";

/** N adds an expense and / jumps to search, unless someone is typing. */
function Shortcuts() {
  const [path, go] = useLocation();
  const { add } = useEntrySheet();
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (event.ctrlKey || event.metaKey || event.altKey || target.closest(TYPING) || document.querySelector("dialog[open]")) return;
      if (event.key.toLowerCase() === "n") {
        event.preventDefault();
        add({ date: defaultDate(path) });
      } else if (event.key === "/") {
        event.preventDefault();
        document.querySelector<HTMLElement>(".pop:popover-open")?.hidePopover();
        if (routeOf(path).page === "entries") document.getElementById("search")?.focus();
        else go("/entries", { state: { focus: "#search" } });
      }
    };
    document.addEventListener("keydown", press);
    return () => document.removeEventListener("keydown", press);
  }, [add, go, path]);
  return null;
}
