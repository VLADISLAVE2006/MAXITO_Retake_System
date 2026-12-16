import { Badge, theme } from "antd";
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
  },
  { label: "Сервисы", Icon: LayoutGrid },
  { label: "Мои пересдачи", Icon: GraduationCap, to: retakesPath ?? "/retakes" },
];

const mobile = window.matchMedia("(max-width: 1095px)");

function subscribe(onChange: () => void) {
  mobile.addEventListener("change", onChange);
  return () => mobile.removeEventListener("change", onChange);
}

function BottomBar({ retakesPath, unread }: { retakesPath: string; unread: boolean }) {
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
  const { pathname } = useLocation();
  const unread = useUnreadNotifications(!!student && pathname !== "/notifications");
  if (isMobile) return retakesPath ? <BottomBar retakesPath={retakesPath} unread={unread} /> : null;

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
            aria-description={unread ? "Есть непрочитанные уведомления" : undefined}
            style={{ "--profile-link-hover": token.colorLinkHover } as CSSProperties}
          >
            <Badge dot={unread} color={token.colorPrimary}>
              <UserRound size={14} aria-hidden="true" />
            </Badge>
            <span>{student}</span>
          </NavLink>
        )}
      </div>
    </header>
  );
}
