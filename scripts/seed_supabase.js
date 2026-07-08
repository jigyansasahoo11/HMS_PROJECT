import { createClient } from '@supabase/supabase-js'
import dotenv from 'dotenv'

dotenv.config()

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('Please set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in your environment.')
  process.exit(1)
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

async function createUser(email, password, name, role) {
  // Creates an auth user (admin) and a profile row in `users` table
  const { user, error: authError } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { name },
  })

  if (authError) {
    console.error('Auth error creating', email, authError)
    return null
  }

  // Insert profile row linking to same UUID
  const { data, error: insertError } = await supabase.from('users').insert([
    {
      id: user.id,
      name,
      email,
      role,
      status: 'Active',
    },
  ])

  if (insertError) {
    console.error('Insert profile error for', email, insertError)
    return null
  }

  console.log('Created', email, 'id=', user.id)
  return user
}

async function seed() {
  const USERS = [
    { email: 'platform@hms.com', password: 'Password123!', name: 'Platform Administrator', role: 'Platform Admin' },
    { email: 'admin@hms.com', password: 'Password123!', name: 'Dr. Priya Sharma', role: 'Admin' },
    { email: 'accountant@hms.com', password: 'Password123!', name: 'Rahul Mehta', role: 'Accountant' },
  ]

  for (const u of USERS) {
    await createUser(u.email, u.password, u.name, u.role)
  }

  console.log('Seeding complete')
}

seed().catch((err) => {
  console.error('Seeding failed', err)
  process.exit(1)
})
