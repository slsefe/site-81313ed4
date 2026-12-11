import type { ComponentType } from "react";

import type { Route, SiteConfig } from "../../lib/site-config";

import type { PageContent } from "../../lib/content";

import HomePage from "./HomePage";
import AboutPage from "./AboutPage";
import ContactPage from "./ContactPage";
import DingtouZhinanPage from "./DingtouZhinanPage";
import DisclaimerPage from "./DisclaimerPage";
import FangfaPage from "./FangfaPage";
import IndicesPage from "./IndicesPage";
import IndicesCsi500Page from "./IndicesCsi500Page";
import IndicesCsi1000Page from "./IndicesCsi1000Page";
import IndicesHangSengPage from "./IndicesHangSengPage";
import IndicesHs300Page from "./IndicesHs300Page";
import PricingPage from "./PricingPage";
import PrivacyPage from "./PrivacyPage";
import TermsPage from "./TermsPage";
import UpdatesPage from "./UpdatesPage";

// AUTO-COMPOSED by the per-route native authoring pass — entries are
// merged per route from each accepted patch; hand edits are overwritten.
// An unregistered route renders the deterministic composition.

export type NativeRouteProps = {
  route: Route;
  content: PageContent;
  config: SiteConfig;
};

export const nativeRoutes: Record<string, ComponentType<NativeRouteProps>> = {
  "/": HomePage,
  "/about/": AboutPage,
  "/contact/": ContactPage,
  "/dingtou-zhinan/": DingtouZhinanPage,
  "/disclaimer/": DisclaimerPage,
  "/fangfa/": FangfaPage,
  "/indices/": IndicesPage,
  "/indices/csi500/": IndicesCsi500Page,
  "/indices/csi1000/": IndicesCsi1000Page,
  "/indices/hang-seng/": IndicesHangSengPage,
  "/indices/hs300/": IndicesHs300Page,
  "/pricing/": PricingPage,
  "/privacy/": PrivacyPage,
  "/terms/": TermsPage,
  "/updates/": UpdatesPage,
};

