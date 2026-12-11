import type { ThemeConfig } from "antd";
import "./variables.scss";

const rootStyles = getComputedStyle(document.documentElement);

function color(name: `--${string}`) {
  return rootStyles.getPropertyValue(name).trim();
}

export const colors = {
  accent: color("--accent-main"),
  text: color("--text-strong"),
  blocked: color("--tag-threshold-not-met"),
  unbooked: color("--tag-unbooked"),
  booked: color("--tag-booked"),
  lab: color("--tag-lab"),
  retake: color("--tag-retake"),
};

const surface = color("--background-main");
const background = color("--background-darker");
const mutedText = color("--text-main");

export const appTheme: ThemeConfig = {
  token: {
    colorPrimary: colors.accent,
    colorInfo: colors.accent,
    colorError: colors.blocked,
    colorText: colors.text,
    colorTextSecondary: mutedText,
    colorBgContainer: surface,
    colorBgElevated: surface,
    colorBgLayout: background,
    colorBorder: color("--stroke-darker"),
    colorBorderSecondary: color("--stroke-main"),
    borderRadius: 8,
    fontFamily: "inherit",
  },
  components: {
    Breadcrumb: {
      itemColor: mutedText,
      lastItemColor: mutedText,
      linkColor: mutedText,
      separatorColor: mutedText,
    },
  },
};

export const statusFilterTheme: ThemeConfig = {
  components: {
    Select: {
      controlHeightLG: 40,
      fontSizeLG: 18,
      borderRadiusLG: 10,
      borderRadiusSM: 6,
      colorText: mutedText,
      colorBorder: color("--stroke-main"),
      activeBorderColor: color("--stroke-main"),
      hoverBorderColor: color("--stroke-darker"),
      activeOutlineColor: "transparent",
      controlItemBgActiveHover: background,
      optionFontSize: 18,
      optionLineHeight: "24px",
      optionSelectedColor: color("--accent-text"),
      optionSelectedBg: background,
      optionSelectedFontWeight: 400,
      optionActiveBg: color("--tag-grey"),
      optionHeight: 42,
      optionPadding: "9px 12px",
    },
  },
};
