import { betterAuth } from 'better-auth';
import { Kysely } from 'kysely';
import { NodeSqliteDialect } from '@better-auth/kysely-adapter/node-sqlite-dialect';
import { db, now } from '@/lib/db';
import { config } from '@/lib/config';
import { defaultHost } from '@/lib/oauth';
import type { Provider } from '@/lib/repo';

/**
 * Better Auth runs on the same SQLite handle the scanner already uses, so there
 * is no second database file to back up. Sessions live in the `session` table
 * Better Auth owns; our scan tables are untouched.
 */
type BetterAuthSchema = {
  user: Record<string, any>;
  session: Record<string, any>;
  account: Record<string, any>;
  verification: Record<string, any>;
};

let kyselyInstance: Kysely<BetterAuthSchema> | null = null;

/** Built on first use so `next build` never opens the database. */
export function getKysely(): Kysely<BetterAuthSchema> {
  if (!kyselyInstance) {
    kyselyInstance = new Kysely<BetterAuthSchema>({
      dialect: new NodeSqliteDialect({ database: db }),
    });
  }
  return kyselyInstance;
}

/**
 * Social providers are only registered when an OAuth app exists for them —
 * Better Auth throws if a provider is configured without credentials.
 */
// Only register a provider when its OAuth app exists, because Better Auth
// validates credentials at startup.
const socialProviders: Record<string, any> = {};

if (config.githubClientId && config.githubClientSecret) {
  socialProviders.github = {
    clientId: config.githubClientId,
    clientSecret: config.githubClientSecret,
    // `repo` is required to read private repositories later.
    scope: ['repo', 'read:user', 'user:email'],
  };
}
if (config.gitlabClientId && config.gitlabClientSecret) {
  socialProviders.gitlab = {
    clientId: config.gitlabClientId,
    clientSecret: config.gitlabClientSecret,
    // `issuer` points Better Auth at a self-hosted GitLab instance.
    issuer: config.gitlabBaseUrl,
    // GitLab's default is only `read_user`; `read_api` lets the picker list
    // projects and `read_repository` lets a scan clone a private repo.
    scope: ['read_api', 'read_repository'],
  };
}

function buildAuth() {
  return betterAuth({
  appName: 'Source Tracking',
  secret: config.betterAuthSecret,
  baseURL: config.betterAuthUrl,
  // Accept the configured public URL plus localhost / LAN addresses so the
  // demo works when the app is opened from another device on the network.
  trustedOrigins: (request) => {
    const origin = request?.headers.get('origin')
    return [
      config.publicBaseUrl,
      config.betterAuthUrl,
      `http://localhost:${config.port}`,
      `http://127.0.0.1:${config.port}`,
      origin,
    ].filter((v): v is string => Boolean(v))
  },
  // The explicit `type` is what lets Better Auth's migration helper recognise
  // the built-in Kysely adapter instead of guessing.
  database: { db: getKysely(), type: 'sqlite' },

  session: {
    expiresIn: Math.floor(config.sessionTtlMs / 1000),
    updateAge: 24 * 60 * 60,
  },

  // Local username/password sign-in for the seeded demo account. Social
  // providers stay optional and are registered only when .env has credentials.
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    autoSignIn: true,
  },

  socialProviders,

  account: {
    accountLinking: {
      // Same e-mail across GitHub/GitLab is treated as one person.
      enabled: true,
      trustedProviders: ['github', 'gitlab'],
    },
  },

  advanced: {
    database: { generateId: () => crypto.randomUUID() },
  },
  });
}

type AuthInstance = ReturnType<typeof buildAuth>;

const globalAuth = globalThis as typeof globalThis & { __stAuth?: AuthInstance };

/**
 * Built on first use. Importing this module must not touch SQLite, because
 * `next build` imports every route to collect page data.
 */
export function getAuth(): AuthInstance {
  if (!globalAuth.__stAuth) globalAuth.__stAuth = buildAuth();
  return globalAuth.__stAuth;
}


export type AuthSession = Awaited<ReturnType<ReturnType<typeof getAuth>['api']['getSession']>>;

/**
 * Returns the provider token Better Auth stored at login. That is what lets a
 * scan clone a private repository without asking for a pasted PAT.
 */
export async function getAccountToken(
  userId: string,
  provider: Provider,
): Promise<string | null> {
  const rows = await getKysely()
    .selectFrom('account')
    .select(['accessToken', 'refreshToken', 'accessTokenExpiresAt'])
    .where('userId', '=', userId)
    .where('providerId', '=', provider)
    .execute();

  const account = rows[0];
  if (!account?.accessToken) return null;

  const expires = account.accessTokenExpiresAt
    ? new Date(account.accessTokenExpiresAt as unknown as string).getTime()
    : null;
  if (expires && expires - 60_000 < Date.now()) {
    if (!account.refreshToken) return null;
    try {
      const { refreshAccessToken } = await import('@/lib/oauth');
      const token = await refreshAccessToken(
        provider,
        account.refreshToken as string,
        defaultHost(provider),
      );
      await getKysely()
        .updateTable('account')
        .set({
          accessToken: token.accessToken,
          refreshToken: token.refreshToken || (account.refreshToken as string),
          accessTokenExpiresAt: token.expiresAt as any,
        })
        .where('userId', '=', userId)
        .where('providerId', '=', provider)
        .execute();
      return token.accessToken;
    } catch {
      return null;
    }
  }

  return account.accessToken as string;
}

/** List the provider accounts linked to a signed-in user. */
export async function listAccounts(userId: string): Promise<
  { provider: Provider; accountId: string | null; scope: string | null }[]
> {
  const rows = await getKysely()
    .selectFrom('account')
    .select(['providerId', 'accountId', 'scope'])
    .where('userId', '=', userId)
    .execute();

  return rows
    .filter((r) => r.providerId === 'github' || r.providerId === 'gitlab')
    .map((r) => ({
      provider: r.providerId as Provider,
      accountId: r.accountId ?? null,
      scope: r.scope ?? null,
    }));
}

export { getKysely as kysely };
