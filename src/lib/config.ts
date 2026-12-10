// Build-time analytics config for the Vylnar landing, read from the environment. Only public IDs
// belong here. Vylnar has its own GA4 property and PostHog project: unlike landings/pyrlyn and
// landings/mailune there is no built-in fallback, so analytics stays off until the Vylnar IDs are
// passed at build time. Set GA_MEASUREMENT_ID or POSTHOG_KEY to "off" to disable one explicitly.

const POSTHOG_HOST_DEFAULT = "https://eu.i.posthog.com";

const GA_ID = /^G-[A-Z0-9]+$/;
const POSTHOG_KEY = /^phc_[A-Za-z0-9]+$/;

export interface SiteConfig {
  gaMeasurementId: string;
  posthogKey: string;
  posthogHost: string;
  /** Load analytics after window load + idle (PERF_DEFER_ANALYTICS=0 loads them at once). */
  deferAnalytics: boolean;
}

type Env = Record<string, string | undefined>;

export function configFromEnv(env: Env): SiteConfig {
  const v = (k: string) => (env[k] ?? "").trim();
  const ga = v("GA_MEASUREMENT_ID");
  const ph = v("POSTHOG_KEY");
  return {
    gaMeasurementId: GA_ID.test(ga) ? ga : "",
    posthogKey: POSTHOG_KEY.test(ph) ? ph : "",
    posthogHost: v("POSTHOG_HOST") || POSTHOG_HOST_DEFAULT,
    deferAnalytics: env.PERF_DEFER_ANALYTICS !== "0",
  };
}

/** The config of this build. */
export const CFG: SiteConfig = configFromEnv(process.env);
