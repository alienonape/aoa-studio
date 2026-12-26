// [2026-12-04] ONE switch for "everything unlocked" test previews. The source (and every PRODUCTION build) says false, so
// holder gates work as always. scripts/build.mjs rewrites dist/js/preview_env.js to true ONLY when Vercel builds a Preview
// deployment (VERCEL_ENV=preview, unless AOA_FORCE_GATED=1). Never true on alienonape.com, whatever the build says.
export const PREVIEW_OPEN_BUILD = false;
export const PREVIEW_OPEN = PREVIEW_OPEN_BUILD && typeof location !== 'undefined' && !/(^|\.)alienonape\.com$/.test(location.hostname);
