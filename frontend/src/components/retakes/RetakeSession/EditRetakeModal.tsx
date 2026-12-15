import { useState } from "react";
import { Alert, Button, Input, Modal, Select, ConfigProvider } from "antd";
import type { AdminRetakeResult, api } from "@/api";
import { statusFilterTheme } from "@/assets/theme";
import { formatTimeSlot } from "@/schedule";
import { useSession } from "@/api/sessionContext";
import { searchableFilterProps } from "@/components/retakes/RetakeStatusFilter/filterSelectProps";
export function EditRetakeModal({
  selected,
  close,
  submitting,
  error,
  updateRetake,
}: {
  selected: AdminRetakeResult;
  close: () => void;
  submitting: boolean;
  error: string | null;
  updateRetake: (data: Parameters<typeof api.admin.updateRetake>[1]) => Promise<void>;
}) {
  const { timeSlots } = useSession();
  const [editSlotId, setEditSlotId] = useState<number>();
  return (
    <Modal title="Изменить пересдачу" open destroyOnHidden onCancel={close} footer={null}>
      <form
        className="add-date"
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          const date = data.get("date");
          const room = data.get("aud_number");
          if (typeof date !== "string" || typeof room !== "string") return;
          const audNumber = room.trim();
          const projectedCount = Number(data.get("projected_count"));
          const timeSlotId = editSlotId ?? selected.time_slot.id;
          if (!date || !audNumber || !projectedCount) return;
          void updateRetake({
            date,
            time_slot_id: timeSlotId,
            aud_number: audNumber,
            projected_count: projectedCount,
          });
        }}
      >
        <label>
          Дата
          <Input type="date" name="date" defaultValue={selected.date} required />
        </label>
        <label>
          Пара
          <ConfigProvider theme={statusFilterTheme}>
            <Select
              {...searchableFilterProps}
              value={editSlotId ?? selected.time_slot.id}
              onChange={setEditSlotId}
              options={timeSlots.map((slot) => ({
                value: slot.id,
                label: `${slot.para_number} пара (${formatTimeSlot(slot)})`,
              }))}
            />
          </ConfigProvider>
        </label>
        <label>
          Аудитория
          <Input name="aud_number" defaultValue={selected.aud_number} required maxLength={100} />
        </label>
        <label>
          Вместимость
          <Input
            type="number"
            name="projected_count"
            defaultValue={selected.projected_count}
            min={1}
            required
          />
        </label>
        {error && <Alert type="error" message={error} showIcon />}
        <Button type="primary" htmlType="submit" loading={submitting}>
          Сохранить
        </Button>
      </form>
    </Modal>
  );
}
