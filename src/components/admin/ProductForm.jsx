import { useState, useEffect, useRef } from 'react';
import { useProducts } from '../../context/ProductContext';
import { useCategories } from '../../context/CategoryContext';
import { useLanguage } from '../../context/LanguageContext';
import { useOverlayBehavior } from '../../hooks/useBodyScrollLock';
import { compressImageToDataUrl, assertFirestoreDocumentSize } from '../../services/storageService';
import { X, Save, Upload, Clipboard, Plus, Trash2, PackagePlus } from 'lucide-react';
import './ProductForm.css';

function ProductForm({ product, onClose }) {
  const { addProduct, updateProduct } = useProducts();
  const { categories } = useCategories();
  const { isArabic, lang } = useLanguage();
  const isAr = Boolean(isArabic || lang === 'ar' || (typeof document !== 'undefined' && document.documentElement.dir === 'rtl'));
  useOverlayBehavior(true, onClose);
  const fileInputRef = useRef(null);
  const galleryInputRef = useRef(null);
  const dropZoneRef = useRef(null);
  const galleryDropZoneRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isGalleryDragging, setIsGalleryDragging] = useState(false);
  const [pasteTarget, setPasteTarget] = useState('main'); // 'main' or 'gallery'
  const [isSaving, setIsSaving] = useState(false);

  // New Stock Addition state (only used when editing an existing product)
  const [newStockQty, setNewStockQty] = useState('');
  const [newStockCost, setNewStockCost] = useState('');
  const [showNewStockCost, setShowNewStockCost] = useState(false);
  
  const [formData, setFormData] = useState({
    name: '',
    category: categories && categories.length > 0 ? categories[0] : '',
    originalPrice: '',
    currentPrice: '',
    realPrice: '',
    stock: '',
    imageUrl: '',
    galleryImages: [],
    description: '',
    variants: [],
    requiresSpecification: false
  });

  useEffect(() => {
    if (product) {
      setFormData({
        name: product.name,
        category: product.category,
        originalPrice: product.originalPrice,
        currentPrice: product.currentPrice,
        realPrice: product.realPrice !== undefined ? product.realPrice : '',
        stock: product.stock,
        imageUrl: product.imageUrl || '',
        galleryImages: product.galleryImages || [],
        description: product.description || '',
        variants: product.variants || [],
        requiresSpecification: Boolean(product.requiresSpecification)
      });
    }
  }, [product]);

  const handleAddVariant = () => {
    setFormData(prev => ({
      ...prev,
      variants: [...(prev.variants || []), { name: '', currentPrice: prev.currentPrice || '', realPrice: prev.realPrice || '', stock: prev.stock || '' }]
    }));
  };

  const handleVariantChange = (index, field, value) => {
    setFormData(prev => {
      const updated = [...(prev.variants || [])];
      updated[index] = { ...updated[index], [field]: value };
      return { ...prev, variants: updated };
    });
  };

  const handleRemoveVariant = (index) => {
    setFormData(prev => ({
      ...prev,
      variants: (prev.variants || []).filter((_, i) => i !== index)
    }));
  };

  // Paste event listener for image copy/paste support
  useEffect(() => {
    const handlePaste = (e) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          e.preventDefault();
          const file = item.getAsFile();
          if (file) {
            if (pasteTarget === 'gallery') {
              handleGalleryImageFile(file);
            } else {
              handleImageFile(file);
            }
          }
          break;
        }
      }
    };

    document.addEventListener('paste', handlePaste);
    return () => document.removeEventListener('paste', handlePaste);
  }, [pasteTarget]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleImageFile = async (file) => {
    if (!file || !file.type.startsWith('image/')) return;
    try {
      const compressedDataUrl = await compressImageToDataUrl(file);
      setFormData(prev => ({ ...prev, imageUrl: compressedDataUrl }));
    } catch (err) {
      console.error('Failed to compress main image:', err);
    }
  };

  const handleGalleryImageFile = async (file) => {
    if (!file || !file.type.startsWith('image/')) return;
    try {
      const compressedDataUrl = await compressImageToDataUrl(file, 640, 0.62);
      setFormData(prev => ({
        ...prev,
        galleryImages: [...prev.galleryImages, compressedDataUrl]
      }));
    } catch (err) {
      console.error('Failed to compress gallery image:', err);
    }
  };

  const removeGalleryImage = (index) => {
    setFormData(prev => ({
      ...prev,
      galleryImages: prev.galleryImages.filter((_, i) => i !== index)
    }));
  };

  const handleFileSelect = (e) => {
    const file = e.target.files[0];
    handleImageFile(file);
  };

  const handleGalleryFileSelect = (e) => {
    const files = Array.from(e.target.files);
    files.forEach(file => handleGalleryImageFile(file));
    e.target.value = '';
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    handleImageFile(file);
  };

  const handleGalleryDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsGalleryDragging(true);
  };

  const handleGalleryDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsGalleryDragging(false);
  };

  const handleGalleryDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsGalleryDragging(false);
    const files = Array.from(e.dataTransfer.files);
    files.forEach(file => handleGalleryImageFile(file));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSaving) return;

    let finalStock = parseInt(formData.stock, 10) || 0;
    let finalRealPrice = parseFloat(formData.realPrice) || 0;

    // Build cost batches array
    let costBatches = [];

    if (product) {
      const hasNewBatch = Boolean(newStockQty && parseInt(newStockQty, 10) > 0);
      const existingBatches = Array.isArray(product.costBatches) ? product.costBatches : [];

      if (existingBatches.length <= 1 && !hasNewBatch) {
        // Keep single batch synced with edited realPrice & stock so updated cost takes effect
        costBatches = finalStock > 0 && finalRealPrice > 0 ? [{ qty: finalStock, cost: finalRealPrice }] : [];
      } else {
        costBatches = existingBatches.length > 0
          ? [...existingBatches]
          : (finalStock > 0 && finalRealPrice > 0 ? [{ qty: finalStock, cost: finalRealPrice }] : []);
      }

      // If new stock is being added, append a new batch (don't average)
      if (hasNewBatch) {
        const addQty = parseInt(newStockQty, 10);
        const addCost = parseFloat(newStockCost) || 0;
        costBatches.push({ qty: addQty, cost: addCost });
        finalStock = finalStock + addQty;
      }
    } else {
      // New product — single batch from the realPrice field
      if (finalStock > 0 && finalRealPrice > 0) {
        costBatches = [{ qty: finalStock, cost: finalRealPrice }];
      }
    }
    
    const formattedVariants = (formData.variants || [])
      .filter(v => v.name && v.name.trim())
      .map(v => ({
        name: v.name.trim(),
        currentPrice: parseFloat(v.currentPrice) || parseFloat(formData.currentPrice),
        realPrice: parseFloat(v.realPrice) !== undefined && !isNaN(parseFloat(v.realPrice)) ? parseFloat(v.realPrice) : (parseFloat(formData.realPrice) || 0),
        stock: v.stock !== '' ? parseInt(v.stock, 10) : parseInt(formData.stock, 10)
      }));

    const formattedData = {
      ...formData,
      originalPrice: parseFloat(formData.originalPrice),
      currentPrice: parseFloat(formData.currentPrice),
      realPrice: Math.round(finalRealPrice * 100) / 100,
      stock: finalStock,
      costBatches: costBatches,
      variants: formattedVariants,
      requiresSpecification: Boolean(formData.requiresSpecification)
    };

    try {
      setIsSaving(true);
      assertFirestoreDocumentSize(formattedData);
      if (product) {
        await updateProduct(product.id, formattedData);
      } else {
        await addProduct(formattedData);
      }
      onClose();
    } catch (err) {
      console.error('Failed to save product:', err);
      if (err?.code === 'FIRESTORE_DOC_TOO_LARGE') {
        alert(
          isAr
            ? 'حجم بيانات المنتج والصور يتجاوز حد Firestore المسموح (1 ميجابايت). يرجى تقليل عدد صور المعرض.'
            : err.message
        );
      } else {
        alert(isAr ? 'فشل حفظ المنتج.' : 'Failed to save product.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="modal-overlay">
      <div className="modal-content" dir={isAr ? 'rtl' : 'ltr'}>
        <div className="modal-header">
          <h2>{product ? (isAr ? 'تعديل المنتج' : 'Edit Product') : (isAr ? 'إضافة منتج جديد' : 'Add New Product')}</h2>
          <button className="btn-icon close-btn" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="product-form">
          <div className="form-row">
            <div className="form-group flex-2">
              <label className="form-label">{isAr ? 'اسم المنتج *' : 'Product Name *'}</label>
              <input
                type="text"
                name="name"
                className="form-input"
                value={formData.name}
                onChange={handleChange}
                placeholder={isAr ? 'مثال: ESP32 NodeMCU WiFi + Bluetooth' : 'e.g. ESP32 NodeMCU WiFi + Bluetooth'}
                required
              />
            </div>
            <div className="form-group flex-1">
              <label className="form-label">{isAr ? 'القسم *' : 'Category *'}</label>
              <select
                name="category"
                className="form-input"
                value={formData.category}
                onChange={handleChange}
                required
              >
                {categories.map(cat => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-row">
            <div className="form-group flex-1">
              <label className="form-label">{isAr ? 'سعر البيع بالمتجر (ج.م) *' : 'Selling Price (EGP) *'}</label>
              <input
                type="number"
                name="currentPrice"
                step="0.01"
                min="0"
                className="form-input"
                value={formData.currentPrice}
                onChange={handleChange}
                required
              />
            </div>
            <div className="form-group flex-1">
              <label className="form-label" style={{ color: 'var(--volt-yellow)' }}>
                {isAr ? 'سعر التكلفة الحقيقي (ج.م) *' : 'Real / Cost Price (EGP) *'}
              </label>
              <input
                type="number"
                name="realPrice"
                step="0.01"
                min="0"
                className="form-input"
                value={formData.realPrice}
                onChange={handleChange}
                placeholder={isAr ? 'تكلفة القطعة علينا' : 'Cost to us'}
                style={{ borderColor: 'rgba(234, 179, 8, 0.4)' }}
              />
            </div>
            <div className="form-group flex-1">
              <label className="form-label">{isAr ? 'السعر الأصلي (ج.م)' : 'Original Price (EGP)'}</label>
              <input
                type="number"
                name="originalPrice"
                step="0.01"
                min="0"
                className="form-input"
                value={formData.originalPrice}
                onChange={handleChange}
                required
              />
            </div>
            <div className="form-group flex-1">
              <label className="form-label">{isAr ? 'الكمية في المخزون *' : 'Stock Quantity *'}</label>
              <input
                type="number"
                name="stock"
                min="0"
                className="form-input"
                value={formData.stock}
                onChange={handleChange}
                required
              />
            </div>
          </div>

          {/* Add New Stock Section — only when editing an existing product */}
          {product && (
            <div className="form-group" style={{
              background: 'linear-gradient(135deg, rgba(0, 255, 136, 0.06) 0%, rgba(56, 189, 248, 0.04) 100%)',
              border: '1px dashed rgba(0, 255, 136, 0.35)',
              borderRadius: '14px',
              padding: '16px 20px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
                <PackagePlus size={20} color="var(--volt-green)" />
                <label className="form-label" style={{ margin: 0, color: 'var(--volt-green)', fontWeight: 800, fontSize: '0.95rem' }}>
                  {isAr ? 'إضافة مخزون جديد (بتكلفة مختلفة)' : 'Add New Stock (with different cost)'}
                </label>
              </div>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: '0 0 12px', lineHeight: '1.4' }}>
                {isAr 
                  ? 'أدخل كمية المخزون الجديد وتكلفته الحقيقية. كل دفعة مخزون تحتفظ بتكلفتها الخاصة بشكل منفصل.'
                  : 'Enter new stock qty and its real cost. Each stock batch keeps its own cost separately.'}
              </p>
              <div className="form-row" style={{ gap: '12px' }}>
                <div className="form-group flex-1">
                  <label className="form-label" style={{ fontSize: '0.82rem' }}>
                    {isAr ? 'كمية المخزون الجديد' : 'New Stock Quantity'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    className="form-input"
                    value={newStockQty}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNewStockQty(val);
                      setShowNewStockCost(parseInt(val, 10) > 0);
                    }}
                    placeholder={isAr ? 'مثال: 10' : 'e.g. 10'}
                    style={{ borderColor: 'rgba(0, 255, 136, 0.3)' }}
                  />
                </div>
                {showNewStockCost && (
                  <div className="form-group flex-1">
                    <label className="form-label" style={{ fontSize: '0.82rem', color: '#facc15' }}>
                      {isAr ? 'تكلفة القطعة الواحدة من المخزون الجديد (ج.م)' : 'Real Cost per Unit of New Stock (EGP)'}
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      className="form-input"
                      value={newStockCost}
                      onChange={(e) => setNewStockCost(e.target.value)}
                      placeholder={isAr ? 'تكلفة القطعة الجديدة' : 'Cost per new unit'}
                      style={{ borderColor: 'rgba(234, 179, 8, 0.4)' }}
                    />
                  </div>
                )}
              </div>
              {/* Live Preview of cost batches */}
              {showNewStockCost && newStockCost && parseFloat(newStockCost) > 0 && (
                <div style={{
                  marginTop: '12px',
                  padding: '10px 14px',
                  background: 'rgba(0, 0, 0, 0.3)',
                  borderRadius: '10px',
                  border: '1px solid rgba(255, 255, 255, 0.08)',
                  fontSize: '0.85rem'
                }}>
                  {(() => {
                    const existingBatches = product.costBatches && product.costBatches.length > 0
                      ? product.costBatches
                      : (parseInt(formData.stock, 10) > 0 && parseFloat(formData.realPrice) > 0
                          ? [{ qty: parseInt(formData.stock, 10), cost: parseFloat(formData.realPrice) }]
                          : []);
                    const addQty = parseInt(newStockQty, 10) || 0;
                    const addCost = parseFloat(newStockCost) || 0;
                    const totalExisting = existingBatches.reduce((s, b) => s + b.qty, 0);
                    const totalStock = totalExisting + addQty;
                    return (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        {existingBatches.map((b, i) => (
                          <div key={i} style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                            <span>{isAr ? `دفعة ${i + 1}: ${b.qty} قطعة × ${b.cost.toFixed(2)} ج.م` : `Batch ${i + 1}: ${b.qty} units × EGP ${b.cost.toFixed(2)}`}</span>
                          </div>
                        ))}
                        <div style={{ display: 'flex', justifyContent: 'space-between', color: '#38bdf8' }}>
                          <span>{isAr ? `+ دفعة جديدة: ${addQty} قطعة × ${addCost.toFixed(2)} ج.م` : `+ New Batch: ${addQty} units × EGP ${addCost.toFixed(2)}`}</span>
                        </div>
                        <div style={{ borderTop: '1px solid rgba(255, 255, 255, 0.1)', paddingTop: '6px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ color: '#ffffff', fontWeight: 700 }}>
                            {isAr ? `= المخزون الكلي: ${totalStock} قطعة` : `= Total Stock: ${totalStock} units`}
                          </span>
                          <span style={{ color: 'var(--volt-green)', fontWeight: 800, fontSize: '0.9rem' }}>
                            {isAr ? `${existingBatches.length + 1} دفعات تكلفة` : `${existingBatches.length + 1} cost batches`}
                          </span>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>
          )}

          {/* Product Variants / Sizes Section */}
          <div className="form-group variants-section-admin">
            <div className="variants-header-admin">
              <label className="form-label">{isAr ? 'خيارات وأحجام المنتج (اختياري)' : 'Product Sizes / Options (Optional)'}</label>
              <button 
                type="button" 
                className="btn-add-variant-admin"
                onClick={handleAddVariant}
              >
                <Plus size={14} /> {isAr ? 'إضافة خيار / حجم' : 'Add Option / Size'}
              </button>
            </div>
            <p className="variants-hint-admin">
              {isAr 
                ? 'أضف خيارات ومقاسات متعددة (مثل PCB: 5x5 سم، 10x10 سم) بأسعار وتكاليف مختلفة.' 
                : 'Add multiple size/spec options (e.g. PCB: 5x5 cm, 10x10 cm) with different prices.'}
            </p>

            {formData.variants && formData.variants.length > 0 && (
              <div className="variants-list-admin">
                {formData.variants.map((variant, index) => (
                  <div key={index} className="variant-row-admin">
                    <input
                      type="text"
                      placeholder={isAr ? 'الحجم / الاسم (مثلاً: 5x5 سم)' : 'Size / Name (e.g. 5x5 cm)'}
                      className="form-input variant-input-name"
                      value={variant.name}
                      onChange={(e) => handleVariantChange(index, 'name', e.target.value)}
                      required
                    />
                    <input
                      type="number"
                      placeholder={isAr ? 'سعر البيع (ج.م)' : 'Selling (EGP)'}
                      step="0.01"
                      min="0"
                      className="form-input variant-input-price"
                      value={variant.currentPrice}
                      onChange={(e) => handleVariantChange(index, 'currentPrice', e.target.value)}
                      required
                    />
                    <input
                      type="number"
                      placeholder={isAr ? 'التكلفة الحقيقية (ج.م)' : 'Real Cost (EGP)'}
                      step="0.01"
                      min="0"
                      className="form-input variant-input-cost"
                      value={variant.realPrice !== undefined ? variant.realPrice : ''}
                      onChange={(e) => handleVariantChange(index, 'realPrice', e.target.value)}
                      title={isAr ? 'سعر التكلفة الحقيقي لهذا الخيار' : 'Real cost price for this variant'}
                    />
                    <input
                      type="number"
                      placeholder={isAr ? 'المخزون' : 'Stock'}
                      min="0"
                      className="form-input variant-input-stock"
                      value={variant.stock}
                      onChange={(e) => handleVariantChange(index, 'stock', e.target.value)}
                    />
                    <button
                      type="button"
                      className="btn-remove-variant-admin"
                      onClick={() => handleRemoveVariant(index)}
                      title={isAr ? 'حذف الخيار' : 'Remove option'}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Require Specification / Value Toggle (Resistors, Capacitors, etc.) */}
          <div className="form-group custom-spec-toggle-admin">
            <div className="custom-spec-card">
              <div className="custom-spec-info">
                <div className="custom-spec-title-row">
                  <span className="custom-spec-badge">{isAr ? 'ملاحظة مطلوبة' : 'Input Note'}</span>
                  <label className="custom-spec-title">{isAr ? 'إلزام العميل بتحديد القيمة / الرقم (مثل المقاومات والمكثفات)' : 'Require Specification / Value from Customer'}</label>
                </div>
                <p className="custom-spec-desc">
                  {isAr 
                    ? 'فعل هذا الخيار للمنتجات مثل المقاومات أو المكثفات حيث يكتب العميل القيمة المطلوبة (مثل 10kΩ أو 100uF) قبل الدفع.'
                    : 'Enable this for products like Resistors or Capacitors where the customer must type their desired value/number (e.g. 10kΩ, 100uF) before checkout.'}
                </p>
              </div>
              <label className="spec-switch">
                <input
                  type="checkbox"
                  checked={!!formData.requiresSpecification}
                  onChange={(e) => setFormData(prev => ({ ...prev, requiresSpecification: e.target.checked }))}
                />
                <span className="spec-slider"></span>
              </label>
            </div>
          </div>

          {/* Main Product Image */}
          <div className="form-group">
            <label className="form-label">{isAr ? 'الصورة الرئيسية للمنتج' : 'Main Product Image'}</label>
            <div 
              className={`drop-zone ${isDragging ? 'dragging' : ''} ${formData.imageUrl ? 'has-image' : ''}`}
              ref={dropZoneRef}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              onFocus={() => setPasteTarget('main')}
              onMouseEnter={() => setPasteTarget('main')}
            >
              {formData.imageUrl ? (
                <div className="drop-zone-preview">
                  <img src={formData.imageUrl} alt="Preview" />
                  <div className="drop-zone-overlay">
                    <Upload size={24} />
                    <span>{isAr ? 'اضغط أو اسحب للاستبدال' : 'Click or drag to replace'}</span>
                  </div>
                </div>
              ) : (
                <div className="drop-zone-empty">
                  <Upload size={32} />
                  <p>{isAr ? 'اسحب وأفلت صورة هنا' : 'Drag & drop an image here'}</p>
                  <span>{isAr ? 'أو اضغط للاختيار من جهازك' : 'or click to browse'}</span>
                  <div className="paste-hint">
                    <Clipboard size={14} />
                    <span>{isAr ? 'يمكنك أيضاً الضغط على Ctrl+V للصق صورة' : 'You can also Ctrl+V to paste'}</span>
                  </div>
                </div>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileSelect}
                style={{ display: 'none' }}
              />
            </div>
          </div>

          {/* Gallery Images */}
          <div className="form-group">
            <label className="form-label">{isAr ? 'صور إضافية (معرض الصور)' : 'Additional Images (Gallery)'}</label>
            
            {/* Gallery thumbnails */}
            {formData.galleryImages.length > 0 && (
              <div className="gallery-thumbnails">
                {formData.galleryImages.map((img, index) => (
                  <div className="gallery-thumb" key={index}>
                    <img src={img} alt={`Gallery ${index + 1}`} />
                    <button 
                      type="button" 
                      className="gallery-thumb-remove" 
                      onClick={() => removeGalleryImage(index)}
                    >
                      <X size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Gallery drop zone */}
            <div 
              className={`drop-zone gallery-drop-zone ${isGalleryDragging ? 'dragging' : ''}`}
              ref={galleryDropZoneRef}
              onDragOver={handleGalleryDragOver}
              onDragLeave={handleGalleryDragLeave}
              onDrop={handleGalleryDrop}
              onClick={() => galleryInputRef.current?.click()}
              onFocus={() => setPasteTarget('gallery')}
              onMouseEnter={() => setPasteTarget('gallery')}
            >
              <div className="drop-zone-empty gallery-drop-content">
                <Plus size={20} />
                <span>{isAr ? 'إضافة المزيد من الصور — اسحب، الصق، أو اضغط' : 'Add more images — drag, paste, or click'}</span>
              </div>
              <input
                ref={galleryInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handleGalleryFileSelect}
                style={{ display: 'none' }}
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">{isAr ? 'الوصف' : 'Description'}</label>
            <textarea
              name="description"
              className="form-input textarea"
              value={formData.description}
              onChange={handleChange}
              rows="3"
            ></textarea>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={isSaving}>
              {isAr ? 'إلغاء' : 'Cancel'}
            </button>
            <button type="submit" className="btn btn-primary" disabled={isSaving}>
              <Save size={18} />
              {isSaving
                ? (isAr ? 'جاري الرفع والحفظ...' : 'Uploading & Saving...')
                : (product ? (isAr ? 'حفظ التعديلات' : 'Save Changes') : (isAr ? 'إضافة المنتج' : 'Add Product'))}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default ProductForm;
