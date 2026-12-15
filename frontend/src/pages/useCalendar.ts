import { useEffect, useState } from "react";
import { api, type CalendarEvent } from "@/api";

const labels = { lecture: "Лекция", practice: "Практика", laboratory: "Лабораторная работа" };
export function eventLabel(e: CalendarEvent) {
  return e.event_type === "retake"
    ? "Пересдача"
    : e.lesson_type
      ? labels[e.lesson_type]
      : "Занятие";
}
export function eventKey(e: CalendarEvent) {
  return [e.event_type, e.id, e.registration_id].join("-");
}

export function useCalendar(
  owner: "student" | "teacher" | number | undefined,
  from: string,
  to: string,
) {
  const [attempt, setAttempt] = useState(0);
  const key = [owner, from, to, attempt].join("/");
  const [result, setResult] = useState<{ key: string; events: CalendarEvent[]; failed: boolean }>();
  useEffect(() => {
    if (owner === undefined) return;
    const controller = new AbortController();
    const { signal } = controller;
    api
      .calendar(owner, from, to, { signal })
      .then(({ events }) => {
        if (!signal.aborted) setResult({ key, events, failed: false });
      })
      .catch(() => {
        if (!signal.aborted) setResult({ key, events: [], failed: true });
      });
    return () => controller.abort();
  }, [owner, from, to, key]);
  const current = result?.key === key ? result : undefined;
  return {
    events: current?.events ?? [],
    loading: owner !== undefined && !current,
    failed: current?.failed,
    retry: () => setAttempt((n) => n + 1),
  };
}
