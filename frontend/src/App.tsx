import React from 'react'
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './services/auth'
import Layout from './components/common/Layout'
import Login from './components/auth/Login'
import Register from './components/auth/Register'
import Dashboard from './pages/Dashboard'
import Estimation from './pages/Estimation'
import Parts from './pages/Parts'
import ExchangeRates from './pages/ExchangeRates'
import Admin from './pages/Admin'
import RAGSearch from './pages/RAGSearch'

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth()
  
  if (loading) {
    return (
      <div className="flex justify-center items-center min-h-screen">
        <div className="text-lg">Loading...</div>
      </div>
    )
  }
  
  return user ? <>{children}</> : <Navigate to="/login" />
}

function AdminRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth()
  
  if (loading) {
    return (
      <div className="flex justify-center items-center min-h-screen">
        <div className="text-lg">Loading...</div>
      </div>
    )
  }
  
  if (!user) {
    return <Navigate to="/login" />
  }
  
  if (user.role !== 'admin') {
    return (
      <div className="flex justify-center items-center min-h-screen">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-red-600 mb-4">Access Denied</h1>
          <p className="text-gray-600">You don't have permission to access the admin panel.</p>
        </div>
      </div>
    )
  }
  
  return <>{children}</>
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/" element={
        <ProtectedRoute>
          <Layout>
            <Dashboard />
          </Layout>
        </ProtectedRoute>
      } />
      <Route path="/estimation" element={
        <ProtectedRoute>
          <Layout>
            <Estimation />
          </Layout>
        </ProtectedRoute>
      } />
      <Route path="/parts" element={
        <ProtectedRoute>
          <Layout>
            <Parts />
          </Layout>
        </ProtectedRoute>
      } />
      <Route path="/exchange-rates" element={
        <ProtectedRoute>
          <Layout>
            <ExchangeRates />
          </Layout>
        </ProtectedRoute>
      } />
      <Route path="/rag-search" element={
        <ProtectedRoute>
          <Layout>
            <RAGSearch />
          </Layout>
        </ProtectedRoute>
      } />
      <Route path="/admin" element={
        <AdminRoute>
          <Layout>
            <Admin />
          </Layout>
        </AdminRoute>
      } />
    </Routes>
  )
}

function App() {
  return (
    <AuthProvider>
      <Router>
        <AppRoutes />
      </Router>
    </AuthProvider>
  )
}

export default App