import { useState, useEffect } from 'react';
import { useProducts } from '../context/ProductContext';
import { useOrders } from '../context/OrderContext';
import { useCategories } from '../context/CategoryContext';
import ProductForm from '../components/admin/ProductForm';
import OrderEditModal from '../components/admin/OrderEditModal';
import { Plus, Edit, Trash2, Package, Tag, AlertTriangle, Download, CheckCircle, Clock, RotateCcw, Trash, ChevronDown, ChevronUp, Phone, User, Calendar, ShoppingBag, Search, Check, X, Truck, Barcode as BarcodeIcon, FolderKanban, ExternalLink, MessageSquare, DollarSign, FileText, TrendingUp, Users, FileSpreadsheet, Link as LinkIcon } from 'lucide-react';
import Barcode from 'react-barcode';
import JsBarcode from 'jsbarcode';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { logoBase64 } from '../assets/logoBase64';
import { AmiriFont } from '../assets/AmiriFont';
import { smartSearch } from '../utils/search';
import { generateInvoicePDF, generateProjectInvoicePDF } from '../utils/generateInvoicePDF';
import {
  clampDiscountPercent,
  getItemRealCost,
  getOrderFinancials,
  getProjectMatchedCost,
  getProjectFinancials,
} from '../utils/costCalculator';
import IncomeTab from '../components/admin/IncomeTab';
import { useLanguage } from '../context/LanguageContext';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import './AdminDashboard.css';

function AdminDashboard() {
  const { isArabic, lang } = useLanguage();
  const isAr = Boolean(isArabic || lang === 'ar' || (typeof document !== 'undefined' && document.documentElement.dir === 'rtl'));
  const { products, stats, deleteProduct, updateProduct, deductStockForItems, restoreStockForItems } = useProducts();
  const { 
    orders, addOrder, updateOrderStatus, updateOrder, deleteOrder, deleteAllOrders, 
    projectOrders, updateProjectOrder, deleteProjectOrder,
    damiettaShippingFee, updateDamiettaShippingFee
  } = useOrders();
  const { categories, addCategory, updateCategory, deleteCategory } = useCategories();
  const [activeTab, setActiveTab] = useState('products');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [editingOrder, setEditingOrder] = useState(null);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [expandedOrders, setExpandedOrders] = useState({});
  const [orderSearch, setOrderSearch] = useState('');
  const [editingCategory, setEditingCategory] = useState(null);
  const [editCategoryName, setEditCategoryName] = useState('');
  const [isCompressing, setIsCompressing] = useState(false);
  const [compressionProgress, setCompressionProgress] = useState('');
  const [isGeneratingSKUs, setIsGeneratingSKUs] = useState(false);
  const [productSearch, setProductSearch] = useState('');
  const [adminDamiettaFee, setAdminDamiettaFee] = useState(damiettaShippingFee || 40);
  const [projectSearch, setProjectSearch] = useState('');
  const [projectStatusFilter, setProjectStatusFilter] = useState('all');
  const [pricingInputs, setPricingInputs] = useState({});
  const [costInputs, setCostInputs] = useState({});
  const [storeShareInputs, setStoreShareInputs] = useState({});
  const [projectLinkedOrders, setProjectLinkedOrders] = useState({});
  const [projectDiscountInputs, setProjectDiscountInputs] = useState({});
  const [orderDiscountInputs, setOrderDiscountInputs] = useState({});
  const [partnerSelections, setPartnerSelections] = useState({});
  const [partnersList, setPartnersList] = useState([]);

  useEffect(() => {
    try {
      const unsub = onSnapshot(doc(db, 'settings', 'partners'), (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          if (Array.isArray(data.partnersList) && data.partnersList.length > 0) {
            setPartnersList(data.partnersList);
          }
        }
      }, (err) => {
        console.error("Error subscribing to partners:", err);
      });
      return () => unsub();
    } catch (e) {
      console.error("Failed to setup partners listener", e);
    }
  }, []);

  const effectivePartners = partnersList.length > 0 ? partnersList : [
    { id: 'partner_1', name: isAr ? 'الشريك 1' : 'Partner 1' },
    { id: 'partner_2', name: isAr ? 'الشريك 2' : 'Partner 2' }
  ];

  const handleTogglePartner = async (projectId, partnerId, currentAssigned = []) => {
    const existing = partnerSelections[projectId] !== undefined 
      ? partnerSelections[projectId] 
      : (currentAssigned || []);
    
    let updated;
    if (existing.includes(partnerId)) {
      updated = existing.filter(id => id !== partnerId);
    } else {
      updated = [...existing, partnerId];
    }
    
    setPartnerSelections(prev => ({ ...prev, [projectId]: updated }));

    try {
      await updateProjectOrder(projectId, { assignedPartnerIds: updated });
    } catch (err) {
      console.error("Failed to update assigned partners:", err);
    }
  };

  useEffect(() => {
    if (damiettaShippingFee !== undefined) setAdminDamiettaFee(damiettaShippingFee);
  }, [damiettaShippingFee]);

  const compressBase64Image = (base64Str) => {
    return new Promise((resolve) => {
      // Compress if it's a data URL larger than ~200KB
      if (!base64Str || !base64Str.startsWith('data:image') || base64Str.length < 200000) {
        resolve(base64Str);
        return;
      }
      
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;
        const maxDimension = 800;

        if (width > height && width > maxDimension) {
          height = Math.round((height * maxDimension) / width);
          width = maxDimension;
        } else if (height > maxDimension) {
          width = Math.round((width * maxDimension) / height);
          height = maxDimension;
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/webp', 0.7));
      };
      img.onerror = () => resolve(base64Str);
      img.src = base64Str;
    });
  };

  const handleFixOldImages = async () => {
    if (!window.confirm('This will automatically compress all large images in your database to make your website load instantly. Continue?')) return;
    setIsCompressing(true);
    let fixedCount = 0;

    for (let i = 0; i < products.length; i++) {
      const product = products[i];
      setCompressionProgress(`Compressing product ${i + 1} of ${products.length}...`);
      
      let needsUpdate = false;
      const updates = {};

      if (product.imageUrl && product.imageUrl.length > 200000) {
        updates.imageUrl = await compressBase64Image(product.imageUrl);
        needsUpdate = true;
      }

      if (product.galleryImages && product.galleryImages.length > 0) {
        const newGallery = [];
        for (const img of product.galleryImages) {
          if (img.length > 200000) {
            newGallery.push(await compressBase64Image(img));
            needsUpdate = true;
          } else {
            newGallery.push(img);
          }
        }
        if (needsUpdate) updates.galleryImages = newGallery;
      }

      if (needsUpdate) {
        try {
          await updateProduct(product.id, updates);
          fixedCount++;
        } catch(e) {
          console.error("Error updating product image size", e);
        }
      }
    }
    
    setCompressionProgress('');
    setIsCompressing(false);
    alert(`Complete! Compressed images for ${fixedCount} products. Your website should load instantly now.`);
  };

  const handleGenerateSKUs = async () => {
    if (!window.confirm("This will automatically generate a unique 8-digit numeric barcode (SKU) for any product that doesn't have one yet. Continue?")) return;
    setIsGeneratingSKUs(true);
    let updatedCount = 0;

    for (const product of products) {
      if (!product.sku) {
        const generatedSku = Math.floor(10000000 + Math.random() * 90000000).toString();
        try {
          await updateProduct(product.id, { sku: generatedSku });
          updatedCount++;
        } catch(e) {
          console.error("Error generating SKU", e);
        }
      }
    }
    
    setIsGeneratingSKUs(false);
    alert(`Complete! Generated barcodes for ${updatedCount} products.`);
  };

  const handleAddCategory = async () => {
    if (!newCategoryName.trim()) return;
    await addCategory(newCategoryName);
    setNewCategoryName('');
  };

  const handleStartEditCategory = (cat) => {
    setEditingCategory(cat);
    setEditCategoryName(cat);
  };

  const handleSaveCategory = async () => {
    if (!editCategoryName.trim() || !editingCategory) return;
    try {
      await updateCategory(editingCategory, editCategoryName);
    } catch (e) {
      alert('Failed to rename category.');
    }
    setEditingCategory(null);
    setEditCategoryName('');
  };

  const handleCancelEditCategory = () => {
    setEditingCategory(null);
    setEditCategoryName('');
  };

  const handleStatusChange = async (order, newStatus) => {
    try {
      if (newStatus === 'Cancelled') {
        if (!order.stockRestored) {
          await restoreStockForItems(order.items);
        }
        await updateOrder(order.id, {
          status: 'Cancelled',
          stockRestored: true,
          stockDeducted: false
        });
      } else if (order.status === 'Cancelled' && newStatus !== 'Cancelled') {
        if (order.stockRestored || !order.stockDeducted) {
          await deductStockForItems(order.items);
        }
        await updateOrder(order.id, {
          status: newStatus,
          stockDeducted: true,
          stockRestored: false
        });
      } else if (newStatus === 'Delivered' && order.status !== 'Delivered' && order.status !== 'Completed') {
        if (!order.stockDeducted) {
          await deductStockForItems(order.items);
        }
        await updateOrder(order.id, {
          status: 'Delivered',
          stockDeducted: true,
          stockRestored: false
        });
      } else {
        await updateOrderStatus(order.id, newStatus);
      }
    } catch (err) {
      console.error("Failed to update status:", err);
      alert("Failed to update order status.");
    }
  };

  const handleCompleteOrder = async (order) => {
    try {
      if (!order.stockDeducted) {
        await deductStockForItems(order.items);
      }
      await updateOrder(order.id, {
        status: 'Delivered',
        stockDeducted: true,
        stockRestored: false
      });
    } catch (error) {
      console.error("Failed to complete order:", error);
      alert("Failed to complete order.");
    }
  };

  const handleSaveOrderFromModal = async (originalOrder, updatedData, newItems) => {
    try {
      if (originalOrder.isNew || !originalOrder.id) {
        await addOrder(updatedData);
        if (updatedData.status !== 'Cancelled') {
          await deductStockForItems(newItems);
        }
        setEditingOrder(null);
        alert(isAr ? "تم إنشاء الطلب بنجاح!" : "Order created successfully!");
        return;
      }

      const wasCancelled = originalOrder.status === 'Cancelled';
      const isNowCancelled = updatedData.status === 'Cancelled';

      if (!wasCancelled && isNowCancelled) {
        if (originalOrder.stockDeducted !== false && !originalOrder.stockRestored) {
          await restoreStockForItems(originalOrder.items);
        }
        updatedData.stockRestored = true;
        updatedData.stockDeducted = false;
      } else if (wasCancelled && !isNowCancelled) {
        await deductStockForItems(newItems);
        updatedData.stockDeducted = true;
        updatedData.stockRestored = false;
      } else if (!isNowCancelled) {
        // Compare original items and new items to adjust stock deltas
        for (const oldItem of (originalOrder.items || [])) {
          const matchingNew = newItems.find(ni => ni.id === oldItem.id && ni.selectedVariant === oldItem.selectedVariant);
          if (!matchingNew) {
            await restoreStockForItems([oldItem]);
          } else if (matchingNew.quantity < oldItem.quantity) {
            const diff = oldItem.quantity - matchingNew.quantity;
            await restoreStockForItems([{ ...oldItem, quantity: diff }]);
          } else if (matchingNew.quantity > oldItem.quantity) {
            const diff = matchingNew.quantity - oldItem.quantity;
            await deductStockForItems([{ ...matchingNew, quantity: diff }]);
          }
        }
        for (const newItem of newItems) {
          const matchedOld = (originalOrder.items || []).find(oi => oi.id === newItem.id && oi.selectedVariant === newItem.selectedVariant);
          if (!matchedOld) {
            await deductStockForItems([newItem]);
          }
        }
        updatedData.stockDeducted = true;
        updatedData.stockRestored = false;
      }

      await updateOrder(originalOrder.id, updatedData);
      setEditingOrder(null);
      alert(isAr ? "تم تعديل الطلب بنجاح!" : "Order updated successfully!");
    } catch (err) {
      console.error("Failed to update order:", err);
      alert(isAr ? "فشل حفظ تعديلات الطلب." : "Failed to save order changes.");
    }
  };

  // Excel Export for All Products / Components
  const handleExportProductsExcel = () => {
    if (!products || products.length === 0) {
      alert(isAr ? 'لا توجد مكونات لتصديرها!' : 'No components to export!');
      return;
    }

    const fileName = `Voltech_Components_Inventory_${new Date().toISOString().split('T')[0]}.xlsx`;
    const wb = XLSX.utils.book_new();

    const headers = [
      isAr ? 'كود الصنف (SKU)' : 'SKU',
      isAr ? 'اسم المكون' : 'Component Name',
      isAr ? 'القسم' : 'Category',
      isAr ? 'سعر التكلفة (ج.م)' : 'Cost Price (EGP)',
      isAr ? 'سعر البيع (ج.م)' : 'Selling Price (EGP)',
      isAr ? 'المخزون المتوفر' : 'Stock',
      isAr ? 'حالة التوفر' : 'Stock Status',
      isAr ? 'إجمالي قيمة المخزون بالتكلفة (ج.م)' : 'Total Cost Value (EGP)',
      isAr ? 'إجمالي قيمة المخزون بالبيع (ج.م)' : 'Total Selling Value (EGP)',
      isAr ? 'عدد المتغيرات' : 'Variants Count',
      isAr ? 'الوصف' : 'Description'
    ];

    let totalStockCount = 0;
    let totalCostVal = 0;
    let totalSellVal = 0;

    const rows = products.map(p => {
      const cost = parseFloat(p.realPrice ?? p.costPrice ?? p.buyPrice ?? p.realCost) || 0;
      const price = parseFloat(p.currentPrice) || 0;
      const stock = parseInt(p.stock, 10) || 0;
      const costVal = stock * cost;
      const sellVal = stock * price;

      totalStockCount += stock;
      totalCostVal += costVal;
      totalSellVal += sellVal;

      const variantsCount = Array.isArray(p.variants) ? p.variants.length : 0;
      const stockStatus = stock > 0 ? (isAr ? 'متوفر' : 'In Stock') : (isAr ? 'نفذت الكمية' : 'Out of Stock');

      return [
        p.sku || 'N/A',
        p.name || '',
        p.category || (isAr ? 'عام' : 'General'),
        cost,
        price,
        stock,
        stockStatus,
        costVal,
        sellVal,
        variantsCount,
        p.description ? p.description.slice(0, 150) : ''
      ];
    });

    const summaryRow = [
      isAr ? 'الإجمالي العام' : 'GRAND TOTAL',
      isAr ? `${products.length} مكون` : `${products.length} components`,
      '',
      '',
      '',
      totalStockCount,
      '',
      totalCostVal,
      totalSellVal,
      '',
      ''
    ];

    const ws = XLSX.utils.aoa_to_sheet([
      [isAr ? `تقرير جرد ومخزون المكونات — شركة فولتك Voltech` : `Voltech Components & Inventory Report`],
      [isAr ? `تاريخ التقرير: ${new Date().toLocaleDateString(isAr ? 'ar-EG' : 'en-US')}` : `Report Date: ${new Date().toLocaleDateString()}`],
      [],
      headers,
      ...rows,
      [],
      summaryRow
    ]);

    ws['!cols'] = [
      { wch: 16 }, // SKU
      { wch: 36 }, // Name
      { wch: 18 }, // Category
      { wch: 18 }, // Cost
      { wch: 18 }, // Price
      { wch: 14 }, // Stock
      { wch: 14 }, // Status
      { wch: 22 }, // Cost Value
      { wch: 22 }, // Sell Value
      { wch: 14 }, // Variants
      { wch: 40 }  // Description
    ];

    XLSX.utils.book_append_sheet(wb, ws, isAr ? 'المكونات والمخزون' : 'Components Inventory');
    XLSX.writeFile(wb, fileName);
  };

  // Excel Export for All Orders
  const handleExportOrdersExcel = () => {
    if (!orders || orders.length === 0) {
      alert(isAr ? 'لا توجد طلبات لتصديرها!' : 'No orders to export!');
      return;
    }

    const fileName = `Voltech_Orders_Report_${new Date().toISOString().split('T')[0]}.xlsx`;
    const wb = XLSX.utils.book_new();

    const headers = [
      isAr ? 'رقم الطلب' : 'Order #',
      isAr ? 'تاريخ الطلب' : 'Order Date',
      isAr ? 'اسم العميل' : 'Customer Name',
      isAr ? 'رقم الهاتف' : 'Phone Number',
      isAr ? 'حالة الطلب' : 'Status',
      isAr ? 'طريقة التوصيل' : 'Delivery Type',
      isAr ? 'عنوان التوصيل' : 'Delivery Address',
      isAr ? 'طريقة الدفع' : 'Payment Method',
      isAr ? 'عدد الأصناف' : 'Items Count',
      isAr ? 'تفاصيل المكونات المطلوبة' : 'Items Details',
      isAr ? 'المجموع الفرعي (ج.م)' : 'Subtotal (EGP)',
      isAr ? 'مصاريف الشحن (ج.م)' : 'Shipping Fee (EGP)',
      isAr ? 'رسوم الدفع (ج.م)' : 'Payment Fee (EGP)',
      isAr ? 'إجمالي الطلب (ج.م)' : 'Total (EGP)',
      isAr ? 'ملاحظات / سبب الإلغاء' : 'Notes / Cancel Reason'
    ];

    let totalRevenue = 0;
    let totalItemsQuantity = 0;

    const rows = orders.map(o => {
      const orderNum = o.orderNumber || (o.id && o.id.slice(-6).toUpperCase()) || 'N/A';
      const orderDateStr = o.orderDate ? new Date(o.orderDate).toLocaleString(isAr ? 'ar-EG' : 'en-US') : (o.createdAt ? new Date(o.createdAt).toLocaleString(isAr ? 'ar-EG' : 'en-US') : '');
      const custName = o.customerName || (isAr ? 'غير محدد' : 'N/A');
      const custPhone = o.customerPhone || 'N/A';
      const st = o.status || 'Pending';
      const delType = o.isDelivery ? (o.deliveryZone || (isAr ? 'توصيل ديليفري' : 'Home Delivery')) : (isAr ? 'استلام من الفرع' : 'Store Pickup');
      const delAddr = o.isDelivery ? (o.deliveryLocation || '') : (isAr ? 'المتجر' : 'Store');
      const payMethod = o.paymentMethod === 'vodafone_cash' ? (isAr ? 'فودافون كاش' : 'Vodafone Cash') : (o.paymentMethod === 'instapay' ? 'InstaPay' : (isAr ? 'كاش عند الاستلام' : 'Cash'));

      const orderItems = Array.isArray(o.items) ? o.items : [];
      const itemsCount = orderItems.length;
      const itemsDetailStr = orderItems.map(it => `${it.name || it.productName || 'صنف'} (x${it.quantity || 1})${it.customSpecification ? ` [${it.customSpecification}]` : ''}`).join(' ، ');

      const subtotal = orderItems.reduce((sum, it) => sum + ((parseFloat(it.price) || 0) * (parseInt(it.quantity, 10) || 1)), 0);
      const deliveryFee = parseFloat(o.deliveryFee) || 0;
      const paymentFee = parseFloat(o.paymentFee) || 0;
      const total = parseFloat(o.total) || (subtotal + deliveryFee + paymentFee);

      totalRevenue += total;
      totalItemsQuantity += orderItems.reduce((s, it) => s + (parseInt(it.quantity, 10) || 1), 0);

      return [
        orderNum,
        orderDateStr,
        custName,
        custPhone,
        st,
        delType,
        delAddr,
        payMethod,
        itemsCount,
        itemsDetailStr,
        subtotal,
        deliveryFee,
        paymentFee,
        total,
        o.cancelReason || o.notes || ''
      ];
    });

    const summaryRow = [
      isAr ? 'الإجمالي العام' : 'TOTALS',
      '',
      isAr ? `إجمالي الطلبات: ${orders.length}` : `Total Orders: ${orders.length}`,
      '',
      '',
      '',
      '',
      '',
      totalItemsQuantity,
      '',
      '',
      '',
      '',
      totalRevenue,
      ''
    ];

    const ws = XLSX.utils.aoa_to_sheet([
      [isAr ? `تقرير جميع طلبات المتجر — شركة فولتك Voltech` : `Voltech Store Orders Report`],
      [isAr ? `تاريخ التصدير: ${new Date().toLocaleDateString(isAr ? 'ar-EG' : 'en-US')}` : `Export Date: ${new Date().toLocaleDateString()}`],
      [],
      headers,
      ...rows,
      [],
      summaryRow
    ]);

    ws['!cols'] = [
      { wch: 16 }, // Order #
      { wch: 20 }, // Date
      { wch: 22 }, // Customer
      { wch: 16 }, // Phone
      { wch: 14 }, // Status
      { wch: 20 }, // Delivery
      { wch: 26 }, // Address
      { wch: 18 }, // Payment
      { wch: 12 }, // Items Count
      { wch: 45 }, // Items Details
      { wch: 18 }, // Subtotal
      { wch: 16 }, // Delivery Fee
      { wch: 16 }, // Payment Fee
      { wch: 18 }, // Total
      { wch: 25 }  // Reason
    ];

    XLSX.utils.book_append_sheet(wb, ws, isAr ? 'سجل الطلبات' : 'Orders History');
    XLSX.writeFile(wb, fileName);
  };

  const handleReturnedOrder = async (order) => {
    if (window.confirm(`Mark order from "${order.customerName}" as Returned? Items will be returned to stock.`)) {
      try {
        if (!order.stockRestored) {
          await restoreStockForItems(order.items);
        }
        await updateOrder(order.id, {
          status: 'Returned',
          stockRestored: true,
          stockDeducted: false
        });
      } catch (error) {
        console.error("Failed to update order:", error);
        alert("Failed to update order.");
      }
    }
  };

  const handleSetDeliveryFee = async (order) => {
    const currentFee = order.deliveryFee !== undefined ? order.deliveryFee : 40;
    const feeStr = window.prompt(`Set shipping fee for order #${order.orderNumber || order.id} (Customer: ${order.customerName}):`, currentFee.toString());
    if (feeStr === null) return;
    const fee = parseFloat(feeStr);
    if (isNaN(fee) || fee < 0) {
      alert("Please enter a valid number for the delivery fee.");
      return;
    }
    
    // Calculate new total: discounted items revenue + delivery fee + payment fee
    const { itemsRevenue } = getOrderFinancials(order, products);
    const paymentFeeVal = parseFloat(order.paymentFee) || 0;
    const newTotal = itemsRevenue + fee + paymentFeeVal;

    try {
      await updateOrder(order.id, { 
        deliveryFee: fee, 
        total: newTotal,
        shippingPending: false
      });
      alert(`Shipping fee updated to EGP ${fee}. New total amount: EGP ${newTotal.toFixed(2)}`);
    } catch (e) {
      console.error("Failed to update shipping fee", e);
      alert("Failed to update shipping fee.");
    }
  };

  const handleApplyOrderDiscount = async (order) => {
    const rawPct = orderDiscountInputs[order.id] !== undefined
      ? orderDiscountInputs[order.id]
      : (order.discountPercent || 0);
    const pct = clampDiscountPercent(rawPct);
    const itemsSubtotal = (order.items || []).reduce(
      (sum, item) => sum + ((parseFloat(item.price) || 0) * (parseInt(item.quantity, 10) || 1)),
      0
    );
    const discountAmount = Math.round(itemsSubtotal * (pct / 100) * 100) / 100;
    const discountedItemsTotal = Math.max(0, itemsSubtotal - discountAmount);
    const deliveryFeeVal = order.isDelivery ? (parseFloat(order.deliveryFee) || 0) : 0;
    const paymentFeeVal = parseFloat(order.paymentFee) || 0;
    const newTotal = Math.round((discountedItemsTotal + deliveryFeeVal + paymentFeeVal) * 100) / 100;

    try {
      await updateOrder(order.id, {
        discountPercent: pct,
        discountAmount,
        itemsSubtotal,
        total: newTotal,
      });
      alert(
        isAr
          ? (pct > 0 ? `تم تطبيق خصم ${pct}% على الطلب! الإجمالي الجديد: ${newTotal.toFixed(2)} ج.م` : `تم إلغاء الخصم. الإجمالي: ${newTotal.toFixed(2)} ج.م`)
          : (pct > 0 ? `Applied ${pct}% discount! New order total: EGP ${newTotal.toFixed(2)}` : `Discount cleared. Order total: EGP ${newTotal.toFixed(2)}`)
      );
    } catch (e) {
      console.error("Failed to apply order discount:", e);
      alert(isAr ? "فشل تحديث الخصم." : "Failed to apply discount.");
    }
  };

  const handleDeleteOrder = async (order) => {
    if (window.confirm(`Delete order from "${order.customerName}"? Any non-restored items will automatically return to stock.`)) {
      try {
        if (!order.stockRestored && order.status !== 'Cancelled') {
          await restoreStockForItems(order.items);
        }
        await deleteOrder(order.id);
      } catch (error) {
        console.error("Failed to delete order:", error);
        alert("Failed to delete order.");
      }
    }
  };

  const handleDeleteAllOrders = async () => {
    const confirmation = window.prompt(
      isAr 
        ? 'تحذير شديد الخطورة: سيتم حذف جميع الطلبات وسجل المبيعات نهائياً ولن يمكن استرجاعها!\n\nلتأكيد هذا الإجراء، يرجى كتابة "DELETE" بالإنجليزية في المربع أدناه:' 
        : 'CRITICAL WARNING: This will permanently delete ALL orders and sales history! This cannot be undone.\n\nTo confirm, please type "DELETE" in the box below:'
    );
    if (confirmation !== 'DELETE') {
      if (confirmation !== null) {
        alert(isAr ? 'تم إلغاء الحذف. لم يتطابق النص المدخل.' : 'Deletion cancelled. Confirmation text did not match.');
      }
      return;
    }

    try {
      for (const order of orders) {
        if (!order.stockRestored && order.status !== 'Cancelled') {
          await restoreStockForItems(order.items);
        }
      }
      await deleteAllOrders();
    } catch (error) {
      console.error("Failed to delete all orders:", error);
      alert("Failed to delete all orders.");
    }
  };

  const toggleOrderExpand = (orderId) => {
    setExpandedOrders(prev => ({ ...prev, [orderId]: !prev[orderId] }));
  };

  const handleEdit = (product) => {
    setEditingProduct(product);
    setIsFormOpen(true);
  };

  const handleAddNew = () => {
    setEditingProduct(null);
    setIsFormOpen(true);
  };

  const handleDelete = (id) => {
    if (window.confirm('Are you sure you want to delete this product?')) {
      deleteProduct(id);
    }
  };

  const generatePDF = (order) => {
    const doc = new jsPDF();
    doc.addFileToVFS('Amiri-Regular.ttf', AmiriFont);
    doc.addFont('Amiri-Regular.ttf', 'Amiri', 'normal', 'Identity-H');
    doc.addFont('Amiri-Regular.ttf', 'Amiri', 'bold', 'Identity-H');
    
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const green = [126, 200, 67];
    const darkBg = [18, 18, 22];
    const lightGray = [245, 245, 247];
    const medGray = [200, 200, 200];
    
    // ===== TOP HEADER BAR =====
    doc.setFillColor(...darkBg);
    doc.rect(0, 0, pageWidth, 42, 'F');
    
    // Green accent line under header
    doc.setFillColor(...green);
    doc.rect(0, 42, pageWidth, 2, 'F');
    
    // Logo in header (left side)
    doc.addImage(logoBase64, 'PNG', 12, 4, 34, 34);
    
    // Company name in header
    doc.setFontSize(20);
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.text('VOLTECH', 50, 20);
    doc.setFontSize(9);
    doc.setTextColor(...green);
    doc.setFont('helvetica', 'normal');
    doc.text('ELECTRONICS STORE', 50, 28);
    
    // Invoice label (right side)
    const orderNum = order.orderNumber || ('VT-' + order.id.slice(-6).toUpperCase());
    doc.setFontSize(22);
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.text('INVOICE', pageWidth - 14, 22, { align: 'right' });
    doc.setFontSize(10);
    doc.setTextColor(...green);
    doc.setFont('helvetica', 'bold');
    doc.text(`#${orderNum}`, pageWidth - 14, 30, { align: 'right' });

    // ===== ORDER INFO SECTION =====
    const infoY = 52;
    
    // Left column - Customer info
    doc.setFillColor(...lightGray);
    doc.roundedRect(14, infoY, (pageWidth - 36) / 2, 44, 3, 3, 'F');
    
    doc.setFontSize(8);
    doc.setTextColor(130, 130, 130);
    doc.setFont('helvetica', 'bold');
    doc.text('CUSTOMER DETAILS', 20, infoY + 10);
    
    doc.setFontSize(11);
    doc.setTextColor(30, 30, 30);
    doc.setFont('Amiri', 'bold');
    doc.text(doc.processArabic(order.customerName || ''), 20, infoY + 19);
    
    doc.setFontSize(9);
    doc.setTextColor(80, 80, 80);
    doc.setFont('helvetica', 'normal');
    doc.text(order.customerPhone, 20, infoY + 27);
    
    // Status pill
    const statusColors = {
      'Pending': [245, 200, 66],
      'Completed': green,
      'Returned': [249, 115, 22]
    };
    const statusColor = statusColors[order.status] || green;
    doc.setFillColor(...statusColor);
    const statusWidth = doc.getTextWidth(order.status) + 12;
    doc.roundedRect(20, infoY + 31, statusWidth, 8, 4, 4, 'F');
    doc.setFontSize(7);
    doc.setTextColor(order.status === 'Pending' ? 30 : 255, order.status === 'Pending' ? 30 : 255, order.status === 'Pending' ? 30 : 255);
    doc.setFont('helvetica', 'bold');
    doc.text(order.status.toUpperCase(), 26, infoY + 36.5);
    
    // Right column - Order info
    const rightX = 14 + (pageWidth - 36) / 2 + 8;
    doc.setFillColor(...lightGray);
    doc.roundedRect(rightX, infoY, (pageWidth - 36) / 2, 44, 3, 3, 'F');
    
    doc.setFontSize(8);
    doc.setTextColor(130, 130, 130);
    doc.setFont('helvetica', 'bold');
    doc.text('ORDER DETAILS', rightX + 6, infoY + 10);
    
    doc.setFontSize(9);
    doc.setTextColor(80, 80, 80);
    doc.setFont('helvetica', 'normal');
    doc.text(`Date: ${new Date(order.orderDate).toLocaleDateString()}`, rightX + 6, infoY + 18);
    doc.text(`Time: ${new Date(order.orderDate).toLocaleTimeString()}`, rightX + 6, infoY + 24);
    doc.text(`Items: ${order.items.length}`, rightX + 6, infoY + 30);
    doc.setFont('helvetica', 'bold');
    doc.text(order.isDelivery ? 'Delivery:' : 'Type:', rightX + 6, infoY + 38);
    doc.setFont('helvetica', 'normal');
    
    // Split long address strings for PDF
    const addressText = order.isDelivery ? (order.deliveryLocation || 'New Damietta') : 'Store Pickup';
    doc.setFont('Amiri', 'normal');
    const splitAddress = doc.splitTextToSize(doc.processArabic(addressText), (pageWidth - 36) / 2 - 12);
    doc.text(splitAddress, rightX + 6, infoY + 44);
    
    // ===== ITEMS TABLE =====
    const tableData = order.items.map((item, idx) => [
      (idx + 1).toString(),
      doc.processArabic(item.customSpecification ? `${item.name} [${item.customSpecification}]` : (item.name || '')),
      item.quantity.toString(),
      `EGP ${item.price.toFixed(2)}`,
      `EGP ${(item.price * item.quantity).toFixed(2)}`
    ]);

    autoTable(doc, {
      startY: infoY + 52,
      head: [['#', 'Product', 'Qty', 'Unit Price', 'Total']],
      body: tableData,
      theme: 'plain',
      headStyles: { 
        fillColor: [...darkBg], 
        textColor: [...green],
        fontSize: 9,
        fontStyle: 'bold',
        cellPadding: 6,
        halign: 'left'
      },
      bodyStyles: {
        fontSize: 9,
        cellPadding: 6,
        textColor: [40, 40, 40],
        font: 'Amiri'
      },
      alternateRowStyles: {
        fillColor: [250, 250, 252]
      },
      columnStyles: {
        0: { cellWidth: 14, halign: 'center', fontStyle: 'bold', textColor: [...green] },
        1: { cellWidth: 'auto' },
        2: { cellWidth: 20, halign: 'center' },
        3: { cellWidth: 36, halign: 'right' },
        4: { cellWidth: 36, halign: 'right', fontStyle: 'bold' }
      },
      styles: {
        lineWidth: 0,
        overflow: 'linebreak'
      },
      didDrawPage: () => {},
      margin: { left: 14, right: 14 }
    });
    
    // ===== TOTAL BOX =====
    const finalY = doc.lastAutoTable.finalY || 150;
    
    // Subtle line
    doc.setDrawColor(...medGray);
    doc.setLineWidth(0.3);
    doc.line(14, finalY + 4, pageWidth - 14, finalY + 4);
    
    let currentY = finalY + 14;
    
    doc.setFontSize(9);
    doc.setTextColor(100, 100, 100);
    doc.setFont('helvetica', 'normal');
    
    // Subtotal & Delivery Fee rows
    if (order.deliveryFee !== undefined) {
      const itemsTotal = order.items.reduce((sum, item) => sum + (item.price * item.quantity), 0);
      doc.text('Subtotal:', pageWidth - 80, currentY);
      doc.text(`EGP ${itemsTotal.toFixed(2)}`, pageWidth - 14, currentY, { align: 'right' });
      currentY += 8;
      doc.text('Delivery Fee:', pageWidth - 80, currentY);
      doc.text(`EGP ${order.deliveryFee.toFixed(2)}`, pageWidth - 14, currentY, { align: 'right' });
      currentY += 8;
    } else {
      doc.text('Subtotal:', pageWidth - 80, currentY);
      doc.text(`EGP ${order.total.toFixed(2)}`, pageWidth - 14, currentY, { align: 'right' });
      currentY += 8;
    }
    
    // Total highlight box
    doc.setFillColor(...green);
    doc.roundedRect(pageWidth - 100, currentY, 86, 16, 3, 3, 'F');
    doc.setFontSize(12);
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.text('TOTAL', pageWidth - 94, currentY + 10.5);
    doc.text(`EGP ${order.total.toFixed(2)}`, pageWidth - 18, currentY + 10.5, { align: 'right' });
    
    // ===== FOOTER =====
    const footerY = pageHeight - 30;
    
    // Footer line
    doc.setDrawColor(...medGray);
    doc.setLineWidth(0.3);
    doc.line(14, footerY, pageWidth - 14, footerY);
    
    // Thank you message
    doc.setFontSize(10);
    doc.setTextColor(...green);
    doc.setFont('helvetica', 'bold');
    doc.text('Thank you for shopping with Voltech!', 14, footerY + 10);
    
    doc.setFontSize(7);
    doc.setTextColor(160, 160, 160);
    doc.setFont('helvetica', 'normal');
    doc.text('Voltech Electronics Store  •  Your trusted electronics partner', 14, footerY + 18);
    doc.text(`Generated on ${new Date().toLocaleString()}`, pageWidth - 14, footerY + 18, { align: 'right' });
    
    const orderNum2 = order.orderNumber || ('VT-' + order.id.slice(-6).toUpperCase());
    const orderDateStr = new Date(order.orderDate).toLocaleDateString('en-GB').replace(/\//g, '-');
    doc.save(`Voltech_${orderNum2}_${orderDateStr}.pdf`);
  };

  const generateBarcodesPDF = (order) => {
    const doc = new jsPDF();
    doc.addFileToVFS('Amiri-Regular.ttf', AmiriFont);
    doc.addFont('Amiri-Regular.ttf', 'Amiri', 'normal', 'Identity-H');
    doc.addFont('Amiri-Regular.ttf', 'Amiri', 'bold', 'Identity-H');
    const pageWidth = doc.internal.pageSize.getWidth();
    let yPos = 20;

    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    doc.text(`Pick List - Order #${order.orderNumber || order.id.slice(-6).toUpperCase()}`, pageWidth / 2, yPos, { align: 'center' });
    yPos += 15;

    order.items.forEach((item) => {
      if (yPos > 260) {
        doc.addPage();
        yPos = 20;
      }

      doc.setFontSize(12);
      doc.setFont('Amiri', 'bold');
      const itemTitleText = item.customSpecification ? `${item.name} [${item.customSpecification}]` : (item.name || '');
      doc.text(`${item.quantity}x ${doc.processArabic(itemTitleText)}`, 14, yPos);
      yPos += 8;

      if (item.sku && item.sku !== 'N/A') {
        try {
          const canvas = document.createElement('canvas');
          JsBarcode(canvas, item.sku, { format: "CODE128", displayValue: true, fontSize: 16, height: 50, margin: 0 });
          const barcodeDataUrl = canvas.toDataURL("image/png");
          // Add image: scale to approx 60x20
          doc.addImage(barcodeDataUrl, 'PNG', 14, yPos, 60, 20);
          yPos += 28;
        } catch (e) {
          console.error("Barcode generation failed for PDF", e);
          doc.setFont('helvetica', 'normal');
          doc.text(`SKU: ${item.sku}`, 14, yPos);
          yPos += 10;
        }
      } else {
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(150, 150, 150);
        doc.text("No Barcode Assigned", 14, yPos);
        doc.setTextColor(0, 0, 0);
        yPos += 10;
      }
      
      // Divider
      doc.setDrawColor(220, 220, 220);
      doc.line(14, yPos, pageWidth - 14, yPos);
      yPos += 10;
    });

    const orderNum2 = order.orderNumber || ('VT-' + order.id.slice(-6).toUpperCase());
    doc.save(`Voltech_PickList_${orderNum2}.pdf`);
  };

  const pendingOrdersCount = orders ? orders.filter(o => o.status === 'Pending').length : 0;
  const pendingProjectsCount = projectOrders ? projectOrders.filter(p => p.status === 'Under Review' || p.pricePending || !p.price).length : 0;

  const filteredProjectOrders = (projectOrders || []).filter(p => {
    const matchesFilter = projectStatusFilter === 'all' || p.status === projectStatusFilter;
    if (!matchesFilter) return false;
    if (!projectSearch.trim()) return true;
    const query = projectSearch.toLowerCase();
    return (
      (p.projectName && p.projectName.toLowerCase().includes(query)) ||
      (p.projectNumber && p.projectNumber.toLowerCase().includes(query)) ||
      (p.customerName && p.customerName.toLowerCase().includes(query)) ||
      (p.customerPhone && p.customerPhone.includes(query)) ||
      (p.description && p.description.toLowerCase().includes(query))
    );
  });

  // Filter products by smart search
  const filteredProductsForAdmin = products.filter(p => smartSearch(p.name, productSearch));

  // Group products by category
  const productsByCategory = {};
  filteredProductsForAdmin.forEach(product => {
    const cat = product.category || 'Uncategorized';
    if (!productsByCategory[cat]) {
      productsByCategory[cat] = [];
    }
    productsByCategory[cat].push(product);
  });

  const inStockProducts = filteredProductsForAdmin.filter(p => p.stock > 0);
  const outOfStockProducts = filteredProductsForAdmin.filter(p => p.stock === 0);

  return (
    <div className="admin-dashboard container" dir={isAr ? 'rtl' : 'ltr'}>
      <div className="dashboard-header">
        <div>
          <h1 className="section-title">{isAr ? 'لوحة تحكم الإدارة' : 'Dashboard'}</h1>
          <p className="section-subtitle">
            {isAr ? 'إدارة المخزون، الطلبات، المشاريع، والأرباح المالية' : 'Manage your store inventory, orders, projects, and income'}
          </p>
        </div>
        {activeTab === 'products' && (
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button 
              className="btn btn-secondary" 
              onClick={handleExportProductsExcel}
              style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'rgba(34, 197, 94, 0.15)', borderColor: 'rgba(34, 197, 94, 0.4)', color: '#4ade80' }}
              title={isAr ? 'تصدير جدول إكسيل كامل لجميع المكونات' : 'Export all components to Excel'}
            >
              <FileSpreadsheet size={18} />
              {isAr ? 'تصدير المكونات (Excel)' : 'Export Components (Excel)'}
            </button>
            <button className="btn btn-secondary" onClick={handleGenerateSKUs} disabled={isGeneratingSKUs}>
              <BarcodeIcon size={18} />
              {isGeneratingSKUs ? (isAr ? 'جاري التوليد...' : 'Generating...') : (isAr ? 'توليد الباركود الناقص' : 'Generate Missing Barcodes')}
            </button>
            <button className="btn btn-secondary" onClick={handleFixOldImages} disabled={isCompressing}>
              <AlertTriangle size={18} />
              {isCompressing ? compressionProgress : (isAr ? 'ضغط الصور القديمة' : 'Fix Old Images')}
            </button>
            <button className="btn btn-primary" onClick={handleAddNew}>
              <Plus size={18} />
              {isAr ? 'إضافة منتج' : 'Add Product'}
            </button>
          </div>
        )}
        {activeTab === 'orders' && (
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button 
              className="btn btn-primary" 
              onClick={() => setEditingOrder({ isNew: true, status: 'Pending', isDelivery: false, items: [] })}
              style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
            >
              <Plus size={18} />
              {isAr ? 'إضافة طلب جديد' : 'Add New Order'}
            </button>
            <button 
              className="btn btn-secondary" 
              onClick={handleExportOrdersExcel}
              style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'rgba(34, 197, 94, 0.15)', borderColor: 'rgba(34, 197, 94, 0.4)', color: '#4ade80' }}
              title={isAr ? 'تصدير جدول إكسيل كامل لجميع الطلبات' : 'Export all orders to Excel'}
            >
              <FileSpreadsheet size={18} />
              {isAr ? 'تصدير الطلبات (Excel)' : 'Export Orders (Excel)'}
            </button>
            {orders && orders.length > 0 && (
              <button className="btn btn-danger" onClick={handleDeleteAllOrders}>
                <Trash size={18} />
                {isAr ? 'حذف جميع الطلبات' : 'Delete All Orders'}
              </button>
            )}
          </div>
        )}
      </div>

      <div className="dashboard-tabs">
        <button 
          className={`tab-btn ${activeTab === 'products' ? 'active' : ''}`} 
          onClick={() => setActiveTab('products')}
        >
          <Package size={18} />
          {isAr ? 'المنتجات' : 'Products'}
        </button>
        <button 
          className={`tab-btn ${activeTab === 'income' ? 'active' : ''}`} 
          onClick={() => setActiveTab('income')}
          style={{ position: 'relative' }}
        >
          <TrendingUp size={18} />
          {isAr ? 'الأرباح والدخل' : 'Income & Profits'}
        </button>
        <button 
          className={`tab-btn ${activeTab === 'orders' ? 'active' : ''}`} 
          onClick={() => setActiveTab('orders')}
        >
          <ShoppingBag size={18} />
          {isAr ? 'الطلبات' : 'Orders'}
          {pendingOrdersCount > 0 && <span className="badge-notification">{pendingOrdersCount}</span>}
        </button>
        <button 
          className={`tab-btn ${activeTab === 'project-orders' ? 'active' : ''}`} 
          onClick={() => setActiveTab('project-orders')}
          style={{ position: 'relative' }}
        >
          <FolderKanban size={18} />
          {isAr ? 'طلبات المشاريع' : 'Project Orders'}
          {pendingProjectsCount > 0 && (
            <span className="badge-notification" style={{ background: '#a855f7', color: '#fff' }}>
              {pendingProjectsCount}
            </span>
          )}
        </button>
        <button 
          className={`tab-btn ${activeTab === 'categories' ? 'active' : ''}`} 
          onClick={() => setActiveTab('categories')}
        >
          <Tag size={18} />
          {isAr ? 'الأقسام' : 'Categories'}
        </button>
      </div>

      {activeTab === 'products' ? (
        <>
          {/* Stats Cards */}
          <div className="stats-grid">
            <div className="stat-card">
              <div className="stat-icon"><Package size={24} /></div>
              <div className="stat-info">
                <h3>{isAr ? 'إجمالي المنتجات' : 'Total Products'}</h3>
                <p className="stat-value">{stats.total}</p>
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-icon in-stock"><Tag size={24} /></div>
              <div className="stat-info">
                <h3>{isAr ? 'متوفر بالمخزون' : 'In Stock'}</h3>
                <p className="stat-value">{stats.inStock}</p>
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-icon out-of-stock"><AlertTriangle size={24} /></div>
              <div className="stat-info">
                <h3>{isAr ? 'نفذ من المخزون' : 'Out of Stock'}</h3>
                <p className="stat-value">{stats.outOfStock}</p>
              </div>
            </div>
          </div>

          {/* Product Search Box */}
          <div className="order-search-box" style={{ marginBottom: '24px' }}>
            <Search size={18} />
            <input
              type="text"
              placeholder={isAr ? 'بحث في المنتجات بالاسم أو القسم...' : 'Search products by name, synonym (e.g. sensor -> module)...'}
              value={productSearch}
              onChange={e => setProductSearch(e.target.value)}
              className="form-input order-search-input"
            />
          </div>

          {/* === VERTICAL PRODUCT LIST === */}
          <div className="product-list-vertical">
            {/* Out of Stock Section — FIRST */}
            {outOfStockProducts.length > 0 && (
              <>
                <div className="product-list-section-title oos-title">
                  <AlertTriangle size={18} />
                  {isAr ? 'منتجات نفذت من المخزون' : 'Out of Stock'}
                  <span className="section-count">{outOfStockProducts.length}</span>
                </div>
                {outOfStockProducts.map(product => (
                  <div className="product-row-card out-of-stock-row" key={product.id}>
                    <div className="product-row-stock out">{isAr ? 'نفذ من المخزون' : 'Out of Stock'}</div>
                    <img src={product.imageUrl} alt={product.name} className="product-row-img" />
                    <div className="product-row-info">
                      <span className="product-row-name">{product.name}</span>
                      <span className="product-row-category">{product.category}</span>
                      <div className="product-row-price" style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span className="current" title="Store Selling Price">
                          {isAr ? 'سعر البيع: ' : 'Store: EGP '}{product.currentPrice.toFixed(2)}{isAr ? ' ج.م' : ''}
                        </span>
                        {product.costBatches && product.costBatches.length > 0 ? (
                          <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                            {product.costBatches.map((batch, bi) => (
                              <span key={bi} style={{
                                fontSize: '0.75rem',
                                fontWeight: 700,
                                padding: '2px 6px',
                                borderRadius: '4px',
                                background: 'rgba(234, 179, 8, 0.15)',
                                color: '#fef08a',
                                border: '1px solid rgba(234, 179, 8, 0.3)'
                              }} title={isAr ? `دفعة ${bi + 1}` : `Batch ${bi + 1}`}>
                                {batch.qty}× {batch.cost.toFixed(2)} {isAr ? 'ج.م' : 'EGP'}
                              </span>
                            ))}
                          </div>
                        ) : product.realPrice !== undefined && Number(product.realPrice) > 0 && (
                          <span style={{
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            padding: '2px 6px',
                            borderRadius: '4px',
                            background: 'rgba(234, 179, 8, 0.15)',
                            color: '#fef08a',
                            border: '1px solid rgba(234, 179, 8, 0.3)'
                          }} title="Real cost price to Voltech">
                            {isAr ? 'التكلفة: ' : 'Real Cost: EGP '}{Number(product.realPrice).toFixed(2)}{isAr ? ' ج.م' : ''}
                          </span>
                        )}
                        {product.realPrice !== undefined && Number(product.realPrice) > 0 && product.currentPrice > product.realPrice && (
                          <span style={{
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            padding: '2px 6px',
                            borderRadius: '4px',
                            background: 'rgba(0, 255, 136, 0.12)',
                            color: 'var(--volt-green)',
                            border: '1px solid rgba(0, 255, 136, 0.25)'
                          }} title="Unit Net Profit">
                            {isAr ? 'الربح: +' : 'Profit: +EGP '}{(product.currentPrice - Number(product.realPrice)).toFixed(2)}{isAr ? ' ج.م' : ''}
                          </span>
                        )}
                        {product.originalPrice > product.currentPrice && <span className="original">EGP {product.originalPrice.toFixed(2)}</span>}
                      </div>
                      {product.variants && product.variants.length > 0 && (
                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '4px' }}>
                          {product.variants.map((v, i) => (
                            <span key={i} style={{
                              fontSize: '0.72rem',
                              padding: '2px 6px',
                              borderRadius: '6px',
                              background: 'rgba(255, 255, 255, 0.06)',
                              color: v.stock > 0 ? 'var(--volt-green)' : '#ff4d4d',
                              border: '1px solid rgba(255, 255, 255, 0.1)'
                            }}>
                              {v.name}: {v.stock !== undefined ? v.stock : 0} {isAr ? 'متوفر' : 'in stock'}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="product-row-barcode">
                      {product.sku ? <Barcode value={product.sku} format="CODE128" height={30} displayValue={true} fontSize={11} width={1.2} /> : <span style={{fontSize:'0.75rem', color:'var(--text-muted)'}}>{isAr ? 'بدون باركود' : 'No Barcode'}</span>}
                    </div>
                    <div className="product-row-actions">
                      <button className="btn-icon edit" onClick={() => handleEdit(product)} title={isAr ? 'تعديل' : 'Edit'}><Edit size={16} /></button>
                      <button className="btn-icon delete" onClick={() => handleDelete(product.id)} title={isAr ? 'حذف' : 'Delete'}><Trash2 size={16} /></button>
                    </div>
                  </div>
                ))}
              </>
            )}

            {/* In-Stock Products by Category */}
            {Object.keys(productsByCategory).map(category => {
              const catProducts = productsByCategory[category].filter(p => p.stock > 0);
              if (catProducts.length === 0) return null;
              return (
                <div key={category}>
                  <div className="product-list-section-title">
                    <Tag size={18} />
                    {category}
                    <span className="section-count">{catProducts.length}</span>
                  </div>
                  {catProducts.map(product => (
                    <div className="product-row-card" key={product.id}>
                      <div className="product-row-stock in">{product.stock} {isAr ? 'متوفر' : 'in stock'}</div>
                      <img src={product.imageUrl} alt={product.name} className="product-row-img" />
                      <div className="product-row-info">
                        <span className="product-row-name">{product.name}</span>
                        <span className="product-row-category">{product.category}</span>
                        <div className="product-row-price" style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          <span className="current" title="Store Selling Price">
                            {isAr ? 'سعر البيع: ' : 'Store: EGP '}{product.currentPrice.toFixed(2)}{isAr ? ' ج.م' : ''}
                          </span>
                          {product.costBatches && product.costBatches.length > 0 ? (
                            <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                              {product.costBatches.map((batch, bi) => (
                                <span key={bi} style={{
                                  fontSize: '0.75rem',
                                  fontWeight: 700,
                                  padding: '2px 6px',
                                  borderRadius: '4px',
                                  background: 'rgba(234, 179, 8, 0.15)',
                                  color: '#fef08a',
                                  border: '1px solid rgba(234, 179, 8, 0.3)'
                                }} title={isAr ? `دفعة ${bi + 1}` : `Batch ${bi + 1}`}>
                                  {batch.qty}× {batch.cost.toFixed(2)} {isAr ? 'ج.م' : 'EGP'}
                                </span>
                              ))}
                            </div>
                          ) : product.realPrice !== undefined && Number(product.realPrice) > 0 && (
                            <span style={{
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              padding: '2px 6px',
                              borderRadius: '4px',
                              background: 'rgba(234, 179, 8, 0.15)',
                              color: '#fef08a',
                              border: '1px solid rgba(234, 179, 8, 0.3)'
                            }} title="Real cost price to Voltech">
                              {isAr ? 'التكلفة: ' : 'Real Cost: EGP '}{Number(product.realPrice).toFixed(2)}{isAr ? ' ج.م' : ''}
                            </span>
                          )}
                          {product.realPrice !== undefined && Number(product.realPrice) > 0 && product.currentPrice > product.realPrice && (
                            <span style={{
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              padding: '2px 6px',
                              borderRadius: '4px',
                              background: 'rgba(0, 255, 136, 0.12)',
                              color: 'var(--volt-green)',
                              border: '1px solid rgba(0, 255, 136, 0.25)'
                            }} title="Unit Net Profit">
                              {isAr ? 'الربح: +' : 'Profit: +EGP '}{(product.currentPrice - Number(product.realPrice)).toFixed(2)}{isAr ? ' ج.م' : ''}
                            </span>
                          )}
                          {product.originalPrice > product.currentPrice && <span className="original">EGP {product.originalPrice.toFixed(2)}</span>}
                        </div>
                        {product.variants && product.variants.length > 0 && (
                          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '4px' }}>
                            {product.variants.map((v, i) => (
                              <span key={i} style={{
                                fontSize: '0.72rem',
                                padding: '2px 6px',
                                borderRadius: '6px',
                                background: 'rgba(255, 255, 255, 0.06)',
                                color: v.stock > 0 ? 'var(--volt-green)' : '#ff4d4d',
                                border: '1px solid rgba(255, 255, 255, 0.1)'
                              }}>
                                {v.name}: {v.stock !== undefined ? v.stock : product.stock} {isAr ? 'متوفر' : 'in stock'}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="product-row-barcode">
                        {product.sku ? <Barcode value={product.sku} format="CODE128" height={30} displayValue={true} fontSize={11} width={1.2} /> : <span style={{fontSize:'0.75rem', color:'var(--text-muted)'}}>No Barcode</span>}
                      </div>
                      <div className="product-row-actions">
                        <button className="btn-icon edit" onClick={() => handleEdit(product)} title="Edit"><Edit size={16} /></button>
                        <button className="btn-icon delete" onClick={() => handleDelete(product.id)} title="Delete"><Trash2 size={16} /></button>
                      </div>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>

          {filteredProductsForAdmin.length === 0 && (
            <div className="empty-state">
              <Package size={48} />
              <p>{productSearch ? 'No products match your search.' : 'No products found. Add some to get started!'}</p>
            </div>
          )}
        </>
      ) : activeTab === 'income' ? (
        <IncomeTab orders={orders} projectOrders={projectOrders} products={products} />
      ) : activeTab === 'orders' ? (
        <>
        {/* Settings Card (Shipping Rate) */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '16px', marginBottom: '20px' }}>
          {/* New Damietta Shipping Rate Settings Card */}
          <div style={{
            background: 'rgba(20, 22, 32, 0.5)',
            border: '1px solid rgba(126, 200, 67, 0.3)',
            borderRadius: '16px',
            padding: '16px 20px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '16px',
            boxShadow: '0 4px 20px rgba(0, 0, 0, 0.3)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
              <div style={{
                width: '42px',
                height: '42px',
                borderRadius: '12px',
                background: 'rgba(126, 200, 67, 0.15)',
                border: '1px solid rgba(126, 200, 67, 0.3)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}>
                <Truck size={22} color="var(--volt-green)" />
              </div>
              <div>
                <h3 style={{ fontSize: '1.05rem', margin: 0, color: 'var(--text-primary)', fontWeight: '700' }}>
                  New Damietta Shipping Rate
                </h3>
                <p style={{ fontSize: '0.82rem', margin: '2px 0 0', color: 'var(--text-muted)' }}>
                  Default delivery fee for New Damietta
                </p>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <input 
                  type="number" 
                  min="0" 
                  step="1"
                  value={adminDamiettaFee}
                  onChange={(e) => setAdminDamiettaFee(e.target.value)}
                  className="form-input"
                  style={{ width: '90px', paddingRight: '40px', fontWeight: 'bold', fontSize: '1.05rem', textAlign: 'center' }}
                />
                <span style={{ position: 'absolute', right: '10px', color: 'var(--volt-green)', fontSize: '0.85rem', fontWeight: 'bold' }}>EGP</span>
              </div>
              <button 
                className="btn btn-primary"
                onClick={async () => {
                  const val = parseFloat(adminDamiettaFee);
                  if (isNaN(val) || val < 0) {
                    alert("Please enter a valid shipping rate.");
                    return;
                  }
                  await updateDamiettaShippingFee(val);
                  alert(`New Damietta shipping rate saved to ${val} EGP!`);
                }}
                style={{ padding: '8px 14px', fontSize: '0.85rem' }}
              >
                Save
              </button>
            </div>
          </div>
        </div>

        <div className="order-search-box">
          <Search size={18} />
          <input
            type="text"
            placeholder="Search by order number (e.g. VT-A3X9K2)"
            value={orderSearch}
            onChange={e => setOrderSearch(e.target.value)}
            className="form-input order-search-input"
          />
        </div>
        <div className="orders-card-grid">
          {orders && orders.length > 0 ? (
            orders
              .filter(order => {
                if (!orderSearch.trim()) return true;
                const num = (order.orderNumber || order.id.slice(-6)).toUpperCase();
                return num.includes(orderSearch.trim().toUpperCase());
              })
              .map(order => {
                const { realCost: orderRealCost, realProfit: orderRealProfit, discountPercent: orderDiscPct, discountAmount: orderDiscAmt } = getOrderFinancials(order, products);
                const orderDiscInputVal = orderDiscountInputs[order.id] !== undefined
                  ? orderDiscountInputs[order.id]
                  : (order.discountPercent ? String(order.discountPercent) : '');
                return (
              <div className={`order-card ${order.status.toLowerCase()}`} key={order.id}>
                <div className="order-card-header">
                  <div className="order-card-date">
                    <Calendar size={14} />
                    <span>{new Date(order.orderDate).toLocaleDateString()}</span>
                    <span className="order-card-time">{new Date(order.orderDate).toLocaleTimeString()}</span>
                  </div>
                  <span className={`status-badge ${(order.status === 'Completed' ? 'Delivered' : order.status).toLowerCase()}`}>
                    {(order.status === 'Pending' || order.status === 'Delayed') && <Clock size={12} />}
                    {(order.status === 'Completed' || order.status === 'Delivered') && <CheckCircle size={12} />}
                    {order.status === 'Returned' && <RotateCcw size={12} />}
                    {order.status === 'Processing' && <Package size={12} />}
                    {(order.status === 'Shipped' || order.status === 'With Delivery Guy') && <Truck size={12} />}
                    {order.status === 'Cancelled' && <X size={12} />}
                    {order.status === 'Completed' ? 'Delivered' : order.status === 'With Delivery Guy' ? 'Shipped' : order.status}
                  </span>
                </div>

                <div className="order-card-number">
                  <span>#{order.orderNumber || order.id.slice(-6).toUpperCase()}</span>
                  <div className="order-financial-pills">
                    <span
                      className="order-cost-pill"
                      title={isAr ? 'التكلفة الحقيقية لمكونات الطلب' : 'Real cost of components in this order'}
                    >
                      {isAr ? 'التكلفة الحقيقية:' : 'Real Cost:'} EGP {orderRealCost.toFixed(2)}
                    </span>
                    <span
                      className={`order-profit-pill ${orderRealProfit >= 0 ? 'positive' : 'negative'}`}
                      title={isAr ? 'الربح الحقيقي (بدون مصاريف الشحن)' : 'Real profit (items selling minus real cost)'}
                    >
                      {isAr ? 'الربح الحقيقي:' : 'Real Profit:'} {orderRealProfit >= 0 ? '+' : '-'}EGP {Math.abs(orderRealProfit).toFixed(2)}
                    </span>
                  </div>
                </div>

                <div className="order-card-customer">
                  <div className="order-card-customer-row">
                    <User size={14} />
                    <strong>{order.customerName}</strong>
                  </div>
                  <div className="order-card-customer-row">
                    <Phone size={14} />
                    <span>{order.customerPhone}</span>
                  </div>
                  <div className="order-card-customer-row" style={{ color: order.isDelivery ? 'var(--volt-green)' : 'var(--text-secondary)' }}>
                    <Package size={14} />
                    <span style={{ fontSize: '0.85rem' }}>
                      {order.isDelivery ? (
                        <>
                          <strong>{order.deliveryZone || 'Delivery'}:</strong> {order.deliveryLocation}
                        </>
                      ) : 'Store Pickup'}
                    </span>
                  </div>
                  <div className="order-card-customer-row" style={{ marginTop: '4px' }}>
                    <span style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '3px 10px',
                      borderRadius: '8px',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      background: order.paymentMethod === 'vodafone_cash' 
                        ? 'rgba(230, 0, 0, 0.15)' 
                        : order.paymentMethod === 'instapay' 
                          ? 'rgba(128, 90, 213, 0.15)' 
                          : 'rgba(255, 255, 255, 0.08)',
                      color: order.paymentMethod === 'vodafone_cash'
                        ? '#ff4d4d'
                        : order.paymentMethod === 'instapay'
                          ? '#a78bfa'
                          : 'var(--text-secondary)',
                      border: `1px solid ${
                        order.paymentMethod === 'vodafone_cash'
                          ? 'rgba(230, 0, 0, 0.3)'
                          : order.paymentMethod === 'instapay'
                            ? 'rgba(128, 90, 213, 0.3)'
                            : 'rgba(255, 255, 255, 0.12)'
                      }`
                    }}>
                      {order.paymentMethod === 'vodafone_cash' && `📱 Vodafone Cash${order.paymentFee ? ` (+EGP ${order.paymentFee.toFixed(2)} fee)` : ''}`}
                      {order.paymentMethod === 'instapay' && '💳 InstaPay'}
                      {(!order.paymentMethod || order.paymentMethod === 'cash') && '💵 Cash'}
                    </span>
                  </div>
                  {order.shippingPending && (
                    <div style={{ marginTop: '6px' }}>
                      <span style={{ 
                        background: 'rgba(245, 200, 66, 0.15)', 
                        color: 'var(--volt-yellow)', 
                        border: '1px solid rgba(245, 200, 66, 0.3)',
                        padding: '2px 8px', 
                        borderRadius: '10px', 
                        fontSize: '0.75rem', 
                        fontWeight: 'bold',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px'
                      }}>
                        <AlertTriangle size={12} /> Shipping Fee Pending
                      </span>
                    </div>
                  )}
                </div>

                {order.status === 'Cancelled' && order.cancelReason && (
                  <div style={{ margin: '0 18px 14px', padding: '12px', backgroundColor: 'rgba(239, 68, 68, 0.1)', color: 'var(--volt-red)', borderRadius: '8px', fontSize: '0.85rem', display: 'flex', gap: '8px', alignItems: 'flex-start' }}>
                    <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
                    <div>
                      <strong style={{ display: 'block', marginBottom: '2px' }}>Cancellation Reason:</strong>
                      {order.cancelReason}
                    </div>
                  </div>
                )}

                <div className="order-card-items-toggle" onClick={() => toggleOrderExpand(order.id)}>
                  <ShoppingBag size={14} />
                  <span>{order.items.length} item{order.items.length > 1 ? 's' : ''}</span>
                  <strong className="order-card-total">
                    EGP {order.total.toFixed(2)}
                    {order.deliveryFee !== undefined && order.deliveryFee > 0 && (
                      <span style={{fontSize: '0.75rem', fontWeight: 'normal', opacity: 0.8, marginLeft: '4px'}}>
                        (inc. EGP {order.deliveryFee} shipping)
                      </span>
                    )}
                    {order.shippingPending && (
                      <span style={{fontSize: '0.75rem', fontWeight: 'normal', color: 'var(--volt-yellow)', marginLeft: '4px'}}>
                        (+ Shipping pending)
                      </span>
                    )}
                  </strong>
                  {expandedOrders[order.id] ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                </div>

                {expandedOrders[order.id] && (
                  <div className="order-card-items-list">
                    {order.items.map((item, idx) => {
                      const itemSelling = (parseFloat(item.price) || 0) * (parseInt(item.quantity, 10) || 1);
                      const itemRealCost = getItemRealCost(item, products);
                      const itemRealProfit = itemSelling - itemRealCost;
                      return (
                      <div className="order-item-row" key={idx} style={{ flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
                          <span className="order-item-name">{item.name}</span>
                          {item.customSpecification && (
                            <span style={{ fontSize: '0.82rem', color: 'var(--volt-green)', fontWeight: 600, marginTop: '2px', background: 'rgba(126, 200, 67, 0.1)', padding: '2px 8px', borderRadius: '4px', width: 'fit-content' }}>
                              ⚡ Spec / Value: {item.customSpecification}
                            </span>
                          )}
                          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                            {isAr ? 'التكلفة:' : 'Cost:'} <strong style={{ color: '#facc15' }}>EGP {itemRealCost.toFixed(2)}</strong>
                            {' • '}
                            {isAr ? 'الربح:' : 'Profit:'} <strong style={{ color: itemRealProfit >= 0 ? 'var(--volt-green)' : '#ff4d4d' }}>{itemRealProfit >= 0 ? '+' : '-'}EGP {Math.abs(itemRealProfit).toFixed(2)}</strong>
                          </span>
                          {item.sku && item.sku !== 'N/A' && (
                            <div style={{ transform: 'scale(0.7)', transformOrigin: 'left top', marginTop: '4px', marginBottom: '-10px' }}>
                              <Barcode value={item.sku} format="CODE128" height={25} displayValue={true} fontSize={14} width={1.2} />
                            </div>
                          )}
                        </div>
                        <span className="order-item-qty" style={{ alignSelf: 'flex-start', marginTop: '4px' }}>x{item.quantity}</span>
                        <span className="order-item-price" style={{ alignSelf: 'flex-start', marginTop: '4px' }}>EGP {itemSelling.toFixed(2)}</span>
                      </div>
                      );
                    })}
                    {order.deliveryFee !== undefined && order.deliveryFee > 0 && (
                      <div className="order-item-row" style={{ marginTop: '8px', paddingTop: '8px', borderTop: '1px solid var(--border-color)', color: 'var(--text-secondary)' }}>
                        <span className="order-item-name">Shipping Fee {order.deliveryZone ? `(${order.deliveryZone})` : ''}</span>
                        <span className="order-item-qty"></span>
                        <span className="order-item-price">EGP {order.deliveryFee.toFixed(2)}</span>
                      </div>
                    )}
                    {orderDiscPct > 0 && (
                      <div className="order-item-row" style={{ color: '#fb923c', fontWeight: 700 }}>
                        <span className="order-item-name">{isAr ? `خصم (${orderDiscPct}%):` : `Discount (${orderDiscPct}% Off)`}</span>
                        <span className="order-item-qty"></span>
                        <span className="order-item-price">-EGP {orderDiscAmt.toFixed(2)}</span>
                      </div>
                    )}
                  </div>
                )}

                {/* Order % Off Discount Bar */}
                <div className="order-card-discount-bar">
                  <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#fb923c' }}>
                    {isAr ? 'خصم (% Off):' : 'Discount (% Off):'}
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginLeft: 'auto' }}>
                    {orderDiscPct > 0 && (
                      <span className="order-discount-badge">
                        {orderDiscPct}% Off (-EGP {orderDiscAmt.toFixed(2)})
                      </span>
                    )}
                    <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="0.1"
                        placeholder="0"
                        value={orderDiscInputVal}
                        onChange={(e) => setOrderDiscountInputs(prev => ({ ...prev, [order.id]: e.target.value }))}
                        className="form-input"
                        style={{ width: '68px', padding: '4px 20px 4px 8px', fontSize: '0.82rem', textAlign: 'center', borderColor: 'rgba(251, 146, 60, 0.4)' }}
                      />
                      <span style={{ position: 'absolute', right: '6px', fontSize: '0.75rem', color: '#fb923c', fontWeight: 700 }}>%</span>
                    </div>
                    <button
                      type="button"
                      className="order-action-btn"
                      onClick={() => handleApplyOrderDiscount(order)}
                      style={{ padding: '4px 10px', background: 'rgba(251, 146, 60, 0.2)', color: '#fed7aa', border: '1px solid rgba(251, 146, 60, 0.4)' }}
                    >
                      {isAr ? 'تطبيق' : 'Apply'}
                    </button>
                  </div>
                </div>

                <div className="order-card-actions">
                  <div style={{ width: '100%', marginBottom: '12px', paddingBottom: '12px', borderBottom: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Status:</span>
                    <select 
                      className="form-input" 
                      style={{ padding: '4px 8px', fontSize: '0.85rem', width: 'auto', flex: 1 }}
                      value={order.status === 'Completed' ? 'Delivered' : order.status === 'With Delivery Guy' ? 'Shipped' : order.status}
                      onChange={(e) => {
                        const newStatus = e.target.value;
                        handleStatusChange(order, newStatus);
                      }}
                    >
                      <option value="Pending">Pending</option>
                      <option value="Delayed">Delayed (Going to be late)</option>
                      <option value="Processing">Processing</option>
                      <option value="Shipped">Shipped</option>
                      <option value="Delivered">Delivered</option>
                      <option value="Returned">Returned</option>
                      <option value="Cancelled">Cancelled</option>
                    </select>
                  </div>
                  <button 
                    className="order-action-btn edit" 
                    onClick={() => setEditingOrder(order)} 
                    title="Edit full order details, items, fees and status"
                    style={{ backgroundColor: 'rgba(126, 200, 67, 0.15)', color: 'var(--volt-green)', borderColor: 'rgba(126, 200, 67, 0.4)' }}
                  >
                    <Edit size={15} />
                    Edit Order
                  </button>
                  {order.isDelivery && (
                    <button 
                      className="order-action-btn edit" 
                      onClick={() => handleSetDeliveryFee(order)} 
                      title="Set or update shipping fee for this order"
                      style={order.shippingPending ? { backgroundColor: 'rgba(245, 200, 66, 0.2)', color: 'var(--volt-yellow)', borderColor: 'rgba(245, 200, 66, 0.4)' } : {}}
                    >
                      <Truck size={15} />
                      {order.shippingPending ? 'Set Shipping Fee' : `Fee: EGP ${order.deliveryFee !== undefined ? order.deliveryFee : 0}`}
                    </button>
                  )}
                  <button 
                    className="order-action-btn pdf" 
                    onClick={() => generateInvoicePDF(order)} 
                    title="Download PDF Invoice"
                  >
                    <Download size={15} />
                    PDF
                  </button>
                  <button 
                    className="order-action-btn edit" 
                    onClick={() => generateBarcodesPDF(order)} 
                    title="Download Pick List PDF with Barcodes"
                    style={{ backgroundColor: 'var(--surface-color)', color: 'var(--text-primary)', border: '1px solid var(--border-color)' }}
                  >
                    <BarcodeIcon size={15} />
                    Pick List
                  </button>
                  <button 
                    className="order-action-btn delete-order" 
                    onClick={() => handleDeleteOrder(order)} 
                    title="Delete this order"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
                );
              })
          ) : (
            <div className="empty-state">
              <Package size={48} />
              <p>No orders yet.</p>
            </div>
          )}
        </div>
        </>
      ) : activeTab === 'project-orders' ? (
        <div className="project-orders-admin-view">
          {/* Controls Bar */}
          <div className="orders-controls" style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', marginBottom: '24px' }}>
            <div className="search-bar" style={{ flex: '1', minWidth: '260px', position: 'relative' }}>
              <Search size={18} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input 
                type="text" 
                placeholder="Search projects by title, customer, phone, code..."
                value={projectSearch}
                onChange={e => setProjectSearch(e.target.value)}
                className="form-input"
                style={{ paddingLeft: '38px', width: '100%' }}
              />
            </div>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {['all', 'Under Review', 'Priced', 'In Progress', 'Completed', 'Cancelled'].map(st => (
                <button
                  key={st}
                  className={`btn ${projectStatusFilter === st ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setProjectStatusFilter(st)}
                  style={{ padding: '6px 12px', fontSize: '0.82rem', textTransform: 'capitalize' }}
                >
                  {st === 'all' ? `All (${(projectOrders || []).length})` : st}
                </button>
              ))}
            </div>
          </div>

          {/* Project Orders List */}
          {filteredProjectOrders.length > 0 ? (
            <div className="project-orders-grid" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              {filteredProjectOrders.map(project => {
                const isPriced = project.price && Number(project.price) > 0;
                const statusColor = {
                  'Under Review': '#eab308',
                  'Priced': '#a855f7',
                  'In Progress': '#3b82f6',
                  'Completed': 'var(--volt-green)',
                  'Cancelled': '#ef4444'
                }[project.status] || '#a855f7';

                return (
                  <div 
                    key={project.id} 
                    className="project-order-admin-card"
                    style={{
                      background: 'rgba(22, 27, 34, 0.9)',
                      border: `1px solid ${project.status === 'Under Review' ? 'rgba(234, 179, 8, 0.4)' : 'rgba(168, 85, 247, 0.35)'}`,
                      borderRadius: '16px',
                      padding: '24px',
                      boxShadow: '0 8px 30px rgba(0, 0, 0, 0.35)',
                      position: 'relative'
                    }}
                  >
                    {/* Header */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px', borderBottom: '1px solid rgba(255, 255, 255, 0.08)', paddingBottom: '16px', marginBottom: '16px' }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
                          <span style={{ 
                            background: 'linear-gradient(135deg, #a855f7 0%, #6366f1 100%)', 
                            color: '#fff', 
                            fontSize: '0.72rem', 
                            fontWeight: 800, 
                            padding: '3px 8px', 
                            borderRadius: '6px',
                            letterSpacing: '0.5px'
                          }}>
                            CUSTOM PROJECT
                          </span>
                          <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#c084fc', fontSize: '0.95rem' }}>
                            {project.projectNumber || `#${project.id.slice(-6).toUpperCase()}`}
                          </span>
                          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                            • {new Date(project.createdAt || project.submittedAt).toLocaleDateString()}
                          </span>
                        </div>
                        <h3 style={{ margin: 0, fontSize: '1.4rem', fontWeight: 800, color: '#ffffff' }}>
                          {project.projectName}
                        </h3>
                        <div style={{ marginTop: '4px' }}>
                          <span style={{ background: 'rgba(255, 255, 255, 0.08)', color: '#cbd5e1', padding: '2px 8px', borderRadius: '4px', fontSize: '0.8rem' }}>
                            {project.categoryName || project.category || 'General Electronics'}
                          </span>
                        </div>
                      </div>

                      {/* Status Badge & Dropdown */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '6px 12px',
                          borderRadius: '8px',
                          fontWeight: 700,
                          fontSize: '0.85rem',
                          background: `${statusColor}22`,
                          color: statusColor,
                          border: `1px solid ${statusColor}55`
                        }}>
                          <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: statusColor }}></span>
                          {project.status || 'Under Review'}
                        </div>

                        <select
                          className="form-input"
                          value={project.status || 'Under Review'}
                          onChange={async (e) => {
                            const newStatus = e.target.value;
                            const statusUpdates = { status: newStatus };
                            if (newStatus === 'Completed' && !project.completedAt) {
                              statusUpdates.completedAt = new Date().toISOString();
                            }
                            await updateProjectOrder(project.id, statusUpdates);
                          }}
                          style={{ padding: '6px 10px', fontSize: '0.85rem', background: '#0d1117' }}
                        >
                          <option value="Under Review">Under Review</option>
                          <option value="Priced">Priced</option>
                          <option value="In Progress">In Progress</option>
                          <option value="Completed">Completed</option>
                          <option value="Cancelled">Cancelled</option>
                        </select>
                      </div>
                    </div>

                    {/* Customer Info & Deadline Grid */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px', marginBottom: '16px', background: 'rgba(13, 17, 23, 0.6)', padding: '14px', borderRadius: '10px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.9rem' }}>
                        <User size={16} color="#a855f7" />
                        <div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Client Name</div>
                          <div style={{ fontWeight: 600 }}>{project.customerName || 'N/A'}</div>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.9rem' }}>
                        <Phone size={16} color="#22c55e" />
                        <div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Client Phone</div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span style={{ fontWeight: 600 }}>{project.customerPhone || 'N/A'}</span>
                            {project.customerPhone && (
                              <a
                                href={`https://wa.me/${project.customerPhone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(`مرحباً ${project.customerName || ''}، بخصوص طلب مشروعك (${project.projectName}) في فولتِك:`)}`}
                                target="_blank"
                                rel="noreferrer"
                                title="Chat on WhatsApp"
                                style={{ color: '#22c55e', display: 'inline-flex' }}
                              >
                                <MessageSquare size={15} />
                              </a>
                            )}
                          </div>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.9rem' }}>
                        <Calendar size={16} color="#38bdf8" />
                        <div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Target Deadline</div>
                          <div style={{ fontWeight: 600 }}>{project.deadline || 'Flexible / No deadline'}</div>
                        </div>
                      </div>

                      {project.projectLinks && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.9rem' }}>
                          <ExternalLink size={16} color="#f59e0b" />
                          <div>
                            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Project Files / Links</div>
                            <a href={project.projectLinks} target="_blank" rel="noreferrer" style={{ color: '#38bdf8', textDecoration: 'underline', fontSize: '0.85rem' }}>
                              Open Shared Link
                            </a>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Detailed Description */}
                    <div style={{ marginBottom: '20px' }}>
                      <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '6px' }}>
                        Project Scope & Description
                      </div>
                      <div style={{
                        background: 'rgba(0, 0, 0, 0.4)',
                        padding: '14px 18px',
                        borderRadius: '10px',
                        border: '1px solid rgba(255, 255, 255, 0.05)',
                        color: '#e2e8f0',
                        fontSize: '0.95rem',
                        lineHeight: '1.6',
                        whiteSpace: 'pre-wrap'
                      }}>
                        {project.description}
                      </div>
                      {project.notes && (
                        <div style={{ marginTop: '8px', fontSize: '0.85rem', color: '#94a3b8' }}>
                          <strong>Notes: </strong>{project.notes}
                        </div>
                      )}
                    </div>

                    {/* Pricing & Admin Actions Box */}
                    <div style={{
                      padding: '16px',
                      borderRadius: '12px',
                      background: 'linear-gradient(135deg, rgba(168, 85, 247, 0.1) 0%, rgba(59, 130, 246, 0.05) 100%)',
                      border: '1px solid rgba(168, 85, 247, 0.25)'
                    }}>
                      {/* Match with Store Order Selector */}
                      {(() => {
                        const currentLinkedOrderId = projectLinkedOrders[project.id] !== undefined
                          ? projectLinkedOrders[project.id]
                          : (project.linkedOrderId || '');
                        const linkedOrderObj = orders.find(o => o.id === currentLinkedOrderId);
                        const linkedOrderRealCost = linkedOrderObj
                          ? getOrderFinancials(linkedOrderObj, products).realCost
                          : 0;
                        
                        return (
                          <div style={{
                            marginBottom: '14px',
                            padding: '10px 14px',
                            borderRadius: '10px',
                            background: 'rgba(0, 0, 0, 0.3)',
                            border: '1px solid rgba(250, 204, 21, 0.25)'
                          }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px', flexWrap: 'wrap', gap: '6px' }}>
                              <label style={{ fontSize: '0.82rem', fontWeight: 700, color: '#facc15', display: 'flex', alignItems: 'center', gap: '6px', margin: 0 }}>
                                <ShoppingBag size={15} />
                                {isAr ? 'ربط ومطابقة مكونات المشروع مع طلب من المتجر:' : 'Match Components with a Store Order:'}
                              </label>
                              {currentLinkedOrderId && (
                                <span style={{ fontSize: '0.75rem', color: 'var(--volt-green)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                  <Check size={13} />
                                  {isAr ? 'تم مطابقة إجمالي الطلب مع المشروع' : 'Matched with total order cost'}
                                </span>
                              )}
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                              <select
                                className="form-input"
                                style={{ flex: '1 1 260px', fontSize: '0.85rem', borderColor: currentLinkedOrderId ? 'rgba(126, 200, 67, 0.5)' : undefined }}
                                value={currentLinkedOrderId}
                                onChange={(e) => {
                                  const ordId = e.target.value;
                                  setProjectLinkedOrders(prev => ({ ...prev, [project.id]: ordId }));
                                  if (ordId) {
                                    const ord = orders.find(o => o.id === ordId);
                                    if (ord) {
                                      setCostInputs(prev => ({ ...prev, [project.id]: ord.total || 0 }));
                                    }
                                  }
                                }}
                              >
                                <option value="">{isAr ? '-- اختياري: اختر طلباً من المتجر لمطابقة إجمالي الطلب --' : '-- Choose a store order to match total order cost --'}</option>
                                {orders.filter(o => o.status !== 'Cancelled').map(o => (
                                  <option key={o.id} value={o.id}>
                                    #{o.orderNumber || o.id.slice(-6).toUpperCase()} — {o.customerName} — {isAr ? 'إجمالي الطلب:' : 'Order Total:'} {o.total} {isAr ? 'ج.م' : 'EGP'} ({o.items?.length || 0} {isAr ? 'أصناف' : 'items'})
                                  </option>
                                ))}
                              </select>
                              {currentLinkedOrderId && (
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  onClick={() => {
                                    setProjectLinkedOrders(prev => ({ ...prev, [project.id]: '' }));
                                  }}
                                  style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                                  title={isAr ? 'إلغاء ربط الطلب' : 'Unlink order'}
                                >
                                  <X size={13} /> {isAr ? 'فك الربط' : 'Unlink'}
                                </button>
                              )}
                            </div>
                            {linkedOrderObj && (
                              <div style={{ marginTop: '8px', fontSize: '0.78rem', color: '#fed7aa', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                <span>{isAr ? 'الطلب المرتبط:' : 'Linked:'} <strong>#{linkedOrderObj.orderNumber || linkedOrderObj.id.slice(-6).toUpperCase()}</strong></span>
                                <span>•</span>
                                <span>{isAr ? 'العميل:' : 'Customer:'} {linkedOrderObj.customerName}</span>
                                <span>•</span>
                                <span>{isAr ? 'إجمالي الطلب:' : 'Order Total:'} <strong style={{ color: '#facc15' }}>{linkedOrderObj.total} {isAr ? 'ج.م' : 'EGP'}</strong></span>
                                <span>•</span>
                                <span>{isAr ? 'التكلفة الحقيقية (للدخل):' : 'Real Cost (for Income):'} <strong>{linkedOrderRealCost.toFixed(2)} {isAr ? 'ج.م' : 'EGP'}</strong></span>
                                <span>•</span>
                                <span>{isAr ? 'الأصناف:' : 'Items:'} {(linkedOrderObj.items || []).map(it => it.name).join(', ')}</span>
                              </div>
                            )}
                          </div>
                        );
                      })()}

                      {/* Price + % Off + Total Order Cost + Store Share Row */}
                      {(() => {
                        const effectiveMatchedCost = getProjectMatchedCost(project, orders);
                        const initialBasePrice = project.basePrice !== undefined && project.basePrice !== null && project.basePrice !== ''
                          ? project.basePrice
                          : (project.price || '');
                        const currentPriceVal = pricingInputs[project.id] !== undefined ? pricingInputs[project.id] : initialBasePrice;
                        const currentDiscountVal = projectDiscountInputs[project.id] !== undefined
                          ? projectDiscountInputs[project.id]
                          : (project.discountPercent !== undefined && project.discountPercent !== null && project.discountPercent !== 0 ? String(project.discountPercent) : '');
                        const currentCostVal = costInputs[project.id] !== undefined
                          ? costInputs[project.id]
                          : (project.projectCost !== undefined && project.projectCost !== '' ? project.projectCost : (effectiveMatchedCost > 0 ? effectiveMatchedCost : ''));
                        const baseNum = parseFloat(currentPriceVal) || 0;
                        const discPct = clampDiscountPercent(currentDiscountVal);
                        const discAmt = Math.round(baseNum * (discPct / 100) * 100) / 100;
                        const finalPriceNum = Math.max(0, Math.round((baseNum - discAmt) * 100) / 100);
                        const cNum = parseFloat(currentCostVal) || 0;
                        const calcProfit = Math.max(0, finalPriceNum - cNum);
                        const defaultStoreShare = (calcProfit * 0.5).toFixed(0);

                        return (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '14px', marginBottom: '14px', alignItems: 'flex-end' }}>
                            {/* Total Price */}
                            <div style={{ flex: '1 1 150px' }}>
                              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#c084fc', textTransform: 'uppercase', marginBottom: '4px' }}>
                                {isAr ? (isPriced ? 'السعر الكلي للمشروع' : 'تحديد سعر المشروع') : (isPriced ? 'Total Project Price' : 'Set Project Price')}
                              </div>
                              <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                                <input 
                                  type="number"
                                  min="0"
                                  step="1"
                                  placeholder={isPriced ? String(initialBasePrice) : (isAr ? "أدخل السعر" : "Enter price")}
                                  value={currentPriceVal}
                                  onChange={(e) => setPricingInputs(prev => ({ ...prev, [project.id]: e.target.value }))}
                                  className="form-input"
                                  style={{ width: '100%', paddingRight: '42px', fontWeight: 'bold', fontSize: '1.05rem', textAlign: 'center' }}
                                />
                                <span style={{ position: 'absolute', right: '10px', color: '#a855f7', fontSize: '0.85rem', fontWeight: 'bold' }}>{isAr ? 'ج.م' : 'EGP'}</span>
                              </div>
                            </div>

                            {/* Project % Off Discount */}
                            <div style={{ flex: '0 1 130px' }}>
                              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#fb923c', textTransform: 'uppercase', marginBottom: '4px' }}>
                                {isAr ? 'خصم (% Off)' : 'Discount (% Off)'}
                              </div>
                              <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                                <input 
                                  type="number"
                                  min="0"
                                  max="100"
                                  step="0.1"
                                  placeholder="0"
                                  value={currentDiscountVal}
                                  onChange={(e) => setProjectDiscountInputs(prev => ({ ...prev, [project.id]: e.target.value }))}
                                  className="form-input"
                                  style={{ width: '100%', paddingRight: '30px', fontWeight: 'bold', fontSize: '1.05rem', textAlign: 'center', borderColor: 'rgba(251, 146, 60, 0.4)' }}
                                />
                                <span style={{ position: 'absolute', right: '10px', color: '#fb923c', fontSize: '0.9rem', fontWeight: 'bold' }}>%</span>
                              </div>
                              {discPct > 0 && baseNum > 0 && (
                                <div style={{ fontSize: '0.72rem', color: 'var(--volt-green)', fontWeight: 700, marginTop: '3px', textAlign: 'center' }}>
                                  {isAr ? `بعد الخصم: ${finalPriceNum.toFixed(2)} ج.م` : `After ${discPct}% off: EGP ${finalPriceNum.toFixed(2)}`}
                                </div>
                              )}
                            </div>

                            {/* Project Order / Cost (from matched order total or manual) */}
                            <div style={{ flex: '1 1 150px' }}>
                              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#facc15', textTransform: 'uppercase', marginBottom: '4px' }}>
                                {isAr ? 'إجمالي الطلب / تكلفة المشروع' : 'Total Order / Project Cost'}
                              </div>
                              <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                                <input 
                                  type="number"
                                  min="0"
                                  step="1"
                                  placeholder={project.projectCost ? String(project.projectCost) : (isAr ? "إجمالي الطلب" : "Order cost")}
                                  value={currentCostVal}
                                  onChange={(e) => setCostInputs(prev => ({ ...prev, [project.id]: e.target.value }))}
                                  className="form-input"
                                  style={{ width: '100%', paddingRight: '42px', fontWeight: 'bold', fontSize: '1.05rem', textAlign: 'center', borderColor: 'rgba(234, 179, 8, 0.4)' }}
                                />
                                <span style={{ position: 'absolute', right: '10px', color: '#facc15', fontSize: '0.85rem', fontWeight: 'bold' }}>{isAr ? 'ج.م' : 'EGP'}</span>
                              </div>
                            </div>

                            {/* Editable Store Share */}
                            <div style={{ flex: '1 1 150px' }}>
                              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#38bdf8', textTransform: 'uppercase', marginBottom: '4px' }}>
                                {isAr ? 'حصة المتجر (تعديل مباشر)' : 'Store Share (Editable)'}
                              </div>
                              <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                                <input 
                                  type="number"
                                  min="0"
                                  step="1"
                                  placeholder={defaultStoreShare}
                                  value={storeShareInputs[project.id] !== undefined ? storeShareInputs[project.id] : (project.storeShare !== undefined ? project.storeShare : '')}
                                  onChange={(e) => setStoreShareInputs(prev => ({ ...prev, [project.id]: e.target.value }))}
                                  className="form-input"
                                  style={{ width: '100%', paddingRight: '42px', fontWeight: 'bold', fontSize: '1.05rem', textAlign: 'center', borderColor: 'rgba(56, 189, 248, 0.4)' }}
                                />
                                <span style={{ position: 'absolute', right: '10px', color: '#38bdf8', fontSize: '0.85rem', fontWeight: 'bold' }}>{isAr ? 'ج.م' : 'EGP'}</span>
                              </div>
                            </div>

                            {/* Save Button */}
                            <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                              <button
                                className="btn btn-primary"
                                onClick={async () => {
                                  const rawBasePrice = parseFloat(currentPriceVal);
                                  const pctVal = clampDiscountPercent(currentDiscountVal);
                                  const discountAmtVal = Math.round(rawBasePrice * (pctVal / 100) * 100) / 100;
                                  const priceVal = Math.max(0, Math.round((rawBasePrice - discountAmtVal) * 100) / 100);
                                  const costVal = parseFloat(currentCostVal) || 0;
                                  
                                  const currentLinkedOrderId = projectLinkedOrders[project.id] !== undefined
                                    ? projectLinkedOrders[project.id]
                                    : (project.linkedOrderId || null);
                                  const linkedOrdObj = orders.find(o => o.id === currentLinkedOrderId);
                                  const linkedOrderNumber = linkedOrdObj ? (linkedOrdObj.orderNumber || linkedOrdObj.id.slice(-6).toUpperCase()) : (project.linkedOrderNumber || null);

                                  const calcProfit = Math.max(0, (priceVal || 0) - costVal);
                                  const storeShareRaw = storeShareInputs[project.id] !== undefined 
                                    ? storeShareInputs[project.id] 
                                    : (project.storeShare !== undefined ? project.storeShare : '');
                                  const storeShareVal = storeShareRaw !== '' && !isNaN(parseFloat(storeShareRaw)) 
                                    ? parseFloat(storeShareRaw) 
                                    : (calcProfit * 0.5);

                                  const currentAssigned = partnerSelections[project.id] !== undefined 
                                    ? partnerSelections[project.id] 
                                    : (project.assignedPartnerIds || []);

                                  if (isNaN(rawBasePrice) || rawBasePrice <= 0) {
                                    alert(isAr ? "من فضلك أدخل سعر صحيح." : "Please enter a valid price in EGP.");
                                    return;
                                  }

                                  await updateProjectOrder(project.id, { 
                                    basePrice: rawBasePrice,
                                    discountPercent: pctVal,
                                    discountAmount: discountAmtVal,
                                    price: priceVal,
                                    projectCost: costVal,
                                    storeShare: storeShareVal,
                                    linkedOrderId: currentLinkedOrderId || null,
                                    linkedOrderNumber: linkedOrderNumber || null,
                                    assignedPartnerIds: currentAssigned,
                                    pricePending: false,
                                    pricedAt: project.pricedAt || new Date().toISOString(),
                                    ...(project.status === 'Completed' && !project.completedAt ? { completedAt: new Date().toISOString() } : {}),
                                    status: project.status === 'Under Review' ? 'Priced' : project.status 
                                  });

                                  alert(isAr 
                                    ? `تم تسعير مشروع "${project.projectName}" بـ ${priceVal} ج.م${pctVal > 0 ? ` (بعد خصم ${pctVal}%)` : ''} وحفظ حصة المتجر (${storeShareVal} ج.م)!` 
                                    : `Project "${project.projectName}" priced at ${priceVal} EGP${pctVal > 0 ? ` (after ${pctVal}% off)` : ''} with store share (${storeShareVal} EGP)!`);
                                }}
                                style={{ padding: '8px 18px', fontSize: '0.85rem', background: '#a855f7', borderColor: '#a855f7', height: '42px', display: 'flex', alignItems: 'center', gap: '6px' }}
                              >
                                <DollarSign size={15} />
                                {isAr ? 'حفظ التسعير والمطابقة' : 'Save Pricing'}
                              </button>
                            </div>

                            {!isPriced && (
                              <div style={{ display: 'flex', alignItems: 'center' }}>
                                <span style={{ background: 'rgba(234, 179, 8, 0.2)', color: '#fef08a', padding: '6px 12px', borderRadius: '6px', fontSize: '0.8rem', fontWeight: 600 }}>
                                  <Clock size={12} style={{ display: 'inline', marginInlineEnd: '4px' }} />
                                  {isAr ? 'بانتظار التسعير' : 'Awaiting Pricing'}
                                </span>
                              </div>
                            )}
                          </div>
                        );
                      })()}

                      {/* Partner Assignment Selector */}
                      <div style={{
                        marginTop: '10px',
                        marginBottom: '14px',
                        padding: '10px 14px',
                        borderRadius: '10px',
                        background: 'rgba(0, 0, 0, 0.25)',
                        border: '1px solid rgba(251, 146, 60, 0.2)'
                      }}>
                        {(() => {
                          const assignedIds = partnerSelections[project.id] !== undefined 
                            ? partnerSelections[project.id] 
                            : (project.assignedPartnerIds || []);
                          const assignedList = effectivePartners.filter(p => assignedIds.includes(p.id));
                          return (
                            <div>
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px', flexWrap: 'wrap', gap: '6px' }}>
                                <label style={{ fontSize: '0.82rem', fontWeight: 700, color: '#fb923c', display: 'flex', alignItems: 'center', gap: '6px', margin: 0 }}>
                                  <Users size={15} />
                                  {isAr ? 'من الشريك الذي عمل على هذا المشروع؟' : 'Who worked on this project?'}
                                </label>
                                <span style={{ fontSize: '0.75rem', color: assignedList.length > 1 ? 'var(--volt-green)' : 'var(--text-muted)' }}>
                                  {assignedList.length === 0 
                                    ? (isAr ? 'لم يتم تحديد شريك (اختر شريك أو أكثر)' : 'No partner selected (click to assign)')
                                    : assignedList.length === 1 
                                      ? (isAr ? `الشريك المستحق: ${assignedList[0].name} (يأخذ 50% كاملة)` : `Assigned: ${assignedList[0].name} (takes full 50%)`)
                                      : (isAr ? `يتم تقسيم الـ 50% بالتساوي بين (${assignedList.length}) شركاء (${(50 / assignedList.length).toFixed(1)}% لكل منهم)` : `Split 50% equally between (${assignedList.length}) partners (${(50 / assignedList.length).toFixed(1)}% each)`)}
                                </span>
                              </div>
                              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                                {effectivePartners.map(pt => {
                                  const isSelected = assignedIds.includes(pt.id);
                                  return (
                                    <button
                                      key={pt.id}
                                      type="button"
                                      onClick={() => handleTogglePartner(project.id, pt.id, project.assignedPartnerIds)}
                                      style={{
                                        padding: '5px 12px',
                                        borderRadius: '20px',
                                        fontSize: '0.8rem',
                                        fontWeight: 700,
                                        cursor: 'pointer',
                                        border: isSelected ? '1px solid #fb923c' : '1px solid rgba(255, 255, 255, 0.15)',
                                        background: isSelected ? 'rgba(251, 146, 60, 0.25)' : 'rgba(255, 255, 255, 0.05)',
                                        color: isSelected ? '#fed7aa' : 'var(--text-secondary)',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '6px',
                                        transition: 'all 0.15s ease'
                                      }}
                                    >
                                      {isSelected ? <Check size={13} color="#fb923c" /> : <Plus size={13} />}
                                      {pt.name}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })()}
                      </div>

                      {/* Profit Breakdown — show when price is set */}
                      {(() => {
                        const {
                          rev: totalPrice,
                          basePrice,
                          discountPercent: projDiscPct,
                          cost: compCost,
                          extraProfit,
                          storeShare,
                          partnerShareTotal,
                        } = getProjectFinancials(project, orders, products, effectivePartners);
                        if (totalPrice > 0) {
                          const activePartnerIds = partnerSelections[project.id] !== undefined 
                            ? partnerSelections[project.id] 
                            : (project.assignedPartnerIds || []);
                          const assignedList = effectivePartners.filter(p => activePartnerIds.includes(p.id));
                          const perPartnerShare = assignedList.length > 0 ? partnerShareTotal / assignedList.length : partnerShareTotal;

                          return (
                            <div style={{ marginBottom: '14px' }}>
                              <div style={{
                                display: 'grid',
                                gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
                                gap: '10px',
                                padding: '12px',
                                borderRadius: '10px',
                                background: 'rgba(0, 0, 0, 0.3)',
                                border: '1px solid rgba(255, 255, 255, 0.06)'
                              }}>
                                <div style={{ textAlign: 'center' }}>
                                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 600 }}>{isAr ? 'السعر الكلي' : 'Total Price'}</div>
                                  <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#c084fc' }}>{totalPrice.toFixed(0)} {isAr ? 'ج.م' : 'EGP'}</div>
                                  {projDiscPct > 0 && (
                                    <div style={{ fontSize: '0.68rem', color: '#fb923c', fontWeight: 700 }}>
                                      {projDiscPct}% Off ({isAr ? 'من' : 'from'} {basePrice.toFixed(0)})
                                    </div>
                                  )}
                                </div>
                                <div style={{ textAlign: 'center' }}>
                                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                                    {isAr ? 'إجمالي الطلب / التكلفة' : 'Total Order Cost'}
                                    {project.linkedOrderNumber && <span style={{ color: 'var(--volt-green)', display: 'block', fontSize: '0.68rem' }}>🔗 #{project.linkedOrderNumber}</span>}
                                  </div>
                                  <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#facc15' }}>{compCost.toFixed(0)} {isAr ? 'ج.م' : 'EGP'}</div>
                                </div>
                                <div style={{ textAlign: 'center' }}>
                                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 600 }}>{isAr ? 'الربح الإضافي' : 'Extra Profit'}</div>
                                  <div style={{ fontSize: '1.1rem', fontWeight: 800, color: extraProfit > 0 ? 'var(--volt-green)' : '#ff4d4d' }}>{extraProfit.toFixed(0)} {isAr ? 'ج.م' : 'EGP'}</div>
                                </div>
                                <div style={{ textAlign: 'center' }}>
                                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 600 }}>{isAr ? 'حصة المتجر المحددة' : 'Store Share (Set)'}</div>
                                  <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#38bdf8' }}>{storeShare.toFixed(0)} {isAr ? 'ج.م' : 'EGP'}</div>
                                </div>
                                <div style={{ textAlign: 'center' }}>
                                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 600 }}>{isAr ? 'حصة الشركاء' : 'Partners Share'}</div>
                                  <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#fb923c' }}>{partnerShareTotal.toFixed(0)} {isAr ? 'ج.م' : 'EGP'}</div>
                                </div>
                              </div>

                              {/* Per-partner split details badge */}
                              <div style={{ 
                                marginTop: '6px', 
                                padding: '6px 12px', 
                                borderRadius: '8px', 
                                background: 'rgba(251, 146, 60, 0.1)', 
                                border: '1px solid rgba(251, 146, 60, 0.25)', 
                                fontSize: '0.8rem',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                flexWrap: 'wrap',
                                gap: '6px'
                              }}>
                                <span style={{ color: '#fed7aa', fontWeight: 600 }}>
                                  {assignedList.length === 0 ? (
                                    isAr ? '⚠️ لم يتم اختيار شريك للعمل على المشروع بعد.' : '⚠️ No partner chosen yet.'
                                  ) : assignedList.length === 1 ? (
                                    isAr ? `نصيب ${assignedList[0].name}: ${partnerShareTotal.toFixed(2)} ج.م (النسبة كاملة)` : `${assignedList[0].name}'s share: ${partnerShareTotal.toFixed(2)} EGP`
                                  ) : (
                                    isAr 
                                      ? `التقسيم بالتساوي (${assignedList.length} شركاء): ${assignedList.map(p => `${p.name}: ${perPartnerShare.toFixed(2)} ج.م`).join('  •  ')}`
                                      : `Split equally (${assignedList.length} partners): ${assignedList.map(p => `${p.name}: ${perPartnerShare.toFixed(2)} EGP`).join('  •  ')}`
                                  )}
                                </span>
                              </div>
                            </div>
                          );
                        }
                        return null;
                      })()}

                      {/* PDF Receipt & Delete */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                        <button
                          className="btn btn-secondary"
                          onClick={() => generateProjectInvoicePDF(project)}
                          title="Download Official Project PDF Receipt"
                          style={{ padding: '8px 14px', fontSize: '0.85rem' }}
                        >
                          <Download size={15} />
                          Download PDF Receipt
                        </button>

                        <button
                          className="btn btn-danger"
                          onClick={async () => {
                            if (window.confirm(`Are you sure you want to delete project "${project.projectName}"?`)) {
                              await deleteProjectOrder(project.id);
                            }
                          }}
                          title="Delete Project Order"
                          style={{ padding: '8px 12px', fontSize: '0.85rem' }}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="empty-state">
              <FolderKanban size={48} color="#a855f7" />
              <p>{projectSearch || projectStatusFilter !== 'all' ? 'No project orders match your filters.' : 'No custom project orders submitted yet.'}</p>
            </div>
          )}
        </div>
      ) : activeTab === 'categories' ? (
        <div className="categories-manager">
          <div className="add-category-form" style={{ display: 'flex', gap: '10px', marginBottom: '20px' }}>
            <input 
              type="text" 
              value={newCategoryName} 
              onChange={e => setNewCategoryName(e.target.value)} 
              placeholder="New Category Name" 
              className="form-input"
              style={{ maxWidth: '300px' }}
            />
            <button className="btn btn-primary" onClick={handleAddCategory}>
              <Plus size={18} />
              Add Category
            </button>
          </div>
          <div className="table-container">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Category Name</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {categories && categories.length > 0 ? (
                  categories.map(cat => (
                    <tr key={cat}>
                      <td>
                        {editingCategory === cat ? (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <Tag size={16} style={{ color: 'var(--volt-green)' }} />
                            <input
                              type="text"
                              className="form-input"
                              value={editCategoryName}
                              onChange={e => setEditCategoryName(e.target.value)}
                              onKeyDown={e => { if (e.key === 'Enter') handleSaveCategory(); if (e.key === 'Escape') handleCancelEditCategory(); }}
                              autoFocus
                              style={{ maxWidth: '250px', padding: '6px 12px' }}
                            />
                          </div>
                        ) : (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: '500' }}>
                            <Tag size={16} style={{ color: 'var(--volt-green)' }} />
                            {cat}
                          </div>
                        )}
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          {editingCategory === cat ? (
                            <>
                              <button className="btn-icon edit" onClick={handleSaveCategory} title="Save" style={{ color: 'var(--volt-green)' }}>
                                <Check size={16} />
                              </button>
                              <button className="btn-icon delete" onClick={handleCancelEditCategory} title="Cancel">
                                <X size={16} />
                              </button>
                            </>
                          ) : (
                            <>
                              <button className="btn-icon edit" onClick={() => handleStartEditCategory(cat)} title="Edit Category">
                                <Edit size={16} />
                              </button>
                              <button className="btn-icon delete" onClick={() => deleteCategory(cat)} title="Delete Category">
                                <Trash2 size={16} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="2" style={{ textAlign: 'center', padding: '3rem' }}>
                      <div className="empty-state">
                        <Tag size={48} />
                        <p>No categories found.</p>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {/* Product Form Modal */}
      {isFormOpen && (
        <ProductForm 
          product={editingProduct} 
          onClose={() => setIsFormOpen(false)} 
        />
      )}

      {/* Order Edit Modal */}
      {editingOrder && (
        <OrderEditModal 
          order={editingOrder}
          products={products}
          onClose={() => setEditingOrder(null)}
          onSave={handleSaveOrderFromModal}
        />
      )}
    </div>
  );
}

export default AdminDashboard;
