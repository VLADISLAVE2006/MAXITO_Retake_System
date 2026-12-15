import { ConfigProvider, Select } from "antd";
import { retakeStatuses, type RetakeStatus } from "@/retakes";
import { statusFilterTheme } from "@/assets/theme";
import { filterSelectProps } from "./filterSelectProps";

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
        {...filterSelectProps}
        value={value}
        onChange={onChange}
        options={options}
        virtual={false}
      />
    </ConfigProvider>
  );
}
