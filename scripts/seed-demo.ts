/**
 * Idempotent demo-account seed for local username/password sign-in.
 * Run with: bun scripts/seed-demo.ts
 */
import { getAuth, getKysely } from '../lib/better-auth'

const email = process.env.DEMO_EMAIL || 'demo@source.local'
const password = process.env.DEMO_PASSWORD || 'demo12345'

const existing = await getKysely()
  .selectFrom('user')
  .select('id')
  .where('email', '=', email)
  .executeTakeFirst()

if (existing) {
  console.log(`demo account already exists: ${email}`)
} else {
  const result = await getAuth().api.signUpEmail({
    body: { name: 'Demo User', email, password },
  })
  console.log(`created demo account: ${email} (${result?.user?.id ?? 'ok'})`)
}

console.log(`password: ${password}`)
