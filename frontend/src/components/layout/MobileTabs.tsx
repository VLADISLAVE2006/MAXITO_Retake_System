import { Tabs, type TabsProps } from "antd";
import { useLayoutEffect, useRef } from "react";
import "./MobileTabs.scss";

export function MobileTabs(props: TabsProps) {
  const bar = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = bar.current;
    if (node && node.getBoundingClientRect().top < 0) node.scrollIntoView({ block: "start" });
  }, [props.activeKey]);
  return (
    <div ref={bar} className="mobile-tabs">
      <Tabs animated={false} tabBarGutter={0} {...props} />
    </div>
  );
}
