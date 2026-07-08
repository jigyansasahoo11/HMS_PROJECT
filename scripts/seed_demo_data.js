/**
 * Seeds Supabase with HMS demo data.
 * Run: npm run seed
 * Requires VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY in .env
 */
import { readFileSync } from 'fs'
import { createClient } from '@supabase/supabase-js'

function loadEnv() {
  const content = readFileSync('.env', 'utf8')
  return Object.fromEntries(
    content
      .split(/\r?\n/)
      .filter((line) => line && !line.startsWith('#'))
      .map((line) => {
        const index = line.indexOf('=')
        return [line.slice(0, index), line.slice(index + 1)]
      }),
  )
}

const env = loadEnv()
const supabase = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY)

async function upsertByCode(table, row, codeField = 'code') {
  const { data: existing } = await supabase.from(table).select('id').eq(codeField, row[codeField]).maybeSingle()
  if (existing?.id) {
    const { data, error } = await supabase.from(table).update(row).eq('id', existing.id).select('*').single()
    if (error) throw error
    return data
  }
  const { data, error } = await supabase.from(table).insert([row]).select('*').single()
  if (error) throw error
  return data
}

async function seed() {
  console.log('Seeding Supabase demo data...\n')

  const org = await upsertByCode('organisations', {
    name: 'City General Hospital',
    code: 'CGH-DEMO',
    location: 'Mumbai, India',
    email: 'demo@cgh.com',
    status: 'Active',
  })
  console.log('Organisation:', org.name, `(id ${org.id})`)

  const bu = await upsertByCode('business_units', {
    name: 'Emergency Care',
    code: 'BU-DEMO-01',
    organisation_id: org.id,
    head: 'Dr. Anil Rao',
    status: 'Active',
  })
  console.log('Business Unit:', bu.name)

  const branch = await upsertByCode('branches', {
    name: 'Mumbai Demo Branch',
    code: 'BR-DEMO-01',
    organisation_id: org.id,
    business_unit_id: bu.id,
    address: 'Andheri West, Mumbai',
    manager: 'Mr. Vikram Singh',
    status: 'Active',
  })
  console.log('Branch:', branch.name)

  const doctors = [
    { name: 'Dr. Anil Rao', code: 'DR-DEMO-01', speciality: 'Cardiology', contact: '+91 9876510001', status: 'Active' },
    { name: 'Dr. Meera Shah', code: 'DR-DEMO-02', speciality: 'Diagnostics', contact: '+91 9876510002', status: 'Active' },
    { name: 'Dr. Kavita Desai', code: 'DR-DEMO-03', speciality: 'General Medicine', contact: '+91 9876510003', status: 'Active' },
  ]

  const savedDoctors = []
  for (const doc of doctors) {
    const saved = await upsertByCode('doctor_masters', doc)
    savedDoctors.push(saved)
    console.log('Doctor:', saved.name)
  }

  const patients = [
    { name: 'Riya Verma', code: 'PT-DEMO-01', contact: '+91 9876520001', age: 28, gender: 'Female', status: 'Active' },
    { name: 'Aman Gupta', code: 'PT-DEMO-02', contact: '+91 9876520002', age: 35, gender: 'Male', status: 'Active' },
    { name: 'Neha Joshi', code: 'PT-DEMO-03', contact: '+91 9876520003', age: 42, gender: 'Female', status: 'Active' },
    { name: 'Sneha Patil', code: 'PT-DEMO-04', contact: '+91 9876520004', age: 26, gender: 'Female', status: 'Active' },
  ]

  for (const patient of patients) {
    const saved = await upsertByCode('patient_masters', patient)
    console.log('Patient:', saved.name)
  }

  await upsertByCode('supplier_masters', {
    name: 'MedSupply India Demo',
    code: 'SP-DEMO-01',
    contact_person: 'Rajesh Kumar',
    phone: '+91 9876530001',
    status: 'Active',
  })
  console.log('Supplier: MedSupply India Demo')

  const { data: fyExisting } = await supabase
    .from('financial_years')
    .select('id')
    .eq('organisation_id', org.id)
    .maybeSingle()

  if (!fyExisting) {
    await supabase.from('financial_years').insert([
      { organisation_id: org.id, year: '2025-26', start_date: '2025-04-01', end_date: '2026-03-31', status: 'Active' },
    ])
    console.log('Financial Year: 2025-26')
  }

  console.log('\n✅ Supabase seed complete!')
  console.log('\nLogin options:')
  console.log('  Demo (no password check): accountant@hms.com / any password')
  console.log('  Demo: platform@hms.com / any password')
  console.log('  Your Supabase user: jigyansasahoo890@gmail.com (if auth configured)')
  console.log('\nOpen: http://localhost:5173')
}

seed().catch((error) => {
  console.error('Seed failed:', error.message || error)
  process.exit(1)
})
