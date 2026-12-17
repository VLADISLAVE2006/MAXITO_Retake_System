import type { ReactNode } from "react";
import { MobileTabs } from "@/components/layout/MobileTabs";
import { useMobileLayout } from "@/components/layout/useMobileLayout";

export function SessionLayout({
  overview,
  students,
  children,
}: {
  overview: ReactNode;
  students: ReactNode;
  children: ReactNode;
}) {
  const mobile = useMobileLayout();
  if (mobile) {
    return (
      <MobileTabs
        items={[
          {
            key: "info",
            label: "Информация",
            children: (
              <div className="session-overview">
                {overview}
                <div className="teacher-content">{children}</div>
              </div>
            ),
          },
          { key: "students", label: "Студенты", children: students },
        ]}
      />
    );
  }
  return (
    <>
      {overview}
      <div className="teacher-content session-content">
        {children}
        {students}
      </div>
    </>
  );
}
