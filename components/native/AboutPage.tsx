import GuideDoc from "./GuideDoc";
import type { NativeRouteProps } from "./registry";

// 关于本站：数据来源与计算口径
export default function AboutPage(props: NativeRouteProps) {
  return <GuideDoc {...props} />;
}
