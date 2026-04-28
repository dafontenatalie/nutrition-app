import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import Nav from './components/Nav'
import Today from './pages/Today'
import Home from './pages/Home'
import Planner from './pages/Planner'
import Metrics from './pages/Metrics'
import Grocery from './pages/Grocery'

export default function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen bg-gray-50 pb-20">
        <Routes>
          <Route path="/today"   element={<Today />} />
          <Route path="/"        element={<Home />} />
          <Route path="/planner" element={<Planner />} />
          <Route path="/metrics" element={<Metrics />} />
          <Route path="/grocery" element={<Grocery />} />
          <Route path="*"        element={<Navigate to="/today" replace />} />
        </Routes>
        <Nav />
      </div>
    </BrowserRouter>
  )
}
