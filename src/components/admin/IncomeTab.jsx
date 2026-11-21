import { useState, useEffect } from 'react';
import { 
  TrendingUp, 
  DollarSign, 
  Users, 
  PieChart, 
  Calendar, 
  Plus, 
  Trash2, 
  Edit3, 
  Check, 
  X, 
  Receipt, 
  ShoppingBag, 
  Briefcase, 
  Info,
  ArrowUpRight,
  ArrowDownRight,
  Wallet
} from 'lucide-react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import './IncomeTab.css';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const MONTH_NAMES_AR = [
  'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
  'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'
];

export default function IncomeTab({ orders = [], projectOrders = [], products = [] }) {
  const currentDate = new Date();
  const [selectedMonth, setSelectedMonth] = useState(currentDate.getMonth());
  const [selectedYear, setSelectedYear] = useState(currentDate.getFullYear());

  // Partners state
  const [partners, setPartners] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [loadingSettings, setLoadingSettings] = useState(true);

  // Modal / Form states
  const [isPartnerModalOpen, setIsPartnerModalOpen] = useState(false);
  const [editingPartner, setEditingPartner] = useState(null);
  const [partnerForm, setPartnerForm] = useState({
    name: '',
    phone: '',
    initialCapital: '',
    profitSharePercent: '',
    notes: ''
  });

  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);
  const [expenseForm, setExpenseForm] = useState({
    partnerId: '',
    amount: '',
    category: 'Inventory',
    description: '',
    date: new Date().toISOString().split('T')[0]
  });

  // Load partners and expenses from Firestore
  useEffect(() => {
    const fetchPartnersSettings = async () => {
      try {
        const docRef = doc(db, 'settings', 'partners');
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          const data = docSnap.data();
          if (Array.isArray(data.partnersList) && data.partnersList.length > 0) {
            setPartners(data.partnersList);
          } else {
            // Default 2 partners if empty
            initDefaultPartners();
          }
          if (Array.isArray(data.expensesList)) {
            setExpenses(data.expensesList);
          }
        } else {
          initDefaultPartners();
        }
      } catch (err) {
        console.error("Error fetching partners settings: ", err);
        initDefaultPartners();
      } finally {
        setLoadingSettings(false);
      }
    };

    fetchPartnersSettings();
  }, []);

  const initDefaultPartners = async () => {
    const defaultPartners = [
      { id: 'partner_1', name: 'Partner 1', phone: '', initialCapital: 10000, profitSharePercent: 50, notes: 'Co-founder' },
      { id: 'partner_2', name: 'Partner 2', phone: '', initialCapital: 10000, profitSharePercent: 50, notes: 'Co-founder' }
    ];
    setPartners(defaultPartners);
    try {
      await setDoc(doc(db, 'settings', 'partners'), {
        partnersList: defaultPartners,
        expensesList: []
      }, { merge: true });
    } catch (e) {
      console.warn("Could not seed default partners:", e);
    }
  };

  const savePartnersToFirestore = async (newPartners, newExpenses = expenses) => {
    setPartners(newPartners);
    try {
      await setDoc(doc(db, 'settings', 'partners'), {
        partnersList: newPartners,
        expensesList: newExpenses
      }, { merge: true });
    } catch (err) {
      console.error("Error saving partners to Firestore: ", err);
      alert("Error saving partners data.");
    }
  };

  const saveExpensesToFirestore = async (newExpenses) => {
    setExpenses(newExpenses);
    try {
      await setDoc(doc(db, 'settings', 'partners'), {
        partnersList: partners,
        expensesList: newExpenses
      }, { merge: true });
    } catch (err) {
      console.error("Error saving expense to Firestore: ", err);
      alert("Error saving expense.");
    }
  };

  // Partner Modal handlers
  const openAddPartner = () => {
    setEditingPartner(null);
    setPartnerForm({
      name: '',
      phone: '',
      initialCapital: '',
      profitSharePercent: partners.length > 0 ? '' : '100',
      notes: ''
    });
    setIsPartnerModalOpen(true);
  };

  const openEditPartner = (p) => {
    setEditingPartner(p);
    setPartnerForm({
      name: p.name || '',
      phone: p.phone || '',
      initialCapital: p.initialCapital || '',
      profitSharePercent: p.profitSharePercent || '',
      notes: p.notes || ''
    });
    setIsPartnerModalOpen(true);
  };

  const handleSavePartner = async (e) => {
    e.preventDefault();
    if (!partnerForm.name.trim()) return;

    const capital = parseFloat(partnerForm.initialCapital) || 0;
    const share = parseFloat(partnerForm.profitSharePercent) || 0;

    let updatedList;
    if (editingPartner) {
      updatedList = partners.map(p => p.id === editingPartner.id ? {
        ...p,
        name: partnerForm.name.trim(),
        phone: partnerForm.phone.trim(),
        initialCapital: capital,
        profitSharePercent: share,
        notes: partnerForm.notes.trim()
      } : p);
    } else {
      const newP = {
        id: 'partner_' + Date.now(),
        name: partnerForm.name.trim(),
        phone: partnerForm.phone.trim(),
        initialCapital: capital,
        profitSharePercent: share,
        notes: partnerForm.notes.trim()
      };
      updatedList = [...partners, newP];
    }

    await savePartnersToFirestore(updatedList);
    setIsPartnerModalOpen(false);
  };

  const handleDeletePartner = async (partnerId) => {
    if (partners.length <= 1) {
      alert("You must keep at least one partner.");
      return;
    }
    if (window.confirm("Are you sure you want to remove this partner?")) {
      const updated = partners.filter(p => p.id !== partnerId);
      await savePartnersToFirestore(updated);
    }
  };

  // Expense Handlers
  const openAddExpense = () => {
    setExpenseForm({
      partnerId: partners[0]?.id || '',
      amount: '',
      category: 'Inventory',
      description: '',
      date: new Date().toISOString().split('T')[0]
    });
    setIsExpenseModalOpen(true);
  };

  const handleSaveExpense = async (e) => {
    e.preventDefault();
    const amt = parseFloat(expenseForm.amount);
    if (isNaN(amt) || amt <= 0) {
      alert("Please enter a valid amount.");
      return;
    }

    const partner = partners.find(p => p.id === expenseForm.partnerId);
    const newExp = {
      id: 'exp_' + Date.now(),
      partnerId: expenseForm.partnerId,
      partnerName: partner ? partner.name : 'Shared',
      amount: amt,
      category: expenseForm.category,
      description: expenseForm.description.trim(),
      date: expenseForm.date
    };

    const updated = [newExp, ...expenses];
    await saveExpensesToFirestore(updated);
    setIsExpenseModalOpen(false);
  };

  const handleDeleteExpense = async (expId) => {
    if (window.confirm("Delete this expense record?")) {
      const updated = expenses.filter(e => e.id !== expId);
      await saveExpensesToFirestore(updated);
    }
  };

  // Helper: Find product real cost
  const getItemCost = (item) => {
    const prod = products.find(p => p.id === item.id || p.name === item.productName || p.name === item.name);
    let unitCost = 0;
    if (prod) {
      if (item.selectedVariant && Array.isArray(prod.variants)) {
        const v = prod.variants.find(vr => vr.name === item.selectedVariant);
        if (v && v.realPrice !== undefined && Number(v.realPrice) > 0) {
          unitCost = parseFloat(v.realPrice);
        } else {
          unitCost = parseFloat(prod.realPrice) || 0;
        }
      } else {
        unitCost = parseFloat(prod.realPrice) || 0;
      }
    } else if (item.realPrice !== undefined) {
      unitCost = parseFloat(item.realPrice) || 0;
    }
    return unitCost * (parseInt(item.quantity, 10) || 1);
  };

  // Filter Orders for Selected Month (excluding Cancelled)
  const monthOrders = (orders || []).filter(order => {
    if (order.status === 'Cancelled') return false;
    const d = new Date(order.orderDate || order.createdAt);
    if (isNaN(d.getTime())) return false;
    return d.getMonth() === selectedMonth && d.getFullYear() === selectedYear;
  });

  // Filter Project Orders for Selected Month
  const monthProjects = (projectOrders || []).filter(proj => {
    if (proj.status === 'Cancelled' || !proj.price || Number(proj.price) <= 0) return false;
    const d = new Date(proj.createdAt || proj.submittedAt);
    if (isNaN(d.getTime())) return false;
    return d.getMonth() === selectedMonth && d.getFullYear() === selectedYear;
  });

  // Filter Expenses for Selected Month
  const monthExpenses = (expenses || []).filter(exp => {
    const d = new Date(exp.date);
    if (isNaN(d.getTime())) return false;
    return d.getMonth() === selectedMonth && d.getFullYear() === selectedYear;
  });

  // Calculations for Store Orders
  let storeItemsRevenue = 0;
  let storeItemsCost = 0;

  const ordersDetails = monthOrders.map(order => {
    let orderCost = 0;
    let orderItemsTotal = 0;

    (order.items || []).forEach(it => {
      const itPrice = parseFloat(it.price) || 0;
      const itQty = parseInt(it.quantity, 10) || 1;
      orderItemsTotal += itPrice * itQty;
      orderCost += getItemCost(it);
    });

    storeItemsRevenue += orderItemsTotal;
    storeItemsCost += orderCost;

    return {
      id: order.id,
      orderNumber: order.orderNumber || order.id.slice(-6).toUpperCase(),
      date: order.orderDate,
      customerName: order.customerName,
      itemsCount: (order.items || []).length,
      revenue: orderItemsTotal,
      cost: orderCost,
      profit: orderItemsTotal - orderCost,
      status: order.status
    };
  });

  // Calculations for Project Orders
  let projectsRevenue = 0;
  let projectsCost = 0;

  const projectsDetails = monthProjects.map(proj => {
    const rev = parseFloat(proj.price) || 0;
    const cost = parseFloat(proj.realCost || proj.cost) || 0;
    projectsRevenue += rev;
    projectsCost += cost;
    return {
      id: proj.id,
      projectNumber: proj.projectNumber || proj.id.slice(-6).toUpperCase(),
      projectName: proj.projectName,
      customerName: proj.customerName,
      revenue: rev,
      cost,
      profit: rev - cost,
      status: proj.status
    };
  });

  // Total Additional Expenses
  const totalExpenses = monthExpenses.reduce((sum, e) => sum + (parseFloat(e.amount) || 0), 0);

  // Executive Totals
  const totalGrossRevenue = storeItemsRevenue + projectsRevenue;
  const totalGoodsCost = storeItemsCost + projectsCost;
  const clearNetProfit = totalGrossRevenue - totalGoodsCost - totalExpenses;
  const profitMarginPercent = totalGrossRevenue > 0 ? ((clearNetProfit / totalGrossRevenue) * 100) : 0;

  // Year options: current year down to -2
  const yearOptions = [currentDate.getFullYear(), currentDate.getFullYear() - 1, currentDate.getFullYear() - 2];

  return (
    <div className="income-tab-container">
      {/* Header Bar with Month/Year Controls */}
      <div className="income-header-bar">
        <div className="income-header-title">
          <div style={{
            width: '44px',
            height: '44px',
            borderRadius: '12px',
            background: 'linear-gradient(135deg, rgba(0, 255, 136, 0.2) 0%, rgba(56, 189, 248, 0.1) 100%)',
            border: '1px solid rgba(0, 255, 136, 0.3)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}>
            <TrendingUp size={24} color="var(--volt-green)" />
          </div>
          <div>
            <h2>Financial Income & Profits</h2>
            <p>Track monthly revenue, cost of goods, net clear profit, and partner distribution</p>
          </div>
        </div>

        <div className="income-period-controls">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Calendar size={18} color="var(--text-muted)" />
            <select 
              className="period-select"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(parseInt(e.target.value, 10))}
            >
              {MONTH_NAMES.map((m, idx) => (
                <option key={idx} value={idx}>{m} ({MONTH_NAMES_AR[idx]})</option>
              ))}
            </select>

            <select 
              className="period-select"
              value={selectedYear}
              onChange={(e) => setSelectedYear(parseInt(e.target.value, 10))}
            >
              {yearOptions.map(y => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>

          <button 
            className="btn btn-secondary"
            onClick={() => {
              setSelectedMonth(currentDate.getMonth());
              setSelectedYear(currentDate.getFullYear());
            }}
            style={{ padding: '8px 12px', fontSize: '0.85rem' }}
          >
            Current Month
          </button>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="income-kpi-grid">
        {/* 1. Total Gross Revenue */}
        <div className="income-kpi-card">
          <div className="kpi-top-row">
            <span className="kpi-title">Gross Revenue</span>
            <div className="kpi-icon-wrap" style={{ background: 'rgba(56, 189, 248, 0.15)', color: '#38bdf8' }}>
              <DollarSign size={20} />
            </div>
          </div>
          <div className="kpi-value blue">EGP {totalGrossRevenue.toFixed(2)}</div>
          <div className="kpi-subtext">
            {monthOrders.length} store orders + {monthProjects.length} custom projects
          </div>
        </div>

        {/* 2. Real Cost of Goods Sold */}
        <div className="income-kpi-card">
          <div className="kpi-top-row">
            <span className="kpi-title">Cost of Goods (Real Price)</span>
            <div className="kpi-icon-wrap" style={{ background: 'rgba(234, 179, 8, 0.15)', color: '#facc15' }}>
              <Receipt size={20} />
            </div>
          </div>
          <div className="kpi-value yellow">EGP {totalGoodsCost.toFixed(2)}</div>
          <div className="kpi-subtext">
            Capital invested in items sold this month
          </div>
        </div>

        {/* 3. Additional Expenses */}
        <div className="income-kpi-card">
          <div className="kpi-top-row">
            <span className="kpi-title">Operational Expenses</span>
            <div className="kpi-icon-wrap" style={{ background: 'rgba(239, 68, 68, 0.15)', color: '#ef4444' }}>
              <Wallet size={20} />
            </div>
          </div>
          <div className="kpi-value red">EGP {totalExpenses.toFixed(2)}</div>
          <div className="kpi-subtext">
            {monthExpenses.length} recorded expense transactions
          </div>
        </div>

        {/* 4. CLEAR NET PROFIT */}
        <div className={`income-kpi-card highlight-profit ${clearNetProfit < 0 ? 'negative' : ''}`}>
          <div className="kpi-top-row">
            <span className="kpi-title" style={{ color: clearNetProfit >= 0 ? 'var(--volt-green)' : '#ef4444', fontWeight: 800 }}>
              ★ Clear Net Profit
            </span>
            <div className="kpi-icon-wrap" style={{ background: clearNetProfit >= 0 ? 'rgba(0, 255, 136, 0.2)' : 'rgba(239, 68, 68, 0.2)', color: clearNetProfit >= 0 ? 'var(--volt-green)' : '#ef4444' }}>
              {clearNetProfit >= 0 ? <ArrowUpRight size={22} /> : <ArrowDownRight size={22} />}
            </div>
          </div>
          <div className={`kpi-value ${clearNetProfit >= 0 ? 'green' : 'red'}`}>
            {clearNetProfit < 0 ? '-' : '+'}EGP {Math.abs(clearNetProfit).toFixed(2)}
          </div>
          <div className="kpi-subtext" style={{ color: '#ffffff', fontWeight: 600 }}>
            Profit Margin: {profitMarginPercent.toFixed(1)}% of total revenue
          </div>
        </div>
      </div>

      {/* PARTNERS MANAGEMENT & DISTRIBUTION SECTION */}
      <div className="income-section-box">
        <div className="income-section-header">
          <div>
            <h3>
              <Users size={22} color="#a855f7" />
              Partners System & Monthly Distribution
            </h3>
            <p>
              Tracks what each partner paid/invested, agreed profit shares, and their exact earnings for {MONTH_NAMES[selectedMonth]} {selectedYear}.
            </p>
          </div>

          <div style={{ display: 'flex', gap: '10px' }}>
            <button 
              className="btn btn-secondary" 
              onClick={openAddExpense}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <Wallet size={16} /> Record Expense / Payment
            </button>
            <button 
              className="btn btn-primary" 
              onClick={openAddPartner}
              style={{ background: '#a855f7', borderColor: '#a855f7', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <Plus size={16} /> Add Partner
            </button>
          </div>
        </div>

        {/* Partners Cards */}
        <div className="partners-grid">
          {partners.map(partner => {
            const sharePct = parseFloat(partner.profitSharePercent) || 0;
            const partnerNetProfit = clearNetProfit > 0 ? (clearNetProfit * (sharePct / 100)) : (clearNetProfit * (sharePct / 100));
            const partnerPaidThisMonth = monthExpenses
              .filter(e => e.partnerId === partner.id)
              .reduce((sum, e) => sum + (parseFloat(e.amount) || 0), 0);

            const initialCap = parseFloat(partner.initialCapital) || 0;
            const totalEarnedAndReimbursed = partnerNetProfit + partnerPaidThisMonth;

            return (
              <div key={partner.id} className="partner-card">
                <div className="partner-card-header">
                  <div className="partner-name-badge">
                    <div className="partner-avatar">
                      {partner.name.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <h4>{partner.name}</h4>
                      <span>{partner.phone || partner.notes || 'Partner'}</span>
                    </div>
                  </div>
                  <div className="partner-share-tag">
                    {sharePct}% Share
                  </div>
                </div>

                <div className="partner-metrics-list">
                  <div className="partner-metric-row">
                    <span className="metric-label">Initial Capital Invested:</span>
                    <span className="metric-val">EGP {initialCap.toFixed(2)}</span>
                  </div>
                  <div className="partner-metric-row">
                    <span className="metric-label">Paid for Expenses This Month:</span>
                    <span className="metric-val" style={{ color: '#38bdf8' }}>EGP {partnerPaidThisMonth.toFixed(2)}</span>
                  </div>
                </div>

                <div className={`partner-profit-box ${partnerNetProfit < 0 ? 'negative' : ''}`}>
                  <div>
                    <div className="profit-label">
                      {clearNetProfit >= 0 ? "Partner's Clear Profit Share:" : "Partner's Net Deficit:"}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      ({sharePct}% of EGP {clearNetProfit.toFixed(2)})
                    </div>
                  </div>
                  <div className="profit-amt">
                    EGP {partnerNetProfit.toFixed(2)}
                  </div>
                </div>

                <div style={{
                  background: 'rgba(255, 255, 255, 0.04)',
                  padding: '10px 14px',
                  borderRadius: '8px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: '0.85rem'
                }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Total Payout (Profit + Expenses):</span>
                  <strong style={{ color: 'var(--volt-green)', fontSize: '0.95rem' }}>EGP {totalEarnedAndReimbursed.toFixed(2)}</strong>
                </div>

                <div className="partner-actions">
                  <button 
                    className="btn-icon edit" 
                    onClick={() => openEditPartner(partner)} 
                    title="Edit Partner"
                  >
                    <Edit3 size={15} />
                  </button>
                  <button 
                    className="btn-icon delete" 
                    onClick={() => handleDeletePartner(partner.id)} 
                    title="Remove Partner"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* MONTHLY ORDERS & COST BREAKDOWN */}
      <div className="income-section-box">
        <div className="income-section-header">
          <div>
            <h3>
              <ShoppingBag size={20} color="var(--volt-green)" />
              Store Orders Sold in {MONTH_NAMES[selectedMonth]} {selectedYear}
            </h3>
            <p>Every sold element with its selling price vs real cost price to show exact profit earned</p>
          </div>
          <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            {ordersDetails.length} orders
          </span>
        </div>

        {ordersDetails.length > 0 ? (
          <div className="income-table-wrap">
            <table className="income-table">
              <thead>
                <tr>
                  <th>Order #</th>
                  <th>Date</th>
                  <th>Client</th>
                  <th>Items Qty</th>
                  <th>Store Selling Total</th>
                  <th>Real Cost Price</th>
                  <th>Clear Profit</th>
                </tr>
              </thead>
              <tbody>
                {ordersDetails.map(ord => (
                  <tr key={ord.id}>
                    <td style={{ fontFamily: 'monospace', fontWeight: 700, color: '#38bdf8' }}>
                      {ord.orderNumber}
                    </td>
                    <td>{new Date(ord.date).toLocaleDateString()}</td>
                    <td>{ord.customerName || 'Customer'}</td>
                    <td>{ord.itemsCount}</td>
                    <td style={{ fontWeight: 700 }}>EGP {ord.revenue.toFixed(2)}</td>
                    <td style={{ color: '#facc15' }}>EGP {ord.cost.toFixed(2)}</td>
                    <td>
                      <span className={`profit-badge-pill ${ord.profit >= 0 ? 'positive' : 'negative'}`}>
                        {ord.profit >= 0 ? '+' : ''}EGP {ord.profit.toFixed(2)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div style={{ textAlign: 'center', padding: '30px 10px', color: 'var(--text-muted)' }}>
            No store orders placed in {MONTH_NAMES[selectedMonth]} {selectedYear}.
          </div>
        )}
      </div>

      {/* CUSTOM PROJECTS BREAKDOWN (IF ANY) */}
      {projectsDetails.length > 0 && (
        <div className="income-section-box">
          <div className="income-section-header">
            <div>
              <h3>
                <Briefcase size={20} color="#a855f7" />
                Custom Project Orders ({MONTH_NAMES[selectedMonth]} {selectedYear})
              </h3>
              <p>Income earned from custom engineering graduation & hardware projects</p>
            </div>
            <span style={{ fontSize: '0.85rem', color: '#a855f7', fontWeight: 700 }}>
              +EGP {projectsRevenue.toFixed(2)}
            </span>
          </div>

          <div className="income-table-wrap">
            <table className="income-table">
              <thead>
                <tr>
                  <th>Project Code</th>
                  <th>Project Name</th>
                  <th>Client</th>
                  <th>Price Quoted</th>
                  <th>Cost of Parts</th>
                  <th>Clear Profit</th>
                </tr>
              </thead>
              <tbody>
                {projectsDetails.map(pr => (
                  <tr key={pr.id}>
                    <td style={{ fontFamily: 'monospace', fontWeight: 700, color: '#c084fc' }}>
                      {pr.projectNumber}
                    </td>
                    <td style={{ fontWeight: 700 }}>{pr.projectName}</td>
                    <td>{pr.customerName}</td>
                    <td style={{ fontWeight: 700, color: 'var(--volt-green)' }}>EGP {pr.revenue.toFixed(2)}</td>
                    <td style={{ color: '#facc15' }}>EGP {pr.cost.toFixed(2)}</td>
                    <td>
                      <span className="profit-badge-pill positive">
                        +EGP {pr.profit.toFixed(2)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* EXPENSES LOG TABLE */}
      {monthExpenses.length > 0 && (
        <div className="income-section-box">
          <div className="income-section-header">
            <div>
              <h3>
                <Wallet size={20} color="#ef4444" />
                Expenses Logged in {MONTH_NAMES[selectedMonth]} {selectedYear}
              </h3>
              <p>Amounts paid by partners for stock, packaging, tools, or shipping</p>
            </div>
            <span style={{ fontSize: '0.85rem', color: '#ef4444', fontWeight: 700 }}>
              Total: EGP {totalExpenses.toFixed(2)}
            </span>
          </div>

          <div className="income-table-wrap">
            <table className="income-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Paid By</th>
                  <th>Category</th>
                  <th>Description</th>
                  <th>Amount</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {monthExpenses.map(exp => (
                  <tr key={exp.id}>
                    <td>{exp.date}</td>
                    <td style={{ fontWeight: 700, color: '#c084fc' }}>{exp.partnerName}</td>
                    <td>
                      <span style={{ background: 'rgba(255, 255, 255, 0.08)', padding: '2px 8px', borderRadius: '4px', fontSize: '0.78rem' }}>
                        {exp.category}
                      </span>
                    </td>
                    <td>{exp.description || 'N/A'}</td>
                    <td style={{ fontWeight: 700, color: '#ef4444' }}>EGP {Number(exp.amount).toFixed(2)}</td>
                    <td>
                      <button 
                        className="btn-icon delete" 
                        onClick={() => handleDeleteExpense(exp.id)}
                        title="Delete expense"
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL: ADD / EDIT PARTNER */}
      {isPartnerModalOpen && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '480px' }}>
            <div className="modal-header">
              <h3>{editingPartner ? 'Edit Partner Details' : 'Add New Partner'}</h3>
              <button className="btn-icon" onClick={() => setIsPartnerModalOpen(false)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSavePartner} style={{ display: 'flex', flexDirection: 'column', gap: '14px', marginTop: '16px' }}>
              <div className="form-group">
                <label className="form-label">Partner Name *</label>
                <input 
                  type="text"
                  className="form-input"
                  value={partnerForm.name}
                  onChange={(e) => setPartnerForm(prev => ({ ...prev, name: e.target.value }))}
                  placeholder="e.g. Mohamed Zanaty"
                  required
                />
              </div>

              <div className="form-row">
                <div className="form-group flex-1">
                  <label className="form-label">Initial Capital (EGP)</label>
                  <input 
                    type="number"
                    step="0.01"
                    min="0"
                    className="form-input"
                    value={partnerForm.initialCapital}
                    onChange={(e) => setPartnerForm(prev => ({ ...prev, initialCapital: e.target.value }))}
                    placeholder="e.g. 15000"
                  />
                </div>

                <div className="form-group flex-1">
                  <label className="form-label">Profit Share (%) *</label>
                  <input 
                    type="number"
                    step="0.1"
                    min="0"
                    max="100"
                    className="form-input"
                    value={partnerForm.profitSharePercent}
                    onChange={(e) => setPartnerForm(prev => ({ ...prev, profitSharePercent: e.target.value }))}
                    placeholder="e.g. 50"
                    required
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Phone Number (Optional)</label>
                <input 
                  type="tel"
                  className="form-input"
                  value={partnerForm.phone}
                  onChange={(e) => setPartnerForm(prev => ({ ...prev, phone: e.target.value }))}
                  placeholder="010xxxxxxxx"
                />
              </div>

              <div className="form-group">
                <label className="form-label">Role / Notes (Optional)</label>
                <input 
                  type="text"
                  className="form-input"
                  value={partnerForm.notes}
                  onChange={(e) => setPartnerForm(prev => ({ ...prev, notes: e.target.value }))}
                  placeholder="e.g. Hardware Lead / Co-founder"
                />
              </div>

              <div className="modal-actions" style={{ marginTop: '14px' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setIsPartnerModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" style={{ background: '#a855f7', borderColor: '#a855f7' }}>
                  Save Partner
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: RECORD EXPENSE */}
      {isExpenseModalOpen && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '480px' }}>
            <div className="modal-header">
              <h3>Record What a Partner Paid</h3>
              <button className="btn-icon" onClick={() => setIsExpenseModalOpen(false)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveExpense} style={{ display: 'flex', flexDirection: 'column', gap: '14px', marginTop: '16px' }}>
              <div className="form-group">
                <label className="form-label">Who Paid? *</label>
                <select 
                  className="form-input"
                  value={expenseForm.partnerId}
                  onChange={(e) => setExpenseForm(prev => ({ ...prev, partnerId: e.target.value }))}
                  required
                >
                  {partners.map(p => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>

              <div className="form-row">
                <div className="form-group flex-1">
                  <label className="form-label">Amount Paid (EGP) *</label>
                  <input 
                    type="number"
                    step="0.01"
                    min="1"
                    className="form-input"
                    value={expenseForm.amount}
                    onChange={(e) => setExpenseForm(prev => ({ ...prev, amount: e.target.value }))}
                    placeholder="e.g. 2500"
                    required
                  />
                </div>

                <div className="form-group flex-1">
                  <label className="form-label">Expense Category</label>
                  <select 
                    className="form-input"
                    value={expenseForm.category}
                    onChange={(e) => setExpenseForm(prev => ({ ...prev, category: e.target.value }))}
                  >
                    <option value="Inventory">Inventory / Components</option>
                    <option value="Equipment">Tools & Hardware</option>
                    <option value="Shipping">Packaging & Delivery</option>
                    <option value="Marketing">Marketing / Ads</option>
                    <option value="Operational">Operational / Other</option>
                  </select>
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Date *</label>
                <input 
                  type="date"
                  className="form-input"
                  value={expenseForm.date}
                  onChange={(e) => setExpenseForm(prev => ({ ...prev, date: e.target.value }))}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Description / Item Details</label>
                <input 
                  type="text"
                  className="form-input"
                  value={expenseForm.description}
                  onChange={(e) => setExpenseForm(prev => ({ ...prev, description: e.target.value }))}
                  placeholder="e.g. Purchased 100x ESP32 chips"
                />
              </div>

              <div className="modal-actions" style={{ marginTop: '14px' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setIsExpenseModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" style={{ background: '#38bdf8', borderColor: '#38bdf8', color: '#0d1117' }}>
                  Save Expense Record
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
