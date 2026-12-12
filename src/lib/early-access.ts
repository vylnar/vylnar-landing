// Build-time collection switch. Builds default to Coming Soon with no signup form; only the exact value
// PUBLIC_EARLY_ACCESS_ENABLED=true renders the form. An endpoint alone never enables collection,
// including in container builds.
export const signupEnabled = import.meta.env.PUBLIC_EARLY_ACCESS_ENABLED === 'true'
