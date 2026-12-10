// An endpoint alone never enables collection, including in container builds.
export const signupEnabled = import.meta.env.PUBLIC_EARLY_ACCESS_ENABLED === 'true'
