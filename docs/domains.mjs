import domains from "./domains.json" with { type: "json" };

export const {
  customDomainsEnabled, customLandingOrigin, workersLandingOrigin,
  legacyLandingOrigin, legacyAppOrigin,
} = domains;

export const landingOrigin = customDomainsEnabled ? customLandingOrigin : legacyLandingOrigin;
export const appOrigin = customDomainsEnabled ? domains.customAppOrigin : legacyAppOrigin;
