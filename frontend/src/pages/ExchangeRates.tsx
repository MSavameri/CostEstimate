import React, { useState, useEffect } from 'react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
} from 'chart.js';
import { Line } from 'react-chartjs-2';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend
);

interface ExchangeRate {
  id: number;
  date_shamsi: string;
  date_gregorian: string;
  source: string;
  price_avg: number;
}

interface RatePoint {
  date: string;
  price: number;
  shamsiDate?: string;
}

const ExchangeRates: React.FC = () => {
  const [rates, setRates] = useState<ExchangeRate[]>([]);
  const [chartData, setChartData] = useState<RatePoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dateFilter, setDateFilter] = useState<string>(() => {
    return localStorage.getItem('exchangeRateFilter') || '7d';
  });
  const [activeTab, setActiveTab] = useState<'view' | 'add' | 'update'>('view');
  
  // Form states
  const [formData, setFormData] = useState({
    date_shamsi: '',
    date_gregorian: '',
    source: '',
    price_avg: ''
  });
  
  const [updateId, setUpdateId] = useState<string>('');
  const [updateData, setUpdateData] = useState({
    date_shamsi: '',
    date_gregorian: '',
    source: '',
    price_avg: ''
  });

  const token = localStorage.getItem('token');

  // Convert Gregorian to Shamsi date
  const gregorianToShamsi = (gregorianDate: string): string => {
    if (!gregorianDate) return '';
    
    try {
      const date = new Date(gregorianDate);
      const gregorianYear = date.getFullYear();
      
      // Simple conversion (approximate - for production use a proper library like moment-jalaali)
      let shamsiYear = gregorianYear - 621;
      let shamsiMonth, shamsiDay;
      
      // This is a simplified conversion - for accurate conversion, use a proper library
      const dayOfYear = Math.floor((date.getTime() - new Date(gregorianYear, 0, 0).getTime()) / 86400000);
      
      if (dayOfYear <= 79) {
        shamsiYear--;
        shamsiMonth = Math.floor((dayOfYear + 10) / 31) + 1;
        shamsiDay = ((dayOfYear + 10) % 31) + 1;
      } else {
        shamsiMonth = Math.floor((dayOfYear - 79) / 31) + 1;
        shamsiDay = ((dayOfYear - 79) % 31) + 1;
      }
      
      return `${shamsiYear}/${shamsiMonth.toString().padStart(2, '0')}/${shamsiDay.toString().padStart(2, '0')}`;
    } catch (error) {
      console.error('Date conversion error:', error);
      return '';
    }
  };

  // Convert Shamsi to Gregorian date
  const shamsiToGregorian = (shamsiDate: string): string => {
    if (!shamsiDate) return '';
    
    try {
      const parts = shamsiDate.split('/');
      if (parts.length !== 3) return '';
      
      const shamsiYear = parseInt(parts[0]);
      const shamsiMonth = parseInt(parts[1]);
      const shamsiDay = parseInt(parts[2]);
      
      // Simple conversion (approximate - for production use a proper library)
      let gregorianYear = shamsiYear + 621;
      let gregorianMonth, gregorianDay;
      
      // This is a simplified conversion
      const shamsiDayOfYear = (shamsiMonth - 1) * 31 + shamsiDay;
      
      if (shamsiDayOfYear <= 79) {
        gregorianMonth = Math.floor((shamsiDayOfYear + 10) / 31) + 1;
        gregorianDay = ((shamsiDayOfYear + 10) % 31) + 1;
      } else {
        gregorianMonth = Math.floor((shamsiDayOfYear - 79) / 31) + 1;
        gregorianDay = ((shamsiDayOfYear - 79) % 31) + 1;
      }
      
      const date = new Date(gregorianYear, gregorianMonth - 1, gregorianDay);
      return date.toISOString().split('T')[0];
    } catch (error) {
      console.error('Date conversion error:', error);
      return '';
    }
  };

  useEffect(() => {
    fetchExchangeRates();
    fetchChartData();
  }, [dateFilter]);

  // Save date filter to localStorage when it changes
  useEffect(() => {
    localStorage.setItem('exchangeRateFilter', dateFilter);
  }, [dateFilter]);

  const fetchExchangeRates = async () => {
    try {
      setLoading(true);
      const response = await fetch('/api/exchange-rates');
      if (!response.ok) {
        throw new Error('Failed to fetch exchange rates');
      }
      const data = await response.json();
      
      const filteredData = filterDataByPeriod(data, dateFilter);
      setRates(filteredData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch exchange rates');
    } finally {
      setLoading(false);
    }
  };

  const fetchChartData = async () => {
    try {
      const response = await fetch(`/api/exchange-rates/stats?period=${dateFilter}`);
      if (!response.ok) {
        throw new Error('Failed to fetch chart data');
      }
      const data = await response.json();
      
      // Convert Gregorian dates to Shamsi for chart display
      const dataWithShamsiDates = data.map((point: RatePoint) => ({
        ...point,
        shamsiDate: gregorianToShamsi(point.date)
      }));
      
      setChartData(dataWithShamsiDates);
    } catch (err) {
      console.error('Failed to fetch chart data:', err);
    }
  };

  const filterDataByPeriod = (data: ExchangeRate[], period: string): ExchangeRate[] => {
    const now = new Date();
    let cutoffDate: Date;

    switch (period) {
      case '7d':
        cutoffDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      case '30d':
        cutoffDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        break;
      default:
        return data;
    }

    return data.filter(rate => {
      const rateDate = new Date(rate.date_gregorian);
      return rateDate >= cutoffDate;
    });
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const response = await fetch('/api/exchange-rates', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          date_shamsi: formData.date_shamsi,
          date_gregorian: formData.date_gregorian,
          source: formData.source,
          price_avg: parseFloat(formData.price_avg)
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to add exchange rate');
      }

      // Reset form
      setFormData({ date_shamsi: '', date_gregorian: '', source: '', price_avg: '' });
      setActiveTab('view');
      fetchExchangeRates();
      alert('Exchange rate added successfully!');
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to add exchange rate');
    }
  };

  const handleUpdateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const response = await fetch(`/api/exchange-rates/${updateId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          date_shamsi: updateData.date_shamsi,
          date_gregorian: updateData.date_gregorian,
          source: updateData.source,
          price_avg: parseFloat(updateData.price_avg)
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to update exchange rate');
      }

      setUpdateId('');
      setUpdateData({ date_shamsi: '', date_gregorian: '', source: '', price_avg: '' });
      setActiveTab('view');
      fetchExchangeRates();
      alert('Exchange rate updated successfully!');
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to update exchange rate');
    }
  };

  const loadUpdateData = async (id: string) => {
    try {
      const response = await fetch(`/api/exchange-rates/${id}`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (!response.ok) {
        throw new Error('Failed to fetch exchange rate details');
      }

      const data = await response.json();
      setUpdateId(id);
      setUpdateData({
        date_shamsi: data.date_shamsi,
        date_gregorian: data.date_gregorian.split('T')[0],
        source: data.source,
        price_avg: data.price_avg.toString()
      });
      setActiveTab('update');
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to load exchange rate');
    }
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'top' as const,
      },
      title: {
        display: true,
        text: `Exchange Rate Trend (${dateFilter === '7d' ? '7 Days' : '30 Days'})`,
      },
    },
    scales: {
      x: {
        title: {
          display: true,
          text: 'Date',
        },
      },
      y: {
        title: {
          display: true,
          text: 'Price',
        },
      },
    },
  };

  const chartDataConfig = {
    labels: chartData.map(point => point.shamsiDate || point.date),
    datasets: [
      {
        label: 'Exchange Rate',
        data: chartData.map(point => point.price),
        borderColor: 'rgb(59, 130, 246)',
        backgroundColor: 'rgba(59, 130, 246, 0.1)',
        borderWidth: 2,
        tension: 0.1,
        fill: true,
      },
    ],
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center min-h-64">
        <div className="text-lg">Loading exchange rates...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex justify-center items-center min-h-64">
        <div className="text-red-500 text-lg">Error: {error}</div>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-8">
      <h1 className="text-3xl font-bold mb-8">Exchange Rates</h1>
      
      {/* Tabs */}
      <div className="border-b border-gray-200 mb-8">
        <nav className="-mb-px flex space-x-8">
          <button
            onClick={() => setActiveTab('view')}
            className={`py-2 px-1 border-b-2 font-medium text-sm ${
              activeTab === 'view'
                ? 'border-blue-500 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }`}
          >
            View Rates
          </button>
          <button
            onClick={() => setActiveTab('add')}
            className={`py-2 px-1 border-b-2 font-medium text-sm ${
              activeTab === 'add'
                ? 'border-blue-500 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }`}
          >
            Add Rate
          </button>
          <button
            onClick={() => setActiveTab('update')}
            className={`py-2 px-1 border-b-2 font-medium text-sm ${
              activeTab === 'update'
                ? 'border-blue-500 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }`}
          >
            Update Rate
          </button>
        </nav>
      </div>

      {/* View Tab */}
      {activeTab === 'view' && (
        <>
          {/* Date Filter */}
          <div className="mb-6">
            <label htmlFor="dateFilter" className="block text-sm font-medium text-gray-700 mb-2">
              Show data for:
            </label>
            <select
              id="dateFilter"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
              <option value="all">All Time</option>
            </select>
          </div>

          {/* Chart Section */}
          {chartData.length > 0 && (
            <div className="bg-white rounded-lg shadow-md p-6 mb-8">
              <div className="w-full h-80">
                <Line data={chartDataConfig} options={chartOptions} />
              </div>
            </div>
          )}

          {/* Table Section */}
          <div className="bg-white rounded-lg shadow-md overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-200">
              <h2 className="text-xl font-semibold">Exchange Rate Data</h2>
              <p className="text-gray-600 text-sm mt-1">
                Showing {rates.length} records for {dateFilter === '7d' ? 'last 7 days' : dateFilter === '30d' ? 'last 30 days' : 'all time'}
              </p>
            </div>
            
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Date (Shamsi)
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Date (Gregorian)
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Source
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Average Price
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {rates.map((rate, index) => (
                  <tr key={rate.id} className={index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                      {rate.date_shamsi}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {new Date(rate.date_gregorian).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {rate.source}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {rate.price_avg.toFixed(4)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      <button
                        onClick={() => loadUpdateData(rate.id.toString())}
                        className="text-blue-600 hover:text-blue-900 text-sm"
                      >
                        Update
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {rates.length === 0 && (
              <div className="text-center py-8">
                <p className="text-gray-500">No exchange rates available for the selected period</p>
              </div>
            )}
          </div>
        </>
      )}

      {/* Add Tab */}
      {activeTab === 'add' && (
        <div className="bg-white rounded-lg shadow-md p-6">
          <h2 className="text-xl font-semibold mb-6">Add New Exchange Rate</h2>
          <form onSubmit={handleAddSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Date (Shamsi)
              </label>
              <input
                type="text"
                value={formData.date_shamsi}
                onChange={(e) => {
                  const shamsiDate = e.target.value;
                  const gregorianDate = shamsiToGregorian(shamsiDate);
                  setFormData({
                    ...formData,
                    date_shamsi: shamsiDate,
                    date_gregorian: gregorianDate
                  });
                }}
                className="border border-gray-300 rounded-md px-3 py-2 w-full focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="e.g., 1402/07/15"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Date (Gregorian)
              </label>
              <input
                type="date"
                value={formData.date_gregorian}
                onChange={(e) => {
                  const gregorianDate = e.target.value;
                  const shamsiDate = gregorianToShamsi(gregorianDate);
                  setFormData({
                    ...formData,
                    date_gregorian: gregorianDate,
                    date_shamsi: shamsiDate
                  });
                }}
                className="border border-gray-300 rounded-md px-3 py-2 w-full focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Source
              </label>
              <input
                type="text"
                value={formData.source}
                onChange={(e) => setFormData({...formData, source: e.target.value})}
                className="border border-gray-300 rounded-md px-3 py-2 w-full focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="e.g., Central Bank"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Average Price
              </label>
              <input
                type="number"
                step="0.0001"
                value={formData.price_avg}
                onChange={(e) => setFormData({...formData, price_avg: e.target.value})}
                className="border border-gray-300 rounded-md px-3 py-2 w-full focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="e.g., 50000.0000"
                required
              />
            </div>
            <button
              type="submit"
              className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              Add Exchange Rate
            </button>
          </form>
        </div>
      )}

      {/* Update Tab */}
      {activeTab === 'update' && (
        <div className="bg-white rounded-lg shadow-md p-6">
          <h2 className="text-xl font-semibold mb-6">Update Exchange Rate</h2>
          <form onSubmit={handleUpdateSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Exchange Rate ID
              </label>
              <input
                type="text"
                value={updateId}
                onChange={(e) => setUpdateId(e.target.value)}
                className="border border-gray-300 rounded-md px-3 py-2 w-full focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="Enter ID to update"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Date (Shamsi)
              </label>
              <input
                type="text"
                value={updateData.date_shamsi}
                onChange={(e) => {
                  const shamsiDate = e.target.value;
                  const gregorianDate = shamsiToGregorian(shamsiDate);
                  setUpdateData({
                    ...updateData,
                    date_shamsi: shamsiDate,
                    date_gregorian: gregorianDate
                  });
                }}
                className="border border-gray-300 rounded-md px-3 py-2 w-full focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="e.g., 1402/07/15"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Date (Gregorian)
              </label>
              <input
                type="date"
                value={updateData.date_gregorian}
                onChange={(e) => {
                  const gregorianDate = e.target.value;
                  const shamsiDate = gregorianToShamsi(gregorianDate);
                  setUpdateData({
                    ...updateData,
                    date_gregorian: gregorianDate,
                    date_shamsi: shamsiDate
                  });
                }}
                className="border border-gray-300 rounded-md px-3 py-2 w-full focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Source
              </label>
              <input
                type="text"
                value={updateData.source}
                onChange={(e) => setUpdateData({...updateData, source: e.target.value})}
                className="border border-gray-300 rounded-md px-3 py-2 w-full focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="e.g., Central Bank"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Average Price
              </label>
              <input
                type="number"
                step="0.0001"
                value={updateData.price_avg}
                onChange={(e) => setUpdateData({...updateData, price_avg: e.target.value})}
                className="border border-gray-300 rounded-md px-3 py-2 w-full focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="e.g., 50000.0000"
                required
              />
            </div>
            <button
              type="submit"
              className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              Update Exchange Rate
            </button>
          </form>
        </div>
      )}
    </div>
  );
};

export default ExchangeRates;