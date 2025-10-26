import React from 'react'
import { Link } from 'react-router-dom'

const Dashboard: React.FC = () => {
  return (
    <div className="space-y-6">
      <div className="bg-white overflow-hidden shadow rounded-lg">
        <div className="px-4 py-5 sm:p-6">
          <h2 className="text-2xl font-bold text-gray-900 mb-4">Welcome to Cost Estimation System</h2>
          <p className="text-gray-600 mb-6">
            This system helps you estimate the cost of parts based on historical purchase data.
          </p>
          
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            <Link
              to="/estimation"
              className="block p-6 bg-white border border-gray-200 rounded-lg shadow hover:bg-gray-50"
            >
              <h3 className="text-lg font-semibold text-gray-900 mb-2">Create Estimation</h3>
              <p className="text-gray-600">
                Create new cost estimations by selecting parts and quantities.
              </p>
            </Link>
            
            <Link
              to="/parts"
              className="block p-6 bg-white border border-gray-200 rounded-lg shadow hover:bg-gray-50"
            >
              <h3 className="text-lg font-semibold text-gray-900 mb-2">Browse Parts</h3>
              <p className="text-gray-600">
                Search and browse the parts database with hierarchical structure.
              </p>
            </Link>
            
            <div className="block p-6 bg-white border border-gray-200 rounded-lg shadow">
              <h3 className="text-lg font-semibold text-gray-900 mb-2">Recent Activity</h3>
              <p className="text-gray-600">
                Your recent estimations and calculations will appear here.
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="bg-white overflow-hidden shadow rounded-lg">
          <div className="px-4 py-5 sm:p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Quick Actions</h3>
            <div className="space-y-3">
              <Link
                to="/estimation"
                className="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 rounded"
              >
                + Create New Estimation List
              </Link>
              <Link
                to="/parts"
                className="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 rounded"
              >
                🔍 Search Parts
              </Link>
            </div>
          </div>
        </div>

        <div className="bg-white overflow-hidden shadow rounded-lg">
          <div className="px-4 py-5 sm:p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">System Information</h3>
            <dl className="grid grid-cols-1 gap-x-4 gap-y-3">
              <div>
                <dt className="text-sm font-medium text-gray-500">Database</dt>
                <dd className="text-sm text-gray-900">SQLite with historical purchase data</dd>
              </div>
              <div>
                <dt className="text-sm font-medium text-gray-500">Features</dt>
                <dd className="text-sm text-gray-900">Part hierarchy, price history, cost calculation</dd>
              </div>
            </dl>
          </div>
        </div>
      </div>
    </div>
  )
}

export default Dashboard