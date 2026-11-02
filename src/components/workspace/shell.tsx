"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  Building2,
  ChevronDown,
  LayoutDashboard,
  Menu,
  PanelLeftClose,
  Plus,
  Search,
  ShieldCheck,
  Activity,
  Settings2,
  X,
} from "lucide-react";
import { LogoutForm } from "@/components/auth/logout-form";
import { plannedSections } from "@/lib/domain/workspace";
export type BusinessOption = {
  id: string;
  name: string;
  status: string;
  role: string;
};
export function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const dialog = ref.current;
    dialog?.showModal();
    return () => {
      dialog?.close();
      previous?.focus();
    };
  }, []);
  return (
    <dialog
      className="ws-modal"
      ref={ref}
      aria-label={title}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="ws-modal-heading">
        <strong>{title}</strong>
        <button className="ws-icon" onClick={onClose} aria-label="Close dialog">
          <X size={18} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function BusinessSwitcher({
  businesses,
  current,
}: {
  businesses: BusinessOption[];
  current?: BusinessOption;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        className="ws-switcher"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
      >
        <Building2 size={18} />
        <span>{current?.name ?? "Your businesses"}</span>
        <ChevronDown size={16} />
        <span className="sr-only">Switch business</span>
      </button>
      {open && (
        <Modal title="Switch business" onClose={() => setOpen(false)}>
          <div className="ws-option-list">
            {businesses.map((b) => (
              <Link
                onClick={() => setOpen(false)}
                key={b.id}
                href={"/app/businesses/" + b.id}
                aria-current={b.id === current?.id ? "page" : undefined}
              >
                <span>{b.name}</span>
                <small>
                  {b.role} &middot; {b.status}
                </small>
              </Link>
            ))}
            {businesses.length === 0 && <p>No businesses yet.</p>}
            <Link href="/app/businesses/new" onClick={() => setOpen(false)}>
              <Plus size={16} />
              Create a business
            </Link>
            <Link href="/app" onClick={() => setOpen(false)}>
              All businesses
            </Link>
          </div>
        </Modal>
      )}
    </>
  );
}
export function CommandMenu({
  businesses,
  current,
  onClose,
}: {
  businesses: BusinessOption[];
  current?: BusinessOption;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const router = useRouter();
  const commands = [
    { name: "All businesses", href: "/app" },
    { name: "Create a business", href: "/app/businesses/new" },
    ...businesses.map((b) => ({
      name: "Switch to " + b.name,
      href: "/app/businesses/" + b.id,
    })),
    ...(current
      ? [
          { name: "Overview", href: "/app/businesses/" + current.id },
          {
            name: "Discover",
            href: "/app/businesses/" + current.id + "/discover",
          },
          {
            name: "Blueprint",
            href: "/app/businesses/" + current.id + "/blueprint",
          },
          {
            name: "Workflows",
            href: "/app/businesses/" + current.id + "/workflows",
          },
          {
            name: "Approvals",
            href: "/app/businesses/" + current.id + "/approvals",
          },
          {
            name: "Commercial partnerships",
            href: "/app/businesses/" + current.id + "/partnerships",
          },
          {
            name: "Configurations",
            href: "/app/businesses/" + current.id + "/configurations",
          },
          {
            name: "Operations",
            href: "/app/businesses/" + current.id + "/operations",
          },
          {
            name: "Activity",
            href: "/app/businesses/" + current.id + "/activity",
          },
          {
            name: "Settings",
            href: "/app/businesses/" + current.id + "/settings",
          },
          ...Object.entries(plannedSections).map(([key, value]) => ({
            name: value.label + " - Planned",
            href: "/app/businesses/" + current.id + "/" + key,
          })),
        ]
      : []),
  ];
  const results = commands.filter((c) =>
    c.name.toLocaleLowerCase().includes(query.toLocaleLowerCase()),
  );
  return (
    <Modal title="Command menu" onClose={onClose}>
      <label className="ws-search">
        <Search size={18} />
        <span className="sr-only">Search commands and businesses</span>
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Find a business or destination..."
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              document
                .querySelector<HTMLAnchorElement>(".ws-command-results a")
                ?.focus();
            }
            if (e.key === "Enter" && results[0]) {
              onClose();
              router.push(results[0].href);
            }
          }}
        />
      </label>
      <div
        className="ws-option-list ws-command-results"
        onKeyDown={(e) => {
          if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
          const links = Array.from(e.currentTarget.querySelectorAll("a"));
          const i = links.indexOf(document.activeElement as HTMLAnchorElement);
          e.preventDefault();
          links[
            (i + (e.key === "ArrowDown" ? 1 : -1) + links.length) % links.length
          ]?.focus();
        }}
      >
        {results.map((c) => (
          <Link key={c.name + ":" + c.href} href={c.href} onClick={onClose}>
            {c.name}
            <ArrowUpRight size={14} />
          </Link>
        ))}
        {!results.length && (
          <p>No matching destinations. Try a different search.</p>
        )}
      </div>
      <p className="ws-command-help">
        Arrow keys: Navigate / Enter: Open / Esc: Close
      </p>
    </Modal>
  );
}
export function Sidebar({
  current,
  collapsed,
  onCollapse,
  onNavigate,
}: {
  current?: BusinessOption;
  collapsed: boolean;
  onCollapse: () => void;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const base = current ? "/app/businesses/" + current.id : "/app";
  return (
    <>
      <div className="ws-brand">
        <Link href="/app" aria-label="VSI workspace">
          vsi<span> / workspace</span>
        </Link>
        <button
          className="ws-icon ws-collapse"
          onClick={onCollapse}
          aria-label={collapsed ? "Expand navigation" : "Collapse navigation"}
          aria-expanded={!collapsed}
        >
          <PanelLeftClose size={18} />
        </button>
      </div>
      <nav aria-label="Workspace navigation">
        <Link
          href={base}
          title="Overview"
          aria-current={pathname === base ? "page" : undefined}
          onClick={onNavigate}
        >
          <LayoutDashboard size={18} />
          <span>Overview</span>
        </Link>
        {current && (
          <>
            <Link
              href={base + "/discover"}
              title="Discover"
              aria-current={
                pathname.startsWith(base + "/discover") ? "page" : undefined
              }
              onClick={onNavigate}
            >
              <span className="ws-nav-symbol" aria-hidden="true">
                &#9676;
              </span>
              <span>Discover</span>
            </Link>
            <Link
              href={base + "/blueprint"}
              title="Blueprint"
              aria-current={
                pathname === base + "/blueprint" ? "page" : undefined
              }
              onClick={onNavigate}
            >
              <span className="ws-nav-symbol" aria-hidden="true">
                &#9671;
              </span>
              <span>Blueprint</span>
            </Link>
            <Link
              href={base + "/workflows"}
              title="Workflows"
              aria-current={
                pathname === base + "/workflows" ? "page" : undefined
              }
              onClick={onNavigate}
            >
              <span className="ws-nav-symbol" aria-hidden="true">
                &#8644;
              </span>
              <span>Workflows</span>
            </Link>
            <Link
              href={base + "/operations"}
              title="Operations"
              aria-current={
                pathname === base + "/operations" ? "page" : undefined
              }
              onClick={onNavigate}
            >
              <Activity size={18} aria-hidden="true" />
              <span>Operations</span>
            </Link>
            <Link
              href={base + "/approvals"}
              title="Approvals"
              aria-current={
                pathname === base + "/approvals" ? "page" : undefined
              }
              onClick={onNavigate}
            >
              <ShieldCheck size={18} aria-hidden="true" />
              <span>Approvals</span>
            </Link>
            <Link
              href={base + "/partnerships"}
              title="Partnerships"
              aria-current={
                pathname.startsWith(base + "/partnerships") ? "page" : undefined
              }
              onClick={onNavigate}
            >
              <Building2 size={18} aria-hidden="true" />
              <span>Partnerships</span>
            </Link>
            <Link
              href={base + "/configurations"}
              title="Configurations"
              aria-current={
                pathname === base + "/configurations" ? "page" : undefined
              }
              onClick={onNavigate}
            >
              <span className="ws-nav-symbol" aria-hidden="true">
                &#9638;
              </span>
              <span>Configurations</span>
            </Link>
            {Object.entries(plannedSections).map(([key, value], i) => (
              <Link
                key={key}
                href={base + "/" + key}
                title={value.label + " - Planned"}
                aria-current={
                  pathname === base + "/" + key ? "page" : undefined
                }
                onClick={onNavigate}
              >
                <span className="ws-nav-symbol" aria-hidden="true">
                  {["\u25cc", "\u25c7", "\u2301", "\u229e", "\u2299"][i]}
                </span>
                <span>{value.label}</span>
                <small>Planned</small>
              </Link>
            ))}
            <div className="ws-nav-divider" />
            <Link
              href={base + "/activity"}
              title="Activity"
              aria-current={
                pathname === base + "/activity" ? "page" : undefined
              }
              onClick={onNavigate}
            >
              <Activity size={18} aria-hidden="true" />
              <span>Activity</span>
            </Link>
            <Link
              href={base + "/settings"}
              title="Settings"
              aria-current={
                pathname === base + "/settings" ? "page" : undefined
              }
              onClick={onNavigate}
            >
              <Settings2 size={18} aria-hidden="true" />
              <span>Settings</span>
            </Link>
          </>
        )}
      </nav>
      <div className="ws-rail-bottom">
        <ShieldCheck size={18} />
        <div>
          <strong>Human authority, always.</strong>
          <p>External actions disabled</p>
        </div>
      </div>
    </>
  );
}
export function Topbar({
  businesses,
  current,
  onMenu,
  onCommand,
}: {
  businesses: BusinessOption[];
  current?: BusinessOption;
  onMenu: () => void;
  onCommand: () => void;
}) {
  return (
    <header className="ws-topbar">
      <button
        className="ws-icon ws-mobile-menu"
        onClick={onMenu}
        aria-label="Open navigation"
      >
        <Menu size={20} />
      </button>
      <BusinessSwitcher businesses={businesses} current={current} />
      <div className="ws-topbar-actions">
        <button
          className="ws-command-trigger"
          onClick={onCommand}
          aria-label="Open command menu"
        >
          <Search size={16} />
          <span>Search</span>
          <kbd>Ctrl K</kbd>
        </button>
        <Link
          className="ws-icon"
          href="/app/businesses/new"
          aria-label="Create a business"
        >
          <Plus size={18} />
        </Link>
        <details className="ws-account">
          <summary aria-label="Account menu">
            You <ChevronDown size={13} />
          </summary>
          <div>
            <strong>Your account</strong>
            <p>Signed in securely</p>
            <LogoutForm />
          </div>
        </details>
      </div>
    </header>
  );
}
export function WorkspaceShell({
  businesses,
  children,
}: {
  businesses: BusinessOption[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const current = businesses.find((b) => pathname.split("/")[3] === b.id);
  const [collapsed, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [command, setCommand] = useState(false);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommand((v) => !v);
      }
    }
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, []);
  const section = pathname.split("/")[4];
  const crumb = pathname.endsWith("/new")
    ? "New business"
    : section
      ? section[0].toUpperCase() + section.slice(1)
      : current
        ? "Overview"
        : "All businesses";
  return (
    <div className={"ws-shell" + (collapsed ? " is-collapsed" : "")}>
      <aside className="ws-sidebar">
        <Sidebar
          current={current}
          collapsed={collapsed}
          onCollapse={() => setCollapsed((v) => !v)}
        />
      </aside>
      <div className="ws-main-column">
        <Topbar
          businesses={businesses}
          current={current}
          onMenu={() => setMobile(true)}
          onCommand={() => setCommand(true)}
        />
        <div className="ws-breadcrumb">
          <Link href="/app">Workspace</Link>
          <span>/</span>
          <span>{crumb}</span>
          <span className="ws-prototype">Internal prototype</span>
        </div>
        <main id="main">{children}</main>
        <footer className="ws-footer">
          <span>Ventured Super Intelligence</span>
          <span>Bounded by design. Governed by you.</span>
        </footer>
      </div>
      {mobile && (
        <Modal title="Navigation" onClose={() => setMobile(false)}>
          <Sidebar
            current={current}
            collapsed={false}
            onCollapse={() => setMobile(false)}
            onNavigate={() => setMobile(false)}
          />
        </Modal>
      )}
      {command && (
        <CommandMenu
          businesses={businesses}
          current={current}
          onClose={() => setCommand(false)}
        />
      )}
    </div>
  );
}
