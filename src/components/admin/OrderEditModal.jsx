import { useState, useRef, useEffect } from 'react';
import { X, Save, Plus, Trash2, Package, Truck, DollarSign, User, Phone, Search, Cpu, Check, AlertCircle } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useOverlayBehavior } from '../../hooks/useBodyScrollLock';
import { clampDiscountPercent } from '../../utils/costCalculator';
import './OrderEditModal.css';

function OrderEditModal({ order = {}, products = [], onClose, onSave }) {
  const { isArabic, lang } = useLanguage();
  const isAr = Boolean(isArabic || lang === 'ar' || (typeof document !== 'undefined' && document.documentElement.dir === 'rtl'));
  useOverlayBehavior(true, onClose);

  const isNew = !order?.id;
  const [customerName, setCustomerName] = useState(order?.customerName || '');
  const [customerPhone, setCustomerPhone] = useState(order?.customerPhone || '');
  const [status, setStatus] = useState(order?.status || 'Pending');
  const [cancelReason, setCancelReason] = useState(order?.cancelReason || '');
  const [isDelivery, setIsDelivery] = useState(Boolean(order?.isDelivery));
  const [deliveryZone, setDeliveryZone] = useState(order?.deliveryZone || 'New Damietta');
  const [deliveryLocation, setDeliveryLocation] = useState(order?.deliveryLocation || '');
  const [deliveryFee, setDeliveryFee] = useState(order?.deliveryFee !== undefined ? order.deliveryFee : (order?.isDelivery ? 40 : 0));
  
  const [paymentMethod, setPaymentMethod] = useState(order?.paymentMethod || 'cash');
  const [paymentFee, setPaymentFee] = useState(order?.paymentFee || 0);
  const [discountPercent, setDiscountPercent] = useState(order?.discountPercent !== undefined && order?.discountPercent !== null ? String(order.discountPercent) : '');

  const [items, setItems] = useState(() => (order?.items || []).map(item => ({ ...item })));

  // Add item selector states
  const [selectedProdId, setSelectedProdId] = useState('');
  const [selectedVariantName, setSelectedVariantName] = useState('');
  const [addQty, setAddQty] = useState(1);
  const [addPrice, setAddPrice] = useState('');
  const [addSpec, setAddSpec] = useState('');

  // Search & dropdown states
  const [searchQuery, setSearchQuery] = useState('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);

  const selectedProductObj = products.find(p => p.id === selectedProdId);

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelectProduct = (prod) => {
    setSelectedProdId(prod.id);
    setIsDropdownOpen(false);
    setSearchQuery('');
    if (Array.isArray(prod.variants) && prod.variants.length > 0) {
      setSelectedVariantName(prod.variants[0].name);
      setAddPrice(prod.variants[0].currentPrice || prod.currentPrice);
    } else {
      setSelectedVariantName('');
      setAddPrice(prod.currentPrice);
    }
  };

  const handleVariantSelectChange = (e) => {
    const varName = e.target.value;
    setSelectedVariantName(varName);
    if (selectedProductObj && Array.isArray(selectedProductObj.variants)) {
      const v = selectedProductObj.variants.find(vr => vr.name === varName);
      if (v) setAddPrice(v.currentPrice || selectedProductObj.currentPrice);
    }
  };

  const handleAddItem = () => {
    if (!selectedProductObj) return;
    const price = parseFloat(addPrice) || parseFloat(selectedProductObj.currentPrice) || 0;
    const qty = parseInt(addQty, 10) || 1;
    const varStr = selectedVariantName ? ` (${selectedVariantName})` : '';

    const newItem = {
      id: selectedProductObj.id,
      sku: selectedProductObj.sku || 'N/A',
      name: `${selectedProductObj.name}${varStr}`,
      productName: selectedProductObj.name,
      selectedVariant: selectedVariantName || null,
      customSpecification: addSpec ? addSpec.trim() : null,
      price: price,
      quantity: qty,
      imageUrl: selectedProductObj.imageUrl || null
    };

    setItems(prev => [...prev, newItem]);
    setSelectedProdId('');
    setSelectedVariantName('');
    setAddQty(1);
    setAddPrice('');
    setAddSpec('');
  };

  const handleRemoveItem = (index) => {
    setItems(prev => prev.filter((_, i) => i !== index));
  };

  const handleItemQtyChange = (index, delta) => {
    setItems(prev => prev.map((item, i) => {
      if (i === index) {
        const newQty = Math.max(1, (parseInt(item.quantity, 10) || 1) + delta);
        return { ...item, quantity: newQty };
      }
      return item;
    }));
  };

  const handleItemPriceChange = (index, val) => {
    setItems(prev => prev.map((item, i) => {
      if (i === index) {
        return { ...item, price: parseFloat(val) || 0 };
      }
      return item;
    }));
  };

  const handleItemSpecChange = (index, val) => {
    setItems(prev => prev.map((item, i) => {
      if (i === index) {
        return { ...item, customSpecification: val };
      }
      return item;
    }));
  };

  // Filter products for dropdown
  const filteredProducts = products.filter(p => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    const name = (p.name || '').toLowerCase();
    const sku = (p.sku || '').toLowerCase();
    const cat = (p.category || '').toLowerCase();
    return name.includes(q) || sku.includes(q) || cat.includes(q);
  });

  // Calculations
  const itemsSubtotal = items.reduce((sum, item) => sum + ((parseFloat(item.price) || 0) * (parseInt(item.quantity, 10) || 1)), 0);
  const discountPctVal = clampDiscountPercent(discountPercent);
  const discountAmountVal = Math.round(itemsSubtotal * (discountPctVal / 100) * 100) / 100;
  const discountedItemsTotal = Math.max(0, itemsSubtotal - discountAmountVal);
  const deliveryFeeVal = isDelivery ? (parseFloat(deliveryFee) || 0) : 0;
  const paymentFeeVal = parseFloat(paymentFee) || 0;
  const calculatedTotal = discountedItemsTotal + deliveryFeeVal + paymentFeeVal;

  const [customTotal, setCustomTotal] = useState(order?.total !== undefined ? order.total : calculatedTotal);
  const [useCustomTotal, setUseCustomTotal] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const finalOrderTotal = useCustomTotal ? (parseFloat(customTotal) || 0) : calculatedTotal;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSaving) return;
    if (items.length === 0) {
      alert(isAr ? "يجب إضافة صنف واحد على الأقل للطلب." : "Order must have at least one item.");
      return;
    }

    const updatedData = {
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      status,
      cancelReason: status === 'Cancelled' ? (cancelReason.trim() || (isAr ? 'تم الإلغاء بواسطة الإدارة' : 'Cancelled by Admin')) : null,
      isDelivery,
      deliveryZone: isDelivery ? deliveryZone : 'Store Pickup',
      deliveryLocation: isDelivery ? (deliveryLocation.trim() || 'Damietta') : 'Store Pickup',
      deliveryFee: deliveryFeeVal,
      paymentMethod,
      paymentFee: paymentFeeVal,
      discountPercent: discountPctVal,
      discountAmount: discountAmountVal,
      itemsSubtotal,
      items,
      useCustomTotal,
      total: finalOrderTotal,
      updatedAt: new Date().toISOString()
    };

    try {
      setIsSaving(true);
      await onSave(order, updatedData, items);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="modal-overlay">
      <div className="modal-content order-edit-modal">
        <div className="modal-header">
          <div>
            <h2>
              {isNew 
                ? (isAr ? '➕ إضافة طلب جديد' : '➕ Create New Order') 
                : (isAr ? `تعديل الطلب #${order.orderNumber || (order.id && order.id.slice(-6).toUpperCase()) || ''}` : `Edit Order #${order.orderNumber || (order.id && order.id.slice(-6).toUpperCase()) || ''}`)}
            </h2>
            <span className="order-edit-subtitle">
              {isNew 
                ? (isAr ? 'إنشاء طلب يدوي وتحديد الأصناف والمشتري' : 'Create a manual order with customer info, items and pricing')
                : (isAr ? 'تعديل بيانات العميل، الأصناف، مصاريف الشحن، أو الحالة' : 'Modify customer info, items, fees, or status')}
            </span>
          </div>
          <button className="btn-icon close-btn" onClick={onClose} type="button">
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="order-edit-form">
          {/* Customer Info Section */}
          <div className="form-section">
            <h3 className="section-title"><User size={16} /> {isAr ? 'بيانات العميل والطلب' : 'Customer Information'}</h3>
            <div className="form-row">
              <div className="form-group flex-1">
                <label className="form-label">{isAr ? 'اسم العميل' : 'Customer Name'}</label>
                <input
                  type="text"
                  className="form-input"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder={isAr ? "أحمد محمد" : "Customer name"}
                  required
                />
              </div>
              <div className="form-group flex-1">
                <label className="form-label">{isAr ? 'رقم الهاتف' : 'Phone Number'}</label>
                <input
                  type="text"
                  className="form-input"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="01012345678"
                  required
                />
              </div>
              <div className="form-group flex-1">
                <label className="form-label">{isAr ? 'حالة الطلب' : 'Status'}</label>
                <select
                  className="form-input"
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                >
                  <option value="Pending">{isAr ? 'قيد الانتظار (Pending)' : 'Pending'}</option>
                  <option value="Delayed">{isAr ? 'مؤجل (Delayed)' : 'Delayed'}</option>
                  <option value="Processing">{isAr ? 'قيد التجهيز (Processing)' : 'Processing'}</option>
                  <option value="Shipped">{isAr ? 'تم الشحن (Shipped)' : 'Shipped'}</option>
                  <option value="Delivered">{isAr ? 'تم التسليم (Delivered)' : 'Delivered'}</option>
                  <option value="Returned">{isAr ? 'مرتجع (Returned)' : 'Returned'}</option>
                  <option value="Cancelled">{isAr ? 'ملغي (Cancelled)' : 'Cancelled'}</option>
                </select>
              </div>
            </div>

            {status === 'Cancelled' && (
              <div className="form-group mt-2">
                <label className="form-label" style={{ color: '#ff4d4d' }}>{isAr ? 'سبب الإلغاء' : 'Cancellation Reason'}</label>
                <input
                  type="text"
                  className="form-input"
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder={isAr ? "اكتب سبب الإلغاء..." : "Reason for cancellation..."}
                />
              </div>
            )}
          </div>

          {/* Delivery & Payment Settings */}
          <div className="form-section">
            <div className="form-row">
              {/* Delivery Settings */}
              <div className="form-group flex-1 option-card">
                <div className="option-card-header">
                  <label className="option-toggle-label">
                    <input
                      type="checkbox"
                      checked={isDelivery}
                      onChange={(e) => setIsDelivery(e.target.checked)}
                    />
                    <Truck size={16} />
                    <span>{isAr ? 'توصيل ديليفري / شحن' : 'Home Delivery'}</span>
                  </label>
                </div>
                {isDelivery && (
                  <div className="option-card-body">
                    <div className="form-row">
                      <div className="form-group flex-1">
                        <label className="form-label">{isAr ? 'المنطقة' : 'Zone'}</label>
                        <select
                          className="form-input"
                          value={deliveryZone}
                          onChange={(e) => setDeliveryZone(e.target.value)}
                        >
                          <option value="New Damietta">{isAr ? 'دمياط الجديدة' : 'New Damietta'}</option>
                          <option value="Outside New Damietta">{isAr ? 'خارج دمياط الجديدة' : 'Outside New Damietta'}</option>
                        </select>
                      </div>
                      <div className="form-group flex-1">
                        <label className="form-label">{isAr ? 'مصاريف الشحن (ج.م)' : 'Shipping Fee (EGP)'}</label>
                        <input
                          type="number"
                          className="form-input"
                          value={deliveryFee}
                          onChange={(e) => setDeliveryFee(parseFloat(e.target.value) || 0)}
                        />
                      </div>
                    </div>
                    <div className="form-group mt-2">
                      <label className="form-label">{isAr ? 'عنوان التوصيل بالتفصيل' : 'Detailed Delivery Address'}</label>
                      <input
                        type="text"
                        className="form-input"
                        value={deliveryLocation}
                        onChange={(e) => setDeliveryLocation(e.target.value)}
                        placeholder={isAr ? "الشارع، رقم العمارة، الشقة..." : "Street, building, apartment..."}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Payment Method */}
              <div className="form-group flex-1 option-card">
                <div className="option-card-header">
                  <span className="option-toggle-label">
                    <DollarSign size={16} />
                    <span>{isAr ? 'طريقة الدفع' : 'Payment Method'}</span>
                  </span>
                </div>
                <div className="option-card-body">
                  <div className="form-row">
                    <div className="form-group flex-1">
                      <label className="form-label">{isAr ? 'الوسيلة' : 'Method'}</label>
                      <select
                        className="form-input"
                        value={paymentMethod}
                        onChange={(e) => setPaymentMethod(e.target.value)}
                      >
                        <option value="cash">{isAr ? 'كاش عند الاستلام' : 'Cash on Delivery'}</option>
                        <option value="vodafone_cash">{isAr ? 'فودافون كاش' : 'Vodafone Cash'}</option>
                        <option value="instapay">{isAr ? 'إنستاباي InstaPay' : 'InstaPay'}</option>
                      </select>
                    </div>
                    <div className="form-group flex-1">
                      <label className="form-label">{isAr ? 'رسوم الدفع إن وجدت (ج.م)' : 'Payment Fee (EGP)'}</label>
                      <input
                        type="number"
                        className="form-input"
                        value={paymentFee}
                        onChange={(e) => setPaymentFee(parseFloat(e.target.value) || 0)}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Order Items Table */}
          <div className="form-section">
            <h3 className="section-title"><Package size={16} /> {isAr ? 'أصناف ومكونات الطلب' : 'Order Items'} ({items.length})</h3>
            
            {items.length > 0 ? (
              <div className="edit-items-table-wrapper">
                <table className="edit-items-table">
                  <thead>
                    <tr>
                      <th>{isAr ? 'الصنف / المكون' : 'Item'}</th>
                      <th>{isAr ? 'المواصفة / القيمة' : 'Spec / Value'}</th>
                      <th style={{ width: '110px' }}>{isAr ? 'سعر الوحدة' : 'Unit Price'}</th>
                      <th style={{ width: '110px' }}>{isAr ? 'الكمية' : 'Quantity'}</th>
                      <th style={{ width: '100px' }}>{isAr ? 'الإجمالي' : 'Subtotal'}</th>
                      <th style={{ width: '40px' }}></th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item, index) => (
                      <tr key={index}>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            {item.imageUrl ? (
                              <img src={item.imageUrl} alt="" style={{ width: '32px', height: '32px', borderRadius: '4px', objectFit: 'cover' }} />
                            ) : (
                              <div style={{ width: '32px', height: '32px', borderRadius: '4px', background: 'rgba(255,255,255,0.06)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                <Cpu size={16} color="var(--text-muted)" />
                              </div>
                            )}
                            <div>
                              <strong>{item.name}</strong>
                              {item.sku && <span className="item-sku-tag">SKU: {item.sku}</span>}
                            </div>
                          </div>
                        </td>
                        <td>
                          <input
                            type="text"
                            className="form-input table-input"
                            placeholder={isAr ? "ملاحظة / قيمة (اختياري)" : "Note / value (optional)"}
                            value={item.customSpecification || ''}
                            onChange={(e) => handleItemSpecChange(index, e.target.value)}
                          />
                        </td>
                        <td>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            className="form-input table-input text-right"
                            value={item.price}
                            onChange={(e) => handleItemPriceChange(index, e.target.value)}
                          />
                        </td>
                        <td>
                          <div className="table-qty-controls">
                            <button
                              type="button"
                              className="qty-btn"
                              onClick={() => handleItemQtyChange(index, -1)}
                              disabled={item.quantity <= 1}
                            >−</button>
                            <span className="qty-value">{item.quantity}</span>
                            <button
                              type="button"
                              className="qty-btn"
                              onClick={() => handleItemQtyChange(index, 1)}
                            >+</button>
                          </div>
                        </td>
                        <td className="text-right">
                          {((parseFloat(item.price) || 0) * (parseInt(item.quantity, 10) || 1)).toFixed(2)} {isAr ? 'ج.م' : 'EGP'}
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn-icon delete-btn"
                            onClick={() => handleRemoveItem(index)}
                            title={isAr ? "حذف الصنف" : "Remove item"}
                          >
                            <Trash2 size={15} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div style={{ padding: '16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.9rem', border: '1px dashed var(--border-color)', borderRadius: '8px', marginBottom: '14px' }}>
                {isAr ? 'لا توجد أصناف في الطلب بعد. استخدم خانة البحث أدناه لاختيار وإضافة المكونات.' : 'No items added yet. Use the component search below to select and add items.'}
              </div>
            )}

            {/* Smart Search & Component Picker Bar */}
            <div className="add-item-bar" ref={dropdownRef}>
              <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--volt-green)', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Search size={15} />
                {isAr ? 'بحث واختيار مكون من المتجر:' : 'Search & Add Component from Store:'}
              </div>

              {!selectedProductObj ? (
                /* Search Box with Live Dropdown */
                <div className="product-search-picker-wrapper">
                  <div className="product-search-input-box">
                    <Search size={16} className="search-box-icon" />
                    <input
                      type="text"
                      className="form-input product-search-input"
                      placeholder={isAr ? "ابحث عن المكون بالاسم، الكود SKU، أو القسم..." : "Search component by name, SKU, or category..."}
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        setIsDropdownOpen(true);
                      }}
                      onFocus={() => setIsDropdownOpen(true)}
                    />
                    {searchQuery && (
                      <button 
                        type="button" 
                        className="btn-clear-search" 
                        onClick={() => { setSearchQuery(''); setIsDropdownOpen(false); }}
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>

                  {isDropdownOpen && (
                    <div className="product-dropdown-list">
                      {filteredProducts.length > 0 ? (
                        filteredProducts.slice(0, 40).map(p => (
                          <div
                            key={p.id}
                            className="product-dropdown-item"
                            onClick={() => handleSelectProduct(p)}
                          >
                            {p.imageUrl ? (
                              <img src={p.imageUrl} alt={p.name} className="product-dropdown-thumb" />
                            ) : (
                              <div className="product-dropdown-thumb placeholder">
                                <Cpu size={20} color="var(--volt-green)" />
                              </div>
                            )}
                            <div className="product-dropdown-info">
                              <div className="dropdown-prod-name">{p.name}</div>
                              <div className="dropdown-prod-meta">
                                {p.category && <span className="meta-badge cat">{p.category}</span>}
                                {p.sku && <span className="meta-badge sku">SKU: {p.sku}</span>}
                                <span className={`meta-badge stock ${p.stock > 0 ? 'in' : 'out'}`}>
                                  {isAr ? `المخزون: ${p.stock}` : `Stock: ${p.stock}`}
                                </span>
                              </div>
                            </div>
                            <div className="product-dropdown-price">
                              {p.currentPrice} <span style={{ fontSize: '0.75rem' }}>{isAr ? 'ج.م' : 'EGP'}</span>
                            </div>
                          </div>
                        ))
                      ) : (
                        <div className="dropdown-no-results">
                          <AlertCircle size={16} />
                          <span>{isAr ? 'لم يتم العثور على مكون يطابق البحث' : 'No components found matching your search'}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                /* Selected Product Configuration Card */
                <div className="selected-product-card">
                  <div className="selected-product-header">
                    <div className="selected-product-info">
                      {selectedProductObj.imageUrl ? (
                        <img src={selectedProductObj.imageUrl} alt={selectedProductObj.name} className="selected-prod-thumb" />
                      ) : (
                        <div className="selected-prod-thumb placeholder">
                          <Cpu size={22} color="var(--volt-green)" />
                        </div>
                      )}
                      <div>
                        <div className="selected-prod-title">{selectedProductObj.name}</div>
                        <div className="selected-prod-sub">
                          <span>{isAr ? 'السعر:' : 'Price:'} <strong>{selectedProductObj.currentPrice} {isAr ? 'ج.م' : 'EGP'}</strong></span>
                          <span>•</span>
                          <span className={selectedProductObj.stock > 0 ? 'text-success' : 'text-danger'}>
                            {isAr ? `المخزون: ${selectedProductObj.stock}` : `Stock: ${selectedProductObj.stock}`}
                          </span>
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        setSelectedProdId('');
                        setSelectedVariantName('');
                        setAddSpec('');
                        setAddPrice('');
                      }}
                      style={{ fontSize: '0.78rem', padding: '4px 10px' }}
                    >
                      <X size={14} /> {isAr ? 'تغيير المكون' : 'Change Component'}
                    </button>
                  </div>

                  {/* Add details row */}
                  <div className="add-item-inputs" style={{ marginTop: '12px' }}>
                    {selectedProductObj.variants && selectedProductObj.variants.length > 0 && (
                      <div className="add-field-box flex-1">
                        <label className="add-field-label">{isAr ? 'المتغير / النوع' : 'Variant'}</label>
                        <select
                          className="form-input"
                          value={selectedVariantName}
                          onChange={handleVariantSelectChange}
                        >
                          {selectedProductObj.variants.map((v, idx) => (
                            <option key={idx} value={v.name}>{v.name} ({v.currentPrice} {isAr ? 'ج.م' : 'EGP'})</option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="add-field-box flex-1">
                      <label className="add-field-label">{isAr ? 'المواصفة / ملحوظة (اختياري)' : 'Spec / Note (Optional)'}</label>
                      <input
                        type="text"
                        placeholder={isAr ? "مثال: 100uF أو 5V" : "e.g. 100uF or 5V"}
                        className="form-input"
                        value={addSpec}
                        onChange={(e) => setAddSpec(e.target.value)}
                      />
                    </div>

                    <div className="add-field-box" style={{ width: '110px' }}>
                      <label className="add-field-label">{isAr ? 'السعر (ج.م)' : 'Price (EGP)'}</label>
                      <input
                        type="number"
                        placeholder="Price"
                        step="0.01"
                        className="form-input"
                        value={addPrice}
                        onChange={(e) => setAddPrice(e.target.value)}
                      />
                    </div>

                    <div className="add-field-box" style={{ width: '90px' }}>
                      <label className="add-field-label">{isAr ? 'الكمية' : 'Qty'}</label>
                      <input
                        type="number"
                        placeholder="Qty"
                        min="1"
                        className="form-input"
                        value={addQty}
                        onChange={(e) => setAddQty(e.target.value)}
                      />
                    </div>

                    <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={handleAddItem}
                        style={{ height: '38px', padding: '0 16px', display: 'flex', alignItems: 'center', gap: '6px' }}
                      >
                        <Plus size={16} /> {isAr ? 'إضافة للطلب' : 'Add to Order'}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Totals & Overrides */}
          <div className="form-section totals-section">
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap', marginBottom: '12px' }}>
              <label className="form-label" style={{ margin: 0, color: '#fb923c', fontWeight: 700 }}>
                {isAr ? 'نسبة الخصم (% Off):' : 'Discount (% Off):'}
              </label>
              <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  max="100"
                  className="form-input"
                  placeholder="0"
                  value={discountPercent}
                  onChange={(e) => setDiscountPercent(e.target.value)}
                  style={{ width: '100px', paddingRight: '26px', fontWeight: 'bold', borderColor: 'rgba(251, 146, 60, 0.4)' }}
                />
                <span style={{ position: 'absolute', right: '8px', color: '#fb923c', fontWeight: 700 }}>%</span>
              </div>
              {discountPctVal > 0 && (
                <span style={{ fontSize: '0.82rem', color: '#fb923c', fontWeight: 700 }}>
                  -{discountAmountVal.toFixed(2)} {isAr ? 'ج.م' : 'EGP'} ({discountPctVal}% Off)
                </span>
              )}
            </div>

            <div className="totals-summary-box">
              <div className="summary-line">
                <span>{isAr ? 'مجموع الأصناف:' : 'Items Subtotal:'}</span>
                <span>{itemsSubtotal.toFixed(2)} {isAr ? 'ج.م' : 'EGP'}</span>
              </div>
              {discountPctVal > 0 && (
                <div className="summary-line" style={{ color: '#fb923c', fontWeight: 700 }}>
                  <span>{isAr ? `الخصم (${discountPctVal}%):` : `Discount (${discountPctVal}% Off):`}</span>
                  <span>-{discountAmountVal.toFixed(2)} {isAr ? 'ج.م' : 'EGP'}</span>
                </div>
              )}
              {isDelivery && deliveryFeeVal > 0 && (
                <div className="summary-line">
                  <span>{isAr ? 'مصاريف التوصيل:' : 'Shipping Fee:'}</span>
                  <span>+{deliveryFeeVal.toFixed(2)} {isAr ? 'ج.م' : 'EGP'}</span>
                </div>
              )}
              {paymentFeeVal > 0 && (
                <div className="summary-line" style={{ color: '#ff4d4d' }}>
                  <span>{isAr ? 'رسوم الدفع:' : 'Payment Fee:'}</span>
                  <span>+{paymentFeeVal.toFixed(2)} {isAr ? 'ج.م' : 'EGP'}</span>
                </div>
              )}
              <div className="summary-line total-line">
                <span>{isAr ? 'الإجمالي المحسوب:' : 'Calculated Total:'}</span>
                <span className="total-highlight">{calculatedTotal.toFixed(2)} {isAr ? 'ج.م' : 'EGP'}</span>
              </div>
            </div>

            <div className="custom-total-override">
              <label className="option-toggle-label">
                <input
                  type="checkbox"
                  checked={useCustomTotal}
                  onChange={(e) => setUseCustomTotal(e.target.checked)}
                />
                <span>{isAr ? 'تعديل الإجمالي يدوياً بمبلغ مخصص' : 'Override Total Amount Manually'}</span>
              </label>
              {useCustomTotal && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '8px' }}>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    className="form-input"
                    value={customTotal}
                    onChange={(e) => setCustomTotal(e.target.value)}
                    style={{ width: '130px', fontWeight: 'bold' }}
                  />
                  <span>{isAr ? 'ج.م' : 'EGP'}</span>
                </div>
              )}
            </div>
          </div>

          {/* Modal Footer */}
          <div className="modal-footer" style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={isSaving}>
              {isAr ? 'إلغاء' : 'Cancel'}
            </button>
            <button type="submit" className="btn btn-primary" disabled={isSaving}>
              <Save size={18} /> {isSaving ? (isAr ? 'جاري الحفظ...' : 'Saving...') : (isNew ? (isAr ? 'حفظ وإنشاء الطلب' : 'Create Order') : (isAr ? 'حفظ تعديلات الطلب' : 'Save Order Changes'))}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default OrderEditModal;
