export type AvatarOption = {
  /**
   * Avatar id stored in user profile.
   * We use the file name (including extension) to avoid hard-coding Chinese names
   * and to keep the id independent from the importing file path.
   */
  id: string
  /**
   * Resolved asset URL (Vite will transform it to a final URL at build time).
   */
  url: string
}

// Collect built-in avatars from src/assets/avatar.
// Note: file names may include non-ASCII characters; we should not hard-code them.
const modules = import.meta.glob('../assets/avatar/*.svg', {
  eager: true,
  import: 'default',
}) as Record<string, string>

function getFileName(path: string): string {
  const normalized = path.replace(/\\/g, '/')
  return normalized.split('/').pop() ?? path
}

export const avatarOptions: AvatarOption[] = Object.entries(modules)
  .map(([path, url]) => ({ id: getFileName(path), url }))
  // Keep the ordering stable; actual display name is not important (we show the image).
  .sort((a, b) => a.id.localeCompare(b.id))

const urlById = new Map<string, string>(avatarOptions.map((x) => [x.id, x.url]))

export function resolveAvatarUrl(avatarId: string | null | undefined): string | null {
  if (!avatarId) return null
  return urlById.get(avatarId) ?? null
}

