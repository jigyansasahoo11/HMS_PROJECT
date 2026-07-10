import { useEffect, useMemo, useState } from 'react'
import HospitalAccountsDashboard from './HospitalAccountsDashboard'
import {
  FiActivity,
  FiBriefcase,
  FiCreditCard,
  FiDollarSign,
  FiFileText,
  FiHome,
  FiKey,
  FiLayers,
  FiLogOut,
  FiMenu,
  FiPieChart,
  FiPlus,
  FiPlusSquare,
  FiShield,
  FiUser,
  FiUserCheck,
  FiUsers,
  FiX,
  FiChevronDown,
  FiChevronRight,
} from 'react-icons/fi'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { supabase, isSupabaseEnabled } from '../lib/supabaseClient'

const adminMenu = [
  { key: 'dashboard', label: 'Dashboard', icon: FiHome },
  { key: 'organisation', label: 'Organisation Management', icon: FiBriefcase },
  { key: 'business', label: 'Business Unit', icon: FiLayers },
  { key: 'branch', label: 'Branch Unit', icon: FiPlusSquare },
  { key: 'users', label: 'User Management', icon: FiUsers },
  { key: 'access', label: 'Access Management', icon: FiKey },
]

const accountantMenu = [
  { key: 'dashboard', label: 'Dashboard', icon: FiHome },
  {
    key: 'core-master',
    label: 'Core Master',
    icon: FiLayers,
    children: [
      { key: 'patient-masters', label: 'Patient Masters', icon: FiUser },
      { key: 'supplier-masters', label: 'Supplier Masters', icon: FiBriefcase },
      { key: 'doctor-masters', label: 'Doctor Masters', icon: FiUsers },
      { key: 'financial-year', label: 'Financial Year', icon: FiFileText },
    ],
  },
  {
    key: 'hospital-account',
    label: 'Hospital Account',
    icon: FiPieChart,
    children: [
      { key: 'hospital-patient-fees', label: 'Patient Fees', icon: FiDollarSign },
      { key: 'hospital-expenses', label: 'Expenses', icon: FiCreditCard },
      { key: 'hospital-purchases', label: 'Purchases', icon: FiPlusSquare },
      { key: 'hospital-gst-report', label: 'GST Report', icon: FiActivity },
      { key: 'hospital-alerts', label: 'Alerts', icon: FiShield },
    ],
  },
]

const HOSPITAL_ACCOUNT_VIEW_MAP = {
  'hospital-patient-fees': 'fees',
  'hospital-expenses': 'expenses',
  'hospital-purchases': 'purchases',
  'hospital-gst-report': 'gst',
  'hospital-alerts': 'alerts',
}

const platformAdminExtraMenu = [
  { key: 'role-assignment', label: 'Role Assignment', icon: FiUserCheck },
]

const activities = []

function getRoleBadgeClass(role) {
  if (role === 'Platform Admin') return 'bg-violet-500/20 text-violet-300 border border-violet-400/30'
  if (role === 'Admin') return 'bg-blue-500/20 text-blue-300 border border-blue-400/30'
  return 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
}

const STORAGE_KEYS = {
  patient: 'hms_patient_masters',
  doctor: 'hms_doctor_masters',
  supplier: 'hms_supplier_masters',
  financialYear: 'hms_financial_years',
  organisations: 'hms_organisations',
  businessUnits: 'hms_business_units',
  branchUnits: 'hms_branch_units',
  accessPermissions: 'hms_access_permissions',
}

const INITIAL_ORGANISATIONS = [
  { id: 1, name: 'City General Hospital', code: 'CGH-001', location: 'Mumbai, India', email: 'contact@cgh.com', status: 'Active' },
  { id: 2, name: 'Metro Health Group', code: 'MHG-002', location: 'Pune, India', email: 'info@metrohealth.com', status: 'Active' },
]

const INITIAL_BUSINESS_UNITS = [
  { id: 1, name: 'Emergency Care', code: 'BU-EC-01', organisationId: 1, head: 'Dr. Anil Rao', status: 'Active' },
  { id: 2, name: 'Diagnostics', code: 'BU-DG-02', organisationId: 1, head: 'Dr. Meera Shah', status: 'Active' },
]

const INITIAL_BRANCH_UNITS = [
  { id: 1, name: 'Mumbai Main Branch', code: 'BR-MUM-01', organisationId: 1, businessUnitId: 1, address: 'Andheri West, Mumbai', manager: 'Mr. Vikram Singh', status: 'Active' },
  { id: 2, name: 'Pune City Branch', code: 'BR-PUN-02', organisationId: 1, businessUnitId: 2, address: 'FC Road, Pune', manager: 'Ms. Kavita Desai', status: 'Active' },
]

const INITIAL_PATIENT_MASTERS = []
const INITIAL_DOCTOR_MASTERS = []
const INITIAL_SUPPLIER_MASTERS = []
const INITIAL_FINANCIAL_YEARS = []

// ---- CSV import/export helpers (used by Patient / Doctor / Supplier Master upload & template) ----

// Splits a single CSV line into values, supporting double-quoted fields so that
// values containing commas (e.g. "Mumbai, India") are handled correctly.
function parseCsvLine(line) {
  const values = []
  let current = ''
  let insideQuotes = false

  for (let i = 0; i < line.length; i += 1) {
    const char = line[i]
    if (char === '"') {
      if (insideQuotes && line[i + 1] === '"') {
        current += '"'
        i += 1
      } else {
        insideQuotes = !insideQuotes
      }
    } else if (char === ',' && !insideQuotes) {
      values.push(current)
      current = ''
    } else {
      current += char
    }
  }
  values.push(current)
  return values.map((value) => value.trim())
}

// Reads a CSV file (from a <input type="file"> change event) and converts each
// data row into an object keyed by the given `headers`, e.g. { name: 'Riya', code: 'PT-001', ... }.
// Column matching is case-insensitive and order-independent, so the uploaded file's
// column order doesn't have to exactly match the downloaded template.
function parseCsvFile(file, headers) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Unable to read the selected file.'))
    reader.onload = () => {
      try {
        const text = String(reader.result || '')
        const lines = text.split(/\r\n|\n|\r/).filter((line) => line.trim().length > 0)
        if (!lines.length) {
          resolve([])
          return
        }

        const fileHeaders = parseCsvLine(lines[0]).map((h) => h.toLowerCase())
        const dataLines = lines.slice(1)

        const rows = dataLines.map((line) => {
          const values = parseCsvLine(line)
          const row = {}
          headers.forEach((headerKey) => {
            const colIndex = fileHeaders.indexOf(headerKey.toLowerCase())
            row[headerKey] = colIndex !== -1 ? (values[colIndex] ?? '').trim() : ''
          })
          return row
        })

        resolve(rows)
      } catch {
        reject(new Error('Unable to parse the CSV file. Please check the format and try again.'))
      }
    }
    reader.readAsText(file)
  })
}

// Triggers a browser download of a CSV template containing just the header row,
// so users know the exact column names/order expected for bulk upload.
function downloadCsvTemplate(filename, headers) {
  const csvContent = `${headers.join(',')}\n`
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.setAttribute('download', filename)
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

function loadStoredMasters(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : fallback
  } catch {
    return fallback
  }
}

function saveStoredMasters(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify(data))
  } catch {
    // ignore storage errors in demo mode
  }
}

// Like loadStoredMasters, but for object-shaped data (e.g. permission maps) instead of arrays.
function loadStoredObject(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : fallback
  } catch {
    return fallback
  }
}

// ---- Access Management: module-wise permission matrix ----
const ACCESS_MODULES = [
  { key: 'organisation', label: 'Organisation Management' },
  { key: 'business', label: 'Business Unit' },
  { key: 'branch', label: 'Branch Unit' },
  { key: 'users', label: 'User Management' },
  { key: 'patient-masters', label: 'Patient Master' },
  { key: 'doctor-masters', label: 'Doctor Master' },
  { key: 'supplier-masters', label: 'Supplier Master' },
  { key: 'financial-year', label: 'Financial Year' },
  { key: 'hospital-patient-fees', label: 'Patient Fees' },
  { key: 'hospital-expenses', label: 'Expenses' },
  { key: 'hospital-purchases', label: 'Purchases' },
  { key: 'hospital-gst-report', label: 'GST Report' },
  { key: 'hospital-alerts', label: 'Alerts' },
  { key: 'role-assignment', label: 'Role Assignment' },
]

const ACCESS_ACTIONS = [
  { key: 'view', label: 'View' },
  { key: 'add', label: 'Add' },
  { key: 'edit', label: 'Edit' },
  { key: 'delete', label: 'Delete' },
]

// Platform Admin is intentionally excluded — it always has full access by design.
const ACCESS_EDITABLE_ROLES = ['Admin', 'Accountant']

const ACCOUNTANT_DEFAULT_MODULES = [
  'patient-masters',
  'doctor-masters',
  'supplier-masters',
  'financial-year',
  'hospital-patient-fees',
  'hospital-expenses',
  'hospital-purchases',
  'hospital-gst-report',
  'hospital-alerts',
]

function buildDefaultAccessPermissions() {
  const defaults = {}
  ACCESS_EDITABLE_ROLES.forEach((role) => {
    defaults[role] = {}
    ACCESS_MODULES.forEach((module) => {
      if (role === 'Admin') {
        // Admin gets full access to every module except assigning other users' roles.
        defaults[role][module.key] = {
          view: true,
          add: true,
          edit: true,
          delete: module.key !== 'role-assignment',
        }
      } else {
        const allowed = ACCOUNTANT_DEFAULT_MODULES.includes(module.key)
        defaults[role][module.key] = { view: allowed, add: allowed, edit: allowed, delete: false }
      }
    })
  })
  return defaults
}

function mapOrganisationRecord(record) {
  return {
    id: record.id,
    name: record.name,
    code: record.code,
    location: record.location,
    email: record.email,
    status: record.status,
    created_at: record.created_at,
  }
}

function mapBusinessUnitRecord(record) {
  return {
    id: record.id,
    name: record.name,
    code: record.code,
    organisationId: record.organisation_id ?? record.organisationId,
    head: record.head,
    status: record.status,
    created_at: record.created_at,
  }
}

function mapBranchUnitRecord(record) {
  return {
    id: record.id,
    name: record.name,
    code: record.code,
    organisationId: record.organisation_id ?? record.organisationId,
    businessUnitId: record.business_unit_id ?? record.businessUnitId,
    address: record.address,
    manager: record.manager,
    status: record.status,
    created_at: record.created_at,
  }
}

function mapFinancialYearRecord(record) {
  return {
    id: record.id,
    name: record.name,
    startDate: record.start_date ?? record.startDate,
    endDate: record.end_date ?? record.endDate,
    organisationId: record.organisation_id ?? record.organisationId,
    status: record.status,
  }
}

function flattenMenuItems(items, output = []) {
  items.forEach((item) => {
    if (item.children) {
      flattenMenuItems(item.children, output)
    } else {
      output.push(item)
    }
  })
  return output
}

function findMenuItem(items, key) {
  for (const item of items) {
    if (item.key === key) return item
    if (item.children) {
      const found = findMenuItem(item.children, key)
      if (found) return found
    }
  }
  return null
}

// Removes menu items whose module the given role does not have "view" permission for
// (per the Access Management matrix). Items not present in ACCESS_MODULES (dashboard,
// group headers, etc.) are always kept. Group headers are dropped once all their
// children are filtered out.
function filterMenuByPermissions(items, rolePermissions) {
  return items.reduce((acc, item) => {
    if (item.children) {
      const filteredChildren = filterMenuByPermissions(item.children, rolePermissions)
      if (filteredChildren.length > 0) {
        acc.push({ ...item, children: filteredChildren })
      }
      return acc
    }
    const isGatedModule = ACCESS_MODULES.some((module) => module.key === item.key)
    if (!isGatedModule || rolePermissions[item.key]?.view) {
      acc.push(item)
    }
    return acc
  }, [])
}

function OrganisationManagementPanel({ organisations, setOrganisations }) {
  const [showForm, setShowForm] = useState(false)
  const [message, setMessage] = useState('')
  const [editingOrganisationId, setEditingOrganisationId] = useState(null)
  const [form, setForm] = useState({
    name: '',
    code: '',
    location: '',
    email: '',
    status: 'Active',
  })

  const clearForm = () => {
    setForm({ name: '', code: '', location: '', email: '', status: 'Active' })
    setEditingOrganisationId(null)
  }

  const handleCreate = async (event) => {
    event.preventDefault()

    const payload = {
      name: form.name,
      code: form.code,
      location: form.location,
      email: form.email,
      status: form.status,
    }

    if (editingOrganisationId) {
      if (isSupabaseEnabled && supabase) {
        const { data, error } = await supabase
          .from('organisations')
          .update(payload)
          .eq('id', editingOrganisationId)
          .select('*')

        if (!error && data?.[0]) {
          setOrganisations((prev) =>
            prev.map((org) => (org.id === editingOrganisationId ? mapOrganisationRecord(data[0]) : org)),
          )
          clearForm()
          setShowForm(false)
          setMessage('Organisation updated successfully.')
          setTimeout(() => setMessage(''), 2500)
          return
        }

        setMessage(error?.message || 'Unable to update organisation.')
        setTimeout(() => setMessage(''), 4000)
        return
      }

      setOrganisations((prev) =>
        prev.map((org) =>
          org.id === editingOrganisationId
            ? { ...org, name: form.name, code: form.code, location: form.location, email: form.email, status: form.status }
            : org,
        ),
      )
      clearForm()
      setShowForm(false)
      setMessage('Organisation updated successfully.')
      setTimeout(() => setMessage(''), 2500)
      return
    }

    if (isSupabaseEnabled && supabase) {
      const { data, error } = await supabase.from('organisations').insert([payload]).select('*')

      if (!error && data?.[0]) {
        setOrganisations((prev) => [...prev, mapOrganisationRecord(data[0])])
        clearForm()
        setShowForm(false)
        setMessage('Organisation created successfully.')
        setTimeout(() => setMessage(''), 2500)
        return
      }

      setMessage(error?.message || 'Unable to save organisation.')
      setTimeout(() => setMessage(''), 4000)
      return
    }

    const newOrg = { id: Date.now(), ...form }
    setOrganisations((prev) => [...prev, newOrg])
    clearForm()
    setShowForm(false)
    setMessage('Organisation created successfully.')
    setTimeout(() => setMessage(''), 2500)
  }

  const handleEditOrganisation = (org) => {
    setForm({
      name: org.name || '',
      code: org.code || '',
      location: org.location || '',
      email: org.email || '',
      status: org.status || 'Active',
    })
    setEditingOrganisationId(org.id)
    setShowForm(true)
  }

  const handleDeleteOrganisation = async (organisationId) => {
    const confirmed = window.confirm('Delete this organisation?')
    if (!confirmed) return

    if (isSupabaseEnabled && supabase) {
      const { error } = await supabase.from('organisations').delete().eq('id', organisationId)
      if (error) {
        setMessage(error.message || 'Unable to delete organisation.')
        setTimeout(() => setMessage(''), 4000)
        return
      }
    }

    setOrganisations((prev) => prev.filter((org) => org.id !== organisationId))
    setMessage('Organisation deleted.')
    setTimeout(() => setMessage(''), 2500)
  }

  return (
    <section className="rounded-2xl border border-slate-700/80 bg-slate-800/80 p-6 shadow-xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-xl font-semibold text-white">Organisation Management</h3>
          <p className="mt-1 text-sm text-slate-300">Create and manage hospital organisations.</p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((prev) => !prev)}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
        >
          <FiPlus size={16} />
          Create Organisation
        </button>
      </div>

      {message && (
        <p className="mt-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">
          {message}
        </p>
      )}

      {showForm && (
        <form onSubmit={handleCreate} className="mt-5 grid gap-4 rounded-xl border border-slate-700/80 bg-slate-900/50 p-4 sm:grid-cols-2">
          <div className="space-y-1 sm:col-span-2">
            <label className="text-sm text-slate-300">Organisation Name</label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
              className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white outline-none focus:border-blue-500"
              placeholder="e.g. City General Hospital"
            />
          </div>
          <div className="space-y-1">
            <label className="text-sm text-slate-300">Organisation Code</label>
            <input
              required
              value={form.code}
              onChange={(e) => setForm((prev) => ({ ...prev, code: e.target.value }))}
              className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white outline-none focus:border-blue-500"
              placeholder="ORG-001"
            />
          </div>
          <div className="space-y-1">
            <label className="text-sm text-slate-300">Location</label>
            <input
              required
              value={form.location}
              onChange={(e) => setForm((prev) => ({ ...prev, location: e.target.value }))}
              className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white outline-none focus:border-blue-500"
              placeholder="City, Country"
            />
          </div>
          <div className="space-y-1">
            <label className="text-sm text-slate-300">Contact Email</label>
            <input
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
              className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white outline-none focus:border-blue-500"
              placeholder="admin@hospital.com"
            />
          </div>
          <div className="space-y-1">
            <label className="text-sm text-slate-300">Status</label>
            <select
              value={form.status}
              onChange={(e) => setForm((prev) => ({ ...prev, status: e.target.value }))}
              className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white outline-none focus:border-blue-500"
            >
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>
          </div>
          <div className="flex gap-2 sm:col-span-2">
            <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">
              {editingOrganisationId ? 'Update Organisation' : 'Save Organisation'}
            </button>
            <button
              type="button"
              onClick={() => {
                clearForm()
                setShowForm(false)
              }}
              className="rounded-lg border border-slate-600 px-4 py-2 text-sm text-slate-300 hover:bg-slate-700"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="mt-5 overflow-x-auto rounded-xl border border-slate-700/80">
        <table className="min-w-full text-left text-sm">
          <thead>
            <tr className="bg-slate-900/70 text-slate-300">
              <th className="px-4 py-3 font-semibold">Name</th>
              <th className="px-4 py-3 font-semibold">Code</th>
              <th className="px-4 py-3 font-semibold">Location</th>
              <th className="px-4 py-3 font-semibold">Email</th>
              <th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 font-semibold">Action</th>
            </tr>
          </thead>
          <tbody>
            {organisations.map((org) => (
              <tr key={org.id} className="border-t border-slate-700/80">
                <td className="px-4 py-3 text-slate-100">{org.name}</td>
                <td className="px-4 py-3 text-slate-300">{org.code}</td>
                <td className="px-4 py-3 text-slate-300">{org.location}</td>
                <td className="px-4 py-3 text-slate-300">{org.email}</td>
                <td className="px-4 py-3">
                  <span className="rounded-full bg-emerald-500/20 px-2.5 py-1 text-xs text-emerald-300">{org.status}</span>
                </td>
                <td className="px-4 py-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleEditOrganisation(org)}
                    className="rounded-lg bg-slate-600 px-3 py-1 text-xs font-semibold text-white hover:bg-slate-500"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteOrganisation(org.id)}
                    className="rounded-lg bg-red-600 px-3 py-1 text-xs font-semibold text-white hover:bg-red-700"
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function BusinessUnitManagementPanel({ businessUnits, setBusinessUnits, organisations }) {
  const [showForm, setShowForm] = useState(false)
  const [message, setMessage] = useState('')
  const [undoItem, setUndoItem] = useState(null)
  const [undoTimeoutId, setUndoTimeoutId] = useState(null)
  const [editingBusinessUnitId, setEditingBusinessUnitId] = useState(null)
  const [form, setForm] = useState({
    name: '',
    code: '',
    organisationId: '',
    head: '',
    status: 'Active',
  })

  useEffect(() => {
    if (!form.organisationId && organisations.length > 0) {
      setForm((prev) => ({ ...prev, organisationId: organisations[0].id }))
    }
  }, [organisations, form.organisationId])

  const getOrgName = (orgId) => organisations.find((org) => org.id === orgId)?.name ?? 'N/A'

  const clearForm = () => {
    setForm({
      name: '',
      code: '',
      organisationId: organisations[0]?.id ?? '',
      head: '',
      status: 'Active',
    })
    setEditingBusinessUnitId(null)
  }

  const handleCreate = async (event) => {
    event.preventDefault()

    const payload = {
      name: form.name,
      code: form.code,
      organisation_id: Number(form.organisationId),
      head: form.head,
      status: form.status,
    }

    if (editingBusinessUnitId) {
      if (isSupabaseEnabled && supabase) {
        const { data, error } = await supabase
          .from('business_units')
          .update(payload)
          .eq('id', editingBusinessUnitId)
          .select('*')

        if (!error && data?.[0]) {
          setBusinessUnits((prev) => prev.map((unit) => (unit.id === editingBusinessUnitId ? mapBusinessUnitRecord(data[0]) : unit)))
          clearForm()
          setShowForm(false)
          setMessage('Business Unit updated successfully.')
          setTimeout(() => setMessage(''), 2500)
          return
        }

        console.error('Supabase update business_unit error:', error)
        setMessage(error?.message || error?.details || 'Unable to update business unit right now.')
        setTimeout(() => setMessage(''), 4000)
        return
      }

      setBusinessUnits((prev) =>
        prev.map((unit) =>
          unit.id === editingBusinessUnitId
            ? {
                ...unit,
                name: form.name,
                code: form.code,
                organisationId: Number(form.organisationId),
                head: form.head,
                status: form.status,
              }
            : unit,
        ),
      )
      clearForm()
      setShowForm(false)
      setMessage('Business Unit updated successfully.')
      setTimeout(() => setMessage(''), 2500)
      return
    }

    if (isSupabaseEnabled && supabase) {
      const { data, error } = await supabase.from('business_units').insert([payload]).select('*')

      if (!error && data?.[0]) {
        setBusinessUnits((prev) => [...prev, mapBusinessUnitRecord(data[0])])
        clearForm()
        setShowForm(false)
        setMessage('Business Unit created successfully.')
        setTimeout(() => setMessage(''), 2500)
        return
      }

      console.error('Supabase insert business_unit error:', error)
      setMessage(error?.message || error?.details || 'Unable to save business unit right now.')
      setTimeout(() => setMessage(''), 4000)
      return
    }

    const newUnit = {
      id: Date.now(),
      name: form.name,
      code: form.code,
      organisationId: Number(form.organisationId),
      head: form.head,
      status: form.status,
    }
    setBusinessUnits((prev) => [...prev, newUnit])
    setForm({
      name: '',
      code: '',
      organisationId: organisations[0]?.id ?? '',
      head: '',
      status: 'Active',
    })
    setShowForm(false)
    setMessage('Business Unit created successfully.')
    setTimeout(() => setMessage(''), 2500)
  }

  const handleDeleteBusinessUnit = (businessUnitId) => {
    const confirmed = window.confirm('Delete this business unit? This action cannot be undone.')
    if (!confirmed) return

    const deletedBusinessUnit = businessUnits.find((unit) => unit.id === businessUnitId)
    if (!deletedBusinessUnit) return

    setBusinessUnits((prev) => prev.filter((unit) => unit.id !== businessUnitId))
    setUndoItem({ entity: deletedBusinessUnit, action: 'businessUnit', id: businessUnitId })
    if (undoTimeoutId) {
      window.clearTimeout(undoTimeoutId)
    }

    const timeoutId = window.setTimeout(async () => {
      setUndoItem(null)
      setUndoTimeoutId(null)
      if (!isSupabaseEnabled || !supabase) return

      const { error } = await supabase.from('business_units').delete().eq('id', businessUnitId)
      if (error) {
        console.error('Supabase delete business unit error:', error)
        setMessage(error?.message || 'Unable to delete business unit.')
        setTimeout(() => setMessage(''), 4000)
      }
    }, 5000)

    setUndoTimeoutId(timeoutId)
    setMessage('Business Unit deleted. Undo?')
    setTimeout(() => setMessage(''), 2500)
  }

  const handleEditBusinessUnit = (unit) => {
    setForm({
      name: unit.name || '',
      code: unit.code || '',
      organisationId: unit.organisationId ?? organisations[0]?.id ?? '',
      head: unit.head || '',
      status: unit.status || 'Active',
    })
    setEditingBusinessUnitId(unit.id)
    setShowForm(true)
  }

  const handleCancelEditBusinessUnit = () => {
    clearForm()
    setShowForm(false)
  }

  const handleUndoBusinessUnit = () => {
    if (!undoItem) return

    if (undoTimeoutId) {
      window.clearTimeout(undoTimeoutId)
      setUndoTimeoutId(null)
    }

    setBusinessUnits((prev) => [undoItem.entity, ...prev])
    setUndoItem(null)
    setMessage('Business Unit restore undone.')
    setTimeout(() => setMessage(''), 2500)
  }

  return (
    <section className="rounded-2xl border border-slate-700/80 bg-slate-800/80 p-6 shadow-xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-xl font-semibold text-white">Business Unit Management</h3>
          <p className="mt-1 text-sm text-slate-300">Create and manage business units under organisations.</p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((prev) => !prev)}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
        >
          <FiPlus size={16} />
          Create Business Unit
        </button>
      </div>

      {message && (
        <p className="mt-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">
          {message}
        </p>
      )}

      {showForm && (
        <form onSubmit={handleCreate} className="mt-5 grid gap-4 rounded-xl border border-slate-700/80 bg-slate-900/50 p-4 sm:grid-cols-2">
          <div className="space-y-1 sm:col-span-2">
            <label className="text-sm text-slate-300">Business Unit Name</label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
              className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white outline-none focus:border-blue-500"
              placeholder="e.g. Cardiology"
            />
          </div>
          <div className="space-y-1">
            <label className="text-sm text-slate-300">Unit Code</label>
            <input
              required
              value={form.code}
              onChange={(e) => setForm((prev) => ({ ...prev, code: e.target.value }))}
              className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white outline-none focus:border-blue-500"
              placeholder="BU-001"
            />
          </div>
          <div className="space-y-1">
            <label className="text-sm text-slate-300">Organisation</label>
            <select
              required
              value={form.organisationId}
              onChange={(e) => setForm((prev) => ({ ...prev, organisationId: e.target.value }))}
              className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white outline-none focus:border-blue-500"
            >
              {organisations.map((org) => (
                <option key={org.id} value={org.id}>
                  {org.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-sm text-slate-300">Unit Head</label>
            <input
              required
              value={form.head}
              onChange={(e) => setForm((prev) => ({ ...prev, head: e.target.value }))}
              className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white outline-none focus:border-blue-500"
              placeholder="Manager name"
            />
          </div>
          <div className="space-y-1">
            <label className="text-sm text-slate-300">Status</label>
            <select
              value={form.status}
              onChange={(e) => setForm((prev) => ({ ...prev, status: e.target.value }))}
              className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white outline-none focus:border-blue-500"
            >
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>
          </div>
          <div className="flex gap-2 sm:col-span-2">
            <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">
              {editingBusinessUnitId ? 'Update Business Unit' : 'Save Business Unit'}
            </button>
            <button
              type="button"
              onClick={handleCancelEditBusinessUnit}
              className="rounded-lg border border-slate-600 px-4 py-2 text-sm text-slate-300 hover:bg-slate-700"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="mt-5 overflow-x-auto rounded-xl border border-slate-700/80">
        <table className="min-w-full text-left text-sm">
          <thead>
            <tr className="bg-slate-900/70 text-slate-300">
              <th className="px-4 py-3 font-semibold">Unit Name</th>
              <th className="px-4 py-3 font-semibold">Code</th>
              <th className="px-4 py-3 font-semibold">Organisation</th>
              <th className="px-4 py-3 font-semibold">Unit Head</th>
              <th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 font-semibold">Action</th>
            </tr>
          </thead>
          <tbody>
            {businessUnits.map((unit) => (
              <tr key={unit.id} className="border-t border-slate-700/80">
                <td className="px-4 py-3 text-slate-100">{unit.name}</td>
                <td className="px-4 py-3 text-slate-300">{unit.code}</td>
                <td className="px-4 py-3 text-slate-300">{getOrgName(unit.organisationId)}</td>
                <td className="px-4 py-3 text-slate-300">{unit.head}</td>
                <td className="px-4 py-3">
                  <span className="rounded-full bg-emerald-500/20 px-2.5 py-1 text-xs text-emerald-300">{unit.status}</span>
                </td>
                <td className="px-4 py-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleEditBusinessUnit(unit)}
                    className="rounded-lg bg-slate-600 px-3 py-1 text-xs font-semibold text-white hover:bg-slate-500"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteBusinessUnit(unit.id)}
                    className="rounded-lg bg-red-600 px-3 py-1 text-xs font-semibold text-white hover:bg-red-700"
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function BranchUnitManagementPanel({ branchUnits, setBranchUnits, businessUnits, organisations }) {
  const [showForm, setShowForm] = useState(false)
  const [message, setMessage] = useState('')
  const [undoItem, setUndoItem] = useState(null)
  const [undoTimeoutId, setUndoTimeoutId] = useState(null)
  const [editingBranchUnitId, setEditingBranchUnitId] = useState(null)
  const [form, setForm] = useState({
    name: '',
    code: '',
    organisationId: '',
    businessUnitId: '',
    address: '',
    manager: '',
    status: 'Active',
  })

  useEffect(() => {
    if (!form.organisationId && organisations.length > 0) {
      const defaultOrgId = organisations[0].id
      const defaultBusiness = businessUnits.find((unit) => unit.organisationId === defaultOrgId)
      setForm((prev) => ({
        ...prev,
        organisationId: defaultOrgId,
        businessUnitId: defaultBusiness?.id ?? '',
      }))
    }
  }, [organisations, businessUnits, form.organisationId])

  const getBusinessUnitName = (unitId) =>
    businessUnits.find((unit) => unit.id === unitId)?.name ?? 'N/A'

  const getOrganisationName = (organisationId) =>
    organisations.find((org) => org.id === organisationId)?.name ?? 'N/A'

  const clearForm = () => {
    setForm({
      name: '',
      code: '',
      organisationId: organisations[0]?.id ?? '',
      businessUnitId: businessUnits[0]?.id ?? '',
      address: '',
      manager: '',
      status: 'Active',
    })
    setEditingBranchUnitId(null)
  }

  const handleCreate = async (event) => {
    event.preventDefault()

    const payload = {
      name: form.name,
      code: form.code,
      organisation_id: Number(form.organisationId),
      business_unit_id: Number(form.businessUnitId),
      address: form.address,
      manager: form.manager,
      status: form.status,
    }

    if (editingBranchUnitId) {
      if (isSupabaseEnabled && supabase) {
        const { data, error } = await supabase
          .from('branches')
          .update(payload)
          .eq('id', editingBranchUnitId)
          .select('*')

        if (!error && data?.[0]) {
          setBranchUnits((prev) => prev.map((branch) => (branch.id === editingBranchUnitId ? mapBranchUnitRecord(data[0]) : branch)))
          clearForm()
          setShowForm(false)
          setMessage('Branch Unit updated successfully.')
          setTimeout(() => setMessage(''), 2500)
          return
        }

        console.error('Supabase update branch error:', error)
        setMessage(error?.message || error?.details || 'Unable to update branch unit right now.')
        setTimeout(() => setMessage(''), 4000)
        return
      }

      setBranchUnits((prev) =>
        prev.map((branch) =>
          branch.id === editingBranchUnitId
            ? {
                ...branch,
                name: form.name,
                code: form.code,
                organisationId: Number(form.organisationId),
                businessUnitId: Number(form.businessUnitId),
                address: form.address,
                manager: form.manager,
                status: form.status,
              }
            : branch,
        ),
      )
      clearForm()
      setShowForm(false)
      setMessage('Branch Unit updated successfully.')
      setTimeout(() => setMessage(''), 2500)
      return
    }

    if (isSupabaseEnabled && supabase) {
      const { data, error } = await supabase.from('branches').insert([payload]).select('*')

      if (!error && data?.[0]) {
        setBranchUnits((prev) => [...prev, mapBranchUnitRecord(data[0])])
        clearForm()
        setShowForm(false)
        setMessage('Branch Unit created successfully.')
        setTimeout(() => setMessage(''), 2500)
        return
      }

      console.error('Supabase insert branch error:', error)
      setMessage(error?.message || error?.details || 'Unable to save branch unit right now.')
      setTimeout(() => setMessage(''), 4000)
      return
    }

    const newBranch = {
      id: Date.now(),
      name: form.name,
      code: form.code,
      organisationId: Number(form.organisationId),
      businessUnitId: Number(form.businessUnitId),
      address: form.address,
      manager: form.manager,
      status: form.status,
    }
    setBranchUnits((prev) => [...prev, newBranch])
    setForm({
      name: '',
      code: '',
      businessUnitId: businessUnits[0]?.id ?? '',
      address: '',
      manager: '',
      status: 'Active',
    })
    setShowForm(false)
    setMessage('Branch Unit created successfully.')
    setTimeout(() => setMessage(''), 2500)
  }

  const handleDeleteBranchUnit = (branchId) => {
    const confirmed = window.confirm('Delete this branch unit? This action cannot be undone.')
    if (!confirmed) return

    const deletedBranch = branchUnits.find((branch) => branch.id === branchId)
    if (!deletedBranch) return

    setBranchUnits((prev) => prev.filter((branch) => branch.id !== branchId))
    setUndoItem({ entity: deletedBranch, action: 'branchUnit', id: branchId })
    if (undoTimeoutId) {
      window.clearTimeout(undoTimeoutId)
    }

    const timeoutId = window.setTimeout(async () => {
      setUndoItem(null)
      setUndoTimeoutId(null)
      if (!isSupabaseEnabled || !supabase) return

      const { error } = await supabase.from('branches').delete().eq('id', branchId)
      if (error) {
        console.error('Supabase delete branch error:', error)
        setMessage(error?.message || 'Unable to delete branch unit.')
        setTimeout(() => setMessage(''), 4000)
      }
    }, 5000)

    setUndoTimeoutId(timeoutId)
    setMessage('Branch Unit deleted. Undo?')
    setTimeout(() => setMessage(''), 2500)
  }

  const handleEditBranchUnit = (branch) => {
    setForm({
      name: branch.name || '',
      code: branch.code || '',
      organisationId: branch.organisationId ?? organisations[0]?.id ?? '',
      businessUnitId: branch.businessUnitId ?? businessUnits[0]?.id ?? '',
      address: branch.address || '',
      manager: branch.manager || '',
      status: branch.status || 'Active',
    })
    setEditingBranchUnitId(branch.id)
    setShowForm(true)
  }

  const handleCancelEditBranchUnit = () => {
    clearForm()
    setShowForm(false)
  }

  const handleUndoBranchUnit = () => {
    if (!undoItem) return

    if (undoTimeoutId) {
      window.clearTimeout(undoTimeoutId)
      setUndoTimeoutId(null)
    }

    setBranchUnits((prev) => [undoItem.entity, ...prev])
    setUndoItem(null)
    setMessage('Branch Unit restore undone.')
    setTimeout(() => setMessage(''), 2500)
  }

  return (
    <section className="rounded-2xl border border-slate-700/80 bg-slate-800/80 p-6 shadow-xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-xl font-semibold text-white">Branch Unit Management</h3>
          <p className="mt-1 text-sm text-slate-300">Create and manage branch units under business units.</p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((prev) => !prev)}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
        >
          <FiPlus size={16} />
          Create Branch Unit
        </button>
      </div>

      {message && (
        <p className="mt-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">
          {message}
        </p>
      )}

      {showForm && (
        <form onSubmit={handleCreate} className="mt-5 grid gap-4 rounded-xl border border-slate-700/80 bg-slate-900/50 p-4 sm:grid-cols-2">
          <div className="space-y-1 sm:col-span-2">
            <label className="text-sm text-slate-300">Branch Name</label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
              className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white outline-none focus:border-blue-500"
              placeholder="e.g. Andheri Branch"
            />
          </div>
          <div className="space-y-1">
            <label className="text-sm text-slate-300">Branch Code</label>
            <input
              required
              value={form.code}
              onChange={(e) => setForm((prev) => ({ ...prev, code: e.target.value }))}
              className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white outline-none focus:border-blue-500"
              placeholder="BR-001"
            />
          </div>
          <div className="space-y-1">
            <label className="text-sm text-slate-300">Organisation</label>
            <select
              required
              value={form.organisationId}
              onChange={(e) => {
                const orgId = Number(e.target.value)
                const firstUnit = businessUnits.find((unit) => unit.organisationId === orgId)
                setForm((prev) => ({
                  ...prev,
                  organisationId: orgId,
                  businessUnitId: firstUnit?.id ?? '',
                }))
              }}
              className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white outline-none focus:border-blue-500"
            >
              {organisations.map((org) => (
                <option key={org.id} value={org.id}>
                  {org.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-sm text-slate-300">Business Unit</label>
            <select
              required
              value={form.businessUnitId}
              onChange={(e) => setForm((prev) => ({ ...prev, businessUnitId: Number(e.target.value) }))}
              className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white outline-none focus:border-blue-500"
            >
              {businessUnits
                .filter((unit) => unit.organisationId === Number(form.organisationId))
                .map((unit) => (
                  <option key={unit.id} value={unit.id}>
                    {unit.name}
                  </option>
                ))}
            </select>
          </div>
          <div className="space-y-1 sm:col-span-2">
            <label className="text-sm text-slate-300">Address</label>
            <input
              required
              value={form.address}
              onChange={(e) => setForm((prev) => ({ ...prev, address: e.target.value }))}
              className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white outline-none focus:border-blue-500"
              placeholder="Full branch address"
            />
          </div>
          <div className="space-y-1">
            <label className="text-sm text-slate-300">Branch Manager</label>
            <input
              required
              value={form.manager}
              onChange={(e) => setForm((prev) => ({ ...prev, manager: e.target.value }))}
              className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white outline-none focus:border-blue-500"
              placeholder="Manager name"
            />
          </div>
          <div className="space-y-1">
            <label className="text-sm text-slate-300">Status</label>
            <select
              value={form.status}
              onChange={(e) => setForm((prev) => ({ ...prev, status: e.target.value }))}
              className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white outline-none focus:border-blue-500"
            >
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>
          </div>
          <div className="flex gap-2 sm:col-span-2">
            <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">
              {editingBranchUnitId ? 'Update Branch Unit' : 'Save Branch Unit'}
            </button>
            <button
              type="button"
              onClick={handleCancelEditBranchUnit}
              className="rounded-lg border border-slate-600 px-4 py-2 text-sm text-slate-300 hover:bg-slate-700"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="mt-5 overflow-x-auto rounded-xl border border-slate-700/80">
        <table className="min-w-full text-left text-sm">
          <thead>
            <tr className="bg-slate-900/70 text-slate-300">
              <th className="px-4 py-3 font-semibold">Branch Name</th>
              <th className="px-4 py-3 font-semibold">Code</th>
              <th className="px-4 py-3 font-semibold">Business Unit</th>
              <th className="px-4 py-3 font-semibold">Address</th>
              <th className="px-4 py-3 font-semibold">Manager</th>
              <th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 font-semibold">Action</th>
            </tr>
          </thead>
          <tbody>
            {branchUnits.map((branch) => (
              <tr key={branch.id} className="border-t border-slate-700/80">
                <td className="px-4 py-3 text-slate-100">{branch.name}</td>
                <td className="px-4 py-3 text-slate-300">{branch.code}</td>
                <td className="px-4 py-3 text-slate-300">{getOrganisationName(branch.organisationId)}</td>
                <td className="px-4 py-3 text-slate-300">{getBusinessUnitName(branch.businessUnitId)}</td>
                <td className="px-4 py-3 text-slate-300">{branch.address}</td>
                <td className="px-4 py-3 text-slate-300">{branch.manager}</td>
                <td className="px-4 py-3">
                  <span className="rounded-full bg-emerald-500/20 px-2.5 py-1 text-xs text-emerald-300">{branch.status}</span>
                </td>
                <td className="px-4 py-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleEditBranchUnit(branch)}
                    className="rounded-lg bg-slate-600 px-3 py-1 text-xs font-semibold text-white hover:bg-slate-500"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteBranchUnit(branch.id)}
                    className="rounded-lg bg-red-600 px-3 py-1 text-xs font-semibold text-white hover:bg-red-700"
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function UserManagementPanel({ organisations, businessUnits, branchUnits }) {
  const {
    users,
    addUser,
    updateUser,
    deleteUser,
    softDeleteUser,
    restoreUser,
    confirmDeleteUser,
    assignableRoles,
  } = useAuth()
  const [showForm, setShowForm] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [undoItem, setUndoItem] = useState(null)
  const [undoTimeoutId, setUndoTimeoutId] = useState(null)
  const [editingUserId, setEditingUserId] = useState(null)

  const getOrganisationName = (organisationId) =>
    organisations.find((org) => org.id === organisationId)?.name ?? '-'

  const getBusinessUnitName = (unitId) =>
    businessUnits.find((unit) => unit.id === unitId)?.name ?? '-'

  const getBranchUnitName = (branchId) =>
    branchUnits.find((branch) => branch.id === branchId)?.name ?? '-'

  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    organisationId: '',
    businessUnitId: '',
    branchUnitId: '',
    role: 'Admin',
    status: 'Active',
  })

  useEffect(() => {
    if (!form.organisationId && organisations.length > 0) {
      const defaultOrgId = organisations[0].id
      const defaultBuId = businessUnits.find((unit) => unit.organisationId === defaultOrgId)?.id ?? ''
      const defaultBranchId = branchUnits.find((branch) => branch.businessUnitId === defaultBuId)?.id ?? ''
      setForm((prev) => ({
        ...prev,
        organisationId: defaultOrgId,
        businessUnitId: defaultBuId,
        branchUnitId: defaultBranchId,
      }))
    }
  }, [organisations, businessUnits, branchUnits, form.organisationId])

  const getDefaultOrganisationId = () => organisations[0]?.id ?? ''
  const getDefaultBusinessUnitId = () =>
    businessUnits.find((unit) => unit.organisationId === getDefaultOrganisationId())?.id ?? ''
  const getDefaultBranchUnitId = () =>
    branchUnits.find((branch) => branch.businessUnitId === getDefaultBusinessUnitId())?.id ?? ''

  const clearForm = () => {
    setForm({
      name: '',
      email: '',
      phone: '',
      organisationId: getDefaultOrganisationId(),
      businessUnitId: getDefaultBusinessUnitId(),
      branchUnitId: getDefaultBranchUnitId(),
      role: 'Admin',
      status: 'Active',
    })
    setEditingUserId(null)
  }

  const handleCreate = async (event) => {
    event.preventDefault()
    setError('')

    if (editingUserId) {
      const result = await updateUser(editingUserId, {
        ...form,
        organisationId: Number(form.organisationId),
        businessUnitId: Number(form.businessUnitId),
        branchUnitId: Number(form.branchUnitId),
      })

      if (!result.success) {
        setError(result.message)
        return
      }

      setMessage(result.message || 'User updated successfully.')
      clearForm()
      setShowForm(false)
      setTimeout(() => setMessage(''), 2500)
      return
    }

    const result = await addUser({
      ...form,
      organisationId: Number(form.organisationId),
      businessUnitId: Number(form.businessUnitId),
      branchUnitId: Number(form.branchUnitId),
    })

    if (!result.success) {
      setError(result.message)
      return
    }

    clearForm()
    setShowForm(false)
    setMessage(result.message || 'User created successfully.')
    setTimeout(() => setMessage(''), 2500)
  }

  const handleEditUser = (user) => {
    setForm({
      name: user.name || '',
      email: user.email || '',
      phone: user.phone || '',
      organisationId: user.organisationId || getDefaultOrganisationId(),
      businessUnitId: user.businessUnitId || getDefaultBusinessUnitId(),
      branchUnitId: user.branchUnitId || getDefaultBranchUnitId(),
      role: user.role || 'Admin',
      status: user.status || 'Active',
    })
    setEditingUserId(user.id)
    setShowForm(true)
    setError('')
    setMessage('')
  }

  const handleCancelEdit = () => {
    clearForm()
    setShowForm(false)
    setError('')
  }

  const handleDeleteUser = async (userId) => {
    setError('')
    const confirmed = window.confirm('Delete this user? This action cannot be undone.')
    if (!confirmed) return

    const deletedUser = softDeleteUser(userId)
    if (!deletedUser) return

    setUndoItem({ entity: deletedUser, action: 'user', id: userId })
    if (undoTimeoutId) {
      window.clearTimeout(undoTimeoutId)
    }

    const timeoutId = window.setTimeout(async () => {
      setUndoItem(null)
      setUndoTimeoutId(null)
      const success = await confirmDeleteUser(userId)
      if (!success) {
        setMessage('Unable to permanently delete user.')
        setTimeout(() => setMessage(''), 4000)
      }
    }, 5000)

    setUndoTimeoutId(timeoutId)
    setMessage('User deleted. Undo?')
    setTimeout(() => setMessage(''), 2500)
  }

  const handleUndoUser = () => {
    if (!undoItem) return

    if (undoTimeoutId) {
      window.clearTimeout(undoTimeoutId)
      setUndoTimeoutId(null)
    }

    restoreUser(undoItem.entity)
    setUndoItem(null)
    setMessage('User restore undone.')
    setTimeout(() => setMessage(''), 2500)
  }

  return (
    <section className="rounded-2xl border border-slate-700/80 bg-slate-800/80 p-6 shadow-xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-xl font-semibold text-white">User Management</h3>
          <p className="mt-1 text-sm text-slate-300">Create hospital users with Admin, Accountant, or Platform Admin role.</p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((prev) => !prev)}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
        >
          <FiPlus size={16} />
          Create User
        </button>
      </div>

      {message && (
        <p className="mt-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">
          {message}
        </p>
      )}
      {undoItem?.action === 'user' && (
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-slate-600 bg-slate-900/80 px-3 py-2 text-sm text-slate-200">
          <span>{undoItem.entity.name} deleted.</span>
          <button
            type="button"
            onClick={handleUndoUser}
            className="rounded-lg bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700"
          >
            Undo
          </button>
        </div>
      )}
      {error && (
        <p className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
          {error}
        </p>
      )}

      {showForm && (
        <form onSubmit={handleCreate} className="mt-5 grid gap-4 rounded-xl border border-slate-700/80 bg-slate-900/50 p-4 sm:grid-cols-2">
          <div className="space-y-1 sm:col-span-2">
            <label className="text-sm text-slate-300">Full Name</label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
              className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white outline-none focus:border-blue-500"
              placeholder="e.g. Dr. Priya Sharma"
            />
          </div>
          <div className="space-y-1">
            <label className="text-sm text-slate-300">Organisation</label>
            <select
              required
              value={form.organisationId}
              onChange={(e) => {
                const orgId = Number(e.target.value)
                const firstUnit = businessUnits.find((unit) => unit.organisationId === orgId)
                const firstBranch = branchUnits.find((branch) => branch.businessUnitId === firstUnit?.id)
                setForm((prev) => ({
                  ...prev,
                  organisationId: orgId,
                  businessUnitId: firstUnit?.id ?? '',
                  branchUnitId: firstBranch?.id ?? '',
                }))
              }}
              className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white outline-none focus:border-blue-500"
            >
              {organisations.map((org) => (
                <option key={org.id} value={org.id}>
                  {org.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-sm text-slate-300">Business Unit</label>
            <select
              required
              value={form.businessUnitId}
              onChange={(e) => {
                const businessId = Number(e.target.value)
                const firstBranch = branchUnits.find((branch) => branch.businessUnitId === businessId)
                setForm((prev) => ({ ...prev, businessUnitId: businessId, branchUnitId: firstBranch?.id ?? '' }))
              }}
              className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white outline-none focus:border-blue-500"
            >
              {businessUnits
                .filter((unit) => unit.organisationId === Number(form.organisationId))
                .map((unit) => (
                  <option key={unit.id} value={unit.id}>
                    {unit.name}
                  </option>
                ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-sm text-slate-300">Branch Unit</label>
            <select
              required
              value={form.branchUnitId}
              onChange={(e) => setForm((prev) => ({ ...prev, branchUnitId: Number(e.target.value) }))}
              className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white outline-none focus:border-blue-500"
            >
              {branchUnits
                .filter((branch) => branch.businessUnitId === Number(form.businessUnitId))
                .map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-sm text-slate-300">Email</label>
            <input
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
              className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white outline-none focus:border-blue-500"
              placeholder="user@hms.com"
            />
          </div>
          <div className="space-y-1">
            <label className="text-sm text-slate-300">Phone</label>
            <input
              value={form.phone}
              onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))}
              className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white outline-none focus:border-blue-500"
              placeholder="+91 98765 43210"
            />
          </div>
          <div className="space-y-1">
            <label className="text-sm text-slate-300">Role</label>
            <select
              value={form.role}
              onChange={(e) => setForm((prev) => ({ ...prev, role: e.target.value }))}
              className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white outline-none focus:border-blue-500"
            >
              {assignableRoles.map((roleOption) => (
                <option key={roleOption} value={roleOption}>
                  {roleOption}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-sm text-slate-300">Status</label>
            <select
              value={form.status}
              onChange={(e) => setForm((prev) => ({ ...prev, status: e.target.value }))}
              className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white outline-none focus:border-blue-500"
            >
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>
          </div>
          <div className="flex gap-2 sm:col-span-2">
            <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">
              {editingUserId ? 'Update User' : 'Save User'}
            </button>
            <button
              type="button"
              onClick={handleCancelEdit}
              className="rounded-lg border border-slate-600 px-4 py-2 text-sm text-slate-300 hover:bg-slate-700"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="mt-5 overflow-x-auto rounded-xl border border-slate-700/80">
        <table className="min-w-full text-left text-sm">
          <thead>
            <tr className="bg-slate-900/70 text-slate-300">
              <th className="px-4 py-3 font-semibold">Name</th>
              <th className="px-4 py-3 font-semibold">Email</th>
              <th className="px-4 py-3 font-semibold">Organisation</th>
              <th className="px-4 py-3 font-semibold">Business Unit</th>
              <th className="px-4 py-3 font-semibold">Branch</th>
              <th className="px-4 py-3 font-semibold">Phone</th>
              <th className="px-4 py-3 font-semibold">Role</th>
              <th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 font-semibold">Action</th>
            </tr>
          </thead>
          <tbody>
            {users.map((user) => (
              <tr key={user.id} className="border-t border-slate-700/80">
                <td className="px-4 py-3 text-slate-100">{user.name}</td>
                <td className="px-4 py-3 text-slate-300">{user.email}</td>
                <td className="px-4 py-3 text-slate-300">{getOrganisationName(user.organisationId)}</td>
                <td className="px-4 py-3 text-slate-300">{getBusinessUnitName(user.businessUnitId)}</td>
                <td className="px-4 py-3 text-slate-300">{getBranchUnitName(user.branchUnitId)}</td>
                <td className="px-4 py-3 text-slate-300">{user.phone ?? '-'}</td>
                <td className="px-4 py-3">
                  <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${getRoleBadgeClass(user.role)}`}>
                    {user.role}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <span className="rounded-full bg-emerald-500/20 px-2.5 py-1 text-xs text-emerald-300">
                    {user.status ?? 'Active'}
                  </span>
                </td>
                <td className="px-4 py-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleEditUser(user)}
                    className="rounded-lg bg-slate-600 px-3 py-1 text-xs font-semibold text-white hover:bg-slate-500"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteUser(user.id)}
                    className="rounded-lg bg-red-600 px-3 py-1 text-xs font-semibold text-white hover:bg-red-700"
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function RoleAssignmentPanel() {
  const { users, assignRole, assignableRoles } = useAuth()
  const [draftRoles, setDraftRoles] = useState({})
  const [savedMessage, setSavedMessage] = useState('')

  const handleSave = async (userId) => {
    const newRole = draftRoles[userId]
    if (!newRole) return

    const result = await assignRole(userId, newRole)
    if (!result) {
      setSavedMessage(`Unable to update role for user #${userId}`)
      setTimeout(() => setSavedMessage(''), 2500)
      return
    }

    setSavedMessage(`Role updated successfully for user #${userId}`)
    setTimeout(() => setSavedMessage(''), 2500)
  }

  return (
    <section className="rounded-2xl border border-slate-700/80 bg-slate-800/80 p-6 shadow-xl">
      <h3 className="text-xl font-semibold text-white">Role Assignment</h3>
      <p className="mt-2 text-sm text-slate-300">
        Only Platform Admin can assign roles. You can assign{' '}
        <span className="font-semibold text-white">Admin</span>,{' '}
        <span className="font-semibold text-white">Accountant</span>, or{' '}
        <span className="font-semibold text-white">Platform Admin</span>.
      </p>

      {savedMessage && (
        <p className="mt-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">
          {savedMessage}
        </p>
      )}

      <div className="mt-5 overflow-x-auto rounded-xl border border-slate-700/80">
        <table className="min-w-full text-left text-sm">
          <thead>
            <tr className="bg-slate-900/70 text-slate-300">
              <th className="px-4 py-3 font-semibold">User Name</th>
              <th className="px-4 py-3 font-semibold">Email</th>
              <th className="px-4 py-3 font-semibold">Current Role</th>
              <th className="px-4 py-3 font-semibold">Assign Role</th>
              <th className="px-4 py-3 font-semibold">Action</th>
            </tr>
          </thead>
          <tbody>
            {users.map((user) => (
              <tr key={user.id} className="border-t border-slate-700/80">
                <td className="px-4 py-3 text-slate-100">{user.name}</td>
                <td className="px-4 py-3 text-slate-300">{user.email}</td>
                <td className="px-4 py-3">
                  <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${getRoleBadgeClass(user.role)}`}>
                    {user.role}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <select
                    value={draftRoles[user.id] ?? user.role}
                    onChange={(event) =>
                      setDraftRoles((prev) => ({ ...prev, [user.id]: event.target.value }))
                    }
                    className="rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white outline-none focus:border-blue-500"
                  >
                    {assignableRoles.map((roleOption) => (
                      <option key={roleOption} value={roleOption}>
                        {roleOption}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => handleSave(user.id)}
                    className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
                  >
                    Save Role
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function printPatientPrescription({ patient, doctor, organisation }) {
  const today = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' })
  const rxLines = Array.from({ length: 10 })
    .map(() => '<div class="rx-line"></div>')
    .join('')

  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8" />
        <title>Prescription - ${patient.name || ''}</title>
        <style>
          * { box-sizing: border-box; }
          body { font-family: 'Segoe UI', Arial, sans-serif; color: #1e293b; padding: 32px; }
          .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #1d4ed8; padding-bottom: 16px; margin-bottom: 20px; }
          .org-name { font-size: 22px; font-weight: 700; color: #1d4ed8; margin: 0; }
          .org-meta { font-size: 12px; color: #475569; margin-top: 4px; }
          .rx-title { font-size: 14px; font-weight: 700; letter-spacing: 1px; color: #1d4ed8; text-align: right; }
          .doctor-block { text-align: right; font-size: 13px; color: #334155; margin-top: 6px; }
          .patient-box { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 24px; background: #f1f5f9; border-radius: 8px; padding: 14px 18px; margin-bottom: 24px; font-size: 13px; }
          .patient-box span.label { color: #64748b; margin-right: 4px; }
          .rx-symbol { font-size: 26px; font-weight: 700; color: #1d4ed8; margin-bottom: 8px; }
          .rx-line { border-bottom: 1px dashed #cbd5e1; height: 34px; }
          .footer { display: flex; justify-content: space-between; align-items: flex-end; margin-top: 60px; }
          .signature { text-align: center; font-size: 12px; color: #475569; }
          .signature .line { width: 180px; border-top: 1px solid #334155; margin-bottom: 6px; }
          @media print { body { padding: 12mm; } }
        </style>
      </head>
      <body>
        <div class="header">
          <div>
            <p class="org-name">${organisation?.name || 'Hospital / Clinic'}</p>
            <p class="org-meta">${organisation?.location || organisation?.email || ''}</p>
          </div>
          <div>
            <p class="rx-title">MEDICAL PRESCRIPTION</p>
            <p class="doctor-block">
              Dr. ${doctor?.name?.replace(/^Dr\.?\s*/i, '') || 'N/A'}${doctor?.speciality ? ` — ${doctor.speciality}` : ''}<br />
              ${organisation?.name ? `${organisation.name}` : ''}
            </p>
          </div>
        </div>

        <div class="patient-box">
          <div><span class="label">Patient Name:</span>${patient.name || '-'}</div>
          <div><span class="label">Patient Code:</span>${patient.code || '-'}</div>
          <div><span class="label">Age / Gender:</span>${patient.age || '-'} / ${patient.gender || '-'}</div>
          <div><span class="label">Contact:</span>${patient.contact || '-'}</div>
          <div><span class="label">Date:</span>${today}</div>
          <div><span class="label">Consultation Fee:</span>₹${patient.patient_fee ?? '-'}</div>
        </div>

        <p class="rx-symbol">℞</p>
        ${rxLines}

        <div class="footer">
          <div class="signature">
            <p style="margin:0; font-size: 11px; color:#94a3b8;">Generated on ${today}</p>
          </div>
          <div class="signature">
            <div class="line"></div>
            Doctor's Signature
          </div>
        </div>
      </body>
    </html>
  `

  const printWindow = window.open('', '_blank', 'width=800,height=1000')
  if (!printWindow) return
  printWindow.document.open()
  printWindow.document.write(html)
  printWindow.document.close()
  printWindow.focus()
  setTimeout(() => {
    printWindow.print()
  }, 300)
}

function PatientMasterPanel({ patientMasters, doctorMasters = [], organisations = [], onAdd }) {
  const [form, setForm] = useState({
    name: '',
    code: '',
    contact: '',
    age: '',
    gender: 'Male',
    status: 'Active',
    doctorId: doctorMasters[0]?.id ?? '',
    doctorName: doctorMasters[0]?.name ?? '',
    patient_fee: doctorMasters[0]?.fee ?? doctorMasters[0]?.doctor_fee ?? '',
  })
  const [message, setMessage] = useState('')
  const [uploadMessage, setUploadMessage] = useState('')
  const [editingPatient, setEditingPatient] = useState(null)
  const [isExistingPatient, setIsExistingPatient] = useState(false)

  const getDoctorForPatient = (patient) => doctorMasters.find((d) => String(d.id) === String(patient.doctorId)) || null

  const getOrganisationForDoctor = (doctor) =>
    organisations.find((org) => String(org.id) === String(doctor?.organisationId ?? doctor?.organisation_id)) || null

  const handlePrintPrescription = (patient) => {
    const doctor = getDoctorForPatient(patient)
    const organisation = getOrganisationForDoctor(doctor)
    printPatientPrescription({ patient, doctor, organisation })
  }

  const headers = ['name', 'code', 'contact', 'age', 'gender', 'status', 'doctorId', 'patient_fee']

  // Generates the next sequential Patient Code, e.g. last code PT-010 -> PT-011
  const generateNextPatientCode = () => {
    const numbers = patientMasters
      .map((p) => {
        const match = String(p.code || '').match(/(\d+)\s*$/)
        return match ? parseInt(match[1], 10) : 0
      })
      .filter((n) => !Number.isNaN(n))
    const nextNum = (numbers.length ? Math.max(...numbers) : 0) + 1
    return `PT-${String(nextNum).padStart(3, '0')}`
  }

  const resetForm = () => {
    setForm({ name: '', code: '', contact: '', age: '', gender: 'Male', status: 'Active', doctorId: doctorMasters[0]?.id ?? '', doctorName: doctorMasters[0]?.name ?? '', patient_fee: doctorMasters[0]?.fee ?? doctorMasters[0]?.doctor_fee ?? '' })
    setEditingPatient(null)
    setIsExistingPatient(false)
  }

  const handleCreate = async (event) => {
    event.preventDefault()

    // For a genuinely new patient (not editing, not matched to an existing contact),
    // auto-generate the next Patient Code instead of relying on manual entry.
    const finalCode = !editingPatient && !isExistingPatient ? generateNextPatientCode() : form.code.trim()

    const payload = {
      name: form.name.trim(),
      code: finalCode,
      contact: form.contact.trim(),
      age: Number(form.age) || null,
      gender: form.gender,
      status: form.status,
      doctorId: form.doctorId || null,
      doctorName: form.doctorName || (doctorMasters.find((d) => String(d.id) === String(form.doctorId)) || {}).name || null,
      patient_fee: form.patient_fee !== '' ? Number(form.patient_fee) : null,
    }

    if (editingPatient) {
      const success = await onAdd({ ...payload, id: editingPatient.id, isUpdate: true })
      if (success) {
        setMessage('Patient updated successfully.')
        resetForm()
        setTimeout(() => setMessage(''), 2500)
      } else {
        setMessage('Unable to update patient. Please try again.')
      }
      return
    }

    const success = await onAdd(payload)
    if (success) {
      setMessage('Patient added successfully.')
      const doctor = doctorMasters.find((d) => String(d.id) === String(payload.doctorId))
      const organisation = getOrganisationForDoctor(doctor)
      printPatientPrescription({ patient: payload, doctor, organisation })
      resetForm()
      setTimeout(() => setMessage(''), 2500)
    } else {
      setMessage('Unable to save patient. Please try again.')
    }
  }

  const handleCsvUpload = async (event) => {
    const file = event.target.files?.[0]
    if (!file) return

    try {
      const rows = await parseCsvFile(file, headers)
      if (!rows.length) {
        setUploadMessage('No patient rows found in the uploaded CSV.')
        return
      }

      let successCount = 0
      for (const row of rows) {
        const payload = {
          name: row.name,
          code: row.code,
          contact: row.contact,
          age: Number(row.age) || null,
          gender: row.gender || 'Male',
          status: row.status || 'Active',
          doctorId: row.doctorId || null,
          doctorName: row.doctorName || null,
          patient_fee: row.patient_fee ? Number(row.patient_fee) : null,
        }
        const success = await onAdd(payload)
        if (success) successCount += 1
      }
      setUploadMessage(`${successCount} patient record${successCount === 1 ? '' : 's'} uploaded successfully.`)
    } catch (error) {
      setUploadMessage(error.message || 'Unable to parse patient CSV file.')
    }
  }

  return (
    <section className="rounded-2xl border border-slate-700/80 bg-slate-800/80 p-6 shadow-xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-xl font-semibold text-white">Patient Masters</h3>
          <p className="mt-1 text-sm text-slate-300">Add and manage patient master records securely.</p>
        </div>
      </div>

      <div className="mt-5 rounded-xl border border-slate-700/80 bg-slate-900/50 p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm text-slate-300">Upload patient data via CSV or add records manually.</p>
            <p className="text-xs text-slate-500">Download the template and fill the exact columns before upload.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => downloadCsvTemplate('patient-masters-template.csv', headers)}
              className="rounded-lg border border-slate-600 bg-slate-700 px-4 py-2 text-sm text-slate-200 hover:bg-slate-600"
            >
              Download Template
            </button>
            <label className="cursor-pointer rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">
              Upload CSV
              <input
                type="file"
                accept=".csv"
                onChange={handleCsvUpload}
                className="hidden"
              />
            </label>
          </div>
        </div>
        {uploadMessage && (
          <p className="mt-4 rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-sm text-slate-200">
            {uploadMessage}
          </p>
        )}
      </div>

      {message && (
        <p className="mt-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">
          {message}
        </p>
      )}

      <form onSubmit={handleCreate} className="mt-5 grid gap-4 rounded-xl border border-slate-700/80 bg-slate-900/50 p-4 sm:grid-cols-2">
        <div className="space-y-1">
          <label className="text-sm text-slate-300">Patient Name</label>
          <input
            required
            value={form.name}
            onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
            className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white outline-none focus:border-blue-500"
            placeholder="e.g. Riya Verma"
          />
        </div>
        <div className="space-y-1">
          <label className="text-sm text-slate-300">Patient Code</label>
          <input
            readOnly
            disabled={!editingPatient}
            value={form.code}
            className="w-full rounded-lg border border-slate-600 bg-slate-800 px-3 py-2 text-slate-300 outline-none cursor-not-allowed"
            placeholder={isExistingPatient ? '' : 'Auto-generated on save'}
          />
        </div>
        <div className="space-y-1">
          <label className="text-sm text-slate-300">Contact</label>
          <input
            required
            value={form.contact}
            onChange={(e) => setForm((prev) => ({ ...prev, contact: e.target.value }))}
            onBlur={(e) => {
              const contactValue = e.target.value.trim()
              if (!contactValue || editingPatient) return
              const existing = patientMasters.find(
                (p) => String(p.contact || '').trim().toLowerCase() === contactValue.toLowerCase(),
              )
              if (existing) {
                // Existing patient: auto-fill Name, Age, Gender, Code. Do NOT generate a new code.
                setForm((prev) => ({
                  ...prev,
                  name: existing.name || '',
                  age: existing.age?.toString() ?? '',
                  gender: existing.gender || 'Male',
                  code: existing.code || '',
                  // doctorId, doctorName and patient_fee are intentionally left untouched
                }))
                setIsExistingPatient(true)
                setMessage('Existing Patient — Name, Age, Gender and Code auto-filled. Doctor and consultation fee left unchanged.')
                setTimeout(() => setMessage(''), 3000)
              } else {
                // New patient: keep the detail fields empty; code will be generated on save.
                setForm((prev) => ({
                  ...prev,
                  name: '',
                  age: '',
                  gender: 'Male',
                  code: '',
                }))
                setIsExistingPatient(false)
                setMessage('New Patient — a Patient Code will be generated automatically on save.')
                setTimeout(() => setMessage(''), 3000)
              }
            }}
            className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white outline-none focus:border-blue-500"
            placeholder="+91 98765 43220"
          />
        </div>
        <div className="space-y-1">
          <label className="text-sm text-slate-300">Age</label>
          <input
            type="number"
            min="0"
            value={form.age}
            onChange={(e) => setForm((prev) => ({ ...prev, age: e.target.value }))}
            className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white outline-none focus:border-blue-500"
            placeholder="28"
          />
        </div>
        <div className="space-y-1">
          <label className="text-sm text-slate-300">Gender</label>
          <select
            value={form.gender}
            onChange={(e) => setForm((prev) => ({ ...prev, gender: e.target.value }))}
            className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white outline-none focus:border-blue-500"
          >
            <option value="Male">Male</option>
            <option value="Female">Female</option>
            <option value="Other">Other</option>
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-sm text-slate-300">Status</label>
          <select
            value={form.status}
            onChange={(e) => setForm((prev) => ({ ...prev, status: e.target.value }))}
            className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white outline-none focus:border-blue-500"
          >
            <option value="Active">Active</option>
            <option value="Inactive">Inactive</option>
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-sm text-slate-300">Doctor</label>
          <select
            value={form.doctorId}
            onChange={(e) => {
              const id = e.target.value
              const doc = doctorMasters.find((d) => String(d.id) === String(id))
              setForm((prev) => ({
                ...prev,
                doctorId: id,
                doctorName: doc?.name || '',
                patient_fee: doc ? (doc.fee ?? doc.doctor_fee ?? '') : '',
              }))
            }}
            className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white outline-none focus:border-blue-500"
          >
            <option value="">-- Select Doctor --</option>
            {doctorMasters.map((doc) => (
              <option key={doc.id} value={doc.id}>{doc.name} {doc.speciality ? `(${doc.speciality})` : ''}</option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-sm text-slate-300">Consultation Fee</label>
          <input
            type="number"
            min="0"
            value={form.patient_fee}
            onChange={(e) => setForm((prev) => ({ ...prev, patient_fee: e.target.value }))}
            className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white outline-none focus:border-blue-500"
            placeholder="Auto-filled from selected doctor"
          />
        </div>
        <div className="flex gap-2 sm:col-span-2">
          <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">
            Save Patient
          </button>
        </div>
      </form>

      <div className="mt-5 overflow-x-auto rounded-xl border border-slate-700/80">
        <table className="min-w-full text-left text-sm">
          <thead>
            <tr className="bg-slate-900/70 text-slate-300">
              <th className="px-4 py-3 font-semibold">Name</th>
              <th className="px-4 py-3 font-semibold">Code</th>
              <th className="px-4 py-3 font-semibold">Contact</th>
              <th className="px-4 py-3 font-semibold">Age</th>
              <th className="px-4 py-3 font-semibold">Gender</th>
              <th className="px-4 py-3 font-semibold">Doctor</th>
              <th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 font-semibold">Action</th>
            </tr>
          </thead>
          <tbody>
            {patientMasters.map((patient) => (
              <tr key={patient.id} className="border-t border-slate-700/80">
                <td className="px-4 py-3 text-slate-100">{patient.name}</td>
                <td className="px-4 py-3 text-slate-300">{patient.code}</td>
                <td className="px-4 py-3 text-slate-300">{patient.contact}</td>
                <td className="px-4 py-3 text-slate-300">{patient.age || '-'}</td>
                <td className="px-4 py-3 text-slate-300">{patient.gender}</td>
                <td className="px-4 py-3 text-slate-300">
                  {patient.doctorName
                    || patient.doctor_name
                    || (doctorMasters.find((d) => String(d.id) === String(patient.doctorId ?? patient.doctor_id)) || {}).name
                    || '-'}
                </td>
                <td className="px-4 py-3">
                  <span className="rounded-full bg-emerald-500/20 px-2.5 py-1 text-xs text-emerald-300">{patient.status}</span>
                </td>
                <td className="px-4 py-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handlePrintPrescription(patient)}
                    className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    Print Prescription
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPatient(patient)
                      setForm({
                        name: patient.name,
                        code: patient.code,
                        contact: patient.contact,
                        age: patient.age?.toString() ?? '',
                        gender: patient.gender,
                        status: patient.status,
                        doctorId: patient.doctorId ?? patient.doctor_id ?? '',
                        doctorName: patient.doctorName ?? patient.doctor_name ?? '',
                        patient_fee: patient.patient_fee ?? patient.patientFee ?? '',
                      })
                    }}
                    className="rounded-lg bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const confirmed = window.confirm('Delete this patient record?')
                      if (!confirmed) return
                      await onAdd({ id: patient.id, isDelete: true })
                      setMessage('Patient deleted successfully.')
                      setTimeout(() => setMessage(''), 2500)
                    }}
                    className="rounded-lg bg-red-600 px-3 py-1 text-xs font-semibold text-white hover:bg-red-700"
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function DoctorMasterPanel({ doctorMasters, organisations = [], onAdd }) {
  const [form, setForm] = useState({
    name: '',
    code: '',
    speciality: '',
    contact: '',
    fee: '',
    status: 'Active',
    organisationId: organisations[0]?.id ?? '',
  })
  const [message, setMessage] = useState('')
  const [uploadMessage, setUploadMessage] = useState('')
  const [editingDoctor, setEditingDoctor] = useState(null)

  const headers = ['name', 'code', 'speciality', 'contact', 'fee', 'status']

  const resetForm = () => {
    setForm({ name: '', code: '', speciality: '', contact: '', fee: '', status: 'Active', organisationId: organisations[0]?.id ?? '' })
    setEditingDoctor(null)
  }

  const handleCreate = async (event) => {
    event.preventDefault()
    const payload = {
      name: form.name.trim(),
      code: form.code.trim(),
      speciality: form.speciality.trim(),
      contact: form.contact.trim(),
      fee: form.fee !== '' ? Number(form.fee) : null,
      status: form.status,
      organisationId: form.organisationId || null,
    }

    if (editingDoctor) {
      const success = await onAdd({ ...payload, id: editingDoctor.id, isUpdate: true })
      if (success) {
        setMessage('Doctor updated successfully.')
        resetForm()
        setTimeout(() => setMessage(''), 2500)
      } else {
        setMessage('Unable to update doctor. Please try again.')
      }
      return
    }

    const success = await onAdd(payload)
    if (success) {
      setMessage('Doctor added successfully.')
      resetForm()
      setTimeout(() => setMessage(''), 2500)
    } else {
      setMessage('Unable to save doctor. Please try again.')
    }
  }

  const handleCsvUpload = async (event) => {
    const file = event.target.files?.[0]
    if (!file) return

    try {
      const rows = await parseCsvFile(file, headers)
      if (!rows.length) {
        setUploadMessage('No doctor rows found in the uploaded CSV.')
        return
      }

      let successCount = 0
      for (const row of rows) {
            const payload = {
          name: row.name,
          code: row.code,
          speciality: row.speciality,
          contact: row.contact,
          fee: row.fee ? Number(row.fee) : null,
          status: row.status || 'Active',
        }
        const success = await onAdd(payload)
        if (success) successCount += 1
      }
      setUploadMessage(`${successCount} doctor record${successCount === 1 ? '' : 's'} uploaded successfully.`)
    } catch (error) {
      setUploadMessage(error.message || 'Unable to parse doctor CSV file.')
    }
  }

  return (
    <section className="rounded-2xl border border-slate-700/80 bg-slate-800/80 p-6 shadow-xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-xl font-semibold text-white">Doctor Masters</h3>
          <p className="mt-1 text-sm text-slate-300">Add and manage doctor master records securely.</p>
        </div>
      </div>

      <div className="mt-5 rounded-xl border border-slate-700/80 bg-slate-900/50 p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm text-slate-300">Upload doctor data via CSV or add records manually.</p>
            <p className="text-xs text-slate-500">Download the template and fill the exact columns before upload.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => downloadCsvTemplate('doctor-masters-template.csv', headers)}
              className="rounded-lg border border-slate-600 bg-slate-700 px-4 py-2 text-sm text-slate-200 hover:bg-slate-600"
            >
              Download Template
            </button>
            <label className="cursor-pointer rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">
              Upload CSV
              <input
                type="file"
                accept=".csv"
                onChange={handleCsvUpload}
                className="hidden"
              />
            </label>
          </div>
        </div>
        {uploadMessage && (
          <p className="mt-4 rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-sm text-slate-200">
            {uploadMessage}
          </p>
        )}
      </div>

      {message && (
        <p className="mt-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">
          {message}
        </p>
      )}

      <form onSubmit={handleCreate} className="mt-5 grid gap-4 rounded-xl border border-slate-700/80 bg-slate-900/50 p-4 sm:grid-cols-2">
        <div className="space-y-1">
          <label className="text-sm text-slate-300">Doctor Name</label>
          <input
            required
            value={form.name}
            onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
            className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white outline-none focus:border-blue-500"
            placeholder="e.g. Dr. Meera Shah"
          />
        </div>
        <div className="space-y-1">
          <label className="text-sm text-slate-300">Doctor Code</label>
          <input
            required
            value={form.code}
            onChange={(e) => setForm((prev) => ({ ...prev, code: e.target.value }))}
            className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white outline-none focus:border-blue-500"
            placeholder="DR-001"
          />
        </div>
        <div className="space-y-1">
          <label className="text-sm text-slate-300">Speciality</label>
          <input
            required
            value={form.speciality}
            onChange={(e) => setForm((prev) => ({ ...prev, speciality: e.target.value }))}
            className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white outline-none focus:border-blue-500"
            placeholder="Cardiology"
          />
        </div>
        <div className="space-y-1">
          <label className="text-sm text-slate-300">Contact</label>
          <input
            required
            value={form.contact}
            onChange={(e) => setForm((prev) => ({ ...prev, contact: e.target.value }))}
            className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white outline-none focus:border-blue-500"
            placeholder="+91 98765 43221"
          />
        </div>
        <div className="space-y-1">
          <label className="text-sm text-slate-300">Consultation Fee</label>
          <input
            type="number"
            min="0"
            value={form.fee}
            onChange={(e) => setForm((prev) => ({ ...prev, fee: e.target.value }))}
            className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white outline-none focus:border-blue-500"
            placeholder="e.g. 500"
          />
        </div>
        <div className="space-y-1">
          <label className="text-sm text-slate-300">Status</label>
          <select
            value={form.status}
            onChange={(e) => setForm((prev) => ({ ...prev, status: e.target.value }))}
            className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white outline-none focus:border-blue-500"
          >
            <option value="Active">Active</option>
            <option value="Inactive">Inactive</option>
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-sm text-slate-300">Organisation</label>
          <select
            value={form.organisationId}
            onChange={(e) => setForm((prev) => ({ ...prev, organisationId: e.target.value }))}
            className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white outline-none focus:border-blue-500"
          >
            <option value="">-- Select Organisation --</option>
            {organisations.map((org) => (
              <option key={org.id} value={org.id}>{org.name}</option>
            ))}
          </select>
        </div>
        <div className="flex gap-2 sm:col-span-2">
          <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">
            {editingDoctor ? 'Update Doctor' : 'Save Doctor'}
          </button>
        </div>
      </form>

      <div className="mt-5 overflow-x-auto rounded-xl border border-slate-700/80">
        <table className="min-w-full text-left text-sm">
          <thead>
            <tr className="bg-slate-900/70 text-slate-300">
              <th className="px-4 py-3 font-semibold">Name</th>
              <th className="px-4 py-3 font-semibold">Code</th>
              <th className="px-4 py-3 font-semibold">Speciality</th>
              <th className="px-4 py-3 font-semibold">Contact</th>
              <th className="px-4 py-3 font-semibold">Organisation</th>
              <th className="px-4 py-3 font-semibold">Fee</th>
              <th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 font-semibold">Action</th>
            </tr>
          </thead>
          <tbody>
            {doctorMasters.map((doctor) => (
              <tr key={doctor.id} className="border-t border-slate-700/80">
                <td className="px-4 py-3 text-slate-100">{doctor.name}</td>
                <td className="px-4 py-3 text-slate-300">{doctor.code}</td>
                <td className="px-4 py-3 text-slate-300">{doctor.speciality}</td>
                <td className="px-4 py-3 text-slate-300">{doctor.contact}</td>
                <td className="px-4 py-3 text-slate-300">
                  {organisations.find((org) => String(org.id) === String(doctor.organisationId ?? doctor.organisation_id))?.name || '-'}
                </td>
                <td className="px-4 py-3 text-slate-300">{doctor.fee ?? doctor.doctor_fee ?? '-'}</td>
                <td className="px-4 py-3">
                  <span className="rounded-full bg-emerald-500/20 px-2.5 py-1 text-xs text-emerald-300">{doctor.status}</span>
                </td>
                <td className="px-4 py-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingDoctor(doctor)
                      setForm({
                        name: doctor.name,
                        code: doctor.code,
                        speciality: doctor.speciality,
                        contact: doctor.contact,
                        fee: doctor.fee ?? doctor.doctor_fee ?? '',
                        status: doctor.status,
                        organisationId: doctor.organisationId ?? doctor.organisation_id ?? '',
                      })
                    }}
                    className="rounded-lg bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const confirmed = window.confirm('Delete this doctor record?')
                      if (!confirmed) return
                      await onAdd({ id: doctor.id, isDelete: true })
                      setMessage('Doctor deleted successfully.')
                      setTimeout(() => setMessage(''), 2500)
                    }}
                    className="rounded-lg bg-red-600 px-3 py-1 text-xs font-semibold text-white hover:bg-red-700"
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function SupplierMasterPanel({ supplierMasters, onAdd }) {
  const [form, setForm] = useState({ name: '', code: '', contact_person: '', phone: '', gstin: '', status: 'Active' })
  const [message, setMessage] = useState('')
  const [uploadMessage, setUploadMessage] = useState('')
  const [editingSupplier, setEditingSupplier] = useState(null)

  const headers = ['name', 'code', 'contact_person', 'phone', 'gstin', 'status']

  const resetForm = () => {
    setForm({ name: '', code: '', contact_person: '', phone: '', gstin: '', status: 'Active' })
    setEditingSupplier(null)
  }

  const handleCreate = async (event) => {
    event.preventDefault()
    const payload = {
      name: form.name.trim(),
      code: form.code.trim(),
      contact_person: form.contact_person.trim(),
      phone: form.phone.trim(),
      gstin: form.gstin?.trim() || '',
      status: form.status,
    }

    if (editingSupplier) {
      const success = await onAdd({ ...payload, id: editingSupplier.id, isUpdate: true })
      if (success) {
        setMessage('Supplier updated successfully.')
        resetForm()
        setTimeout(() => setMessage(''), 2500)
      } else {
        setMessage('Unable to update supplier. Please try again.')
      }
      return
    }

    const success = await onAdd(payload)
    if (success) {
      setMessage('Supplier added successfully.')
      resetForm()
      setTimeout(() => setMessage(''), 2500)
    } else {
      setMessage('Unable to save supplier. Please try again.')
    }
  }

  const handleCsvUpload = async (event) => {
    const file = event.target.files?.[0]
    if (!file) return

    try {
      const rows = await parseCsvFile(file, headers)
      if (!rows.length) {
        setUploadMessage('No supplier rows found in the uploaded CSV.')
        return
      }

      let successCount = 0
      for (const row of rows) {
        const payload = {
          name: row.name,
          code: row.code,
          contact_person: row.contact_person,
          phone: row.phone,
          gstin: row.gstin || '',
          status: row.status || 'Active',
        }
        const success = await onAdd(payload)
        if (success) successCount += 1
      }
      setUploadMessage(`${successCount} supplier record${successCount === 1 ? '' : 's'} uploaded successfully.`)
    } catch (error) {
      setUploadMessage(error.message || 'Unable to parse supplier CSV file.')
    }
  }

  return (
    <section className="rounded-2xl border border-slate-700/80 bg-slate-800/80 p-6 shadow-xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-xl font-semibold text-white">Supplier Masters</h3>
          <p className="mt-1 text-sm text-slate-300">Add and manage supplier master records securely.</p>
        </div>
      </div>

      <div className="mt-5 rounded-xl border border-slate-700/80 bg-slate-900/50 p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm text-slate-300">Upload supplier data via CSV or add records manually.</p>
            <p className="text-xs text-slate-500">Download the template and fill the exact columns before upload.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => downloadCsvTemplate('supplier-masters-template.csv', headers)}
              className="rounded-lg border border-slate-600 bg-slate-700 px-4 py-2 text-sm text-slate-200 hover:bg-slate-600"
            >
              Download Template
            </button>
            <label className="cursor-pointer rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">
              Upload CSV
              <input type="file" accept=".csv" onChange={handleCsvUpload} className="hidden" />
            </label>
          </div>
        </div>
        {uploadMessage && <p className="mt-4 rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-sm text-slate-200">{uploadMessage}</p>}
      </div>

      {message && <p className="mt-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">{message}</p>}

      <form onSubmit={handleCreate} className="mt-5 grid gap-4 rounded-xl border border-slate-700/80 bg-slate-900/50 p-4 sm:grid-cols-2">
        <div className="space-y-1">
          <label className="text-sm text-slate-300">Supplier Name</label>
          <input required value={form.name} onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))} className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white outline-none focus:border-blue-500" placeholder="MediSupply Co." />
        </div>
        <div className="space-y-1">
          <label className="text-sm text-slate-300">Supplier Code</label>
          <input required value={form.code} onChange={(e) => setForm((prev) => ({ ...prev, code: e.target.value }))} className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white outline-none focus:border-blue-500" placeholder="SP-001" />
        </div>
        <div className="space-y-1">
          <label className="text-sm text-slate-300">Contact Person</label>
          <input required value={form.contact_person} onChange={(e) => setForm((prev) => ({ ...prev, contact_person: e.target.value }))} className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white outline-none focus:border-blue-500" placeholder="Amit Desai" />
        </div>
        <div className="space-y-1">
          <label className="text-sm text-slate-300">Phone</label>
          <input required value={form.phone} onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))} className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white outline-none focus:border-blue-500" placeholder="+91 98765 43222" />
        </div>
        <div className="space-y-1">
          <label className="text-sm text-slate-300">GSTIN</label>
          <input value={form.gstin} onChange={(e) => setForm((prev) => ({ ...prev, gstin: e.target.value }))} className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white outline-none focus:border-blue-500" placeholder="22AAAAA0000A1Z5" />
        </div>
        <div className="space-y-1">
          <label className="text-sm text-slate-300">Status</label>
          <select value={form.status} onChange={(e) => setForm((prev) => ({ ...prev, status: e.target.value }))} className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white outline-none focus:border-blue-500">
            <option value="Active">Active</option>
            <option value="Inactive">Inactive</option>
          </select>
        </div>
        <div className="flex gap-2 sm:col-span-2">
          <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">{editingSupplier ? 'Update Supplier' : 'Save Supplier'}</button>
        </div>
      </form>

      <div className="mt-5 overflow-x-auto rounded-xl border border-slate-700/80">
        <table className="min-w-full text-left text-sm">
          <thead>
            <tr className="bg-slate-900/70 text-slate-300">
              <th className="px-4 py-3 font-semibold">Name</th>
              <th className="px-4 py-3 font-semibold">Code</th>
              <th className="px-4 py-3 font-semibold">Contact Person</th>
              <th className="px-4 py-3 font-semibold">Phone</th>
              <th className="px-4 py-3 font-semibold">GSTIN</th>
              <th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 font-semibold">Action</th>
            </tr>
          </thead>
          <tbody>
            {supplierMasters.map((supplier) => (
              <tr key={supplier.id} className="border-t border-slate-700/80">
                <td className="px-4 py-3 text-slate-100">{supplier.name}</td>
                <td className="px-4 py-3 text-slate-300">{supplier.code}</td>
                <td className="px-4 py-3 text-slate-300">{supplier.contact_person}</td>
                <td className="px-4 py-3 text-slate-300">{supplier.phone}</td>
                <td className="px-4 py-3 text-slate-300">{supplier.gstin || '-'}</td>
                <td className="px-4 py-3">
                  <span className="rounded-full bg-emerald-500/20 px-2.5 py-1 text-xs text-emerald-300">{supplier.status}</span>
                </td>
                <td className="px-4 py-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingSupplier(supplier)
                      setForm({ name: supplier.name || '', code: supplier.code || '', contact_person: supplier.contact_person || '', phone: supplier.phone || '', gstin: supplier.gstin || '', status: supplier.status || 'Active' })
                    }}
                    className="rounded-lg bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const confirmed = window.confirm('Delete this supplier record?')
                      if (!confirmed) return
                      await onAdd({ id: supplier.id, isDelete: true })
                      setMessage('Supplier deleted successfully.')
                      setTimeout(() => setMessage(''), 2500)
                    }}
                    className="rounded-lg bg-red-600 px-3 py-1 text-xs font-semibold text-white hover:bg-red-700"
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function FinancialYearPanel({ financialYears, organisations, onAdd, backendError }) {
  const [organisationId, setOrganisationId] = useState(organisations[0]?.id ?? '')
  const [year, setYear] = useState(String(new Date().getFullYear()))
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [editingYear, setEditingYear] = useState(null)

  const existingYear = financialYears.find(
    (fy) => Number(fy.organisationId) === Number(organisationId) && (!editingYear || fy.id !== editingYear.id)
  )
  const yearOptions = Array.from({ length: 6 }, (_, index) => String(new Date().getFullYear() - 2 + index))

  const resetForm = () => {
    setOrganisationId(organisations[0]?.id ?? '')
    setYear(String(new Date().getFullYear()))
    setStartDate('')
    setEndDate('')
    setEditingYear(null)
  }

  const handleCreate = async (event) => {
    event.preventDefault()
    setError('')
    if (!organisationId || !year || !startDate || !endDate) {
      setError('Please fill all financial year fields.')
      return
    }
    if (new Date(startDate) >= new Date(endDate)) {
      setError('Start date must be before end date.')
      return
    }
    if (!editingYear && existingYear) {
      setError('This organisation already has an active financial year.')
      return
    }

    const payload = {
      organisationId: Number(organisationId),
      year,
      start_date: startDate,
      end_date: endDate,
      status: 'Active',
    }

    let success
    if (editingYear) {
      success = await onAdd({ ...payload, id: editingYear.id, isUpdate: true })
    } else {
      success = await onAdd(payload)
    }

    if (success) {
      setMessage(editingYear ? 'Financial year updated successfully.' : 'Financial year created for this organisation.')
      resetForm()
      setTimeout(() => setMessage(''), 2500)
    } else {
      setError(backendError || 'Unable to save financial year. Only one financial year is allowed per organisation.')
    }
  }

  return (
    <section className="rounded-2xl border border-slate-700/80 bg-slate-800/80 p-6 shadow-xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-xl font-semibold text-white">Financial Year</h3>
          <p className="mt-1 text-sm text-slate-300">Choose the financial year for an organisation. Only one active year is allowed per organisation.</p>
        </div>
      </div>

      <div className="mt-5 grid gap-4 rounded-xl border border-slate-700/80 bg-slate-900/50 p-4 sm:grid-cols-2">
        <div className="space-y-1">
          <label className="text-sm text-slate-300">Organisation</label>
          <select
            value={organisationId}
            onChange={(e) => setOrganisationId(e.target.value)}
            className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white outline-none focus:border-blue-500"
          >
            {organisations.map((org) => (
              <option key={org.id} value={org.id}>
                {org.name}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-sm text-slate-300">Financial Year</label>
          <select
            value={year}
            onChange={(e) => setYear(e.target.value)}
            className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white outline-none focus:border-blue-500"
          >
            {yearOptions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-sm text-slate-300">Start Date</label>
          <input
            type="date"
            required
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white outline-none focus:border-blue-500"
          />
        </div>
        <div className="space-y-1">
          <label className="text-sm text-slate-300">End Date</label>
          <input
            type="date"
            required
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white outline-none focus:border-blue-500"
          />
        </div>
        <div className="sm:col-span-2">
          <button
            type="button"
            onClick={handleCreate}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            disabled={!editingYear && Boolean(existingYear)}
          >
            {editingYear ? 'Update Financial Year' : 'Create Financial Year'}
          </button>
        </div>
        {error && (
          <div className="sm:col-span-2 rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-sm text-red-200">
            {error}
          </div>
        )}
        {message && (
          <div className="sm:col-span-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">
            {message}
          </div>
        )}
      </div>

      {existingYear && (
        <div className="mt-5 rounded-xl border border-slate-700/80 bg-slate-900/50 p-4">
          <h4 className="text-lg font-semibold text-white">Existing financial year for selected organisation</h4>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <p className="rounded-lg bg-slate-800 px-3 py-2 text-slate-200">Year: {existingYear.year}</p>
            <p className="rounded-lg bg-slate-800 px-3 py-2 text-slate-200">Start: {existingYear.start_date}</p>
            <p className="rounded-lg bg-slate-800 px-3 py-2 text-slate-200">End: {existingYear.end_date}</p>
            <p className="rounded-lg bg-slate-800 px-3 py-2 text-slate-200">Status: {existingYear.status}</p>
          </div>
        </div>
      )}

      <div className="mt-5 overflow-x-auto rounded-xl border border-slate-700/80">
        <table className="min-w-full text-left text-sm">
          <thead>
            <tr className="bg-slate-900/70 text-slate-300">
              <th className="px-4 py-3 font-semibold">Organisation</th>
              <th className="px-4 py-3 font-semibold">Year</th>
              <th className="px-4 py-3 font-semibold">Start Date</th>
              <th className="px-4 py-3 font-semibold">End Date</th>
              <th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 font-semibold">Action</th>
            </tr>
          </thead>
          <tbody>
            {financialYears.map((fy) => {
              const org = organisations.find((orgItem) => Number(orgItem.id) === Number(fy.organisationId))
              return (
                <tr key={fy.id} className="border-t border-slate-700/80">
                  <td className="px-4 py-3 text-slate-100">{org?.name || 'Unknown'}</td>
                  <td className="px-4 py-3 text-slate-300">{fy.year}</td>
                  <td className="px-4 py-3 text-slate-300">{fy.start_date}</td>
                  <td className="px-4 py-3 text-slate-300">{fy.end_date}</td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-emerald-500/20 px-2.5 py-1 text-xs text-emerald-300">{fy.status}</span>
                  </td>
                  <td className="px-4 py-3 flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingYear(fy)
                        setOrganisationId(fy.organisationId)
                        setYear(String(fy.year))
                        setStartDate(fy.start_date)
                        setEndDate(fy.end_date)
                      }}
                      className="rounded-lg bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const confirmed = window.confirm('Delete this financial year?')
                        if (!confirmed) return
                        await onAdd({ id: fy.id, isDelete: true })
                        setMessage('Financial year deleted successfully.')
                        setTimeout(() => setMessage(''), 2500)
                      }}
                      className="rounded-lg bg-red-600 px-3 py-1 text-xs font-semibold text-white hover:bg-red-700"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function DailyReportPanel() {
  return (
    <section className="rounded-2xl border border-slate-700/80 bg-slate-800/80 p-6 shadow-xl">
      <div className="flex flex-col gap-3">
        <h3 className="text-xl font-semibold text-white">Daily Report</h3>
        <p className="text-sm text-slate-300">
          The accountant daily report section is available here. Configure report parameters and view generated summaries.
        </p>
      </div>
    </section>
  )
}

function OpticalGstConfigPanel() {
  return (
    <section className="rounded-2xl border border-slate-700/80 bg-slate-800/80 p-6 shadow-xl">
      <div className="flex flex-col gap-3">
        <h3 className="text-xl font-semibold text-white">Optical GST Config</h3>
        <p className="text-sm text-slate-300">
          Configure GST settings for optical billing and tax compliance. This section is a placeholder for the optical GST configuration tools.
        </p>
      </div>
    </section>
  )
}

function OpticalCategoryModeConfigPanel() {
  return (
    <section className="rounded-2xl border border-slate-700/80 bg-slate-800/80 p-6 shadow-xl">
      <div className="flex flex-col gap-3">
        <h3 className="text-xl font-semibold text-white">Optical Category Mode Config</h3>
        <p className="text-sm text-slate-300">
          Manage optical category modes and pricing strategies here. This panel is a placeholder until the configuration UI is implemented.
        </p>
      </div>
    </section>
  )
}

function AccessManagementPanel() {
  const [permissions, setPermissions] = useState(
    () => loadStoredObject(STORAGE_KEYS.accessPermissions, null) || buildDefaultAccessPermissions(),
  )
  const [activeRole, setActiveRole] = useState('Admin')
  const [message, setMessage] = useState('')

  const rolePermissions = permissions[activeRole] || {}

  const togglePermission = (moduleKey, actionKey) => {
    setPermissions((prev) => {
      const current = prev[activeRole]?.[moduleKey]?.[actionKey] ?? false
      const nextModulePerms = { ...prev[activeRole]?.[moduleKey], [actionKey]: !current }
      // Turning View off also turns off Add/Edit/Delete, since those need View access first.
      if (actionKey === 'view' && current) {
        nextModulePerms.add = false
        nextModulePerms.edit = false
        nextModulePerms.delete = false
      }
      return { ...prev, [activeRole]: { ...prev[activeRole], [moduleKey]: nextModulePerms } }
    })
  }

  const toggleAllForModule = (moduleKey, checked) => {
    setPermissions((prev) => ({
      ...prev,
      [activeRole]: {
        ...prev[activeRole],
        [moduleKey]: { view: checked, add: checked, edit: checked, delete: checked },
      },
    }))
  }

  const handleSave = () => {
    saveStoredMasters(STORAGE_KEYS.accessPermissions, permissions)
    setMessage(`Permissions saved for ${activeRole}.`)
    setTimeout(() => setMessage(''), 2500)
  }

  const handleResetRole = () => {
    const defaults = buildDefaultAccessPermissions()
    setPermissions((prev) => ({ ...prev, [activeRole]: defaults[activeRole] }))
    setMessage(`${activeRole} permissions reset to default.`)
    setTimeout(() => setMessage(''), 2500)
  }

  return (
    <section className="rounded-2xl border border-slate-700/80 bg-slate-800/80 p-6 shadow-xl">
      <div className="flex flex-col gap-1">
        <h3 className="text-xl font-semibold text-white">Access Management</h3>
        <p className="text-sm text-slate-300">
          Control which modules each role can View, Add, Edit or Delete. Platform Admin always has full access to every module by design.
        </p>
      </div>

      <div className="mt-5 flex flex-wrap gap-2">
        {ACCESS_EDITABLE_ROLES.map((role) => (
          <button
            key={role}
            type="button"
            onClick={() => setActiveRole(role)}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
              activeRole === role
                ? 'bg-blue-600 text-white'
                : 'border border-slate-600 bg-slate-900 text-slate-300 hover:border-blue-500'
            }`}
          >
            {role}
          </button>
        ))}
      </div>

      {message && (
        <p className="mt-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">
          {message}
        </p>
      )}

      <div className="mt-5 overflow-x-auto">
        <table className="min-w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-700 text-slate-400">
              <th className="px-4 py-3 font-semibold">Module</th>
              {ACCESS_ACTIONS.map((action) => (
                <th key={action.key} className="px-4 py-3 text-center font-semibold">
                  {action.label}
                </th>
              ))}
              <th className="px-4 py-3 text-center font-semibold">All</th>
            </tr>
          </thead>
          <tbody>
            {ACCESS_MODULES.map((module) => {
              const modulePerms = rolePermissions[module.key] || { view: false, add: false, edit: false, delete: false }
              const allChecked = ACCESS_ACTIONS.every((action) => modulePerms[action.key])
              return (
                <tr key={module.key} className="border-b border-slate-800">
                  <td className="px-4 py-3 text-slate-200">{module.label}</td>
                  {ACCESS_ACTIONS.map((action) => (
                    <td key={action.key} className="px-4 py-3 text-center">
                      <input
                        type="checkbox"
                        checked={Boolean(modulePerms[action.key])}
                        disabled={action.key !== 'view' && !modulePerms.view}
                        onChange={() => togglePermission(module.key, action.key)}
                        className="h-4 w-4 cursor-pointer accent-blue-600 disabled:cursor-not-allowed disabled:opacity-40"
                      />
                    </td>
                  ))}
                  <td className="px-4 py-3 text-center">
                    <input
                      type="checkbox"
                      checked={allChecked}
                      onChange={(e) => toggleAllForModule(module.key, e.target.checked)}
                      className="h-4 w-4 cursor-pointer accent-emerald-600"
                    />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <div className="mt-5 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={handleSave}
          className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
        >
          Save Permissions
        </button>
        <button
          type="button"
          onClick={handleResetRole}
          className="rounded-lg border border-slate-600 px-4 py-2 text-sm font-semibold text-slate-300 hover:border-slate-400"
        >
          Reset {activeRole} to Default
        </button>
      </div>
    </section>
  )
}

function Dashboard() {
  const navigate = useNavigate()
  const { currentUser, logout, isPlatformAdmin, users } = useAuth()
  const [activeItem, setActiveItem] = useState('dashboard')
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false)
  const [organisations, setOrganisations] = useState(INITIAL_ORGANISATIONS)
  const [businessUnits, setBusinessUnits] = useState(INITIAL_BUSINESS_UNITS)
  const [branchUnits, setBranchUnits] = useState(INITIAL_BRANCH_UNITS)
  const [patientMasters, setPatientMasters] = useState(INITIAL_PATIENT_MASTERS)
  const [doctorMasters, setDoctorMasters] = useState(INITIAL_DOCTOR_MASTERS)
  const [supplierMasters, setSupplierMasters] = useState(INITIAL_SUPPLIER_MASTERS)
  const [financialYears, setFinancialYears] = useState(INITIAL_FINANCIAL_YEARS)
  const [financialYearSaveError, setFinancialYearSaveError] = useState('')
  const [viewAsRole, setViewAsRole] = useState('Admin')
  const [selectedOrganisationId, setSelectedOrganisationId] = useState(null)
  const [expandedGroups, setExpandedGroups] = useState({
    'core-master': true,
    'hospital-account': true,
    finance: true,
  })

  useEffect(() => {
    if (!currentUser) {
      navigate('/')
    }
  }, [currentUser, navigate])

  const role = currentUser?.role ?? 'Admin'
  const effectiveRole = role === 'Platform Admin' ? viewAsRole : role

  const menuItems = useMemo(() => {
    let items = []
    if (role === 'Platform Admin') {
      items = viewAsRole === 'Accountant' ? accountantMenu : [...adminMenu, ...platformAdminExtraMenu]
    } else if (role === 'Accountant') {
      items = accountantMenu
    } else {
      items = adminMenu
    }

    // Organisation management is restricted to Platform Admin only
    if (!isPlatformAdmin) {
      items = items.filter((it) => it.key !== 'organisation')
    }

    // Enforce the Access Management permission matrix for real Admin/Accountant logins.
    // Platform Admin always keeps full menu access by design, even while previewing
    // another role via "View As", so its own access can never be locked out.
    if (role !== 'Platform Admin') {
      const accessPermissions = loadStoredObject(STORAGE_KEYS.accessPermissions, null) || buildDefaultAccessPermissions()
      const rolePermissions = accessPermissions[role] || {}
      items = filterMenuByPermissions(items, rolePermissions)
    }

    return items
  }, [role, viewAsRole, isPlatformAdmin])

  const flattenedMenuItems = useMemo(() => flattenMenuItems(menuItems), [menuItems])

  useEffect(() => {
    if (!flattenedMenuItems.some((item) => item.key === activeItem)) {
      setActiveItem('dashboard')
    }
  }, [flattenedMenuItems, activeItem])

  useEffect(() => {
    if (organisations.length > 0 && selectedOrganisationId == null) {
      setSelectedOrganisationId(organisations[0].id)
    }
  }, [organisations, selectedOrganisationId])

  useEffect(() => {
    if (activeItem.startsWith('hospital-')) {
      setExpandedGroups((prev) => ({ ...prev, 'hospital-account': true }))
    }
  }, [activeItem])

  const selectedOrganisation = organisations.find((org) => org.id === selectedOrganisationId)
  const activeMenuLabel = findMenuItem(flattenedMenuItems, activeItem)?.label ?? 'Dashboard'
  const isDashboardView = activeItem === 'dashboard'
  const hospitalAccountsView = useMemo(() => {
    if (effectiveRole !== 'Accountant') return null
    if (activeItem === 'dashboard') return 'overview'
    return HOSPITAL_ACCOUNT_VIEW_MAP[activeItem] ?? null
  }, [effectiveRole, activeItem])
  const isRoleAssignmentView = activeItem === 'role-assignment'
  const isOrganisationView = activeItem === 'organisation'
  const isBusinessUnitView = activeItem === 'business'
  const isBranchUnitView = activeItem === 'branch'
  const isUserManagementView = activeItem === 'users'
  const isPatientMastersView = activeItem === 'patient-masters'
  const isDoctorMastersView = activeItem === 'doctor-masters'
  const isSupplierMastersView = activeItem === 'supplier-masters'
  const isFinancialYearView = activeItem === 'financial-year'
  const isDailyReportView = activeItem === 'daily-report'
  const isOpticalGstConfigView = activeItem === 'optical-gst-config'
  const isOpticalCategoryModeConfigView = activeItem === 'optical-category-mode-config'
  const isAccessManagementView = activeItem === 'access'

  const handleLogout = () => {
    logout()
    navigate('/')
  }

  const handleViewAsRoleChange = (newView) => {
    setViewAsRole(newView)
    setActiveItem('dashboard')
  }

  const handleToggleGroup = (key) => {
    setExpandedGroups((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  const loadOrganisationData = async () => {
    if (isSupabaseEnabled && supabase) {
      const [organisationsResult, businessUnitsResult, branchesResult] = await Promise.all([
        supabase.from('organisations').select('*').order('created_at', { ascending: true }),
        supabase.from('business_units').select('*').order('created_at', { ascending: true }),
        supabase.from('branches').select('*').order('created_at', { ascending: true }),
      ])

      if (!organisationsResult.error && organisationsResult.data) {
        setOrganisations(organisationsResult.data.map(mapOrganisationRecord))
      }
      if (!businessUnitsResult.error && businessUnitsResult.data) {
        setBusinessUnits(businessUnitsResult.data.map(mapBusinessUnitRecord))
      }
      if (!branchesResult.error && branchesResult.data) {
        setBranchUnits(branchesResult.data.map(mapBranchUnitRecord))
      }
      return
    }

    setOrganisations(INITIAL_ORGANISATIONS)
    setBusinessUnits(INITIAL_BUSINESS_UNITS)
    setBranchUnits(INITIAL_BRANCH_UNITS)

    const storedOrgs = loadStoredMasters(STORAGE_KEYS.organisations, INITIAL_ORGANISATIONS)
    const storedBus = loadStoredMasters(STORAGE_KEYS.businessUnits, INITIAL_BUSINESS_UNITS)
    const storedBranches = loadStoredMasters(STORAGE_KEYS.branchUnits, INITIAL_BRANCH_UNITS)
    if (storedOrgs.length) setOrganisations(storedOrgs)
    if (storedBus.length) setBusinessUnits(storedBus)
    if (storedBranches.length) setBranchUnits(storedBranches)
  }

  const loadMasters = async () => {
    if (isSupabaseEnabled && supabase) {
      const [patientsResult, doctorsResult, suppliersResult, financialYearsResult] = await Promise.all([
        supabase.from('patient_masters').select('*'),
        supabase.from('doctor_masters').select('*'),
        supabase.from('supplier_masters').select('*'),
        supabase.from('financial_years').select('*'),
      ])

      if (!patientsResult.error && patientsResult.data) {
        setPatientMasters(
          patientsResult.data.map((row) => ({
            ...row,
            doctorId: row.doctor_id ?? row.doctorId ?? null,
            doctorName: row.doctor_name ?? row.doctorName ?? null,
          })),
        )
      }
      if (!doctorsResult.error && doctorsResult.data) {
        setDoctorMasters(
          doctorsResult.data.map((d) => ({
            ...d,
            fee: d.doctor_fee ?? d.fee ?? null,
            organisationId: d.organisation_id ?? d.organisationId ?? null,
          })),
        )
      }
      if (!suppliersResult.error && suppliersResult.data) {
        setSupplierMasters(suppliersResult.data)
      }
      if (!financialYearsResult.error && financialYearsResult.data) {
        setFinancialYears(financialYearsResult.data.map(mapFinancialYearRecord))
      }
      return
    }

    setPatientMasters(loadStoredMasters(STORAGE_KEYS.patient, INITIAL_PATIENT_MASTERS))
    setDoctorMasters(loadStoredMasters(STORAGE_KEYS.doctor, INITIAL_DOCTOR_MASTERS))
    setSupplierMasters(loadStoredMasters(STORAGE_KEYS.supplier, INITIAL_SUPPLIER_MASTERS))
    setFinancialYears(loadStoredMasters(STORAGE_KEYS.financialYear, INITIAL_FINANCIAL_YEARS))
  }

  useEffect(() => {
    loadOrganisationData()
    loadMasters()
  }, [])

  useEffect(() => {
    if (!isSupabaseEnabled) {
      saveStoredMasters(STORAGE_KEYS.patient, patientMasters)
    }
  }, [patientMasters])

  useEffect(() => {
    if (!isSupabaseEnabled) {
      saveStoredMasters(STORAGE_KEYS.doctor, doctorMasters)
    }
  }, [doctorMasters])

  useEffect(() => {
    if (!isSupabaseEnabled) {
      saveStoredMasters(STORAGE_KEYS.supplier, supplierMasters)
    }
  }, [supplierMasters])

  useEffect(() => {
    if (!isSupabaseEnabled) {
      saveStoredMasters(STORAGE_KEYS.financialYear, financialYears)
    }
  }, [financialYears])

  useEffect(() => {
    if (!isSupabaseEnabled) {
      saveStoredMasters(STORAGE_KEYS.organisations, organisations)
    }
  }, [organisations])

  useEffect(() => {
    if (!isSupabaseEnabled) {
      saveStoredMasters(STORAGE_KEYS.businessUnits, businessUnits)
    }
  }, [businessUnits])

  useEffect(() => {
    if (!isSupabaseEnabled) {
      saveStoredMasters(STORAGE_KEYS.branchUnits, branchUnits)
    }
  }, [branchUnits])

  const addPatientMaster = async (payload) => {
    const { isDelete, isUpdate, ...recordPayload } = payload

    // If a doctor is associated, auto-assign the default fee from the doctor master
    if (recordPayload.doctorId && !recordPayload.patient_fee) {
      const doc = doctorMasters.find((d) => String(d.id) === String(recordPayload.doctorId))
      if (doc) {
        recordPayload.patient_fee = doc.fee ?? doc.doctor_fee ?? null
      }
    }

    if (isDelete) {
      if (isSupabaseEnabled && supabase) {
        const { error } = await supabase.from('patient_masters').delete().eq('id', payload.id)
        if (error) {
          console.error('Supabase delete patient error:', error)
        }
      }
      setPatientMasters((prev) => prev.filter((item) => item.id !== payload.id))
      return true
    }

    if (isUpdate) {
      const dbPayload = { ...recordPayload }
      if (dbPayload.doctorId !== undefined) {
        dbPayload.doctor_id = dbPayload.doctorId ? Number(dbPayload.doctorId) : null
        delete dbPayload.doctorId
      }
      if (dbPayload.doctorName !== undefined) {
        dbPayload.doctor_name = dbPayload.doctorName
        delete dbPayload.doctorName
      }
      if (dbPayload.patient_fee !== undefined) {
        dbPayload.patient_fee = dbPayload.patient_fee !== null ? Number(dbPayload.patient_fee) : null
      }

      if (isSupabaseEnabled && supabase) {
        const { data, error } = await supabase
          .from('patient_masters')
          .update(dbPayload)
          .eq('id', payload.id)
          .select()

        if (!error && data?.[0]) {
          const row = data[0]
          const normalized = { ...row, doctorId: row.doctor_id ?? null, doctorName: row.doctor_name ?? null }
          setPatientMasters((prev) => prev.map((item) => (item.id === payload.id ? normalized : item)))
          return true
        }
        console.error('Supabase update patient error:', error)
        // Fallback to local state update below.
      }

      setPatientMasters((prev) => prev.map((item) => (item.id === payload.id ? { ...item, ...recordPayload } : item)))
      return true
    }

    const dbPayload = { ...recordPayload }
    if (dbPayload.doctorId !== undefined) {
      dbPayload.doctor_id = dbPayload.doctorId ? Number(dbPayload.doctorId) : null
      delete dbPayload.doctorId
    }
    if (dbPayload.doctorName !== undefined) {
      dbPayload.doctor_name = dbPayload.doctorName
      delete dbPayload.doctorName
    }

    if (isSupabaseEnabled && supabase) {
      const { data, error } = await supabase.from('patient_masters').insert([dbPayload]).select()
      if (!error && data?.[0]) {
        const row = data[0]
        const normalized = { ...row, doctorId: row.doctor_id ?? null, doctorName: row.doctor_name ?? null }
        setPatientMasters((prev) => [...prev, normalized])
        return true
      }
      console.error('Supabase insert patient error:', error)
      // Fallback to local state if Supabase is unavailable or the table is not configured.
    }

    const newRecord = { id: Date.now(), ...recordPayload }
    setPatientMasters((prev) => [...prev, newRecord])
    return true
  }

  const addDoctorMaster = async (payload) => {
    const { isDelete, isUpdate, ...recordPayload } = payload

    if (isDelete) {
      if (isSupabaseEnabled && supabase) {
        const { error } = await supabase.from('doctor_masters').delete().eq('id', payload.id)
        if (error) {
          console.error('Supabase delete doctor error:', error)
        }
      }
      setDoctorMasters((prev) => prev.filter((item) => item.id !== payload.id))
      return true
    }

    if (isUpdate) {
      const dbPayload = { ...recordPayload }
      if (dbPayload.fee !== undefined) {
        dbPayload.doctor_fee = dbPayload.fee !== null ? Number(dbPayload.fee) : null
        delete dbPayload.fee
      }
      if (dbPayload.organisationId !== undefined) {
        dbPayload.organisation_id = dbPayload.organisationId ? Number(dbPayload.organisationId) : null
        delete dbPayload.organisationId
      }

      if (isSupabaseEnabled && supabase) {
        const { data, error } = await supabase
          .from('doctor_masters')
          .update(dbPayload)
          .eq('id', payload.id)
          .select()
        if (!error && data?.[0]) {
          const row = data[0]
          const normalized = { ...row, fee: row.doctor_fee ?? null, organisationId: row.organisation_id ?? null }
          setDoctorMasters((prev) => prev.map((item) => (item.id === payload.id ? normalized : item)))
          return true
        }
        console.error('Supabase update doctor error:', error)
      }
      setDoctorMasters((prev) => prev.map((item) => (item.id === payload.id ? { ...item, ...recordPayload } : item)))
      return true
    }

    const dbPayload = { ...recordPayload }
    if (dbPayload.fee !== undefined) {
      dbPayload.doctor_fee = dbPayload.fee !== null ? Number(dbPayload.fee) : null
      delete dbPayload.fee
    }
    if (dbPayload.organisationId !== undefined) {
      dbPayload.organisation_id = dbPayload.organisationId ? Number(dbPayload.organisationId) : null
      delete dbPayload.organisationId
    }

    if (isSupabaseEnabled && supabase) {
      const { data, error } = await supabase.from('doctor_masters').insert([dbPayload]).select()
      if (!error && data?.[0]) {
        const row = data[0]
        const normalized = { ...row, fee: row.doctor_fee ?? null, organisationId: row.organisation_id ?? null }
        setDoctorMasters((prev) => [...prev, normalized])
        return true
      }
      console.error('Supabase insert doctor error:', error)
      // Fallback to local state if Supabase is unavailable or the table is not configured.
    }

    const newRecord = { id: Date.now(), ...recordPayload }
    setDoctorMasters((prev) => [...prev, newRecord])
    return true
  }

  const addSupplierMaster = async (payload) => {
    const { isDelete, isUpdate, ...recordPayload } = payload

    if (isDelete) {
      if (isSupabaseEnabled && supabase) {
        const { error } = await supabase.from('supplier_masters').delete().eq('id', payload.id)
        if (error) {
          console.error('Supabase delete supplier error:', error)
        }
      }
      setSupplierMasters((prev) => prev.filter((item) => item.id !== payload.id))
      return true
    }

    if (isUpdate) {
      if (isSupabaseEnabled && supabase) {
        const { data, error } = await supabase
          .from('supplier_masters')
          .update(recordPayload)
          .eq('id', payload.id)
          .select()
        if (!error && data?.[0]) {
          setSupplierMasters((prev) => prev.map((item) => (item.id === payload.id ? data[0] : item)))
          return true
        }
        console.error('Supabase update supplier error:', error)
      }
      setSupplierMasters((prev) => prev.map((item) => (item.id === payload.id ? { ...item, ...recordPayload } : item)))
      return true
    }

    if (isSupabaseEnabled && supabase) {
      const { data, error } = await supabase.from('supplier_masters').insert([recordPayload]).select()
      if (!error && data?.[0]) {
        setSupplierMasters((prev) => [...prev, data[0]])
        return true
      }
      console.error('Supabase insert supplier error:', error)
      // Fallback to local state if Supabase is unavailable or the table is not configured.
    }

    const newRecord = { id: Date.now(), ...recordPayload }
    setSupplierMasters((prev) => [...prev, newRecord])
    return true
  }

  const addFinancialYear = async (payload) => {
    const { isDelete, isUpdate, ...recordPayload } = payload

    if (isDelete) {
      if (isSupabaseEnabled && supabase) {
        const { error } = await supabase.from('financial_years').delete().eq('id', payload.id)
        if (error) {
          console.error('Supabase delete financial year error:', error)
        }
      }
      setFinancialYears((prev) => prev.filter((item) => item.id !== payload.id))
      return true
    }

    if (isUpdate) {
      const dbPayload = { ...recordPayload }
      if (dbPayload.organisationId !== undefined) {
        dbPayload.organisation_id = Number(dbPayload.organisationId)
        delete dbPayload.organisationId
      }
      if (isSupabaseEnabled && supabase) {
        setFinancialYearSaveError('')
        const { data, error } = await supabase
          .from('financial_years')
          .update(dbPayload)
          .eq('id', payload.id)
          .select()
        if (!error && data?.[0]) {
          setFinancialYears((prev) => prev.map((item) => (item.id === payload.id ? mapFinancialYearRecord(data[0]) : item)))
          return true
        }
        console.error('Supabase update financial year error:', error)
        if (error) {
          const msg =
            (error.code === '23505' || (error.message && /unique|duplicate/i.test(error.message)))
              ? 'A financial year already exists for this organisation.'
              : error.message || 'Unable to update financial year.'
          setFinancialYearSaveError(msg)
        }
        return false
      }
      setFinancialYears((prev) => prev.map((item) => (item.id === payload.id ? { ...item, ...recordPayload } : item)))
      return true
    }

    const existing = financialYears.some((fy) => Number(fy.organisationId) === Number(recordPayload.organisationId))
    if (existing) {
      return false
    }

    const dbPayload = { ...recordPayload }
    if (dbPayload.organisationId !== undefined) {
      dbPayload.organisation_id = Number(dbPayload.organisationId)
      delete dbPayload.organisationId
    }

    if (isSupabaseEnabled && supabase) {
      setFinancialYearSaveError('')
      const { data, error } = await supabase.from('financial_years').insert([dbPayload]).select()
      if (!error && data?.[0]) {
        setFinancialYears((prev) => [...prev, mapFinancialYearRecord(data[0])])
        return true
      }
      console.error('Supabase insert financial year error:', error)
      if (error) {
        const msg =
          (error.code === '23505' || (error.message && /unique|duplicate/i.test(error.message)))
            ? 'A financial year already exists for this organisation.'
            : error.message || 'Unable to save financial year.'
        setFinancialYearSaveError(msg)
      }
      return false
    }

    const newRecord = { id: Date.now(), ...recordPayload }
    setFinancialYears((prev) => [...prev, newRecord])
    return true
  }

  const renderMenuItems = (items, level = 0) => {
    return items.map((item) => {
      const isActive = item.key === activeItem

      if (item.children) {
        return (
          <div key={item.key}>
            <button
              type="button"
              onClick={() => handleToggleGroup(item.key)}
              className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-300 transition-all duration-200 hover:bg-slate-700 hover:text-white"
              style={{ paddingLeft: `${16 + level * 12}px` }}
            >
              <span className="flex items-center gap-3">
                <item.icon size={17} />
                {item.label}
              </span>
              {expandedGroups[item.key] ? <FiChevronDown size={16} /> : <FiChevronRight size={16} />}
            </button>
            {expandedGroups[item.key] && <div className="space-y-1">{renderMenuItems(item.children, level + 1)}</div>}
          </div>
        )
      }

      return (
        <button
          type="button"
          key={item.key}
          onClick={() => {
            setActiveItem(item.key)
            setIsMobileSidebarOpen(false)
          }}
          className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition-all duration-200 ${
            isActive
              ? 'bg-blue-600/90 text-white shadow-lg shadow-blue-900/40'
              : 'text-slate-300 hover:bg-slate-700 hover:text-white'
          }`}
          style={{ paddingLeft: `${16 + level * 12}px` }}
        >
          <item.icon size={17} />
          {item.label}
        </button>
      )
    })
  }

  if (!currentUser) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0f172a] text-slate-100">
        <div className="text-center">
          <p className="mb-2 text-lg">Not signed in — redirecting to login.</p>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="rounded-lg bg-blue-600 px-4 py-2 text-white"
          >
            Go to Login
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#0f172a] text-slate-100">
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[260px] flex-col border-r border-slate-700/80 bg-[#1e293b] shadow-2xl transition-transform duration-300 ${
          isMobileSidebarOpen ? 'translate-x-0' : '-translate-x-full'
        } lg:translate-x-0`}
      >
        <div className="flex items-center justify-between border-b border-slate-700/80 px-5 py-5">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-blue-500/20 p-2 text-blue-300 ring-1 ring-blue-400/30">
              <FiActivity size={20} />
            </div>
            <p className="text-lg font-semibold text-white">HMS Portal</p>
          </div>
          <button
            type="button"
            className="rounded-md p-1 text-slate-300 hover:bg-slate-700 lg:hidden"
            onClick={() => setIsMobileSidebarOpen(false)}
          >
            <FiX size={18} />
          </button>
        </div>

        {isPlatformAdmin && (
          <div className="border-b border-slate-700/80 px-4 py-3 text-sm text-slate-300">
            <label className="mb-2 block text-xs uppercase tracking-[0.2em] text-slate-500" htmlFor="platform-role-switch">
              Switch role
            </label>
            <select
              id="platform-role-switch"
              value={viewAsRole}
              onChange={(event) => handleViewAsRoleChange(event.target.value)}
              className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-sm text-white outline-none focus:border-blue-500"
            >
              <option value="Admin">Admin</option>
              <option value="Accountant">Accountant</option>
            </select>
            <p className="mt-3 rounded-lg bg-slate-900/80 px-3 py-2 text-xs text-slate-300">
              Viewing menu as <span className="font-semibold text-white">{viewAsRole}</span>
              {selectedOrganisation ? (
                <>
                  {' '}
                  for <span className="font-semibold text-white">{selectedOrganisation.name}</span>
                </>
              ) : null}
            </p>
          </div>
        )}

        <nav className="flex-1 space-y-2 overflow-y-auto px-4 py-5">
          {renderMenuItems(menuItems)}
        </nav>

        <div className="border-t border-slate-700 p-4">
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-300 transition-all duration-200 hover:bg-slate-700 hover:text-white"
          >
            <FiLogOut size={17} />
            Logout
          </button>
        </div>
      </aside>

      <div className="lg:ml-[260px]">
        <div className="mx-auto max-w-7xl px-4 pb-8 pt-4 sm:px-6 lg:px-8">
          <header className="sticky top-0 z-30 mb-6 rounded-2xl border border-slate-700/80 bg-slate-900/95 px-4 py-4 shadow-xl backdrop-blur sm:px-5">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  className="rounded-lg border border-slate-600 p-2 text-slate-200 hover:bg-slate-800 lg:hidden"
                  onClick={() => setIsMobileSidebarOpen(true)}
                >
                  <FiMenu size={18} />
                </button>
                <div>
                  <h1 className="text-xl font-semibold text-white">Dashboard</h1>
                  <p className="text-xs text-slate-400">Hospital Management Overview</p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${getRoleBadgeClass(role)}`}>
                  {role}
                </span>
                <div className="hidden text-right sm:block">
                  <p className="text-sm font-medium text-white">{currentUser.name}</p>
                  <p className="text-xs text-slate-400">{currentUser.email}</p>
                </div>
                <div className="rounded-full bg-slate-700 p-2 text-slate-200 ring-1 ring-slate-600">
                  <FiUser size={18} />
                </div>
              </div>
            </div>
          </header>

          <main className="space-y-6">
            <section className="rounded-2xl border border-slate-700/80 bg-slate-800/80 p-6 shadow-xl">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-2xl font-bold text-white">Welcome back, {currentUser.name}!</h2>
                <span className="rounded-lg bg-slate-700/70 px-3 py-1 text-xs text-slate-300">
                  Active Section: {activeMenuLabel}
                  {isPlatformAdmin && selectedOrganisation ? (
                    <span className="ml-2 text-slate-400">• {selectedOrganisation.name}</span>
                  ) : null}
                </span>
              </div>
              {selectedOrganisation ? (
                <div className="mt-4 grid gap-3 text-sm text-slate-300 sm:grid-cols-3">
                  <p className="rounded-lg bg-slate-900/50 px-3 py-2">
                    <span className="font-semibold text-white">Hospital Name:</span> {selectedOrganisation.name}
                  </p>
                  <p className="rounded-lg bg-slate-900/50 px-3 py-2">
                    <span className="font-semibold text-white">Location:</span> {selectedOrganisation.location || '-'}
                  </p>
                  <p className="rounded-lg bg-slate-900/50 px-3 py-2">
                    <span className="font-semibold text-white">Established:</span>{' '}
                    {selectedOrganisation.created_at ? new Date(selectedOrganisation.created_at).getFullYear() : '-'}
                  </p>
                </div>
              ) : null}
            </section>

            {isRoleAssignmentView ? (
              <RoleAssignmentPanel />
            ) : isOrganisationView ? (
              <OrganisationManagementPanel
                organisations={organisations}
                setOrganisations={setOrganisations}
              />
            ) : isBusinessUnitView ? (
              <BusinessUnitManagementPanel
                businessUnits={businessUnits}
                setBusinessUnits={setBusinessUnits}
                organisations={organisations}
              />
            ) : isBranchUnitView ? (
              <BranchUnitManagementPanel
                branchUnits={branchUnits}
                setBranchUnits={setBranchUnits}
                businessUnits={businessUnits}
                organisations={organisations}
              />
            ) : isUserManagementView ? (
              <UserManagementPanel
                organisations={organisations}
                businessUnits={businessUnits}
                branchUnits={branchUnits}
              />
            ) : hospitalAccountsView ? (
              <HospitalAccountsDashboard
                view={hospitalAccountsView}
                patientMasters={patientMasters}
                doctorMasters={doctorMasters}
                supplierMasters={supplierMasters}
                financialYears={financialYears}
              />
            ) : isDashboardView ? (
              <>
                <section className={`grid gap-4 sm:grid-cols-2 ${isPlatformAdmin ? 'xl:grid-cols-4' : 'xl:grid-cols-3'}`}>
                  {isPlatformAdmin && (
                    <div className="rounded-2xl border border-violet-400/25 bg-slate-800/80 p-5 shadow-xl transition-all hover:scale-[1.02] hover:border-violet-400/40">
                      <div className="flex justify-between items-start">
                        <div>
                          <p className="text-sm font-semibold text-violet-300">Total Organisations</p>
                          <p className="mt-2 text-3xl font-bold text-white">{organisations?.length ?? 0}</p>
                        </div>
                        <div className="rounded-lg bg-violet-500/10 p-2 text-violet-400">
                          <FiBriefcase size={20} />
                        </div>
                      </div>
                    </div>
                  )}
                  <div className="rounded-2xl border border-blue-400/25 bg-slate-800/80 p-5 shadow-xl transition-all hover:scale-[1.02] hover:border-blue-400/40">
                    <div className="flex justify-between items-start">
                      <div>
                        <p className="text-sm font-semibold text-blue-300">Total Business Units</p>
                        <p className="mt-2 text-3xl font-bold text-white">{businessUnits?.length ?? 0}</p>
                      </div>
                      <div className="rounded-lg bg-blue-500/10 p-2 text-blue-400">
                        <FiLayers size={20} />
                      </div>
                    </div>
                  </div>
                  <div className="rounded-2xl border border-emerald-400/25 bg-slate-800/80 p-5 shadow-xl transition-all hover:scale-[1.02] hover:border-emerald-400/40">
                    <div className="flex justify-between items-start">
                      <div>
                        <p className="text-sm font-semibold text-emerald-300">Total Branch Units</p>
                        <p className="mt-2 text-3xl font-bold text-white">{branchUnits?.length ?? 0}</p>
                      </div>
                      <div className="rounded-lg bg-emerald-500/10 p-2 text-emerald-400">
                        <FiPlusSquare size={20} />
                      </div>
                    </div>
                  </div>
                  <div className="rounded-2xl border border-orange-400/25 bg-slate-800/80 p-5 shadow-xl transition-all hover:scale-[1.02] hover:border-orange-400/40">
                    <div className="flex justify-between items-start">
                      <div>
                        <p className="text-sm font-semibold text-orange-300">Total Users</p>
                        <p className="mt-2 text-3xl font-bold text-white">{users?.length ?? 0}</p>
                      </div>
                      <div className="rounded-lg bg-orange-500/10 p-2 text-orange-400">
                        <FiUsers size={20} />
                      </div>
                    </div>
                  </div>
                </section>

                <section className="rounded-2xl border border-slate-700/80 bg-slate-800/80 p-5 shadow-xl">
                  <h3 className="mb-4 text-lg font-semibold text-white">Recent Activity</h3>
                  <div className="overflow-x-auto rounded-xl border border-slate-700/80">
                    {activities.length === 0 ? (
                      <div className="p-6 text-sm text-slate-300">No recent activity available.</div>
                    ) : (
                      <table className="min-w-full text-left text-sm">
                        <thead>
                          <tr className="bg-slate-900/70 text-slate-300">
                            <th className="px-4 py-3 font-semibold">Patient Name</th>
                            <th className="px-4 py-3 font-semibold">Date</th>
                            <th className="px-4 py-3 font-semibold">Type</th>
                            <th className="px-4 py-3 font-semibold">Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {activities.map((row) => (
                            <tr key={`${row.name}-${row.date}`} className="border-t border-slate-700/80">
                              <td className="px-4 py-3 text-slate-100">{row.name}</td>
                              <td className="px-4 py-3 text-slate-300">{row.date}</td>
                              <td className="px-4 py-3 text-slate-300">{row.type}</td>
                              <td className="px-4 py-3">
                                <span className="rounded-full bg-slate-700 px-2.5 py-1 text-xs text-slate-200">
                                  {row.status}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </section>
              </>
            ) : isPatientMastersView ? (
              <PatientMasterPanel
                patientMasters={patientMasters}
                doctorMasters={doctorMasters}
                organisations={organisations}
                onAdd={addPatientMaster}
              />
            ) : isDoctorMastersView ? (
              <DoctorMasterPanel doctorMasters={doctorMasters} organisations={organisations} onAdd={addDoctorMaster} />
            ) : isSupplierMastersView ? (
              <SupplierMasterPanel supplierMasters={supplierMasters} onAdd={addSupplierMaster} />
            ) : isFinancialYearView ? (
              <FinancialYearPanel
                financialYears={financialYears}
                organisations={organisations}
                onAdd={addFinancialYear}
                backendError={financialYearSaveError}
              />
            ) : isDailyReportView ? (
              <DailyReportPanel />
            ) : isOpticalGstConfigView ? (
              <OpticalGstConfigPanel />
            ) : isOpticalCategoryModeConfigView ? (
              <OpticalCategoryModeConfigPanel />
            ) : isAccessManagementView ? (
              <AccessManagementPanel />
            ) : (
              <section className="rounded-2xl border border-slate-700/80 bg-slate-800/80 p-6 shadow-xl">
                <h3 className="text-xl font-semibold text-white">{activeMenuLabel}</h3>
                <p className="mt-2 text-sm text-slate-300">
                  Placeholder panel for <span className="text-white">{activeMenuLabel}</span> under{' '}
                  <span className="font-semibold text-white">{role}</span> access.
                </p>
              </section>
            )}
          </main>
        </div>
      </div>

      {isMobileSidebarOpen && (
        <button
          type="button"
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
          onClick={() => setIsMobileSidebarOpen(false)}
          aria-label="Close sidebar overlay"
        />
      )}
    </div>
  )
}

export default Dashboard
