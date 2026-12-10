// Dormant analytics bootstrap (not imported by the landing until separate consent/privacy approval), ported from landings/pyrlyn/src/lib/head-scripts.ts (same GA4
// gtag queue and PostHog stub, libraries load after window load + idle). Vylnar differences:
// PostHog masks all text and element attributes, keeps pageviews and never records sessions, so
// the early access email is not captured. The snippet does not patch fetch or XMLHttpRequest.
import { CFG } from "./config.ts";

/** Same escaping as jsString in landings/pyrlyn/src/lib/html.ts: safe inside an inline <script>. */
const jsString = (s: string) => JSON.stringify(s).replace(/</g, "\\u003c");

export const analyticsEnabled = () => CFG.gaMeasurementId !== "" || CFG.posthogKey !== "";

/** GA4 + PostHog bootstrap: gtag queue and PostHog stub at once, libraries after window load + idle. */
export const analyticsScript = () =>
  `(function(){const gaId = ${jsString(CFG.gaMeasurementId)};\nconst phKey = ${jsString(CFG.posthogKey)};\nconst phHost = ${jsString(CFG.posthogHost)};\nconst lazy = ${CFG.deferAnalytics};\n(function(){\n` +
  `if(gaId){window.dataLayer=window.dataLayer||[];window.gtag=function(){dataLayer.push(arguments)};gtag("js",new Date());gtag("config",gaId);}\n` +
  `function run(){if(gaId){var g=document.createElement("script");g.async=!0;g.src="https://www.googletagmanager.com/gtag/js?id="+gaId;document.head.appendChild(g);}\n` +
  `if(phKey){!function(t,e){var o,n,p,r;e.__SV||(window.posthog=e,e._i=[],e.init=function(i,s,a){function g(t,e){var o=e.split(".");2==o.length&&(t=t[o[0]],e=o[1]),t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}}(p=t.createElement("script")).type="text/javascript",p.crossOrigin="anonymous",p.async=!0,p.src=s.api_host.replace(".i.posthog.com","-assets.i.posthog.com")+"/static/array.js",(r=t.getElementsByTagName("script")[0]).parentNode.insertBefore(p,r);var u=e;for(void 0!==a?u=e[a]=[]:a="posthog",u.people=u.people||[],u.toString=function(t){var e="posthog";return"posthog"!==a&&(e+="."+a),t||(e+=" (stub)"),e},u.people.toString=function(){return u.toString(1)+".people (stub)"},o="init capture register register_once unregister identify alias reset opt_in_capturing opt_out_capturing has_opted_out_capturing get_distinct_id getFeatureFlag isFeatureEnabled onFeatureFlags".split(" "),n=0;n<o.length;n++)g(u,o[n]);e._i.push([i,s,a])},e.__SV=1)}(document,window.posthog||[]);posthog.init(phKey,{api_host:phHost,person_profiles:"identified_only",mask_all_text:!0,mask_all_element_attributes:!0,capture_pageview:!0,disable_session_recording:!0});}}\n` +
  `if(!lazy)return run();function idle(){window.requestIdleCallback?requestIdleCallback(run,{timeout:3000}):setTimeout(run,1)}\n` +
  `document.readyState==="complete"?idle():addEventListener("load",idle,{once:!0});})()})();`;
