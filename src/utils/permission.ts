/**
 * 权限判定的纯函数层（不依赖 Pinia / Vue，方便单测）。
 *
 * 数据来源：后端签发的 access token。`tj-auth` 登录时把 `roleId` 和 `perm`
 * （权限码数组）写进 JWT，前端解码 payload 即可，不需要额外请求。
 *
 * 注意：refresh token 不携带 `perm`，所以 token 刷新后必须同时替换 access
 * token（`src/utils/refreshToken.ts` 已经这么做了）。
 */
/** 超管角色 id（`tj_auth.role.id = 1`，code = ADMIN），拥有全部权限 */
export const SUPER_ADMIN_ROLE_ID = 1

export interface TokenClaims {
  /** 角色 id；无法解析时为 null */
  roleId: number | null
  /** 权限码（去重后的字符串数组）；老 token 没有 `perm` 声明时为空数组 */
  permissions: string[]
}

export interface PermissionChecker {
  isSuperAdmin: boolean
  privileges: ReadonlySet<string>
  /** code 为空表示公开资源；超管直接放行 */
  has: (code?: string | null) => boolean
  hasAny: (codes: readonly string[]) => boolean
}

function decodePayload(token: string): Record<string, unknown> | null {
  const segments = token.split('.')
  if (segments.length !== 3 || !segments[1]) return null

  try {
    // JWT 是 base64url（`-`/`_` 替换 `+`/`/`），atob 需要补齐 `=`
    const base64 = segments[1].replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=')
    const binary = atob(padded)
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
    const payload: unknown = JSON.parse(new TextDecoder().decode(bytes))
    return payload !== null && typeof payload === 'object'
      ? (payload as Record<string, unknown>)
      : null
  } catch {
    // 格式非法的 token 按「无任何权限」处理，调用方会走 403 / 重新登录
    return null
  }
}

function normalizeRoleId(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

function normalizePermissions(value: unknown): string[] {
  const list = Array.isArray(value) ? value : typeof value === 'string' ? [value] : []
  return [
    ...new Set(list.filter((item): item is string => typeof item === 'string' && item !== '')),
  ]
}

/** 解码 access token 里的角色与权限；解析失败返回空权限 */
export function decodeTokenClaims(token: string | null | undefined): TokenClaims {
  if (!token) return { roleId: null, permissions: [] }

  const payload = decodePayload(token)
  if (!payload) return { roleId: null, permissions: [] }

  return {
    roleId: normalizeRoleId(payload.roleId),
    permissions: normalizePermissions(payload.perm),
  }
}

export function createPermissionChecker(
  claims: TokenClaims | null | undefined,
  superAdminRoleId: number = SUPER_ADMIN_ROLE_ID,
): PermissionChecker {
  const isSuperAdmin = (claims?.roleId ?? null) === superAdminRoleId
  const privileges: ReadonlySet<string> = new Set(claims?.permissions ?? [])

  const has = (code?: string | null): boolean => !code || isSuperAdmin || privileges.has(code)

  const hasAny = (codes: readonly string[]): boolean =>
    codes.length === 0 || codes.some((code) => has(code))

  return { isSuperAdmin, privileges, has, hasAny }
}
