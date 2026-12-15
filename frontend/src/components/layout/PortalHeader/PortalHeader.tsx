import { theme } from "antd";
import { useSyncExternalStore, type CSSProperties } from "react";
import { BookMarked, GraduationCap, LayoutGrid, UserRound } from "lucide-react";
import { useUnreadNotifications } from "@/pages/ProfilePage/useUnreadNotifications";
import { NavLink, useLocation } from "react-router";
import crest from "@/assets/mirea-crest.png";
import "./PortalHeader.scss";

const sections = (retakesPath?: string) => [
  {
    label: "Мои занятия",
    Icon: BookMarked,
    to: retakesPath && retakesPath !== "/admin/retakes" ? "/calendar" : undefined,
  },
  { label: "Сервисы", Icon: LayoutGrid },
  { label: "Мои пересдачи", Icon: GraduationCap, to: retakesPath ?? "/retakes" },
];

const mobile = window.matchMedia("(max-width: 1095px)");

function subscribe(onChange: () => void) {
  mobile.addEventListener("change", onChange);
  return () => mobile.removeEventListener("change", onChange);
}

function BottomBar({ retakesPath }: { retakesPath: string }) {
  const { pathname } = useLocation();
  const student = retakesPath === "/retakes";
  const showBadge = student && pathname !== "/notifications";
  const unread = useUnreadNotifications(showBadge) && showBadge;

  return (
    <nav className="bottom-bar" aria-label="Разделы портала">
      {sections(retakesPath).map(({ label, Icon, to }) =>
        to ? (
          <NavLink key={label} to={to} aria-label={label}>
            <Icon aria-hidden="true" />
          </NavLink>
        ) : (
          <span key={label} role="img" aria-label={label}>
            <Icon aria-hidden="true" />
          </span>
        ),
      )}
      <NavLink
        to="/profile"
        aria-label={unread ? "Профиль, есть непрочитанные уведомления" : "Профиль"}
      >
        <UserRound aria-hidden="true" />
        {unread && <span className="unread-dot" />}
      </NavLink>
    </nav>
  );
}

export function PortalHeader({ student, retakesPath }: { student?: string; retakesPath?: string }) {
  const { token } = theme.useToken();
  const isMobile = useSyncExternalStore(subscribe, () => mobile.matches);
  if (isMobile) return retakesPath ? <BottomBar retakesPath={retakesPath} /> : null;

  return (
    <header className="portal-header">
      <div className="shell header-layout">
        <h1 className="brand">
          <img src={crest} alt="" width={32} height={32} />
          Пульс РТУ МИРЭА
        </h1>
        <nav className="portal-nav" aria-label="Разделы портала">
          {sections(retakesPath).map(({ label, Icon, to }) => {
            const content = (
              <>
                <Icon size={14} aria-hidden="true" />
                {label}
              </>
            );
            return to ? (
              <NavLink
                className={({ isActive }) => (isActive ? "nav-item nav-current" : "nav-item")}
                to={to}
                key={label}
              >
                {content}
              </NavLink>
            ) : (
              <span className="nav-item" key={label}>
                {content}
              </span>
            );
          })}
        </nav>
        {student && (
          <NavLink
            className="profile"
            to="/profile"
            style={{ "--profile-link-hover": token.colorLinkHover } as CSSProperties}
          >
            <UserRound size={14} aria-hidden="true" />
            <span>{student}</span>
          </NavLink>
        )}
      </div>
    </header>
  );
}
