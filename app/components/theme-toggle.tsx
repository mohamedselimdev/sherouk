import { useEffect, useState, useSyncExternalStore } from "react";
import { useRouteLoaderData } from "react-router";
import { Moon, Sun } from "lucide-react";
import { THEME_COOKIE, THEMES, type Theme } from "~/lib/theme";
import { useT } from "~/i18n/context";
import type { loader as rootLoader } from "~/root";

const ICONS = { light: Sun, dark: Moon } as const;

function applyTheme(theme: Theme) {
  const resolved =
    theme === "system" ? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light") : theme;
  document.documentElement.dataset.theme = resolved;
  document.cookie = `${THEME_COOKIE}=${theme}; Path=/; Max-Age=31536000; SameSite=Lax`;
}

export function ThemeToggle() {
  const { t } = useT();
  const root = useRouteLoaderData<typeof rootLoader>("root");
  const [theme, setTheme] = useState<Theme>(root?.theme ?? "system");

  // Visitors who never picked follow the device; show which of the two that resolves to.
  useEffect(() => {
    if (theme !== "system") return;
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => applyTheme("system");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [theme]);
  const prefersDark = useSyncExternalStore(
    (cb) => {
      const mq = matchMedia("(prefers-color-scheme: dark)");
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => matchMedia("(prefers-color-scheme: dark)").matches,
    () => null,
  );
  const resolved = prefersDark === null ? null : prefersDark ? "dark" : "light";

  return (
    <div role="group" aria-label={t.actions.theme} className="flex h-10 items-center gap-0.5 rounded-full border border-sand p-1">
      {THEMES.filter((v): v is "light" | "dark" => v !== "system").map((value) => {
        const Icon = ICONS[value];
        const active = (theme === "system" ? resolved : theme) === value;
        return (
          <button
            key={value}
            type="button"
            aria-pressed={active}
            aria-label={t.theme[value]}
            title={t.theme[value]}
            onClick={() => {
              setTheme(value);
              applyTheme(value);
            }}
            className={`grid size-8 place-items-center rounded-full transition ${
              active ? "bg-brown text-surface" : "text-muted hover:bg-panel hover:text-current"
            }`}
          >
            <Icon className="size-4" aria-hidden />
          </button>
        );
      })}
    </div>
  );
}
