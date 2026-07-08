import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { supabase, isSupabaseEnabled } from '../lib/supabaseClient'

const AuthContext = createContext(null)

const ASSIGNABLE_ROLES = ['Admin', 'Accountant', 'Platform Admin']

const INITIAL_USERS = [
  { id: 1, name: 'Dr. Priya Sharma', email: 'admin@hms.com', phone: '+91 98765 43210', role: 'Admin', status: 'Active' },
  { id: 2, name: 'Rahul Mehta', email: 'accountant@hms.com', phone: '+91 98765 43211', role: 'Accountant', status: 'Active' },
  { id: 3, name: 'Neha Joshi', email: 'neha@hms.com', phone: '+91 98765 43212', role: 'Admin', status: 'Active' },
  { id: 4, name: 'Aman Gupta', email: 'aman@hms.com', phone: '+91 98765 43213', role: 'Accountant', status: 'Active' },
]

const LOGIN_ACCOUNTS = {
  'platform@hms.com': { name: 'Platform Administrator', role: 'Platform Admin' },
  'admin@hms.com': { name: 'Dr. Priya Sharma', role: 'Admin' },
  'accountant@hms.com': { name: 'Rahul Mehta', role: 'Accountant' },
}

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null)
  const [users, setUsers] = useState(INITIAL_USERS)

  const loadUsers = async () => {
    if (!isSupabaseEnabled || !supabase) return
    const { data, error } = await supabase.from('users').select('id, name, email, role, organisation_id, business_unit_id, branch_unit_id, phone, status')
    if (!error && data) {
      setUsers(
        data.map((user) => ({
          ...user,
          organisationId: user.organisation_id,
          businessUnitId: user.business_unit_id,
          branchUnitId: user.branch_unit_id,
        })),
      )
    }
  }

  useEffect(() => {
    loadUsers()
  }, [])

  // Login using Supabase Auth (email + password).
  // Falls back to local users array if Supabase is not enabled or user not found there.
  const login = async (email, password) => {
    const normalizedEmail = email.trim().toLowerCase()

    if (isSupabaseEnabled && supabase) {
      const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      })

      if (!authError && authData?.user) {
        const { data: profile } = await supabase
          .from('users')
          .select('id, name, email, role, organisation_id, business_unit_id, branch_unit_id, status')
          .ilike('email', normalizedEmail)
          .single()

        const userProfile = profile || {
          id: authData.user.id,
          name: authData.user.email,
          email: authData.user.email,
          role: 'Admin',
        }

        setCurrentUser(userProfile)
        return { success: true, role: userProfile.role }
      }
    }

    // Fallback to local demo users and login accounts
    const existingUser = users.find((user) => user.email.toLowerCase() === normalizedEmail)
    if (existingUser) {
      setCurrentUser({
        email: existingUser.email,
        name: existingUser.name,
        role: existingUser.role,
      })
      return { success: true, role: existingUser.role }
    }

    if (LOGIN_ACCOUNTS[normalizedEmail]) {
      const account = LOGIN_ACCOUNTS[normalizedEmail]
      setCurrentUser({
        email: normalizedEmail,
        name: account.name,
        role: account.role,
      })
      return { success: true, role: account.role }
    }

    return { success: false, message: 'Invalid credentials. Use demo emails shown below.' }
  }

  const logout = () => {
    setCurrentUser(null)
  }

  const assignRole = async (userId, newRole) => {
    if (!ASSIGNABLE_ROLES.includes(newRole)) return false

    if (isSupabaseEnabled && supabase) {
      const { error } = await supabase
        .from('users')
        .update({ role: newRole })
        .eq('id', userId)
      if (error) {
        return false
      }
    }

    setUsers((prev) =>
      prev.map((user) => (user.id === userId ? { ...user, role: newRole } : user)),
    )
    return true
  }

  const addUser = async (userData) => {
    const emailExists = users.some(
      (user) => user.email.toLowerCase() === userData.email.trim().toLowerCase(),
    )
    if (emailExists) return { success: false, message: 'Email already exists.' }

    if (!isSupabaseEnabled) {
      const newUser = {
        id: Date.now(),
        name: userData.name.trim(),
        email: userData.email.trim().toLowerCase(),
        phone: userData.phone?.trim() || '-',
        organisation_id: userData.organisationId ?? null,
        business_unit_id: userData.businessUnitId ?? null,
        branch_unit_id: userData.branchUnitId ?? null,
        role: userData.role,
        status: userData.status,
      }
      setUsers((prev) => [...prev, newUser])
      return { success: true, message: 'User created successfully.' }
    }

    const { data, error } = await supabase.from('users').insert([
      {
        name: userData.name.trim(),
        email: userData.email.trim().toLowerCase(),
        phone: userData.phone?.trim() || '-',
        organisation_id: userData.organisationId ?? null,
        business_unit_id: userData.businessUnitId ?? null,
        branch_unit_id: userData.branchUnitId ?? null,
        role: userData.role,
        status: userData.status,
      },
    ]).select('id, name, email, role, organisation_id, business_unit_id, branch_unit_id, phone, status')

    if (error) {
      console.error('Supabase insert user error:', error)
      return { success: false, message: error.message || 'Unable to create user.' }
    }

    const insertedUser = data?.[0]
    if (!insertedUser) {
      return { success: false, message: 'Unable to create user.' }
    }

    setUsers((prev) => [
      ...prev,
      {
        ...insertedUser,
        organisationId: insertedUser.organisation_id,
        businessUnitId: insertedUser.business_unit_id,
        branchUnitId: insertedUser.branch_unit_id,
      },
    ])
    return { success: true, message: 'User created successfully.' }
  }

  const updateUser = async (userId, userData) => {
    const normalizedEmail = userData.email.trim().toLowerCase()
    const emailExists = users.some(
      (user) => user.id !== userId && user.email.toLowerCase() === normalizedEmail,
    )
    if (emailExists) return { success: false, message: 'Email already exists.' }

    if (!isSupabaseEnabled) {
      setUsers((prev) =>
        prev.map((user) =>
          user.id === userId
            ? {
                ...user,
                name: userData.name.trim(),
                email: normalizedEmail,
                phone: userData.phone?.trim() || '-',
                organisationId: userData.organisationId ?? null,
                businessUnitId: userData.businessUnitId ?? null,
                branchUnitId: userData.branchUnitId ?? null,
                role: userData.role,
                status: userData.status,
              }
            : user,
        ),
      )
      if (currentUser?.id === userId) {
        setCurrentUser((prev) => ({ ...prev, ...userData, email: normalizedEmail }))
      }
      return { success: true, message: 'User updated successfully.' }
    }

    const { data, error } = await supabase
      .from('users')
      .update({
        name: userData.name.trim(),
        email: normalizedEmail,
        phone: userData.phone?.trim() || '-',
        organisation_id: userData.organisationId ?? null,
        business_unit_id: userData.businessUnitId ?? null,
        branch_unit_id: userData.branchUnitId ?? null,
        role: userData.role,
        status: userData.status,
      })
      .eq('id', userId)
      .select('id, name, email, role, organisation_id, business_unit_id, branch_unit_id, phone, status')
      .single()

    if (error) {
      console.error('Supabase update user error:', error)
      return { success: false, message: error.message || 'Unable to update user.' }
    }

    const updatedUser = data
    setUsers((prev) =>
      prev.map((user) =>
        user.id === userId
          ? {
              ...updatedUser,
              organisationId: updatedUser.organisation_id,
              businessUnitId: updatedUser.business_unit_id,
              branchUnitId: updatedUser.branch_unit_id,
            }
          : user,
      ),
    )
    if (currentUser?.id === userId) {
      setCurrentUser((prev) => ({ ...prev, ...updatedUser, email: updatedUser.email }))
    }
    return { success: true, message: 'User updated successfully.' }
  }

  const deleteUser = async (userId) => {
    if (isSupabaseEnabled && supabase) {
      const { error } = await supabase.from('users').delete().eq('id', userId)
      if (error) {
        console.error('Supabase delete user error:', error)
        return false
      }
    }

    setUsers((prev) => prev.filter((user) => user.id !== userId))
    return true
  }

  const softDeleteUser = (userId) => {
    const removedUser = users.find((user) => user.id === userId)
    if (!removedUser) return null

    setUsers((prev) => prev.filter((user) => user.id !== userId))
    return removedUser
  }

  const restoreUser = (userData) => {
    setUsers((prev) => [userData, ...prev])
  }

  const confirmDeleteUser = async (userId) => {
    if (!isSupabaseEnabled || !supabase) return true

    const { error } = await supabase.from('users').delete().eq('id', userId)
    if (error) {
      console.error('Supabase delete user error:', error)
      return false
    }
    return true
  }

  const value = useMemo(
    () => ({
      currentUser,
      users,
      login,
      logout,
      assignRole,
      addUser,
      updateUser,
      deleteUser,
      softDeleteUser,
      restoreUser,
      confirmDeleteUser,
      isPlatformAdmin: currentUser?.role === 'Platform Admin',
      isSupabaseEnabled,
      assignableRoles: ASSIGNABLE_ROLES,
    }),
    [currentUser, users],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider')
  }
  return context
}
