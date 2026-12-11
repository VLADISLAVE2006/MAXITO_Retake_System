import { useState } from "react";
import { slots, type SchedulePhase, type Slot } from "../../schedule";

export function useSchedulePlanner(initialSlot = slots[0]) {
  const [phase, setPhase] = useState<SchedulePhase>("empty");
  const [selected, setSelected] = useState<number[]>([]);
  const [keep, setKeep] = useState(true);
  const [draft, setDraft] = useState<Slot[]>([]);
  const [view, setView] = useState({ day: initialSlot.day, slot: initialSlot });
  const [alternatives, setAlternatives] = useState(false);

  return {
    phase,
    setPhase,
    selected,
    setSelected,
    keep,
    setKeep,
    draft,
    setDraft,
    view,
    setView,
    alternatives,
    setAlternatives,
  };
}
