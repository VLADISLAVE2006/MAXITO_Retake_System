import type { SelectProps } from "antd";
import "./RetakeStatusFilter.scss";
export const filterSelectProps = {
  size: "large",
  popupAlign: { offset: [0, 8] },
  getPopupContainer: (trigger: HTMLElement) => trigger.parentElement ?? document.body,
  classNames: { root: "retake-status-filter", popup: { root: "retake-filter-popup" } },
  styles: { content: { opacity: 1 } },
} satisfies SelectProps;

export const searchableFilterProps = {
  ...filterSelectProps,
  showSearch: { optionFilterProp: "label" },
};
