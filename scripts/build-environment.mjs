/** Explicit safety override wins over both shell and dotenv vault settings. */
export function resolveDevVaultPath(env) {
  if (env.OBSIDIAN_DEV_VAULT_COPY === '0') return null;
  return env.OBSIDIAN_DEV_VAULT_PATH || null;
}
