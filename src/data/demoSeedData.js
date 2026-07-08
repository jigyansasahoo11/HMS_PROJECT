export const DEMO_ORGANISATIONS = [
  { id: 1, name: 'City General Hospital', code: 'CGH-001', location: 'Mumbai, India', email: 'contact@cgh.com', status: 'Active' },
  { id: 2, name: 'Metro Health Group', code: 'MHG-002', location: 'Pune, India', email: 'info@metrohealth.com', status: 'Active' },
]

export const DEMO_BUSINESS_UNITS = [
  { id: 1, name: 'Emergency Care', code: 'BU-EC-01', organisationId: 1, head: 'Dr. Anil Rao', status: 'Active' },
  { id: 2, name: 'Diagnostics', code: 'BU-DG-02', organisationId: 1, head: 'Dr. Meera Shah', status: 'Active' },
  { id: 3, name: 'Outpatient', code: 'BU-OP-03', organisationId: 2, head: 'Dr. Kavita Desai', status: 'Active' },
]

export const DEMO_BRANCH_UNITS = [
  { id: 1, name: 'Mumbai Main Branch', code: 'BR-MUM-01', organisationId: 1, businessUnitId: 1, address: 'Andheri West, Mumbai', manager: 'Mr. Vikram Singh', status: 'Active' },
  { id: 2, name: 'Bandra Branch', code: 'BR-BN-02', organisationId: 1, businessUnitId: 2, address: 'Bandra East, Mumbai', manager: 'Ms. Kavya Nair', status: 'Active' },
  { id: 3, name: 'Pune City Branch', code: 'BR-PUN-03', organisationId: 2, businessUnitId: 3, address: 'FC Road, Pune', manager: 'Mr. Rohan Patil', status: 'Active' },
]

export const DEMO_DOCTORS = [
  { id: 101, name: 'Dr. Anil Rao', code: 'DR-101', speciality: 'Cardiology', doctor_fee: 1500, fee: 1500, contact: '+91 98765 10001', status: 'Active' },
  { id: 102, name: 'Dr. Meera Shah', code: 'DR-102', speciality: 'Diagnostics', doctor_fee: 800, fee: 800, contact: '+91 98765 10002', status: 'Active' },
  { id: 103, name: 'Dr. Kavita Desai', code: 'DR-103', speciality: 'General Medicine', doctor_fee: 600, fee: 600, contact: '+91 98765 10003', status: 'Active' },
  { id: 104, name: 'Dr. Rahul Verma', code: 'DR-104', speciality: 'Orthopedics', doctor_fee: 1200, fee: 1200, contact: '+91 98765 10004', status: 'Active' },
]

export const DEMO_PATIENTS = [
  { id: 201, name: 'Riya Verma', code: 'PT-201', contact: '+91 98765 20001', age: 28, gender: 'Female', doctorId: 101, doctorName: 'Dr. Anil Rao', patient_fee: 1500, status: 'Active' },
  { id: 202, name: 'Aman Gupta', code: 'PT-202', contact: '+91 98765 20002', age: 35, gender: 'Male', doctorId: 102, doctorName: 'Dr. Meera Shah', patient_fee: 800, status: 'Active' },
  { id: 203, name: 'Neha Joshi', code: 'PT-203', contact: '+91 98765 20003', age: 42, gender: 'Female', doctorId: 103, doctorName: 'Dr. Kavita Desai', patient_fee: 600, status: 'Active' },
  { id: 204, name: 'Rahul Sharma', code: 'PT-204', contact: '+91 98765 20004', age: 31, gender: 'Male', doctorId: 104, doctorName: 'Dr. Rahul Verma', patient_fee: 1200, status: 'Active' },
  { id: 205, name: 'Sneha Patil', code: 'PT-205', contact: '+91 98765 20005', age: 26, gender: 'Female', doctorId: 101, doctorName: 'Dr. Anil Rao', patient_fee: 1500, status: 'Active' },
  { id: 206, name: 'Vikram Singh', code: 'PT-206', contact: '+91 98765 20006', age: 55, gender: 'Male', doctorId: 102, doctorName: 'Dr. Meera Shah', patient_fee: 800, status: 'Active' },
]

export const DEMO_SUPPLIERS = [
  { id: 301, name: 'MedSupply India', code: 'SP-301', contact_person: 'Rajesh Kumar', phone: '+91 98765 30001', gstin: '27AABCU9603R1ZM', status: 'Active' },
  { id: 302, name: 'HealthTech Equipments', code: 'SP-302', contact_person: 'Priya Nair', phone: '+91 98765 30002', gstin: '27AACCH1234P1Z5', status: 'Active' },
]

export const DEMO_FINANCIAL_YEARS = [
  { id: 401, organisationId: 1, name: 'FY 2025-26', year: '2025-26', startDate: '2025-04-01', endDate: '2026-03-31', status: 'Active' },
]

function calcGst(base, rate = 18) {
  const gst = Number(((Number(base) * rate) / 100).toFixed(2))
  return { gstAmount: gst, netAmount: Number((Number(base) + gst).toFixed(2)) }
}

export const DEMO_FEE_COLLECTIONS = DEMO_PATIENTS.map((patient, index) => {
  const base = patient.patient_fee
  const { gstAmount, netAmount } = calcGst(base)
  const paid = index < 4
  return {
    id: `fee-${patient.id}`,
    patientId: patient.id,
    patientName: patient.name,
    doctorName: patient.doctorName,
    date: `2026-07-${String(index + 1).padStart(2, '0')}`,
    baseAmount: base,
    gstPercent: 18,
    gstAmount,
    netAmount,
    amountPaid: paid ? base : 0,
    paymentMode: paid ? ['Cash', 'UPI', 'Card', 'Cash'][index] : 'Pending',
    status: paid ? 'Paid' : 'Pending',
    autoCaptured: true,
  }
})

export const DEMO_EXPENSES = [
  { id: 501, date: '2026-07-01', expenseType: 'Electricity', vendor: 'MSEB', gstin: '27AABCU9603R1ZM', amount: 15000, gstPercent: 18, gstAmount: 2700, total: 17700, billFileName: 'electricity-july.pdf' },
  { id: 502, date: '2026-07-05', expenseType: 'Salary', vendor: 'Staff Payroll', gstin: '', amount: 85000, gstPercent: 0, gstAmount: 0, total: 85000, billFileName: '' },
  { id: 503, date: '2026-07-10', expenseType: 'Medicines', vendor: 'MedSupply India', gstin: '27AABCU9603R1ZM', amount: 22000, gstPercent: 12, gstAmount: 2640, total: 24640, billFileName: 'medicine-bill.pdf' },
]

export const DEMO_PURCHASES = [
  { id: 601, itemName: 'Digital X-Ray Machine', date: '2026-06-15', supplier: 'HealthTech Equipments', amount: 450000, gstPercent: 18, gstAmount: 81000, total: 531000, warranty: '3 Years' },
  { id: 602, itemName: 'Hospital Furniture Set', date: '2026-06-20', supplier: 'MedSupply India', amount: 85000, gstPercent: 18, gstAmount: 15300, total: 100300, warranty: '1 Year' },
]
