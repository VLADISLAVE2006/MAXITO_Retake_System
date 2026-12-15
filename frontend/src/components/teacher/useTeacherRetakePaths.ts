import { useParams, useSearchParams } from "react-router";

export function useTeacherRetakePaths() {
  const { subjectId, sessionId } = useParams();
  const [params] = useSearchParams();
  const tab = params.get("tab");
  const search = tab === "sessions" || tab === "archive" ? `?tab=${tab}` : "";
  const home = "/teacher/retakes" + search;
  const subject = `/teacher/retakes/${subjectId}${search}`;
  const viaSubject = !search || params.get("from") === "subject";
  const back = sessionId && viaSubject ? subject : home;
  const childSearch = subjectId && search ? search + "&from=subject" : search;
  return { home, subject, back, childSearch };
}
