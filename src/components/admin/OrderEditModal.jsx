import { useState } from 'react';
import { X, Save, Plus, Trash2, Package, Truck, Wrench, DollarSign, User, Phone } from 'lucide-react';
import './OrderEditModal.css';

function OrderEditModal({ order, products, onClose, onSave }) {
  const [customerName, setCustomerName] = useState(order.customerName || '');
  const [customerPhone, setCustomerPhone] = useState(order.customerPhone || '');
  const [status, setStatus] = useState(order.status || 'Pending');
  const [cancelReason, setCancelReason] = useState(order.cancelReason || '');
  const [isDelivery, setIsDelivery] = useState(Boolean(order.isDelivery));
  const [deliveryZone, setDeliveryZone] = useState(order.deliveryZone || 'New Damietta');
  const [deliveryLocation, setDeliveryLocation] = useState(order.deliveryLocation || '');
  const [deliveryFee, setDeliveryFee] = useState(order.deliveryFee !== undefined ? order.deliveryFee : (order.isDelivery ? 40 : 0));
  
  const [isProjectAssembly, setIsProjectAssembly] = useState(Boolean(order.isProjectAssembly));
  const [projectAssemblyFee, setProjectAssemblyFee] = useState(order.projectAssemblyFee !== undefined ? order.projectAssemblyFee : 0);
  
  const [paymentMethod, setPaymentMethod] = useState(order.paymentMethod || 'cash');
  const [paymentFee, setPaymentFee] = useState(order.paymentFee || 0);

  const [items, setItems] = useState(() => (order.items || []).map(item => ({ ...item })));

  // Add item selector states
  const [selectedProdId, setSelectedProdId] = useState('');
  const [selectedVariantName, setSelectedVariantName] = useState('');
  const [addQty, setAddQty] = useState(1);
  const [addPrice, setAddPrice] = useState('');
  const [addSpec, setAddSpec] = useState('');

  const selectedProductObj = products.find(p => p.id === selectedProdId);

  const handleProductSelectChange = (e) => {
    const prodId = e.target.value;
    setSelectedProdId(prodId);
    const prod = products.find(p => p.id === prodId);
    if (prod) {
      if (Array.isArray(prod.variants) && prod.variants.length > 0) {
        setSelectedVariantName(prod.variants[0].name);
        setAddPrice(prod.variants[0].currentPrice || prod.currentPrice);
      } else {
        setSelectedVariantName('');
        setAddPrice(prod.currentPrice);
      }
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
      quantity: qty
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

  // Calculations
  const itemsSubtotal = items.reduce((sum, item) => sum + ((parseFloat(item.price) || 0) * (parseInt(item.quantity, 10) || 1)), 0);
  const assemblyFeeVal = isProjectAssembly ? (parseFloat(projectAssemblyFee) || 0) : 0;
  const deliveryFeeVal = isDelivery ? (parseFloat(deliveryFee) || 0) : 0;
  const paymentFeeVal = parseFloat(paymentFee) || 0;
  const calculatedTotal = itemsSubtotal + assemblyFeeVal + deliveryFeeVal + paymentFeeVal;

  const [customTotal, setCustomTotal] = useState(order.total !== undefined ? order.total : calculatedTotal);
  const [useCustomTotal, setUseCustomTotal] = useState(false);

  const finalOrderTotal = useCustomTotal ? (parseFloat(customTotal) || 0) : calculatedTotal;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (items.length === 0) {
      alert("Order must have at least one item.");
      return;
    }

    const updatedData = {
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      status,
      cancelReason: status === 'Cancelled' ? (cancelReason.trim() || 'Cancelled by Admin') : null,
      isDelivery,
      deliveryZone: isDelivery ? deliveryZone : 'Store Pickup',
      deliveryLocation: isDelivery ? (deliveryLocation.trim() || 'Damietta') : 'Store Pickup',
      deliveryFee: deliveryFeeVal,
      isProjectAssembly,
      projectAssemblyFee: assemblyFeeVal,
      paymentMethod,
      paymentFee: paymentFeeVal,
      items,
      total: finalOrderTotal,
      updatedAt: new Date().toISOString()
    };

    onSave(order, updatedData, items);
  };

  return (
    <div className="modal-overlay">
      <div className="modal-content order-edit-modal">
        <div className="modal-header">
          <div>
            <h2>Edit Order #{order.orderNumber || order.id.slice(-6).toUpperCase()}</h2>
            <span className="order-edit-subtitle">Modify customer info, items, fees, or status</span>
          </div>
          <button className="btn-icon close-btn" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="order-edit-form">
          {/* Customer Info Section */}
          <div className="form-section">
            <h3 className="section-title"><User size={16} /> Customer Information</h3>
            <div className="form-row">
              <div className="form-group flex-1">
                <label className="form-label">Customer Name</label>
                <input
                  type="text"
                  className="form-input"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  required
                />
              </div>
              <div className="form-group flex-1">
                <label className="form-label">Phone Number</label>
                <input
                  type="text"
                  className="form-input"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  required
                />
              </div>
              <div className="form-group flex-1">
                <label className="form-label">Status</label>
                <select
                  className="form-input"
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                >
                  <option value="Pending">Pending</option>
                  <option value="Delayed">Delayed</option>
                  <option value="Processing">Processing</option>
                  <option value="Shipped">Shipped</option>
                  <option value="Delivered">Delivered</option>
                  <option value="Returned">Returned</option>
                  <option value="Cancelled">Cancelled</option>
                </select>
              </div>
            </div>

            {status === 'Cancelled' && (
              <div className="form-group mt-2">
                <label className="form-label" style={{ color: '#ff4d4d' }}>Cancellation Reason</label>
                <input
                  type="text"
                  className="form-input"
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Reason for cancellation..."
                />
              </div>
            )}
          </div>

          {/* Delivery & Assembly Settings */}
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
                    <span>Home Delivery</span>
                  </label>
                </div>
                {isDelivery && (
                  <div className="option-card-body">
                    <div className="form-row">
                      <div className="form-group flex-1">
                        <label className="form-label">Zone</label>
                        <select
                          className="form-input"
                          value={deliveryZone}
                          onChange={(e) => setDeliveryZone(e.target.value)}
                        >
                          <option value="New Damietta">New Damietta</option>
                          <option value="Outside New Damietta">Outside New Damietta</option>
                        </select>
                      </div>
                      <div className="form-group flex-1">
                        <label className="form-label">Shipping Fee (EGP)</label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          className="form-input"
                          value={deliveryFee}
                          onChange={(e) => setDeliveryFee(e.target.value)}
                        />
                      </div>
                    </div>
                    <div className="form-group mt-2">
                      <label className="form-label">Address</label>
                      <input
                        type="text"
                        className="form-input"
                        value={deliveryLocation}
                        onChange={(e) => setDeliveryLocation(e.target.value)}
                        placeholder="Detailed address..."
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Project Assembly Service */}
              <div className="form-group flex-1 option-card">
                <div className="option-card-header">
                  <label className="option-toggle-label">
                    <input
                      type="checkbox"
                      checked={isProjectAssembly}
                      onChange={(e) => setIsProjectAssembly(e.target.checked)}
                    />
                    <Wrench size={16} />
                    <span>Project Assembly Service</span>
                  </label>
                </div>
                {isProjectAssembly && (
                  <div className="option-card-body">
                    <div className="form-group">
                      <label className="form-label">Assembly Fee (EGP)</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        className="form-input"
                        value={projectAssemblyFee}
                        onChange={(e) => setProjectAssemblyFee(e.target.value)}
                        placeholder="e.g. 100"
                      />
                    </div>
                    <span className="hint-text">Fee charged for assembling the components into a complete unit.</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Payment Method */}
          <div className="form-section">
            <div className="form-row">
              <div className="form-group flex-1">
                <label className="form-label">Payment Method</label>
                <select
                  className="form-input"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                >
                  <option value="cash">Cash on Delivery / Pickup</option>
                  <option value="vodafone_cash">Vodafone Cash</option>
                  <option value="instapay">InstaPay</option>
                </select>
              </div>
              <div className="form-group flex-1">
                <label className="form-label">Payment Fee / Surcharge (EGP)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className="form-input"
                  value={paymentFee}
                  onChange={(e) => setPaymentFee(e.target.value)}
                />
              </div>
            </div>
          </div>

          {/* Order Items Table */}
          <div className="form-section">
            <h3 className="section-title"><Package size={16} /> Order Items ({items.length})</h3>
            <div className="edit-items-table-wrapper">
              <table className="edit-items-table">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>Spec / Value</th>
                    <th style={{ width: '100px' }}>Unit Price (EGP)</th>
                    <th style={{ width: '110px' }}>Quantity</th>
                    <th style={{ width: '100px' }}>Subtotal</th>
                    <th style={{ width: '40px' }}></th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item, index) => (
                    <tr key={index}>
                      <td>
                        <strong>{item.name}</strong>
                        {item.sku && <span className="item-sku-tag">SKU: {item.sku}</span>}
                      </td>
                      <td>
                        <input
                          type="text"
                          className="form-input table-input"
                          placeholder="Note / value (optional)"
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
                          onChange={(e) => handlePriceChange(index, e.target.value)}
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
                        EGP {((parseFloat(item.price) || 0) * (parseInt(item.quantity, 10) || 1)).toFixed(2)}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn-icon delete-btn"
                          onClick={() => handleRemoveItem(index)}
                          title="Remove item"
                        >
                          <Trash2 size={15} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Add Item Row */}
            <div className="add-item-bar">
              <div className="add-item-inputs">
                <select
                  className="form-input flex-2"
                  value={selectedProdId}
                  onChange={handleProductSelectChange}
                >
                  <option value="">-- Add product from store --</option>
                  {products.map(p => (
                    <option key={p.id} value={p.id}>{p.name} (Stock: {p.stock})</option>
                  ))}
                </select>

                {selectedProductObj && selectedProductObj.variants && selectedProductObj.variants.length > 0 && (
                  <select
                    className="form-input flex-1"
                    value={selectedVariantName}
                    onChange={handleVariantSelectChange}
                  >
                    {selectedProductObj.variants.map((v, idx) => (
                      <option key={idx} value={v.name}>{v.name} (EGP {v.currentPrice}, Stock: {v.stock !== undefined ? v.stock : 'N/A'})</option>
                    ))}
                  </select>
                )}

                <input
                  type="text"
                  placeholder="Spec (e.g. 100uF)"
                  className="form-input flex-1"
                  value={addSpec}
                  onChange={(e) => setAddSpec(e.target.value)}
                />

                <input
                  type="number"
                  placeholder="Price"
                  step="0.01"
                  className="form-input"
                  style={{ width: '90px' }}
                  value={addPrice}
                  onChange={(e) => setAddPrice(e.target.value)}
                />

                <input
                  type="number"
                  placeholder="Qty"
                  min="1"
                  className="form-input"
                  style={{ width: '70px' }}
                  value={addQty}
                  onChange={(e) => setAddQty(e.target.value)}
                />

                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={handleAddItem}
                  disabled={!selectedProdId}
                >
                  <Plus size={16} /> Add
                </button>
              </div>
            </div>
          </div>

          {/* Totals & Overrides */}
          <div className="form-section totals-section">
            <div className="totals-summary-box">
              <div className="summary-line">
                <span>Items Subtotal:</span>
                <span>EGP {itemsSubtotal.toFixed(2)}</span>
              </div>
              {isProjectAssembly && assemblyFeeVal > 0 && (
                <div className="summary-line" style={{ color: 'var(--volt-green)' }}>
                  <span>Project Assembly:</span>
                  <span>+EGP {assemblyFeeVal.toFixed(2)}</span>
                </div>
              )}
              {isDelivery && deliveryFeeVal > 0 && (
                <div className="summary-line">
                  <span>Shipping Fee:</span>
                  <span>+EGP {deliveryFeeVal.toFixed(2)}</span>
                </div>
              )}
              {paymentFeeVal > 0 && (
                <div className="summary-line" style={{ color: '#ff4d4d' }}>
                  <span>Payment Fee:</span>
                  <span>+EGP {paymentFeeVal.toFixed(2)}</span>
                </div>
              )}
              <div className="summary-line total-line">
                <span>Calculated Total:</span>
                <span className="total-highlight">EGP {calculatedTotal.toFixed(2)}</span>
              </div>
            </div>

            <div className="custom-total-override">
              <label className="option-toggle-label">
                <input
                  type="checkbox"
                  checked={useCustomTotal}
                  onChange={(e) => setUseCustomTotal(e.target.checked)}
                />
                <span>Override Total Amount Manually</span>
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
                  <span>EGP</span>
                </div>
              )}
            </div>
          </div>

          {/* Modal Footer */}
          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              <Save size={18} /> Save Order Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default OrderEditModal;
