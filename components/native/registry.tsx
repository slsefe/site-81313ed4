import type { ComponentType } from "react";

import type { Route, SiteConfig } from "../../lib/site-config";

import type { PageContent } from "../../lib/content";

import HomePage from "./HomePage";
import ContactPage from "./ContactPage";
import DisclaimerPage from "./DisclaimerPage";
import GuideDoc from "./GuideDoc";
import PricingPage from "./PricingPage";
import PrivacyPage from "./PrivacyPage";
import TermsPage from "./TermsPage";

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
  "/contact/": ContactPage,
  "/disclaimer/": DisclaimerPage,
  "/indices/": GuideDoc,
  "/indices/hs300/": GuideDoc,
  "/indices/csi500/": GuideDoc,
  "/fangfa/": GuideDoc,
  "/dingtou-zhinan/": GuideDoc,
  "/about/": GuideDoc,
  "/updates/": GuideDoc,
  "/pricing/": PricingPage,
  "/privacy/": PrivacyPage,
  "/terms/": TermsPage,
};

