/**
 * Development-only auth bypass for UI review.
 * Enabled with AUTH_BYPASS=1 and refused in production builds.
 */
export const devBypassEnabled =
  process.env.NODE_ENV !== 'production' && process.env.AUTH_BYPASS === '1'

export const devBypassUser = {
  id: 'dev-bypass-user',
  name: 'Dev Reviewer',
  email: 'dev@source.local',
  emailVerified: true,
  image: null,
  createdAt: new Date(0),
  updatedAt: new Date(0),
}

export function devBypassSession() {
  return {
    user: devBypassUser,
    session: {
      id: 'dev-bypass-session',
      userId: devBypassUser.id,
      token: 'dev-bypass',
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      createdAt: new Date(),
      updatedAt: new Date(),
      ipAddress: '127.0.0.1',
      userAgent: 'auth-bypass',
    },
  }
}
