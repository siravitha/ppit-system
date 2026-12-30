import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import LoginPage from './pages/LoginPage';
import './index.css';

class RootErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || 'เกิดข้อผิดพลาดในการแสดงผลหน้าเว็บ' };
  }

  componentDidCatch(error, info) {
    console.error('[PPIT Doc UI Error]', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#f8fafc] p-4">
          <div className="max-w-md w-full bg-white rounded-2xl border border-rose-200 shadow-lg p-6 text-center space-y-3">
            <div className="text-base font-bold text-slate-900">ไม่สามารถแสดงผลหน้านี้ได้ชั่วคราว</div>
            <p className="text-xs text-slate-600 break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-xs font-semibold rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer"
            >
              รีโหลดหน้าเว็บ
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

try {
  document.documentElement.classList.toggle('dark', localStorage.getItem('ppit_theme') === 'dark');
} catch {}

function handleHubLoginSuccess() {
  let target = '/';
  try {
    const next = new URLSearchParams(window.location.search).get('next');
    if (next === 'sale' || next === 'doc' || next === 'egp') {
      target = `/${next}`;
    }
  } catch {}
  window.location.replace(target);
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <RootErrorBoundary>
      {document.querySelector('meta[name="ppit-hub-login"]')
        ? <LoginPage workspace="system" onLoginSuccess={handleHubLoginSuccess} />
        : <App />}
    </RootErrorBoundary>
  </React.StrictMode>
);
