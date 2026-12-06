import type { NativeRouteProps } from "./registry";
import LegalDoc from "./LegalDoc";

export default function PrivacyPage(props: NativeRouteProps) {
  return <LegalDoc {...props} />;
}
