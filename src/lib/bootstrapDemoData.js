import {
  DEMO_BRANCH_UNITS,
  DEMO_BUSINESS_UNITS,
  DEMO_DOCTORS,
  DEMO_EXPENSES,
  DEMO_FEE_COLLECTIONS,
  DEMO_FINANCIAL_YEARS,
  DEMO_ORGANISATIONS,
  DEMO_PATIENTS,
  DEMO_PURCHASES,
  DEMO_SUPPLIERS,
} from '../data/demoSeedData'

const DEMO_FLAG = 'hms_demo_seeded_v2'

const KEYS = {
  organisations: 'hms_organisations',
  businessUnits: 'hms_business_units',
  branchUnits: 'hms_branch_units',
  patient: 'hms_patient_masters',
  doctor: 'hms_doctor_masters',
  supplier: 'hms_supplier_masters',
  financialYear: 'hms_financial_years',
  fees: 'hms_accounts_fees',
  expenses: 'hms_accounts_expenses',
  purchases: 'hms_accounts_purchases',
}

function hasData(key) {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return false
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) && parsed.length > 0
  } catch {
    return false
  }
}

function saveIfEmpty(key, data) {
  if (!hasData(key)) {
    localStorage.setItem(key, JSON.stringify(data))
  }
}

export function bootstrapDemoData() {
  if (localStorage.getItem(DEMO_FLAG)) return

  saveIfEmpty(KEYS.organisations, DEMO_ORGANISATIONS)
  saveIfEmpty(KEYS.businessUnits, DEMO_BUSINESS_UNITS)
  saveIfEmpty(KEYS.branchUnits, DEMO_BRANCH_UNITS)
  saveIfEmpty(KEYS.doctor, DEMO_DOCTORS)
  saveIfEmpty(KEYS.patient, DEMO_PATIENTS)
  saveIfEmpty(KEYS.supplier, DEMO_SUPPLIERS)
  saveIfEmpty(KEYS.financialYear, DEMO_FINANCIAL_YEARS)
  saveIfEmpty(KEYS.fees, DEMO_FEE_COLLECTIONS)
  saveIfEmpty(KEYS.expenses, DEMO_EXPENSES)
  saveIfEmpty(KEYS.purchases, DEMO_PURCHASES)

  localStorage.setItem(DEMO_FLAG, 'true')
}

export function resetDemoData() {
  Object.values(KEYS).forEach((key) => localStorage.removeItem(key))
  localStorage.removeItem(DEMO_FLAG)
  bootstrapDemoData()
}
