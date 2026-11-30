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
  Wallet,
  FileSpreadsheet
} from 'lucide-react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import { useLanguage } from '../../context/LanguageContext';
import * as XLSX from 'xlsx';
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
  const { isArabic, lang } = useLanguage();
  const isAr = Boolean(isArabic || lang === 'ar' || (typeof document !== 'undefined' && document.documentElement.dir === 'rtl'));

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
      { id: 'partner_1', name: isAr ? 'الشريك 1' : 'Partner 1', phone: '', initialCapital: 10000, profitSharePercent: 50, notes: isAr ? 'شريك مؤسس' : 'Co-founder' },
      { id: 'partner_2', name: isAr ? 'الشريك 2' : 'Partner 2', phone: '', initialCapital: 10000, profitSharePercent: 50, notes: isAr ? 'شريك مؤسس' : 'Co-founder' }
    ];
    setPartners(defaultPartners);
    try {
      await setDoc(doc(db, 'settings', 'partners'), {
        partnersList: defaultPartners,
        expensesList: []
      }, { merge: true });
    } catch (e) {
      console.error("Failed to seed default partners", e);
    }
  };

  const savePartnersToFirestore = async (newPartners, newExpenses) => {
    try {
      await setDoc(doc(db, 'settings', 'partners'), {
        partnersList: newPartners,
        expensesList: newExpenses
      }, { merge: true });
    } catch (e) {
      console.error("Failed to persist partners data", e);
      alert(isAr ? "فشل حفظ البيانات في قاعدة البيانات" : "Failed to save partners data to Firestore");
    }
  };

  // Partner Handlers
  const openAddPartner = () => {
    setEditingPartner(null);
    setPartnerForm({
      name: '',
      phone: '',
      initialCapital: '',
      profitSharePercent: '',
      notes: ''
    });
    setIsPartnerModalOpen(true);
  };

  const openEditPartner = (partner) => {
    setEditingPartner(partner);
    setPartnerForm({
      name: partner.name || '',
      phone: partner.phone || '',
      initialCapital: partner.initialCapital !== undefined ? String(partner.initialCapital) : '',
      profitSharePercent: partner.profitSharePercent !== undefined ? String(partner.profitSharePercent) : '',
      notes: partner.notes || ''
    });
    setIsPartnerModalOpen(true);
  };

  const handleSavePartner = async (e) => {
    e.preventDefault();
    if (!partnerForm.name.trim()) {
      alert(isAr ? 'يرجى إدخال اسم الشريك' : 'Partner name is required');
      return;
    }

    const cap = parseFloat(partnerForm.initialCapital) || 0;
    const share = parseFloat(partnerForm.profitSharePercent) || 0;

    let updatedPartners = [];
    if (editingPartner) {
      updatedPartners = partners.map(p => 
        p.id === editingPartner.id 
          ? { ...p, ...partnerForm, initialCapital: cap, profitSharePercent: share }
          : p
      );
    } else {
      const newP = {
        id: 'partner_' + Date.now(),
        name: partnerForm.name.trim(),
        phone: partnerForm.phone.trim(),
        initialCapital: cap,
        profitSharePercent: share,
        notes: partnerForm.notes.trim()
      };
      updatedPartners = [...partners, newP];
    }

    setPartners(updatedPartners);
    setIsPartnerModalOpen(false);
    await savePartnersToFirestore(updatedPartners, expenses);
  };

  const handleDeletePartner = async (partnerId) => {
    if (!window.confirm(isAr ? 'هل أنت متأكد من حذف هذا الشريك؟' : 'Are you sure you want to remove this partner?')) return;
    const updated = partners.filter(p => p.id !== partnerId);
    setPartners(updated);
    await savePartnersToFirestore(updated, expenses);
  };

  // Expense Handlers
  const openAddExpense = () => {
    setExpenseForm({
      partnerId: partners.length > 0 ? partners[0].id : '',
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
    if (!amt || amt <= 0) {
      alert(isAr ? 'يرجى إدخال مبلغ صحيح' : 'Please enter a valid expense amount');
      return;
    }
    if (!expenseForm.partnerId) {
      alert(isAr ? 'يرجى تحديد الشريك الذي دفع المبلغ' : 'Please select which partner paid');
      return;
    }

    const partnerObj = partners.find(p => p.id === expenseForm.partnerId);
    const newExp = {
      id: 'exp_' + Date.now(),
      partnerId: expenseForm.partnerId,
      partnerName: partnerObj ? partnerObj.name : 'Partner',
      amount: amt,
      category: expenseForm.category,
      description: expenseForm.description.trim(),
      date: expenseForm.date
    };

    const updatedExpenses = [newExp, ...expenses];
    setExpenses(updatedExpenses);
    setIsExpenseModalOpen(false);
    await savePartnersToFirestore(partners, updatedExpenses);
  };

  const handleDeleteExpense = async (expenseId) => {
    if (!window.confirm(isAr ? 'هل أنت متأكد من حذف هذا المصروف؟' : 'Delete this expense record?')) return;
    const updated = expenses.filter(e => e.id !== expenseId);
    setExpenses(updated);
    await savePartnersToFirestore(partners, updated);
  };

  // Filter orders and expenses by selected Month and Year
  const isSameMonthAndYear = (dateStr) => {
    if (!dateStr) return false;
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return false;
    return d.getMonth() === selectedMonth && d.getFullYear() === selectedYear;
  };

  const monthOrders = orders.filter(o => 
    o.status !== 'Cancelled' && 
    o.status !== 'Returned' && 
    isSameMonthAndYear(o.orderDate || o.createdAt)
  );

  const monthProjects = projectOrders.filter(p => 
    p.status !== 'Cancelled' && 
    p.price && 
    parseFloat(p.price) > 0 &&
    isSameMonthAndYear(p.orderDate || p.createdAt)
  );

  const monthExpenses = expenses.filter(e => isSameMonthAndYear(e.date));

  // Helper to lookup real cost for a cart item
  const getItemCost = (item) => {
    if (!item) return 0;
    const qty = parseInt(item.quantity, 10) || 1;

    // 1. If variant has explicit realPrice
    if (item.selectedVariant && item.selectedVariant.realPrice !== undefined && item.selectedVariant.realPrice !== '') {
      return (parseFloat(item.selectedVariant.realPrice) || 0) * qty;
    }

    // 2. Lookup matched product in catalogue
    const matchedProd = products.find(p => p.id === item.id || p.name === item.name);
    if (matchedProd) {
      if (item.selectedVariant) {
        const mv = (matchedProd.variants || []).find(v => v.name === item.selectedVariant.name);
        if (mv && mv.realPrice !== undefined && mv.realPrice !== '') {
          return (parseFloat(mv.realPrice) || 0) * qty;
        }
      }
      // Use cost batches if available — calculate weighted average from all batches
      if (matchedProd.costBatches && matchedProd.costBatches.length > 0) {
        const totalBatchQty = matchedProd.costBatches.reduce((s, b) => s + (b.qty || 0), 0);
        const totalBatchCost = matchedProd.costBatches.reduce((s, b) => s + ((b.qty || 0) * (b.cost || 0)), 0);
        const avgCost = totalBatchQty > 0 ? totalBatchCost / totalBatchQty : 0;
        return avgCost * qty;
      }
      if (matchedProd.realPrice !== undefined && matchedProd.realPrice !== '') {
        return (parseFloat(matchedProd.realPrice) || 0) * qty;
      }
    }

    // 3. Fallback to item realPrice if saved directly
    if (item.realPrice !== undefined && item.realPrice !== '') {
      return (parseFloat(item.realPrice) || 0) * qty;
    }

    return 0;
  };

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
  let projectsStoreShare = 0;
  let projectsPartnerShare = 0;

  const projectsDetails = monthProjects.map(proj => {
    const rev = parseFloat(proj.price) || 0;
    const cost = parseFloat(proj.projectCost) || parseFloat(proj.realCost || proj.cost) || 0;
    const extraProfit = Math.max(0, rev - cost);
    let storeShare = 0;
    if (proj.storeShare !== undefined && proj.storeShare !== null && proj.storeShare !== '') {
      storeShare = parseFloat(proj.storeShare) || 0;
    } else if (proj.storeSharePercent !== undefined && proj.storeSharePercent !== null && proj.storeSharePercent !== '') {
      storeShare = extraProfit * (parseFloat(proj.storeSharePercent) / 100);
    } else {
      storeShare = extraProfit > 0 ? extraProfit * 0.5 : 0;
    }
    const partnerShareTotal = Math.max(0, extraProfit - storeShare);

    const assignedIds = Array.isArray(proj.assignedPartnerIds) ? proj.assignedPartnerIds : [];
    const assignedPartners = partners.filter(p => assignedIds.includes(p.id));
    const splitCount = assignedPartners.length;
    const perPartnerShare = splitCount > 0 ? partnerShareTotal / splitCount : partnerShareTotal;

    projectsRevenue += rev;
    projectsCost += cost;
    projectsStoreShare += storeShare;
    projectsPartnerShare += partnerShareTotal;
    return {
      id: proj.id,
      projectNumber: proj.projectNumber || proj.id.slice(-6).toUpperCase(),
      projectName: proj.projectName,
      customerName: proj.customerName,
      revenue: rev,
      cost,
      extraProfit,
      storeShare,
      partnerShare: partnerShareTotal,
      assignedPartners,
      splitCount,
      perPartnerShare,
      profit: rev - cost,
      status: proj.status
    };
  });

  // Total Additional Expenses
  const totalExpenses = monthExpenses.reduce((sum, e) => sum + (parseFloat(e.amount) || 0), 0);

  // Executive Totals — for projects, only the store's share counts as store profit
  const totalGrossRevenue = storeItemsRevenue + projectsRevenue;
  const totalGoodsCost = storeItemsCost + projectsCost + projectsPartnerShare;
  const clearNetProfit = totalGrossRevenue - totalGoodsCost - totalExpenses;
  const profitMarginPercent = totalGrossRevenue > 0 ? ((clearNetProfit / totalGrossRevenue) * 100) : 0;

  // Year options: current year down to -2
  const yearOptions = [currentDate.getFullYear(), currentDate.getFullYear() - 1, currentDate.getFullYear() - 2];

  const getCategoryLabel = (cat) => {
    if (!isAr) return cat;
    switch(cat) {
      case 'Inventory': return 'بضاعة ومكونات';
      case 'Equipment': return 'أدوات ومعدات';
      case 'Shipping': return 'تغليف وشحن';
      case 'Marketing': return 'تسويق وإعلانات';
      case 'Operational': return 'مصاريف تشغيلية';
      default: return cat;
    }
  };

  // Excel Export — cumulative: ALL months with data, not just selected month
  const handleExportExcel = () => {
    const fileName = `Voltech_Income_Report_${selectedYear}.xlsx`;
    const wb = XLSX.utils.book_new();

    // Helper: check if order belongs to a given month/year
    const orderInMonth = (dateStr, m, y) => {
      if (!dateStr) return false;
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return false;
      return d.getMonth() === m && d.getFullYear() === y;
    };

    // Find all months that have ANY data in the selected year
    const allMonths = [];
    for (let m = 0; m < 12; m++) {
      const hasOrders = orders.some(o => o.status !== 'Cancelled' && o.status !== 'Returned' && orderInMonth(o.orderDate || o.createdAt, m, selectedYear));
      const hasProjects = projectOrders.some(p => p.status !== 'Cancelled' && p.price && parseFloat(p.price) > 0 && orderInMonth(p.orderDate || p.createdAt, m, selectedYear));
      const hasExpenses = expenses.some(e => orderInMonth(e.date, m, selectedYear));
      if (hasOrders || hasProjects || hasExpenses) {
        allMonths.push(m);
      }
    }

    // If no data at all, just export empty with a note
    if (allMonths.length === 0) {
      const ws = XLSX.utils.aoa_to_sheet([
        [isAr ? 'لا توجد بيانات في هذه السنة' : 'No data found for this year'],
      ]);
      XLSX.utils.book_append_sheet(wb, ws, isAr ? 'ملخص' : 'Summary');
      XLSX.writeFile(wb, fileName);
      return;
    }

    // Build per-month calculations
    const monthlyData = allMonths.map(m => {
      const mOrders = orders.filter(o => o.status !== 'Cancelled' && o.status !== 'Returned' && orderInMonth(o.orderDate || o.createdAt, m, selectedYear));
      const mProjects = projectOrders.filter(p => p.status !== 'Cancelled' && p.price && parseFloat(p.price) > 0 && orderInMonth(p.orderDate || p.createdAt, m, selectedYear));
      const mExpenses = expenses.filter(e => orderInMonth(e.date, m, selectedYear));

      let storeRev = 0, storeCost = 0;
      const orderRows = mOrders.map(order => {
        let oRev = 0, oCost = 0;
        (order.items || []).forEach(it => {
          const p = parseFloat(it.price) || 0;
          const q = parseInt(it.quantity, 10) || 1;
          oRev += p * q;
          oCost += getItemCost(it);
        });
        storeRev += oRev;
        storeCost += oCost;
        return {
          orderNumber: order.orderNumber || order.id.slice(-6).toUpperCase(),
          date: order.orderDate,
          customer: order.customerName,
          items: (order.items || []).length,
          revenue: oRev,
          cost: oCost,
          profit: oRev - oCost,
          status: order.status
        };
      });

      let projRev = 0, projCost = 0;
      const projRows = mProjects.map(proj => {
        const rev = parseFloat(proj.price) || 0;
        const cost = parseFloat(proj.projectCost) || parseFloat(proj.realCost || proj.cost) || 0;
        const extraProfit = Math.max(0, rev - cost);
        let storeShare = 0;
        if (proj.storeShare !== undefined && proj.storeShare !== null && proj.storeShare !== '') {
          storeShare = parseFloat(proj.storeShare) || 0;
        } else if (proj.storeSharePercent !== undefined && proj.storeSharePercent !== null && proj.storeSharePercent !== '') {
          storeShare = extraProfit * (parseFloat(proj.storeSharePercent) / 100);
        } else {
          storeShare = extraProfit > 0 ? extraProfit * 0.5 : 0;
        }
        const partnerShareTotal = Math.max(0, extraProfit - storeShare);

        const assignedIds = Array.isArray(proj.assignedPartnerIds) ? proj.assignedPartnerIds : [];
        const assignedPartners = partners.filter(p => assignedIds.includes(p.id));
        const splitCount = assignedPartners.length;
        const perPartnerShare = splitCount > 0 ? partnerShareTotal / splitCount : partnerShareTotal;
        const partnerShareText = assignedPartners.length > 0
          ? assignedPartners.map(p => `${p.name}: ${perPartnerShare.toFixed(2)}`).join(' + ')
          : `${partnerShareTotal.toFixed(2)} (${isAr ? 'غير محدد' : 'Unassigned'})`;

        projRev += rev;
        projCost += cost;
        return {
          code: proj.projectNumber || proj.id.slice(-6).toUpperCase(),
          name: proj.projectName,
          customer: proj.customerName,
          revenue: rev,
          cost,
          storeShare,
          partnerShare: partnerShareTotal,
          partnerShareText,
          profit: rev - cost,
          status: proj.status
        };
      });

      const totalExp = mExpenses.reduce((s, e) => s + (parseFloat(e.amount) || 0), 0);
      const grossRev = storeRev + projRev;
      const projExtraProfit = projRev - projCost;
      const projPartnerShare = projExtraProfit > 0 ? projExtraProfit * 0.5 : 0;
      const goodsCost = storeCost + projCost + projPartnerShare;
      const netProfit = grossRev - goodsCost - totalExp;
      const margin = grossRev > 0 ? (netProfit / grossRev) * 100 : 0;

      return {
        month: m,
        label: isAr ? MONTH_NAMES_AR[m] : MONTH_NAMES[m],
        storeRev, storeCost, projRev, projCost, projPartnerShare, totalExp, grossRev, goodsCost, netProfit, margin,
        orderRows, projRows, expenseRows: mExpenses
      };
    });

    // ===== SHEET 1: Monthly Summary (all months as rows) =====
    const sumHeader = [
      isAr ? 'الشهر' : 'Month',
      isAr ? 'إيرادات المتجر' : 'Store Revenue',
      isAr ? 'تكلفة بضاعة المتجر' : 'Store Cost',
      isAr ? 'إيرادات المشاريع' : 'Projects Revenue',
      isAr ? 'تكلفة المشاريع' : 'Projects Cost',
      isAr ? 'إجمالي الدخل' : 'Total Revenue',
      isAr ? 'إجمالي التكاليف' : 'Total Costs',
      isAr ? 'المصاريف التشغيلية' : 'Expenses',
      isAr ? 'صافي الربح' : 'Net Profit',
      isAr ? 'هامش الربح %' : 'Margin %',
    ];
    const sumRows = monthlyData.map(md => [
      `${md.label} ${selectedYear}`,
      md.storeRev, md.storeCost, md.projRev, md.projCost,
      md.grossRev, md.goodsCost, md.totalExp, md.netProfit,
      `${md.margin.toFixed(1)}%`
    ]);
    // Grand total row
    const grandStoreRev = monthlyData.reduce((s, d) => s + d.storeRev, 0);
    const grandStoreCost = monthlyData.reduce((s, d) => s + d.storeCost, 0);
    const grandProjRev = monthlyData.reduce((s, d) => s + d.projRev, 0);
    const grandProjCost = monthlyData.reduce((s, d) => s + d.projCost, 0);
    const grandExp = monthlyData.reduce((s, d) => s + d.totalExp, 0);
    const grandRev = monthlyData.reduce((s, d) => s + d.grossRev, 0);
    const grandCost = monthlyData.reduce((s, d) => s + d.goodsCost, 0);
    const grandNet = monthlyData.reduce((s, d) => s + d.netProfit, 0);
    const grandMargin = grandRev > 0 ? (grandNet / grandRev) * 100 : 0;
    sumRows.push([]);
    sumRows.push([
      isAr ? `★ إجمالي السنة ${selectedYear}` : `★ YEAR TOTAL ${selectedYear}`,
      grandStoreRev, grandStoreCost, grandProjRev, grandProjCost,
      grandRev, grandCost, grandExp, grandNet,
      `${grandMargin.toFixed(1)}%`
    ]);
    const wsSummary = XLSX.utils.aoa_to_sheet([
      [isAr ? `تقرير الدخل والأرباح — فولتك — ${selectedYear}` : `Voltech Income Report — ${selectedYear}`],
      [],
      sumHeader,
      ...sumRows
    ]);
    wsSummary['!cols'] = [{ wch: 22 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 12 }];
    XLSX.utils.book_append_sheet(wb, wsSummary, isAr ? 'ملخص الشهور' : 'Monthly Summary');

    // ===== SHEET 2: All Store Orders (grouped by month) =====
    const ordHeader = [
      isAr ? 'الشهر' : 'Month',
      isAr ? 'رقم الطلب' : 'Order #',
      isAr ? 'التاريخ' : 'Date',
      isAr ? 'العميل' : 'Client',
      isAr ? 'عدد القطع' : 'Items',
      isAr ? 'إجمالي البيع' : 'Selling Total',
      isAr ? 'التكلفة الحقيقية' : 'Real Cost',
      isAr ? 'صافي الربح' : 'Net Profit',
      isAr ? 'الحالة' : 'Status',
    ];
    const allOrderRows = [];
    monthlyData.forEach(md => {
      if (md.orderRows.length === 0) return;
      md.orderRows.forEach(o => {
        allOrderRows.push([
          `${md.label} ${selectedYear}`,
          o.orderNumber,
          new Date(o.date).toLocaleDateString(),
          o.customer || (isAr ? 'عميل' : 'Customer'),
          o.items, o.revenue, o.cost, o.profit, o.status
        ]);
      });
      // Month subtotal
      allOrderRows.push([
        `${isAr ? 'إجمالي' : 'Subtotal'} ${md.label}`, '', '', '', '',
        md.storeRev, md.storeCost, md.storeRev - md.storeCost, ''
      ]);
      allOrderRows.push([]);
    });
    const wsOrd = XLSX.utils.aoa_to_sheet([ordHeader, ...allOrderRows]);
    wsOrd['!cols'] = [{ wch: 18 }, { wch: 14 }, { wch: 14 }, { wch: 20 }, { wch: 8 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 12 }];
    XLSX.utils.book_append_sheet(wb, wsOrd, isAr ? 'طلبات المتجر' : 'Store Orders');

    // ===== SHEET 3: All Project Orders (grouped by month) =====
    const hasAnyProjects = monthlyData.some(md => md.projRows.length > 0);
    if (hasAnyProjects) {
      const prjHeader = [
        isAr ? 'الشهر' : 'Month',
        isAr ? 'كود المشروع' : 'Project Code',
        isAr ? 'اسم المشروع' : 'Project Name',
        isAr ? 'العميل' : 'Client',
        isAr ? 'السعر الكلي' : 'Total Price',
        isAr ? 'تكلفة المكونات' : 'Components Cost',
        isAr ? 'حصة المتجر (50%)' : 'Store Share (50%)',
        isAr ? 'حصة الشريك (50%)' : 'Partner Share (50%)',
        isAr ? 'الحالة' : 'Status',
      ];
      const allProjRows = [];
      monthlyData.forEach(md => {
        if (md.projRows.length === 0) return;
        md.projRows.forEach(p => {
          allProjRows.push([
            `${md.label} ${selectedYear}`, p.code, p.name, p.customer,
            p.revenue, p.cost, p.storeShare, p.partnerShareText, p.status
          ]);
        });
        const mdExtraProfit = md.projRev - md.projCost;
        allProjRows.push([
          `${isAr ? 'إجمالي' : 'Subtotal'} ${md.label}`, '', '', '',
          md.projRev, md.projCost, mdExtraProfit > 0 ? mdExtraProfit * 0.5 : 0, mdExtraProfit > 0 ? mdExtraProfit * 0.5 : 0, ''
        ]);
        allProjRows.push([]);
      });
      const wsPrj = XLSX.utils.aoa_to_sheet([prjHeader, ...allProjRows]);
      wsPrj['!cols'] = [{ wch: 18 }, { wch: 14 }, { wch: 28 }, { wch: 20 }, { wch: 14 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 12 }];
      XLSX.utils.book_append_sheet(wb, wsPrj, isAr ? 'طلبات المشاريع' : 'Project Orders');
    }

    // ===== SHEET 4: All Expenses (grouped by month) =====
    const hasAnyExpenses = monthlyData.some(md => md.expenseRows.length > 0);
    if (hasAnyExpenses) {
      const expHeader = [
        isAr ? 'الشهر' : 'Month',
        isAr ? 'التاريخ' : 'Date',
        isAr ? 'من دفع' : 'Paid By',
        isAr ? 'الفئة' : 'Category',
        isAr ? 'البيان' : 'Description',
        isAr ? 'المبلغ' : 'Amount',
      ];
      const allExpRows = [];
      monthlyData.forEach(md => {
        if (md.expenseRows.length === 0) return;
        md.expenseRows.forEach(exp => {
          allExpRows.push([
            `${md.label} ${selectedYear}`,
            exp.date, exp.partnerName,
            getCategoryLabel(exp.category),
            exp.description || (isAr ? 'بدون بيان' : 'N/A'),
            parseFloat(exp.amount) || 0
          ]);
        });
        allExpRows.push([
          `${isAr ? 'إجمالي' : 'Subtotal'} ${md.label}`, '', '', '', '',
          md.totalExp
        ]);
        allExpRows.push([]);
      });
      const wsExp = XLSX.utils.aoa_to_sheet([expHeader, ...allExpRows]);
      wsExp['!cols'] = [{ wch: 18 }, { wch: 14 }, { wch: 20 }, { wch: 20 }, { wch: 30 }, { wch: 14 }];
      XLSX.utils.book_append_sheet(wb, wsExp, isAr ? 'المصاريف' : 'Expenses');
    }

    // Download
    XLSX.writeFile(wb, fileName);
  };

  return (
    <div className="income-tab-container" dir={isAr ? 'rtl' : 'ltr'}>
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
            justifyContent: 'center',
            flexShrink: 0
          }}>
            <TrendingUp size={24} color="var(--volt-green)" />
          </div>
          <div>
            <h2>{isAr ? 'الأرباح والدخل المالي' : 'Financial Income & Profits'}</h2>
            <p>
              {isAr 
                ? 'متابعة إجمالي المبيعات، وتكلفة المنتجات الحقيقية، وصافي الأرباح، ونظام توزيع أرباح الشركاء' 
                : 'Track monthly revenue, cost of goods, net clear profit, and partner distribution'}
            </p>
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
                <option key={idx} value={idx}>
                  {isAr ? MONTH_NAMES_AR[idx] : `${m} (${MONTH_NAMES_AR[idx]})`}
                </option>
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
            style={{ padding: '8px 14px', fontSize: '0.85rem' }}
          >
            {isAr ? 'الشهر الحالي' : 'Current Month'}
          </button>

          <button 
            className="btn btn-primary"
            onClick={handleExportExcel}
            style={{ 
              padding: '8px 16px', 
              fontSize: '0.85rem', 
              display: 'inline-flex', 
              alignItems: 'center', 
              gap: '6px',
              background: '#22c55e',
              borderColor: '#22c55e'
            }}
          >
            <FileSpreadsheet size={16} />
            {isAr ? 'تحميل ملف Excel' : 'Export Excel Sheet'}
          </button>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="income-kpi-grid">
        {/* 1. Total Gross Revenue */}
        <div className="income-kpi-card">
          <div className="kpi-top-row">
            <span className="kpi-title">{isAr ? 'إجمالي المبيعات (الدخل)' : 'Gross Revenue'}</span>
            <div className="kpi-icon-wrap" style={{ background: 'rgba(56, 189, 248, 0.15)', color: '#38bdf8' }}>
              <DollarSign size={20} />
            </div>
          </div>
          <div className="kpi-value blue">
            {totalGrossRevenue.toFixed(2)} {isAr ? 'ج.م' : 'EGP'}
          </div>
          <div className="kpi-subtext">
            {isAr 
              ? `${monthOrders.length} طلب متجر + ${monthProjects.length} مشروع مخصص`
              : `${monthOrders.length} store orders + ${monthProjects.length} custom projects`}
          </div>
        </div>

        {/* 2. Real Cost of Goods Sold */}
        <div className="income-kpi-card">
          <div className="kpi-top-row">
            <span className="kpi-title">{isAr ? 'رأس مال البضاعة (سعر التكلفة)' : 'Cost of Goods (Real Price)'}</span>
            <div className="kpi-icon-wrap" style={{ background: 'rgba(234, 179, 8, 0.15)', color: '#facc15' }}>
              <Receipt size={20} />
            </div>
          </div>
          <div className="kpi-value yellow">
            {totalGoodsCost.toFixed(2)} {isAr ? 'ج.م' : 'EGP'}
          </div>
          <div className="kpi-subtext">
            {isAr ? 'التكلفة الحقيقية للمنتجات والمشاريع المباعة هذا الشهر' : 'Capital invested in items sold this month'}
          </div>
        </div>

        {/* 3. Additional Expenses */}
        <div className="income-kpi-card">
          <div className="kpi-top-row">
            <span className="kpi-title">{isAr ? 'المصاريف التشغيلية' : 'Operational Expenses'}</span>
            <div className="kpi-icon-wrap" style={{ background: 'rgba(239, 68, 68, 0.15)', color: '#ef4444' }}>
              <Wallet size={20} />
            </div>
          </div>
          <div className="kpi-value red">
            {totalExpenses.toFixed(2)} {isAr ? 'ج.م' : 'EGP'}
          </div>
          <div className="kpi-subtext">
            {isAr 
              ? `${monthExpenses.length} حركة مصروف مسجلة`
              : `${monthExpenses.length} recorded expense transactions`}
          </div>
        </div>

        {/* 4. CLEAR NET PROFIT */}
        <div className={`income-kpi-card highlight-profit ${clearNetProfit < 0 ? 'negative' : ''}`}>
          <div className="kpi-top-row">
            <span className="kpi-title" style={{ color: clearNetProfit >= 0 ? 'var(--volt-green)' : '#ef4444', fontWeight: 800 }}>
              {isAr ? '★ صافي الربح الصافي' : '★ Clear Net Profit'}
            </span>
            <div className="kpi-icon-wrap" style={{ background: clearNetProfit >= 0 ? 'rgba(0, 255, 136, 0.2)' : 'rgba(239, 68, 68, 0.2)', color: clearNetProfit >= 0 ? 'var(--volt-green)' : '#ef4444' }}>
              {clearNetProfit >= 0 ? <ArrowUpRight size={22} /> : <ArrowDownRight size={22} />}
            </div>
          </div>
          <div className={`kpi-value ${clearNetProfit >= 0 ? 'green' : 'red'}`}>
            {clearNetProfit < 0 ? '-' : '+'}{Math.abs(clearNetProfit).toFixed(2)} {isAr ? 'ج.م' : 'EGP'}
          </div>
          <div className="kpi-subtext" style={{ color: '#ffffff', fontWeight: 600 }}>
            {isAr 
              ? `(أرباح المبيعات: ${(storeItemsRevenue - storeItemsCost).toFixed(0)} + حصة المشاريع: ${projectsStoreShare.toFixed(0)} - المصاريف: ${totalExpenses.toFixed(0)}) ج.م`
              : `(Sales Profit: ${(storeItemsRevenue - storeItemsCost).toFixed(0)} + Projects Share: ${projectsStoreShare.toFixed(0)} - Expenses: ${totalExpenses.toFixed(0)}) EGP`}
          </div>
        </div>
      </div>

      {/* Project Income Breakdown — only show if there are project orders with cost data */}
      {projectsDetails.some(p => p.cost > 0) && (
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: '14px',
          marginTop: '16px',
          padding: '16px',
          borderRadius: '14px',
          background: 'linear-gradient(135deg, rgba(168, 85, 247, 0.08) 0%, rgba(59, 130, 246, 0.04) 100%)',
          border: '1px solid rgba(168, 85, 247, 0.2)'
        }}>
          <div style={{ textAlign: 'center', padding: '10px' }}>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase', marginBottom: '4px' }}>
              {isAr ? 'إجمالي دخل المشاريع' : 'Total Project Income'}
            </div>
            <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#c084fc' }}>
              {projectsRevenue.toFixed(0)} {isAr ? 'ج.م' : 'EGP'}
            </div>
          </div>
          <div style={{ textAlign: 'center', padding: '10px' }}>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase', marginBottom: '4px' }}>
              {isAr ? 'تكلفة المكونات' : 'Components Cost'}
            </div>
            <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#facc15' }}>
              {projectsCost.toFixed(0)} {isAr ? 'ج.م' : 'EGP'}
            </div>
          </div>
          <div style={{ textAlign: 'center', padding: '10px' }}>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase', marginBottom: '4px' }}>
              {isAr ? 'حصة المتجر من المشاريع' : 'Projects Store Share'}
            </div>
            <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#38bdf8' }}>
              {projectsStoreShare.toFixed(0)} {isAr ? 'ج.م' : 'EGP'}
            </div>
          </div>
          <div style={{ textAlign: 'center', padding: '10px' }}>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase', marginBottom: '4px' }}>
              {isAr ? 'حصة الشركاء من المشاريع' : 'Project Partners Share'}
            </div>
            <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#fb923c' }}>
              {projectsPartnerShare.toFixed(0)} {isAr ? 'ج.م' : 'EGP'}
            </div>
          </div>
        </div>
      )}

      {/* PARTNERS MANAGEMENT & DISTRIBUTION SECTION */}
      <div className="income-section-box">
        <div className="income-section-header">
          <div>
            <h3>
              <Users size={22} color="#a855f7" />
              {isAr ? 'نظام الشركاء وتوزيع الأرباح' : 'Partners System & Monthly Distribution'}
            </h3>
            <p>
              {isAr 
                ? `متابعة رأس مال كل شريك، والنسب المحددة، وما دفعه في المصاريف، وصافي أرباح شهر ${MONTH_NAMES_AR[selectedMonth]} ${selectedYear}.`
                : `Tracks what each partner paid/invested, agreed profit shares, and their exact earnings for ${MONTH_NAMES[selectedMonth]} ${selectedYear}.`}
            </p>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button 
              className="btn btn-secondary" 
              onClick={openAddExpense}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <Wallet size={16} /> {isAr ? 'تسجيل مصروف / دفعة' : 'Record Expense / Payment'}
            </button>
            <button 
              className="btn btn-primary" 
              onClick={openAddPartner}
              style={{ background: '#a855f7', borderColor: '#a855f7', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <Plus size={16} /> {isAr ? 'إضافة شريك' : 'Add Partner'}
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
            // Projects earnings for this partner (from assigned custom projects)
            const partnerProjectEarnings = projectsDetails.reduce((sum, pr) => {
              if (pr.assignedPartners && pr.assignedPartners.some(p => p.id === partner.id)) {
                return sum + pr.perPartnerShare;
              }
              return sum;
            }, 0);

            const totalEarnedAndReimbursed = partnerNetProfit + partnerPaidThisMonth + partnerProjectEarnings;

            return (
              <div key={partner.id} className="partner-card">
                <div className="partner-card-header">
                  <div className="partner-name-badge">
                    <div className="partner-avatar">
                      {partner.name.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <h4>{partner.name}</h4>
                      <span>{partner.phone || partner.notes || (isAr ? 'شريك' : 'Partner')}</span>
                    </div>
                  </div>
                  <div className="partner-share-tag">
                    {isAr ? `حصة ${sharePct}%` : `${sharePct}% Share`}
                  </div>
                </div>

                <div className="partner-metrics-list">
                  <div className="partner-metric-row">
                    <span className="metric-label">{isAr ? 'رأس المال المودع:' : 'Initial Capital Invested:'}</span>
                    <span className="metric-val">{initialCap.toFixed(2)} {isAr ? 'ج.م' : 'EGP'}</span>
                  </div>
                  <div className="partner-metric-row">
                    <span className="metric-label">{isAr ? 'ما دفعه في مصاريف هذا الشهر:' : 'Paid for Expenses This Month:'}</span>
                    <span className="metric-val" style={{ color: '#38bdf8' }}>{partnerPaidThisMonth.toFixed(2)} {isAr ? 'ج.م' : 'EGP'}</span>
                  </div>
                  {partnerProjectEarnings > 0 && (
                    <div className="partner-metric-row">
                      <span className="metric-label" style={{ color: '#fb923c' }}>{isAr ? 'أرباح تنفيذ المشاريع الخاصة:' : 'Custom Projects Earnings:'}</span>
                      <span className="metric-val" style={{ color: '#fb923c', fontWeight: 800 }}>+{partnerProjectEarnings.toFixed(2)} {isAr ? 'ج.م' : 'EGP'}</span>
                    </div>
                  )}
                </div>

                <div className={`partner-profit-box ${partnerNetProfit < 0 ? 'negative' : ''}`}>
                  <div>
                    <div className="profit-label">
                      {clearNetProfit >= 0 
                        ? (isAr ? 'حصة الشريك من صافي الأرباح:' : "Partner's Clear Profit Share:") 
                        : (isAr ? 'عجز الشريك في الخسارة:' : "Partner's Net Deficit:")}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      {isAr ? `(${sharePct}% من ${clearNetProfit.toFixed(2)} ج.م)` : `(${sharePct}% of EGP ${clearNetProfit.toFixed(2)})`}
                    </div>
                  </div>
                  <div className="profit-amt">
                    {partnerNetProfit.toFixed(2)} {isAr ? 'ج.م' : 'EGP'}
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
                  <span style={{ color: 'var(--text-secondary)' }}>
                    {isAr ? 'إجمالي المستحقات (الربح + المصاريف + المشاريع):' : 'Total Payout (Profit + Expenses + Projects):'}
                  </span>
                  <strong style={{ color: 'var(--volt-green)', fontSize: '0.95rem' }}>
                    {totalEarnedAndReimbursed.toFixed(2)} {isAr ? 'ج.م' : 'EGP'}
                  </strong>
                </div>

                <div className="partner-actions">
                  <button 
                    className="btn-icon edit" 
                    onClick={() => openEditPartner(partner)} 
                    title={isAr ? 'تعديل بيانات الشريك' : 'Edit Partner'}
                  >
                    <Edit3 size={15} />
                  </button>
                  <button 
                    className="btn-icon delete" 
                    onClick={() => handleDeletePartner(partner.id)} 
                    title={isAr ? 'حذف الشريك' : 'Remove Partner'}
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
              {isAr ? `طلبات المتجر المباعة في ${MONTH_NAMES_AR[selectedMonth]} ${selectedYear}` : `Store Orders Sold in ${MONTH_NAMES[selectedMonth]} ${selectedYear}`}
            </h3>
            <p>
              {isAr 
                ? 'كل عنصر مباع مع سعر بيعه وسعر تكلفته الحقيقي لحساب الربح الصافي بدقة' 
                : 'Every sold element with its selling price vs real cost price to show exact profit earned'}
            </p>
          </div>
          <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            {ordersDetails.length} {isAr ? 'طلب' : 'orders'}
          </span>
        </div>

        {ordersDetails.length > 0 ? (
          <div className="income-table-wrap">
            <table className="income-table">
              <thead>
                <tr>
                  <th>{isAr ? 'رقم الطلب' : 'Order #'}</th>
                  <th>{isAr ? 'التاريخ' : 'Date'}</th>
                  <th>{isAr ? 'العميل' : 'Client'}</th>
                  <th>{isAr ? 'عدد القطع' : 'Items Qty'}</th>
                  <th>{isAr ? 'إجمالي البيع' : 'Store Selling Total'}</th>
                  <th>{isAr ? 'سعر التكلفة الحقيقي' : 'Real Cost Price'}</th>
                  <th>{isAr ? 'صافي الربح' : 'Clear Profit'}</th>
                </tr>
              </thead>
              <tbody>
                {ordersDetails.map(ord => (
                  <tr key={ord.id}>
                    <td style={{ fontFamily: 'monospace', fontWeight: 700, color: '#38bdf8' }}>
                      {ord.orderNumber}
                    </td>
                    <td>{new Date(ord.date).toLocaleDateString()}</td>
                    <td>{ord.customerName || (isAr ? 'عميل' : 'Customer')}</td>
                    <td>{ord.itemsCount}</td>
                    <td style={{ fontWeight: 700 }}>{ord.revenue.toFixed(2)} {isAr ? 'ج.م' : 'EGP'}</td>
                    <td style={{ color: '#facc15' }}>{ord.cost.toFixed(2)} {isAr ? 'ج.م' : 'EGP'}</td>
                    <td>
                      <span className={`profit-badge-pill ${ord.profit >= 0 ? 'positive' : 'negative'}`}>
                        {ord.profit >= 0 ? '+' : ''}{ord.profit.toFixed(2)} {isAr ? 'ج.م' : 'EGP'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div style={{ textAlign: 'center', padding: '30px 10px', color: 'var(--text-muted)' }}>
            {isAr ? `لا توجد طلبات متجر مسجلة في شهر ${MONTH_NAMES_AR[selectedMonth]} ${selectedYear}.` : `No store orders placed in ${MONTH_NAMES[selectedMonth]} ${selectedYear}.`}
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
                {isAr ? `طلبات المشاريع الخاصة (${MONTH_NAMES_AR[selectedMonth]} ${selectedYear})` : `Custom Project Orders (${MONTH_NAMES[selectedMonth]} ${selectedYear})`}
              </h3>
              <p>
                {isAr 
                  ? 'الأرباح المحققة من مشاريع التخرج والهندسة الإلكترونية المخصصة' 
                  : 'Income earned from custom engineering graduation & hardware projects'}
              </p>
            </div>
            <span style={{ fontSize: '0.85rem', color: '#a855f7', fontWeight: 700 }}>
              +{projectsRevenue.toFixed(2)} {isAr ? 'ج.م' : 'EGP'}
            </span>
          </div>

          <div className="income-table-wrap">
            <table className="income-table">
              <thead>
                <tr>
                  <th>{isAr ? 'كود المشروع' : 'Project Code'}</th>
                  <th>{isAr ? 'اسم المشروع' : 'Project Name'}</th>
                  <th>{isAr ? 'العميل' : 'Client'}</th>
                  <th>{isAr ? 'السعر الكلي' : 'Total Price'}</th>
                  <th>{isAr ? 'تكلفة المكونات' : 'Components Cost'}</th>
                  <th>{isAr ? 'حصة المتجر (50%)' : 'Store Share (50%)'}</th>
                  <th>{isAr ? 'حصة الشركاء (50%) والمستفيدين' : 'Partner Share (50%) & Assignees'}</th>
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
                    <td style={{ fontWeight: 700, color: 'var(--volt-green)' }}>{pr.revenue.toFixed(2)} {isAr ? 'ج.م' : 'EGP'}</td>
                    <td style={{ color: '#facc15' }}>{pr.cost.toFixed(2)} {isAr ? 'ج.م' : 'EGP'}</td>
                    <td style={{ color: '#38bdf8', fontWeight: 700 }}>{pr.storeShare.toFixed(2)} {isAr ? 'ج.م' : 'EGP'}</td>
                    <td>
                      <div style={{ color: '#fb923c', fontWeight: 800 }}>
                        {pr.partnerShare.toFixed(2)} {isAr ? 'ج.م' : 'EGP'}
                      </div>
                      {pr.assignedPartners && pr.assignedPartners.length > 0 ? (
                        <div style={{ fontSize: '0.75rem', marginTop: '4px', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                          {pr.assignedPartners.map(ap => (
                            <span key={ap.id} style={{ 
                              background: 'rgba(251, 146, 60, 0.15)', 
                              color: '#fed7aa', 
                              padding: '2px 6px', 
                              borderRadius: '4px',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: '6px'
                            }}>
                              <span>{ap.name}:</span>
                              <strong>{pr.perPartnerShare.toFixed(2)} {isAr ? 'ج.م' : 'EGP'}</strong>
                            </span>
                          ))}
                        </div>
                      ) : (
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontStyle: 'italic', marginTop: '2px' }}>
                          {isAr ? '(لم يُحدد الشريك بعد)' : '(Unassigned)'}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
                {/* Totals row */}
                <tr style={{ borderTop: '2px solid rgba(168, 85, 247, 0.3)', fontWeight: 800 }}>
                  <td colSpan={3} style={{ textAlign: isAr ? 'right' : 'left', color: 'var(--text-muted)' }}>{isAr ? 'الإجمالي' : 'Total'}</td>
                  <td style={{ color: 'var(--volt-green)' }}>{projectsRevenue.toFixed(2)} {isAr ? 'ج.م' : 'EGP'}</td>
                  <td style={{ color: '#facc15' }}>{projectsCost.toFixed(2)} {isAr ? 'ج.م' : 'EGP'}</td>
                  <td style={{ color: '#38bdf8' }}>{projectsStoreShare.toFixed(2)} {isAr ? 'ج.م' : 'EGP'}</td>
                  <td style={{ color: '#fb923c' }}>{projectsPartnerShare.toFixed(2)} {isAr ? 'ج.م' : 'EGP'}</td>
                </tr>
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
                {isAr ? `المصاريف المسجلة في ${MONTH_NAMES_AR[selectedMonth]} ${selectedYear}` : `Expenses Logged in ${MONTH_NAMES[selectedMonth]} ${selectedYear}`}
              </h3>
              <p>
                {isAr 
                  ? 'المبالغ التي دفعها الشركاء لشراء البضائع، التغليف، الأدوات أو الشحن' 
                  : 'Amounts paid by partners for stock, packaging, tools, or shipping'}
              </p>
            </div>
            <span style={{ fontSize: '0.85rem', color: '#ef4444', fontWeight: 700 }}>
              {isAr ? 'الإجمالي: ' : 'Total: '}{totalExpenses.toFixed(2)} {isAr ? 'ج.م' : 'EGP'}
            </span>
          </div>

          <div className="income-table-wrap">
            <table className="income-table">
              <thead>
                <tr>
                  <th>{isAr ? 'التاريخ' : 'Date'}</th>
                  <th>{isAr ? 'من دفع؟' : 'Paid By'}</th>
                  <th>{isAr ? 'الفئة' : 'Category'}</th>
                  <th>{isAr ? 'البيان / الوصف' : 'Description'}</th>
                  <th>{isAr ? 'المبلغ' : 'Amount'}</th>
                  <th>{isAr ? 'إجراء' : 'Action'}</th>
                </tr>
              </thead>
              <tbody>
                {monthExpenses.map(exp => (
                  <tr key={exp.id}>
                    <td>{exp.date}</td>
                    <td style={{ fontWeight: 700, color: '#c084fc' }}>{exp.partnerName}</td>
                    <td>
                      <span style={{ background: 'rgba(255, 255, 255, 0.08)', padding: '2px 8px', borderRadius: '4px', fontSize: '0.78rem' }}>
                        {getCategoryLabel(exp.category)}
                      </span>
                    </td>
                    <td>{exp.description || (isAr ? 'بدون بيان' : 'N/A')}</td>
                    <td style={{ fontWeight: 700, color: '#ef4444' }}>{Number(exp.amount).toFixed(2)} {isAr ? 'ج.م' : 'EGP'}</td>
                    <td>
                      <button 
                        className="btn-icon delete" 
                        onClick={() => handleDeleteExpense(exp.id)}
                        title={isAr ? 'حذف المصروف' : 'Delete expense'}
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
          <div className="modal-content" style={{ maxWidth: '480px' }} dir={isAr ? 'rtl' : 'ltr'}>
            <div className="modal-header">
              <h3>{editingPartner ? (isAr ? 'تعديل بيانات الشريك' : 'Edit Partner Details') : (isAr ? 'إضافة شريك جديد' : 'Add New Partner')}</h3>
              <button className="btn-icon" onClick={() => setIsPartnerModalOpen(false)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSavePartner} style={{ display: 'flex', flexDirection: 'column', gap: '14px', marginTop: '16px' }}>
              <div className="form-group">
                <label className="form-label">{isAr ? 'اسم الشريك *' : 'Partner Name *'}</label>
                <input 
                  type="text"
                  className="form-input"
                  value={partnerForm.name}
                  onChange={(e) => setPartnerForm(prev => ({ ...prev, name: e.target.value }))}
                  placeholder={isAr ? 'مثال: محمد زناتي' : 'e.g. Mohamed Zanaty'}
                  required
                />
              </div>

              <div className="form-row">
                <div className="form-group flex-1">
                  <label className="form-label">{isAr ? 'رأس المال المودع (ج.م)' : 'Initial Capital (EGP)'}</label>
                  <input 
                    type="number"
                    step="0.01"
                    min="0"
                    className="form-input"
                    value={partnerForm.initialCapital}
                    onChange={(e) => setPartnerForm(prev => ({ ...prev, initialCapital: e.target.value }))}
                    placeholder="15000"
                  />
                </div>

                <div className="form-group flex-1">
                  <label className="form-label">{isAr ? 'نسبة الأرباح (%) *' : 'Profit Share (%) *'}</label>
                  <input 
                    type="number"
                    step="0.1"
                    min="0"
                    max="100"
                    className="form-input"
                    value={partnerForm.profitSharePercent}
                    onChange={(e) => setPartnerForm(prev => ({ ...prev, profitSharePercent: e.target.value }))}
                    placeholder="50"
                    required
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">{isAr ? 'رقم الهاتف (اختياري)' : 'Phone Number (Optional)'}</label>
                <input 
                  type="tel"
                  className="form-input"
                  value={partnerForm.phone}
                  onChange={(e) => setPartnerForm(prev => ({ ...prev, phone: e.target.value }))}
                  placeholder="010xxxxxxxx"
                />
              </div>

              <div className="form-group">
                <label className="form-label">{isAr ? 'الدور / ملاحظات (اختياري)' : 'Role / Notes (Optional)'}</label>
                <input 
                  type="text"
                  className="form-input"
                  value={partnerForm.notes}
                  onChange={(e) => setPartnerForm(prev => ({ ...prev, notes: e.target.value }))}
                  placeholder={isAr ? 'مثال: مسؤول الهاردوير / شريك مؤسس' : 'e.g. Hardware Lead / Co-founder'}
                />
              </div>

              <div className="modal-actions" style={{ marginTop: '14px' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setIsPartnerModalOpen(false)}>
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
                <button type="submit" className="btn btn-primary" style={{ background: '#a855f7', borderColor: '#a855f7' }}>
                  {isAr ? 'حفظ بيانات الشريك' : 'Save Partner'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: RECORD EXPENSE */}
      {isExpenseModalOpen && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '480px' }} dir={isAr ? 'rtl' : 'ltr'}>
            <div className="modal-header">
              <h3>{isAr ? 'تسجيل ما دفعه أحد الشركاء' : 'Record What a Partner Paid'}</h3>
              <button className="btn-icon" onClick={() => setIsExpenseModalOpen(false)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveExpense} style={{ display: 'flex', flexDirection: 'column', gap: '14px', marginTop: '16px' }}>
              <div className="form-group">
                <label className="form-label">{isAr ? 'من دفع المبلغ؟ *' : 'Who Paid? *'}</label>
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
                  <label className="form-label">{isAr ? 'المبلغ المدفوع (ج.م) *' : 'Amount Paid (EGP) *'}</label>
                  <input 
                    type="number"
                    step="0.01"
                    min="1"
                    className="form-input"
                    value={expenseForm.amount}
                    onChange={(e) => setExpenseForm(prev => ({ ...prev, amount: e.target.value }))}
                    placeholder="2500"
                    required
                  />
                </div>

                <div className="form-group flex-1">
                  <label className="form-label">{isAr ? 'فئة المصروف' : 'Expense Category'}</label>
                  <select 
                    className="form-input"
                    value={expenseForm.category}
                    onChange={(e) => setExpenseForm(prev => ({ ...prev, category: e.target.value }))}
                  >
                    <option value="Inventory">{isAr ? 'بضاعة ومكونات' : 'Inventory / Components'}</option>
                    <option value="Equipment">{isAr ? 'أدوات ومعدات' : 'Tools & Hardware'}</option>
                    <option value="Shipping">{isAr ? 'تغليف وشحن' : 'Packaging & Delivery'}</option>
                    <option value="Marketing">{isAr ? 'تسويق وإعلانات' : 'Marketing / Ads'}</option>
                    <option value="Operational">{isAr ? 'مصاريف تشغيلية / أخرى' : 'Operational / Other'}</option>
                  </select>
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">{isAr ? 'التاريخ *' : 'Date *'}</label>
                <input 
                  type="date"
                  className="form-input"
                  value={expenseForm.date}
                  onChange={(e) => setExpenseForm(prev => ({ ...prev, date: e.target.value }))}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">{isAr ? 'البيان / تفاصيل المشتريات' : 'Description / Item Details'}</label>
                <input 
                  type="text"
                  className="form-input"
                  value={expenseForm.description}
                  onChange={(e) => setExpenseForm(prev => ({ ...prev, description: e.target.value }))}
                  placeholder={isAr ? 'مثال: شراء 100 شريحة ESP32' : 'e.g. Purchased 100x ESP32 chips'}
                />
              </div>

              <div className="modal-actions" style={{ marginTop: '14px' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setIsExpenseModalOpen(false)}>
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
                <button type="submit" className="btn btn-primary" style={{ background: '#38bdf8', borderColor: '#38bdf8', color: '#0d1117' }}>
                  {isAr ? 'حفظ حركة المصروف' : 'Save Expense Record'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
