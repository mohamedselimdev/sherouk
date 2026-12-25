import { useId, useState } from "react";
import { NavLink, useNavigate } from "react-router";
import { Search, type LucideIcon } from "lucide-react";
import { useT } from "~/i18n/context";

export type NavItem = { label: string; to: string; icon: LucideIcon; end?: boolean };
export type NavGroup = { label: string; items: NavItem[] };

export function AdminNav({ groups }: { groups: NavGroup[] }) {
  const { a } = useT();
  const navigate = useNavigate();
  const id = useId();
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const shown = groups
    .map((g) => ({ ...g, items: g.items.filter((i) => i.label.toLowerCase().includes(needle)) }))
    .filter((g) => g.items.length > 0);

  return (
    <>
      <label htmlFor={`${id}-q`} className="sr-only">
        {a.shell.search}
      </label>
      <div className="relative">
        <Search
          className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted"
          aria-hidden
        />
        <input
          id={`${id}-q`}
          type="search"
          value={query}
          placeholder={a.shell.search}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && needle && shown[0]) {
              setQuery("");
              void navigate(shown[0].items[0]!.to);
            } else if (e.key === "Escape" && query) {
              e.preventDefault();
              setQuery("");
            }
          }}
          className="min-h-11 w-full rounded-full bg-white/80 pe-3 ps-9 text-sm text-fg"
        />
      </div>
      {shown.length === 0 ? <p className="px-3 py-3 text-sm text-muted">{a.shell.noResults}</p> : null}
      {shown.map((group, n) => (
        <div key={group.label}>
          <p id={`${id}-g${n}`} className="px-3 pb-1 pt-3 text-xs font-semibold text-muted">
            {group.label}
          </p>
          <ul aria-labelledby={`${id}-g${n}`} className="grid gap-1">
            {group.items.map(({ label, to, icon: Icon, end }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  end={end}
                  className={({ isActive }) =>
                    `lg-press flex min-h-11 items-center gap-3 rounded-full px-4 text-sm ${isActive ? "bg-gold font-bold text-fg shadow-sm" : "text-fg hover:bg-fg/5"}`
                  }
                >
                  <Icon className="size-5 shrink-0" aria-hidden />
                  {label}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </>
  );
}
