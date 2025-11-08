import React from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../../services/auth'

const Header: React.FC = () => {
  const { user, logout } = useAuth()
  const location = useLocation()

  const navigation = [
    { name: 'Dashboard', href: '/', current: location.pathname === '/' },
    { name: 'Estimation', href: '/estimation', current: location.pathname === '/estimation' },
    { name: 'Parts', href: '/parts', current: location.pathname === '/parts' },
    { name: 'RAG Search', href: '/rag-search', current: location.pathname === '/rag-search' },
    { name: 'Exchange Rates', href: '/exchange-rates', current: location.pathname === '/exchange-rates' },
    ...(user?.role === 'admin' ? [{ name: 'Admin Panel', href: '/admin', current: location.pathname === '/admin' }] : []),
  ]

  return (
    <nav className="bg-white shadow">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between h-16">
          <div className="flex">
            <div className="flex-shrink-0 flex items-center">
              <h1 className="text-xl font-bold text-gray-900">Cost Estimation</h1>
            </div>
            <div className="hidden sm:-my-px sm:ml-6 sm:flex sm:space-x-8">
              {navigation.map((item) => (
                <Link
                  key={item.name}
                  to={item.href}
                  className={`inline-flex items-center px-1 pt-1 border-b-2 text-sm font-medium ${
                    item.current
                      ? 'border-indigo-500 text-gray-900'
                      : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                  }`}
                >
                  {item.name}
                </Link>
              ))}
            </div>
          </div>
          <div className="flex items-center">
            <span className="text-sm text-gray-700 mr-4">
              Welcome, {user?.username}
            </span>
            <button
              onClick={logout}
              className="inline-flex items-center px-3 py-2 border border-transparent text-sm leading-4 font-medium rounded-md text-gray-500 bg-white hover:text-gray-700 focus:outline-none transition"
            >
              Sign out
            </button>
          </div>
        </div>
      </div>
    </nav>
  )
}

export default Header