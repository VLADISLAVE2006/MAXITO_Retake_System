import { useEffect, useState } from "react";
import { api } from "@/api/client";
export function useStudentGroup() {
  const [group, setGroup] = useState<string>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    api.student
      .profile({ signal: controller.signal })
      .then((profile) => setGroup(profile.group_name))
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, []);
  return { group, failed };
}
