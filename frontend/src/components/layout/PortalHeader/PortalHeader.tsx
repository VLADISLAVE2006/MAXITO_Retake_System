import { BookMarked, GraduationCap, LayoutGrid, LogOut, Map, UserRound } from "lucide-react";
import { NavLink } from "react-router";
import crest from "@/assets/mirea-crest.png";
import "./PortalHeader.scss";

const sections = [
  { label: "Мои занятия", Icon: BookMarked },
  { label: "Мои пересдачи", Icon: GraduationCap, to: "/retakes" },
  { label: "Сервисы", Icon: LayoutGrid },
  { label: "Карта", Icon: Map },
];

export function PortalHeader({
  student,
  teacher,
  onLogout,
}: {
  student?: string;
  teacher: boolean;
  onLogout?: () => void;
}) {
  return (
    <header className="portal-header">
      <div className="shell header-layout">
        <h1 className="brand">
          <img src={crest} alt="" width={32} height={32} />
          Пульс РТУ МИРЭА
        </h1>
        <nav className="portal-nav" aria-label="Разделы портала">
          {sections.map(({ label, Icon, to }) => {
            const content = (
              <>
                <Icon size={14} aria-hidden="true" />
                {label}
              </>
            );
            return to ? (
              <NavLink
                className={({ isActive }) => (isActive ? "nav-item nav-current" : "nav-item")}
                to={teacher ? "/teacher/retakes" : to}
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
          <div className="profile">
            <UserRound size={14} aria-hidden="true" />
            <span>{student}</span>
            {onLogout && (
              <button
                type="button"
                className="logout-button"
                onClick={onLogout}
                title="Выйти"
                aria-label="Выйти"
              >
                <LogOut size={14} aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
