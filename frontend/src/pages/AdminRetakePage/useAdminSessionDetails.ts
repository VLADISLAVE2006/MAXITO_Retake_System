import {
  api,
  type AdminDisciplineDetail,
  type ParticipantRead,
  type AdminCalendarRetake as Entry,
} from "@/api";
import { useEffect, useState } from "react";
export function useAdminSessionDetails(entry: Entry) {
  const [detail, setDetail] = useState<AdminDisciplineDetail | null>();
  const [participants, setParticipants] = useState<ParticipantRead[] | null>();
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    api.admin
      .discipline(entry.discipline_id, { signal })
      .then(setDetail)
      .catch(() => {
        if (!signal.aborted) setDetail(null);
      });
    if (entry.registered_count > 0) {
      api.admin
        .participants(entry.id, { signal })
        .then(setParticipants)
        .catch(() => {
          if (!signal.aborted) setParticipants(null);
        });
    }
    return () => controller.abort();
  }, [entry.discipline_id, entry.id, entry.registered_count]);
  return { detail, participants };
}
