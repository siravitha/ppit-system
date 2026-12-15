# PPIT Doc Design System & Component Patterns

## 1. Color Palette & Surfaces

| Role | Token / Classes | Usage |
| :--- | :--- | :--- |
| **App Canvas** | `bg-[#f4f6fa] text-slate-900` | Main viewport background |
| **Executive Sidebar** | `bg-gradient-to-b from-[#0b132b] via-[#111c3a] to-[#0f172a] text-slate-100` | Left navigation rail |
| **Card / Surface** | `bg-white rounded-2xl border border-slate-200 shadow-xs` | KPI cards, filter bars, table containers |
| **Sub-surface** | `bg-slate-50/80 border-slate-200` | Table headers, modal headers, nested panels |
| **Primary Brand** | `bg-indigo-600 hover:bg-indigo-700 text-white` | Primary CTA buttons, active focus rings |
| **Government Badge** | `bg-sky-50 text-sky-700 border border-sky-200` | หน่วยงานรัฐ (`sector = 'government'`) |
| **Private Badge** | `bg-violet-50 text-violet-700 border border-violet-200` | ภาคเอกชน (`sector = 'private'`) |
| **Success / Active** | `bg-emerald-50 text-emerald-700 border-emerald-200` | Approved, active, completed, paid |
| **Warning / Pending** | `bg-amber-50 text-amber-700 border-amber-200` | Pending approval, expiring soon, needs review |
| **Danger / Void** | `bg-rose-50 text-rose-700 border-rose-200` | Overdue, voided, delete actions |

## 2. Typography & Numbers

- **Page Title:** `text-2xl font-bold text-slate-900` + subtitle `text-sm text-slate-500 mt-0.5`
- **Section Heading:** `text-xs font-bold text-indigo-700 uppercase tracking-wider`
- **Table Header:** `text-[11px] font-semibold text-slate-500 uppercase tracking-wider`
- **Body / Table Cell:** `text-xs` or `text-sm` with comfortable line-height for Thai diacritics (`leading-relaxed` for multi-line notes)
- **Codes, IDs, Tax IDs & Amounts:** `font-mono` for codes (`GOV-0001`, `PPIT-OF0001`, 13-digit Tax ID) and `tabular-nums` for aligned currency/counts

## 3. Canonical Component Shells

### Page Header + Action Bar
```jsx
<div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
  <div>
    <h1 className="text-2xl font-bold text-slate-900">หัวข้อหน้า</h1>
    <p className="text-sm text-slate-500 mt-0.5">คำอธิบายสั้นๆ</p>
  </div>
  <div className="flex flex-wrap items-center gap-2">
    {/* Secondary outline buttons first, Primary indigo CTA last */}
  </div>
</div>
```

### 4-Column KPI Grid
```jsx
<div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
  <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
    <div className="flex items-center justify-between text-xs font-medium text-slate-500">
      <span>ชื่อตัวชี้วัด</span>
      <Icon className="w-4 h-4 text-indigo-500" />
    </div>
    <div className="text-2xl font-bold text-slate-900 mt-1.5">0</div>
    <div className="text-[11px] text-slate-500 mt-1">คำอธิบายเพิ่มเติม</div>
  </div>
</div>
```

### Top-Aligned Modal Shell (Viewport-Safe)
```jsx
<div className="fixed inset-0 z-50 flex items-start justify-center pt-3 sm:pt-6 overflow-y-auto bg-slate-900/50 backdrop-blur-xs p-4">
  <div className="bg-white rounded-3xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden animate-modal-in">
    <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
      {/* Header */}
    </div>
    <div className="flex-1 overflow-y-auto p-6 space-y-5">
      {/* Scrollable body */}
    </div>
  </div>
</div>
```

### Responsive Data Table
```jsx
<div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
  <div className="overflow-x-auto">
    <table className="w-full text-left border-collapse">
      <thead>
        <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
          <th className="py-3 px-4">...</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100 text-xs">
        <tr className="hover:bg-indigo-50/40 transition cursor-pointer">
          <td className="py-3 px-4">...</td>
        </tr>
      </tbody>
    </table>
  </div>
</div>
```
