import { BookMarked, GraduationCap, LayoutGrid, Map, UserRound } from "lucide-react";
import { NavLink } from "react-router";
import crest from "@/assets/mirea-crest.png";
import "./PortalHeader.scss";

const sections = [
  { label: "Мои занятия", Icon: BookMarked },
  { label: "Мои пересдачи", Icon: GraduationCap, to: "/retakes" },
  { label: "Сервисы", Icon: LayoutGrid },
  { label: "Карта", Icon: Map },
];

export function PortalHeader({ student, teacher }: { student: string; teacher: boolean }) {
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
        <div className="profile">
          <UserRound size={14} aria-hidden="true" />
          {student}
        </div>
      </div>
    </header>
  );
}
