import { ConfigProvider, Select } from "antd";
import { retakeStatuses, type RetakeStatus } from "@/retakes";
import { statusFilterTheme } from "@/assets/theme";
import "./RetakeStatusFilter.scss";

export type RetakeFilter = "all" | Exclude<RetakeStatus, "closed">;

const options: { value: RetakeFilter; label: string }[] = [
  { value: "all", label: "Все" },
  { value: "blocked", label: retakeStatuses.blocked.label },
  { value: "unbooked", label: retakeStatuses.unbooked.label },
  { value: "booked", label: retakeStatuses.booked.label },
];

export function RetakeStatusFilter({
  value,
  onChange,
}: {
  value: RetakeFilter;
  onChange: (value: RetakeFilter) => void;
}) {
  return (
    <StatusFilter<RetakeFilter>
      label="Статус пересдачи"
      value={value}
      onChange={onChange}
      options={options}
    />
  );
}

export function StatusFilter<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string }[];
}) {
  return (
    <ConfigProvider theme={statusFilterTheme}>
      <Select<T>
        aria-label={label}
        size="large"
        value={value}
        onChange={onChange}
        options={options}
        virtual={false}
        popupAlign={{ offset: [0, 8] }}
        getPopupContainer={(trigger) => trigger.parentElement ?? document.body}
        classNames={{ root: "retake-status-filter", popup: { root: "retake-filter-popup" } }}
        styles={{ content: { opacity: 1 } }}
      />
    </ConfigProvider>
  );
}
