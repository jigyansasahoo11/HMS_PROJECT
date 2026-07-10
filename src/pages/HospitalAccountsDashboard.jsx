import { useEffect, useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { supabase, isSupabaseEnabled } from '../lib/supabaseClient'

const STORAGE_KEYS = {
  fees: 'hms_accounts_fees',
  expenses: 'hms_accounts_expenses',
  purchases: 'hms_accounts_purchases',
}

const EXPENSE_TYPES = ['Electricity', 'Salary', 'Rent', 'Medicines', 'Maintenance', 'Other']
const PAYMENT_MODES = ['Cash', 'UPI', 'Card', 'Pending']
const DEFAULT_GST = 18

function loadData(key, fallback = []) {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : fallback
  } catch {
    return fallback
  }
}

function saveData(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify(data))
  } catch {
    // ignore
  }
}

function formatCurrency(value) {
  return `₹${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
}

function calcGstAmount(base, gstPercent) {
  const amount = Number(base) || 0
  const rate = Number(gstPercent) || 0
  return Number(((amount * rate) / 100).toFixed(2))
}

function calcNetAmount(base, gstPercent) {
  const amount = Number(base) || 0
  return Number((amount + calcGstAmount(amount, gstPercent)).toFixed(2))
}

function downloadCsv(filename, rows, headers) {
  const escape = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`
  const lines = [headers.join(','), ...rows.map((row) => headers.map((h) => escape(row[h])).join(','))]
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

function getDoctorName(doctorMasters, doctorId) {
  return doctorMasters.find((d) => String(d.id) === String(doctorId))?.name ?? '-'
}

function isInMonth(dateStr, monthValue) {
  if (!monthValue) return true
  return dateStr?.slice(0, 7) === monthValue
}

function isInFinancialYear(dateStr, financialYears, selectedFyId) {
  if (!selectedFyId) return true
  const fy = financialYears.find((item) => String(item.id) === String(selectedFyId))
  if (!fy) return true
  const start = fy.startDate || fy.start_date
  const end = fy.endDate || fy.end_date
  if (!start || !end) return true
  return dateStr >= start && dateStr <= end
}

function daysSince(dateStr) {
  if (!dateStr) return 0
  const diff = Date.now() - new Date(dateStr).getTime()
  return Math.floor(diff / (1000 * 60 * 60 * 24))
}

export default function HospitalAccountsDashboard({
  view,
  patientMasters = [],
  doctorMasters = [],
  supplierMasters = [],
  financialYears = [],
}) {
  const [activeTab, setActiveTab] = useState('overview')

  useEffect(() => {
    if (view) {
      setActiveTab(view)
    }
  }, [view])

  const [feeCollections, setFeeCollections] = useState(() => loadData(STORAGE_KEYS.fees))
  const [expenses, setExpenses] = useState(() => loadData(STORAGE_KEYS.expenses))
  const [purchases, setPurchases] = useState(() => loadData(STORAGE_KEYS.purchases))

  const [filterDoctor, setFilterDoctor] = useState('')
  const [filterMonth, setFilterMonth] = useState('')
  const [filterFinancialYear, setFilterFinancialYear] = useState('')
  const [filterDateFrom, setFilterDateFrom] = useState('')
  const [filterDateTo, setFilterDateTo] = useState('')

  const [feeForm, setFeeForm] = useState({
    patientId: '',
    amountPaid: '',
    paymentMode: 'Cash',
    gstPercent: DEFAULT_GST,
    date: new Date().toISOString().slice(0, 10),
  })

  const [expenseForm, setExpenseForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    expenseType: 'Electricity',
    vendor: '',
    gstin: '',
    amount: '',
    gstPercent: DEFAULT_GST,
    billFileName: '',
  })

  const [purchaseForm, setPurchaseForm] = useState({
    itemName: '',
    date: new Date().toISOString().slice(0, 10),
    supplier: supplierMasters[0]?.name ?? '',
    amount: '',
    gstPercent: DEFAULT_GST,
    warranty: '',
  })

  // Edit mode trackers — when set, the matching form submits as an update instead of a new record.
  const [editingFeeId, setEditingFeeId] = useState(null)
  const [editingExpenseId, setEditingExpenseId] = useState(null)
  const [editingPurchaseId, setEditingPurchaseId] = useState(null)

  // Undo support — holds the last deleted record so a mistaken delete can be reversed.
  const [lastDeleted, setLastDeleted] = useState(null) // { type: 'fee' | 'expense' | 'purchase', item }

  useEffect(() => saveData(STORAGE_KEYS.fees, feeCollections), [feeCollections])
  useEffect(() => saveData(STORAGE_KEYS.expenses, expenses), [expenses])
  useEffect(() => saveData(STORAGE_KEYS.purchases, purchases), [purchases])

  useEffect(() => {
    if (!lastDeleted) return undefined
    const timer = setTimeout(() => setLastDeleted(null), 8000)
    return () => clearTimeout(timer)
  }, [lastDeleted])

  useEffect(() => {
    if (!isSupabaseEnabled) return
    supabase
      .from('patient_fees')
      .select('*')
      .order('created_at', { ascending: true })
      .then(({ data, error }) => {
        if (error || !data) return
        setFeeCollections(
          data.map((row) => ({
            id: row.id,
            patientId: row.patient_id,
            patientName: row.patient_name,
            doctorName: row.doctor_name,
            date: row.date,
            baseAmount: row.base_amount,
            gstPercent: row.gst_percent,
            gstAmount: row.gst_amount,
            netAmount: row.net_amount,
            amountPaid: row.amount_paid,
            totalDue: row.total_due,
            balanceDue: row.balance_due,
            paymentMode: row.payment_mode,
            status: row.status,
            autoCaptured: row.auto_captured,
          }))
        )
      })
  }, [])

  // Auto-capture fees from Patient Master (no duplicate entry)
  useEffect(() => {
    setFeeCollections((prev) => {
      const existingIds = new Set(prev.map((item) => String(item.patientId)))
      const additions = patientMasters
        .filter((patient) => !existingIds.has(String(patient.id)))
        .map((patient) => {
          const base = Number(patient.patient_fee) || 0
          const gstPercent = DEFAULT_GST
          return {
            id: `fee-${patient.id}-${Date.now()}`,
            patientId: patient.id,
            patientName: patient.name,
            doctorName: patient.doctorName || getDoctorName(doctorMasters, patient.doctorId),
            date: new Date().toISOString().slice(0, 10),
            baseAmount: base,
            gstPercent,
            gstAmount: calcGstAmount(base, gstPercent),
            netAmount: calcNetAmount(base, gstPercent),
            amountPaid: 0,
            totalDue: calcNetAmount(base, gstPercent),
            balanceDue: calcNetAmount(base, gstPercent),
            overpaidAmount: 0,
            paymentMode: 'Pending',
            status: 'Pending',
            autoCaptured: true,
          }
        })
      return additions.length ? [...prev, ...additions] : prev
    })
  }, [patientMasters, doctorMasters])

  const passesFilters = (dateStr, doctorName = '') => {
    if (filterDoctor && doctorName !== filterDoctor) return false
    if (filterMonth && !isInMonth(dateStr, filterMonth)) return false
    if (!isInFinancialYear(dateStr, financialYears, filterFinancialYear)) return false
    if (filterDateFrom && dateStr < filterDateFrom) return false
    if (filterDateTo && dateStr > filterDateTo) return false
    return true
  }

  const filteredFees = useMemo(
    () => feeCollections.filter((item) => passesFilters(item.date, item.doctorName)),
    [feeCollections, filterDoctor, filterMonth, filterFinancialYear, filterDateFrom, filterDateTo],
  )

  const filteredExpenses = useMemo(
    () => expenses.filter((item) => passesFilters(item.date)),
    [expenses, filterDoctor, filterMonth, filterFinancialYear, filterDateFrom, filterDateTo],
  )

  const filteredPurchases = useMemo(
    () => purchases.filter((item) => passesFilters(item.date)),
    [purchases, filterDoctor, filterMonth, filterFinancialYear, filterDateFrom, filterDateTo],
  )

  const paidFees = filteredFees.filter((item) => item.status === 'Paid' || item.status === 'Partial')
  const pendingFees = filteredFees.filter((item) => item.status === 'Pending')

  const outputGst = paidFees.reduce((sum, item) => sum + (item.gstAmount || 0), 0)
  const inputGstExpenses = filteredExpenses.reduce((sum, item) => sum + (item.gstAmount || 0), 0)
  const inputGstPurchases = filteredPurchases.reduce((sum, item) => sum + (item.gstAmount || 0), 0)
  const inputGst = inputGstExpenses + inputGstPurchases
  const netGstPayable = outputGst - inputGst

  const totalRevenue = paidFees.reduce((sum, item) => sum + (item.netAmount || 0), 0)
  const totalBaseFees = paidFees.reduce((sum, item) => sum + (item.baseAmount || 0), 0)
  const totalExpense = filteredExpenses.reduce((sum, item) => sum + (item.total || 0), 0)
  const totalInvestment = filteredPurchases.reduce((sum, item) => sum + (item.total || 0), 0)
  const netProfitLoss = totalRevenue - totalExpense - totalInvestment

  const paymentBreakup = useMemo(() => {
    const modes = { Cash: 0, UPI: 0, Card: 0, Pending: 0 }
    filteredFees.forEach((item) => {
      const mode = item.paymentMode || 'Pending'
      const value = item.status === 'Paid' ? item.netAmount || 0 : item.netAmount || 0
      if (item.status === 'Pending') modes.Pending += value
      else if (modes[mode] !== undefined) modes[mode] += value
    })
    return modes
  }, [filteredFees])

  const doctorRevenue = useMemo(() => {
    const map = {}
    paidFees.forEach((item) => {
      const key = item.doctorName || 'Unknown'
      map[key] = (map[key] || 0) + (item.netAmount || 0)
    })
    return Object.entries(map)
      .map(([doctor, revenue]) => ({ doctor, revenue }))
      .sort((a, b) => b.revenue - a.revenue)
  }, [paidFees])

  const monthlyChartData = useMemo(() => {
    const map = {}
    const addMonth = (dateStr, field, value) => {
      const month = dateStr?.slice(0, 7)
      if (!month) return
      if (!map[month]) map[month] = { month, income: 0, expense: 0 }
      map[month][field] += value
    }
    paidFees.forEach((item) => addMonth(item.date, 'income', item.netAmount || 0))
    filteredExpenses.forEach((item) => addMonth(item.date, 'expense', item.total || 0))
    filteredPurchases.forEach((item) => addMonth(item.date, 'expense', item.total || 0))
    return Object.values(map).sort((a, b) => a.month.localeCompare(b.month))
  }, [paidFees, filteredExpenses, filteredPurchases])

  const alerts = useMemo(() => {
    const list = []
    const today = new Date()
    const gstDueDay = 20
    const dueDate = new Date(today.getFullYear(), today.getMonth() + 1, gstDueDay)
    const daysToGst = Math.ceil((dueDate - today) / (1000 * 60 * 60 * 24))
    if (daysToGst <= 7) {
      list.push({ type: 'warning', text: `GST filing due in ${daysToGst} day(s) — ${dueDate.toLocaleDateString('en-IN')}` })
    }

    const budgetLimit = 500000
    if (totalExpense > budgetLimit) {
      list.push({ type: 'danger', text: `Monthly expense crossed budget limit (${formatCurrency(budgetLimit)}).` })
    }

    const oldPending = pendingFees.filter((item) => daysSince(item.date) > 30)
    if (oldPending.length > 0) {
      list.push({
        type: 'warning',
        text: `${oldPending.length} patient fee(s) pending for more than 30 days.`,
      })
    }

    if (netGstPayable > 0) {
      list.push({ type: 'info', text: `Net GST payable this period: ${formatCurrency(netGstPayable)}` })
    }

    return list
  }, [pendingFees, totalExpense, netGstPayable])

  const recordFeePayment = async (event) => {
    event.preventDefault()
    const patient = patientMasters.find((p) => String(p.id) === String(feeForm.patientId))
    if (!patient) return

    const existing = feeCollections.find((item) => String(item.patientId) === String(patient.id))
    const existingHasDbId = existing && !String(existing.id).startsWith('fee-')

    const newPaymentAmount = Number(feeForm.amountPaid) || 0
    const previousPaid = Number(existing?.amountPaid) || 0
    // In edit mode the entered amount replaces the record instead of adding on top of it,
    // so a mistaken entry can be corrected instead of compounding the error.
    const cumulativePaid = editingFeeId ? newPaymentAmount : previousPaid + newPaymentAmount

    // Base fee is fixed (the patient's consultation fee) — GST is always calculated on this
    // fixed base, not on however much has actually been paid, so Net stays constant as
    // installments come in and always represents "fee + GST" (the true amount owed).
    const baseAmount = Number(patient.patient_fee) || 0
    const gstPercent = Number(feeForm.gstPercent) || DEFAULT_GST
    const gstAmount = calcGstAmount(baseAmount, gstPercent)
    const netAmount = calcNetAmount(baseAmount, gstPercent) // = baseAmount + gstAmount, total amount owed

    let status = 'Pending'
    if (cumulativePaid > 0 && feeForm.paymentMode !== 'Pending') {
      // Only "Paid" once the payments received cover the full Net (fee + GST); anything
      // less — however close — stays "Partial" until the net amount is fully paid.
      status = netAmount > 0 && cumulativePaid < netAmount ? 'Partial' : 'Paid'
    }

    const balanceDue = Math.max(netAmount - cumulativePaid, 0)
    const overpaidAmount = Math.max(cumulativePaid - netAmount, 0)

    const updated = {
      id: existing?.id ?? `fee-${patient.id}-${Date.now()}`,
      patientId: patient.id,
      patientName: patient.name,
      doctorName: patient.doctorName || getDoctorName(doctorMasters, patient.doctorId),
      date: feeForm.date,
      baseAmount,
      gstPercent,
      gstAmount,
      netAmount,
      amountPaid: cumulativePaid,
      totalDue: netAmount,
      balanceDue,
      overpaidAmount,
      paymentMode: feeForm.paymentMode,
      status,
      autoCaptured: existing?.autoCaptured ?? true,
    }

    if (isSupabaseEnabled) {
      const dbPayload = {
        patient_id: updated.patientId,
        patient_name: updated.patientName,
        doctor_name: updated.doctorName,
        date: updated.date,
        base_amount: updated.baseAmount,
        gst_percent: updated.gstPercent,
        gst_amount: updated.gstAmount,
        net_amount: updated.netAmount,
        amount_paid: updated.amountPaid,
        total_due: updated.totalDue,
        balance_due: updated.balanceDue,
        payment_mode: updated.paymentMode,
        status: updated.status,
        auto_captured: updated.autoCaptured,
      }
      if (existingHasDbId) {
        const { data, error } = await supabase
          .from('patient_fees')
          .update(dbPayload)
          .eq('id', existing.id)
          .select()
        if (!error && data?.[0]) updated.id = data[0].id
      } else {
        const { data, error } = await supabase.from('patient_fees').insert([dbPayload]).select()
        if (!error && data?.[0]) updated.id = data[0].id
      }
    }

    setFeeCollections((prev) => {
      const idx = prev.findIndex((item) => String(item.patientId) === String(patient.id))
      if (idx >= 0) {
        const next = [...prev]
        next[idx] = updated
        return next
      }
      return [...prev, updated]
    })

    setFeeForm((prev) => ({ ...prev, amountPaid: '', paymentMode: 'Cash' }))
    setEditingFeeId(null)
  }

  const startEditFee = (item) => {
    setEditingFeeId(item.id)
    setFeeForm({
      patientId: item.patientId,
      amountPaid: item.amountPaid ?? '',
      paymentMode: item.paymentMode || 'Cash',
      gstPercent: item.gstPercent ?? DEFAULT_GST,
      date: item.date || new Date().toISOString().slice(0, 10),
    })
  }

  const cancelEditFee = () => {
    setEditingFeeId(null)
    setFeeForm({
      patientId: '',
      amountPaid: '',
      paymentMode: 'Cash',
      gstPercent: DEFAULT_GST,
      date: new Date().toISOString().slice(0, 10),
    })
  }

  const deleteFee = async (id) => {
    const item = feeCollections.find((f) => f.id === id)
    if (!item) return
    const confirmed = window.confirm('Delete this patient fee record? You can undo this right after.')
    if (!confirmed) return

    if (isSupabaseEnabled && !String(id).startsWith('fee-')) {
      const { error } = await supabase.from('patient_fees').delete().eq('id', id)
      if (error) {
        console.error('Supabase delete fee error:', error)
      }
    }

    setFeeCollections((prev) => prev.filter((f) => f.id !== id))
    setLastDeleted({ type: 'fee', item })
    if (editingFeeId === id) cancelEditFee()
  }

  const addExpense = (event) => {
    event.preventDefault()
    const amount = Number(expenseForm.amount) || 0
    const gstPercent = Number(expenseForm.gstPercent) || 0
    const gstAmount = calcGstAmount(amount, gstPercent)
    const total = calcNetAmount(amount, gstPercent)

    if (editingExpenseId) {
      setExpenses((prev) =>
        prev.map((item) =>
          item.id === editingExpenseId
            ? { ...item, ...expenseForm, amount, gstPercent, gstAmount, total }
            : item,
        ),
      )
      setEditingExpenseId(null)
    } else {
      setExpenses((prev) => [
        ...prev,
        {
          id: Date.now(),
          ...expenseForm,
          amount,
          gstPercent,
          gstAmount,
          total,
        },
      ])
    }
    setExpenseForm({
      date: new Date().toISOString().slice(0, 10),
      expenseType: 'Electricity',
      vendor: '',
      gstin: '',
      amount: '',
      gstPercent: DEFAULT_GST,
      billFileName: '',
    })
  }

  const startEditExpense = (item) => {
    setEditingExpenseId(item.id)
    setExpenseForm({
      date: item.date || new Date().toISOString().slice(0, 10),
      expenseType: item.expenseType || 'Electricity',
      vendor: item.vendor || '',
      gstin: item.gstin || '',
      amount: item.amount ?? '',
      gstPercent: item.gstPercent ?? DEFAULT_GST,
      billFileName: item.billFileName || '',
    })
  }

  const cancelEditExpense = () => {
    setEditingExpenseId(null)
    setExpenseForm({
      date: new Date().toISOString().slice(0, 10),
      expenseType: 'Electricity',
      vendor: '',
      gstin: '',
      amount: '',
      gstPercent: DEFAULT_GST,
      billFileName: '',
    })
  }

  const deleteExpense = (id) => {
    const item = expenses.find((e) => e.id === id)
    if (!item) return
    const confirmed = window.confirm('Delete this expense record? You can undo this right after.')
    if (!confirmed) return

    setExpenses((prev) => prev.filter((e) => e.id !== id))
    setLastDeleted({ type: 'expense', item })
    if (editingExpenseId === id) cancelEditExpense()
  }

  const addPurchase = (event) => {
    event.preventDefault()
    const amount = Number(purchaseForm.amount) || 0
    const gstPercent = Number(purchaseForm.gstPercent) || 0
    const gstAmount = calcGstAmount(amount, gstPercent)
    const total = calcNetAmount(amount, gstPercent)

    if (editingPurchaseId) {
      setPurchases((prev) =>
        prev.map((item) =>
          item.id === editingPurchaseId
            ? { ...item, ...purchaseForm, amount, gstPercent, gstAmount, total }
            : item,
        ),
      )
      setEditingPurchaseId(null)
    } else {
      setPurchases((prev) => [
        ...prev,
        {
          id: Date.now(),
          ...purchaseForm,
          amount,
          gstPercent,
          gstAmount,
          total,
        },
      ])
    }
    setPurchaseForm({
      itemName: '',
      date: new Date().toISOString().slice(0, 10),
      supplier: supplierMasters[0]?.name ?? '',
      amount: '',
      gstPercent: DEFAULT_GST,
      warranty: '',
    })
  }

  const startEditPurchase = (item) => {
    setEditingPurchaseId(item.id)
    setPurchaseForm({
      itemName: item.itemName || '',
      date: item.date || new Date().toISOString().slice(0, 10),
      supplier: item.supplier || supplierMasters[0]?.name || '',
      amount: item.amount ?? '',
      gstPercent: item.gstPercent ?? DEFAULT_GST,
      warranty: item.warranty || '',
    })
  }

  const cancelEditPurchase = () => {
    setEditingPurchaseId(null)
    setPurchaseForm({
      itemName: '',
      date: new Date().toISOString().slice(0, 10),
      supplier: supplierMasters[0]?.name ?? '',
      amount: '',
      gstPercent: DEFAULT_GST,
      warranty: '',
    })
  }

  const deletePurchase = (id) => {
    const item = purchases.find((p) => p.id === id)
    if (!item) return
    const confirmed = window.confirm('Delete this purchase record? You can undo this right after.')
    if (!confirmed) return

    setPurchases((prev) => prev.filter((p) => p.id !== id))
    setLastDeleted({ type: 'purchase', item })
    if (editingPurchaseId === id) cancelEditPurchase()
  }

  const undoDelete = async () => {
    if (!lastDeleted) return
    const { type, item } = lastDeleted

    if (type === 'expense') {
      setExpenses((prev) => [...prev, item])
    } else if (type === 'purchase') {
      setPurchases((prev) => [...prev, item])
    } else if (type === 'fee') {
      setFeeCollections((prev) => [...prev, item])
      if (isSupabaseEnabled && !String(item.id).startsWith('fee-')) {
        const dbPayload = {
          patient_id: item.patientId,
          patient_name: item.patientName,
          doctor_name: item.doctorName,
          date: item.date,
          base_amount: item.baseAmount,
          gst_percent: item.gstPercent,
          gst_amount: item.gstAmount,
          net_amount: item.netAmount,
          amount_paid: item.amountPaid,
          total_due: item.totalDue,
          balance_due: item.balanceDue,
          payment_mode: item.paymentMode,
          status: item.status,
          auto_captured: item.autoCaptured,
        }
        const { data, error } = await supabase.from('patient_fees').insert([dbPayload]).select()
        if (!error && data?.[0]) {
          const restoredId = data[0].id
          setFeeCollections((prev) => prev.map((f) => (f === item ? { ...item, id: restoredId } : f)))
        }
      }
    }

    setLastDeleted(null)
  }

  const exportGstReport = () => {
    const rows = [
      { section: 'Output GST (Patient Fees)', amount: outputGst },
      { section: 'Input GST (Expenses)', amount: inputGstExpenses },
      { section: 'Input GST (Purchases)', amount: inputGstPurchases },
      { section: 'Net GST Payable', amount: netGstPayable },
      { section: 'Total Revenue (Net)', amount: totalRevenue },
      { section: 'Total Expense', amount: totalExpense },
      { section: 'Total Investment', amount: totalInvestment },
      { section: 'Net Profit/Loss', amount: netProfitLoss },
    ]
    downloadCsv('gst-report.csv', rows, ['section', 'amount'])
  }

  const exportRevenueReport = () => {
    downloadCsv(
      'revenue-report.csv',
      paidFees.map((item) => ({
        patientName: item.patientName,
        doctorName: item.doctorName,
        date: item.date,
        baseAmount: item.baseAmount,
        gstPercent: item.gstPercent,
        gstAmount: item.gstAmount,
        netAmount: item.netAmount,
        paymentMode: item.paymentMode,
      })),
      ['patientName', 'doctorName', 'date', 'baseAmount', 'gstPercent', 'gstAmount', 'netAmount', 'paymentMode'],
    )
  }

  const printReport = () => window.print()

  const { title, description } = useMemo(() => {
    switch (activeTab) {
      case 'fees':
        return {
          title: 'Patient Fees Management',
          description: 'Record and track patient fee collections.'
        }
      case 'expenses':
        return {
          title: 'Hospital Expenses',
          description: 'Track and record hospital operational expenses.'
        }
      case 'purchases':
        return {
          title: 'Supplier Purchases',
          description: 'Manage supplier purchases and capital investments.'
        }
      case 'gst':
        return {
          title: 'GST Report & Reconciliation',
          description: 'View output/input tax summaries and net GST liability.'
        }
      case 'alerts':
        return {
          title: 'System Alerts & Warnings',
          description: 'Critical budget warnings, due balances, and system notifications.'
        }
      case 'overview':
      default:
        return {
          title: 'Hospital Accounts Dashboard',
          description: 'One place for fees, expenses, purchases, GST and profit — synced from Patient Master.'
        }
    }
  }, [activeTab])

  return (
    <section className="space-y-6 rounded-2xl border border-slate-700/80 bg-slate-800/80 p-6 shadow-xl">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h3 className="text-2xl font-semibold text-white">{title}</h3>
          <p className="mt-1 text-sm text-slate-300">
            {description}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={exportRevenueReport} className="rounded-lg border border-slate-600 px-3 py-2 text-xs text-slate-200 hover:bg-slate-700">
            Export Excel (CSV)
          </button>
          <button type="button" onClick={exportGstReport} className="rounded-lg border border-slate-600 px-3 py-2 text-xs text-slate-200 hover:bg-slate-700">
            GST Report CSV
          </button>
          <button type="button" onClick={printReport} className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700">
            Print / PDF
          </button>
        </div>
      </div>

      {alerts.length > 0 && (
        <div className="space-y-2">
          {alerts.map((alert) => (
            <p
              key={alert.text}
              className={`rounded-lg px-3 py-2 text-sm ${
                alert.type === 'danger'
                  ? 'border border-red-500/30 bg-red-500/10 text-red-300'
                  : alert.type === 'warning'
                    ? 'border border-amber-500/30 bg-amber-500/10 text-amber-200'
                    : 'border border-blue-500/30 bg-blue-500/10 text-blue-200'
              }`}
            >
              {alert.text}
            </p>
          ))}
        </div>
      )}

      <div className="grid gap-3 rounded-xl border border-slate-700/80 bg-slate-900/50 p-4 sm:grid-cols-2 lg:grid-cols-5">
        <select value={filterDoctor} onChange={(e) => setFilterDoctor(e.target.value)} className="rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-sm text-white">
          <option value="">All Doctors</option>
          {doctorMasters.map((doc) => (
            <option key={doc.id} value={doc.name}>{doc.name}</option>
          ))}
        </select>
        <input type="month" value={filterMonth} onChange={(e) => setFilterMonth(e.target.value)} className="rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-sm text-white" />
        <select value={filterFinancialYear} onChange={(e) => setFilterFinancialYear(e.target.value)} className="rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-sm text-white">
          <option value="">All Financial Years</option>
          {financialYears.map((fy) => (
            <option key={fy.id} value={fy.id}>{fy.name}</option>
          ))}
        </select>
        <input type="date" value={filterDateFrom} onChange={(e) => setFilterDateFrom(e.target.value)} className="rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-sm text-white" />
        <input type="date" value={filterDateTo} onChange={(e) => setFilterDateTo(e.target.value)} className="rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-sm text-white" />
      </div>

      {activeTab === 'overview' && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-xl border border-blue-400/25 bg-slate-900/70 p-4">
              <p className="text-sm text-blue-300">Total Patients</p>
              <p className="mt-1 text-2xl font-bold text-white">{patientMasters.length}</p>
            </div>
            <div className="rounded-xl border border-emerald-400/25 bg-slate-900/70 p-4">
              <p className="text-sm text-emerald-300">Total Doctors / Staff</p>
              <p className="mt-1 text-2xl font-bold text-white">{doctorMasters.length}</p>
            </div>
            <div className="rounded-xl border border-purple-400/25 bg-slate-900/70 p-4">
              <p className="text-sm text-purple-300">Total Revenue (Net)</p>
              <p className="mt-1 text-2xl font-bold text-white">{formatCurrency(totalRevenue)}</p>
              <p className="mt-1 text-xs text-slate-400">Fees {formatCurrency(totalBaseFees)} + GST {formatCurrency(outputGst)}</p>
            </div>
            <div className="rounded-xl border border-orange-400/25 bg-slate-900/70 p-4">
              <p className="text-sm text-orange-300">Net GST Payable</p>
              <p className="mt-1 text-2xl font-bold text-white">{formatCurrency(netGstPayable)}</p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-xl border border-slate-600 bg-slate-900/70 p-4">
              <p className="text-sm text-slate-400">Total Expense</p>
              <p className="mt-1 text-xl font-bold text-white">{formatCurrency(totalExpense)}</p>
            </div>
            <div className="rounded-xl border border-slate-600 bg-slate-900/70 p-4">
              <p className="text-sm text-slate-400">Total Investment</p>
              <p className="mt-1 text-xl font-bold text-white">{formatCurrency(totalInvestment)}</p>
            </div>
            <div className="rounded-xl border border-slate-600 bg-slate-900/70 p-4">
              <p className="text-sm text-slate-400">Net Profit / Loss</p>
              <p className={`mt-1 text-xl font-bold ${netProfitLoss >= 0 ? 'text-emerald-300' : 'text-red-300'}`}>
                {formatCurrency(netProfitLoss)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-600 bg-slate-900/70 p-4">
              <p className="text-sm text-slate-400">Payment Breakup</p>
              <p className="mt-1 text-xs text-slate-300">Cash {formatCurrency(paymentBreakup.Cash)}</p>
              <p className="text-xs text-slate-300">UPI {formatCurrency(paymentBreakup.UPI)}</p>
              <p className="text-xs text-slate-300">Card {formatCurrency(paymentBreakup.Card)}</p>
              <p className="text-xs text-amber-300">Pending {formatCurrency(paymentBreakup.Pending)}</p>
            </div>
          </div>
        </>
      )}

      {lastDeleted && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
          <span>
            {lastDeleted.type === 'fee' ? 'Patient fee' : lastDeleted.type === 'expense' ? 'Expense' : 'Purchase'} record deleted.
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={undoDelete}
              className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-900 hover:bg-amber-400"
            >
              Undo
            </button>
            <button
              type="button"
              onClick={() => setLastDeleted(null)}
              className="rounded-lg border border-amber-500/40 px-3 py-1.5 text-xs text-amber-200 hover:bg-amber-500/20"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {activeTab === 'overview' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-700/80 bg-slate-900/50 p-4">
            <h4 className="mb-4 font-semibold text-white">Monthly Income vs Expense</h4>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                  <XAxis dataKey="month" stroke="#94a3b8" />
                  <YAxis stroke="#94a3b8" />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="income" fill="#3b82f6" name="Income" />
                  <Bar dataKey="expense" fill="#f97316" name="Expense" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="rounded-xl border border-slate-700/80 bg-slate-900/50 p-4">
            <h4 className="mb-4 font-semibold text-white">Doctor-wise Revenue</h4>
            <div className="max-h-64 space-y-2 overflow-y-auto">
              {doctorRevenue.length === 0 ? (
                <p className="text-sm text-slate-400">No paid fee records yet.</p>
              ) : (
                doctorRevenue.map((row) => (
                  <div key={row.doctor} className="flex items-center justify-between rounded-lg bg-slate-800 px-3 py-2 text-sm">
                    <span className="text-slate-200">{row.doctor}</span>
                    <span className="font-semibold text-emerald-300">{formatCurrency(row.revenue)}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'fees' && (
        <div className="space-y-5">
          <form onSubmit={recordFeePayment} className="grid gap-4 rounded-xl border border-slate-700/80 bg-slate-900/50 p-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1 sm:col-span-2">
              <label className="text-sm text-slate-300">Patient (from Patient Master)</label>
              <select
                required
                value={feeForm.patientId}
                onChange={(e) => setFeeForm((prev) => ({ ...prev, patientId: e.target.value }))}
                className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white"
              >
                <option value="">Select patient</option>
                {patientMasters.map((patient) => (
                  <option key={patient.id} value={patient.id}>
                    {patient.name} — Fee {formatCurrency(patient.patient_fee)}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-sm text-slate-300">Date</label>
              <input type="date" value={feeForm.date} onChange={(e) => setFeeForm((prev) => ({ ...prev, date: e.target.value }))} className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white" />
            </div>
            <div className="space-y-1">
              <label className="text-sm text-slate-300">Amount Paid (Base)</label>
              <input type="number" min="0" value={feeForm.amountPaid} onChange={(e) => setFeeForm((prev) => ({ ...prev, amountPaid: e.target.value }))} className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white" placeholder="Auto from patient fee" />
            </div>
            <div className="space-y-1">
              <label className="text-sm text-slate-300">Payment Mode</label>
              <select value={feeForm.paymentMode} onChange={(e) => setFeeForm((prev) => ({ ...prev, paymentMode: e.target.value }))} className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white">
                {PAYMENT_MODES.map((mode) => (
                  <option key={mode} value={mode}>{mode}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-sm text-slate-300">GST %</label>
              <input type="number" min="0" value={feeForm.gstPercent} onChange={(e) => setFeeForm((prev) => ({ ...prev, gstPercent: e.target.value }))} className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white" />
            </div>
            <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-3">
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">
                {editingFeeId ? 'Update Fee Record' : 'Record Payment'}
              </button>
              {editingFeeId && (
                <button
                  type="button"
                  onClick={cancelEditFee}
                  className="rounded-lg border border-slate-600 px-4 py-2 text-sm text-slate-200 hover:bg-slate-700"
                >
                  Cancel Edit
                </button>
              )}
            </div>
          </form>

          <div className="overflow-x-auto rounded-xl border border-slate-700/80">
            <table className="min-w-full text-left text-sm">
              <thead>
                <tr className="bg-slate-900/70 text-slate-300">
                  <th className="px-4 py-3">Patient</th>
                  <th className="px-4 py-3">Doctor</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Base</th>
                  <th className="px-4 py-3">GST</th>
                  <th className="px-4 py-3">Net</th>
                  <th className="px-4 py-3">Amount Paid</th>
                  <th className="px-4 py-3">Mode</th>
                  <th className="px-4 py-3">Balance Due</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredFees.map((item) => (
                  <tr key={item.id} className="border-t border-slate-700/80">
                    <td className="px-4 py-3 text-slate-100">{item.patientName}</td>
                    <td className="px-4 py-3 text-slate-300">{item.doctorName}</td>
                    <td className="px-4 py-3 text-slate-300">{item.date}</td>
                    <td className="px-4 py-3 text-slate-300">{formatCurrency(item.baseAmount)}</td>
                    <td className="px-4 py-3 text-slate-300">{formatCurrency(item.gstAmount)} ({item.gstPercent}%)</td>
                    <td className="px-4 py-3 text-slate-100">{formatCurrency(item.netAmount)}</td>
                    <td className="px-4 py-3 text-slate-300">{formatCurrency(item.amountPaid)}</td>
                    <td className="px-4 py-3 text-slate-300">{item.paymentMode}</td>
                    <td className="px-4 py-3">
                      {item.amountPaid > item.netAmount ? (
                        <span className="text-emerald-300">Overpaid by {formatCurrency(item.amountPaid - item.netAmount)}</span>
                      ) : item.balanceDue > 0 ? (
                        <span className="text-orange-300">{formatCurrency(item.balanceDue)}</span>
                      ) : (
                        <span className="text-slate-500">₹0</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2 py-1 text-xs ${item.status === 'Paid' ? 'bg-emerald-500/20 text-emerald-300' : item.status === 'Partial' ? 'bg-orange-500/20 text-orange-300' : 'bg-amber-500/20 text-amber-300'}`}>
                        {item.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => startEditFee(item)}
                          className="rounded-lg bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteFee(item.id)}
                          className="rounded-lg bg-red-600 px-3 py-1 text-xs font-semibold text-white hover:bg-red-700"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'expenses' && (
        <div className="space-y-5">
          <form onSubmit={addExpense} className="grid gap-4 rounded-xl border border-slate-700/80 bg-slate-900/50 p-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1">
              <label className="text-sm text-slate-300">Date</label>
              <input type="date" required value={expenseForm.date} onChange={(e) => setExpenseForm((prev) => ({ ...prev, date: e.target.value }))} className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white" />
            </div>
            <div className="space-y-1">
              <label className="text-sm text-slate-300">Expense Type</label>
              <select value={expenseForm.expenseType} onChange={(e) => setExpenseForm((prev) => ({ ...prev, expenseType: e.target.value }))} className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white">
                {EXPENSE_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-sm text-slate-300">Vendor / Supplier</label>
              <input required value={expenseForm.vendor} onChange={(e) => setExpenseForm((prev) => ({ ...prev, vendor: e.target.value }))} className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white" />
            </div>
            <div className="space-y-1">
              <label className="text-sm text-slate-300">GSTIN</label>
              <input value={expenseForm.gstin} onChange={(e) => setExpenseForm((prev) => ({ ...prev, gstin: e.target.value }))} className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white" />
            </div>
            <div className="space-y-1">
              <label className="text-sm text-slate-300">Amount</label>
              <input type="number" min="0" required value={expenseForm.amount} onChange={(e) => setExpenseForm((prev) => ({ ...prev, amount: e.target.value }))} className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white" />
            </div>
            <div className="space-y-1">
              <label className="text-sm text-slate-300">GST %</label>
              <input type="number" min="0" value={expenseForm.gstPercent} onChange={(e) => setExpenseForm((prev) => ({ ...prev, gstPercent: e.target.value }))} className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white" />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <label className="text-sm text-slate-300">Bill Upload (file name)</label>
              <input type="file" onChange={(e) => setExpenseForm((prev) => ({ ...prev, billFileName: e.target.files?.[0]?.name ?? '' }))} className="w-full text-sm text-slate-300" />
            </div>
            <div className="flex items-end gap-2">
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">
                {editingExpenseId ? 'Update Expense' : 'Add Expense'}
              </button>
              {editingExpenseId && (
                <button
                  type="button"
                  onClick={cancelEditExpense}
                  className="rounded-lg border border-slate-600 px-4 py-2 text-sm text-slate-200 hover:bg-slate-700"
                >
                  Cancel Edit
                </button>
              )}
            </div>
          </form>

          <div className="overflow-x-auto rounded-xl border border-slate-700/80">
            <table className="min-w-full text-left text-sm">
              <thead>
                <tr className="bg-slate-900/70 text-slate-300">
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Vendor</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Input GST</th>
                  <th className="px-4 py-3">Total</th>
                  <th className="px-4 py-3">Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredExpenses.map((item) => (
                  <tr key={item.id} className="border-t border-slate-700/80">
                    <td className="px-4 py-3 text-slate-300">{item.date}</td>
                    <td className="px-4 py-3 text-slate-100">{item.expenseType}</td>
                    <td className="px-4 py-3 text-slate-300">{item.vendor}</td>
                    <td className="px-4 py-3 text-slate-300">{formatCurrency(item.amount)}</td>
                    <td className="px-4 py-3 text-slate-300">{formatCurrency(item.gstAmount)}</td>
                    <td className="px-4 py-3 text-slate-100">{formatCurrency(item.total)}</td>
                    <td className="px-4 py-3">
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => startEditExpense(item)}
                          className="rounded-lg bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteExpense(item.id)}
                          className="rounded-lg bg-red-600 px-3 py-1 text-xs font-semibold text-white hover:bg-red-700"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'purchases' && (
        <div className="space-y-5">
          <form onSubmit={addPurchase} className="grid gap-4 rounded-xl border border-slate-700/80 bg-slate-900/50 p-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1 sm:col-span-2">
              <label className="text-sm text-slate-300">Item Name</label>
              <input required value={purchaseForm.itemName} onChange={(e) => setPurchaseForm((prev) => ({ ...prev, itemName: e.target.value }))} className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white" placeholder="X-Ray Machine, Furniture..." />
            </div>
            <div className="space-y-1">
              <label className="text-sm text-slate-300">Date</label>
              <input type="date" required value={purchaseForm.date} onChange={(e) => setPurchaseForm((prev) => ({ ...prev, date: e.target.value }))} className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white" />
            </div>
            <div className="space-y-1">
              <label className="text-sm text-slate-300">Supplier</label>
              <input required value={purchaseForm.supplier} onChange={(e) => setPurchaseForm((prev) => ({ ...prev, supplier: e.target.value }))} className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white" list="supplier-list" />
              <datalist id="supplier-list">
                {supplierMasters.map((s) => <option key={s.id} value={s.name} />)}
              </datalist>
            </div>
            <div className="space-y-1">
              <label className="text-sm text-slate-300">Amount</label>
              <input type="number" min="0" required value={purchaseForm.amount} onChange={(e) => setPurchaseForm((prev) => ({ ...prev, amount: e.target.value }))} className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white" />
            </div>
            <div className="space-y-1">
              <label className="text-sm text-slate-300">GST %</label>
              <input type="number" min="0" value={purchaseForm.gstPercent} onChange={(e) => setPurchaseForm((prev) => ({ ...prev, gstPercent: e.target.value }))} className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white" />
            </div>
            <div className="space-y-1">
              <label className="text-sm text-slate-300">Warranty</label>
              <input value={purchaseForm.warranty} onChange={(e) => setPurchaseForm((prev) => ({ ...prev, warranty: e.target.value }))} className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white" placeholder="2 Years" />
            </div>
            <div className="flex items-end gap-2">
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">
                {editingPurchaseId ? 'Update Purchase' : 'Add Purchase'}
              </button>
              {editingPurchaseId && (
                <button
                  type="button"
                  onClick={cancelEditPurchase}
                  className="rounded-lg border border-slate-600 px-4 py-2 text-sm text-slate-200 hover:bg-slate-700"
                >
                  Cancel Edit
                </button>
              )}
            </div>
          </form>

          <div className="overflow-x-auto rounded-xl border border-slate-700/80">
            <table className="min-w-full text-left text-sm">
              <thead>
                <tr className="bg-slate-900/70 text-slate-300">
                  <th className="px-4 py-3">Item</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Supplier</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">GST</th>
                  <th className="px-4 py-3">Total</th>
                  <th className="px-4 py-3">Warranty</th>
                  <th className="px-4 py-3">Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredPurchases.map((item) => (
                  <tr key={item.id} className="border-t border-slate-700/80">
                    <td className="px-4 py-3 text-slate-100">{item.itemName}</td>
                    <td className="px-4 py-3 text-slate-300">{item.date}</td>
                    <td className="px-4 py-3 text-slate-300">{item.supplier}</td>
                    <td className="px-4 py-3 text-slate-300">{formatCurrency(item.amount)}</td>
                    <td className="px-4 py-3 text-slate-300">{formatCurrency(item.gstAmount)}</td>
                    <td className="px-4 py-3 text-slate-100">{formatCurrency(item.total)}</td>
                    <td className="px-4 py-3 text-slate-300">{item.warranty || '-'}</td>
                    <td className="px-4 py-3">
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => startEditPurchase(item)}
                          className="rounded-lg bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => deletePurchase(item.id)}
                          className="rounded-lg bg-red-600 px-3 py-1 text-xs font-semibold text-white hover:bg-red-700"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'gst' && (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-slate-700/80 bg-slate-900/50 p-4">
            <h4 className="font-semibold text-white">Monthly GST Summary (for CA)</h4>
            <div className="mt-4 space-y-2 text-sm">
              <p className="flex justify-between text-slate-300"><span>Output GST (Patient Fees)</span><span className="text-white">{formatCurrency(outputGst)}</span></p>
              <p className="flex justify-between text-slate-300"><span>Input GST (Expenses)</span><span className="text-white">{formatCurrency(inputGstExpenses)}</span></p>
              <p className="flex justify-between text-slate-300"><span>Input GST (Purchases)</span><span className="text-white">{formatCurrency(inputGstPurchases)}</span></p>
              <p className="flex justify-between border-t border-slate-700 pt-2 font-semibold text-slate-200">
                <span>Net GST Payable</span>
                <span className={netGstPayable >= 0 ? 'text-amber-300' : 'text-emerald-300'}>{formatCurrency(netGstPayable)}</span>
              </p>
            </div>
          </div>
          <div className="rounded-xl border border-slate-700/80 bg-slate-900/50 p-4">
            <h4 className="font-semibold text-white">Profit Summary</h4>
            <div className="mt-4 space-y-2 text-sm">
              <p className="flex justify-between text-slate-300"><span>Total Revenue</span><span className="text-emerald-300">{formatCurrency(totalRevenue)}</span></p>
              <p className="flex justify-between text-slate-300"><span>Total Expense</span><span className="text-red-300">{formatCurrency(totalExpense)}</span></p>
              <p className="flex justify-between text-slate-300"><span>Total Investment</span><span className="text-orange-300">{formatCurrency(totalInvestment)}</span></p>
              <p className="flex justify-between border-t border-slate-700 pt-2 font-semibold">
                <span className="text-slate-200">Net Profit / Loss</span>
                <span className={netProfitLoss >= 0 ? 'text-emerald-300' : 'text-red-300'}>{formatCurrency(netProfitLoss)}</span>
              </p>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'alerts' && (
        <div className="space-y-3">
          {alerts.length === 0 ? (
            <p className="text-sm text-slate-400">No alerts right now. All accounts look good.</p>
          ) : (
            alerts.map((alert) => (
              <div
                key={alert.text}
                className={`rounded-xl border px-4 py-3 text-sm ${
                  alert.type === 'danger'
                    ? 'border-red-500/30 bg-red-500/10 text-red-300'
                    : alert.type === 'warning'
                      ? 'border-amber-500/30 bg-amber-500/10 text-amber-200'
                      : 'border-blue-500/30 bg-blue-500/10 text-blue-200'
                }`}
              >
                {alert.text}
              </div>
            ))
          )}
        </div>
      )}
    </section>
  )
}
