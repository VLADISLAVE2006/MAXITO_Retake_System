import type { ParticipantRead } from "@/api";
import type { StudentRow } from "./StudentList";
export function participantRow(p: ParticipantRead): StudentRow {
  return {
    key: String(p.registration_id),
    name: p.full_name,
    group: p.group_name,
    state:
      p.status === "cancelled" ? "cancelled" : p.status === "archived" ? "archived" : "registered",
  };
}
