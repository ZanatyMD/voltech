import { useEffect, useState, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { useOrders } from '../context/OrderContext';
import { useLanguage } from '../context/LanguageContext';
import { useNavigate, Link } from 'react-router-dom';
import { useOverlayBehavior } from '../hooks/useBodyScrollLock';
import { showToast } from '../components/Toast';
import { Package, Clock, Truck, CheckCircle, XCircle, ShoppingBag, Download, FolderKanban, Sparkles } from 'lucide-react';
import { generateInvoicePDF, generateProjectInvoicePDF } from '../utils/generateInvoicePDF';
import './UserDashboard.css';

export default function UserDashboard() {
  const { user, authReady } = useAuth();
  const { orders, projectOrders, cancelOrder } = useOrders();
  const { t, isArabic, lang } = useLanguage();
  const isAr = Boolean(isArabic || lang === 'ar' || document.documentElement.dir === 'rtl');
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('all');
  const [cancellingOrderId, setCancellingOrderId] = useState(null);
  const [cancelStep, setCancelStep] = useState(1);
  const [cancelReason, setCancelReason] = useState('');
  const [isCancelling, setIsCancelling] = useState(false);

  const closeCancelModal = useCallback(() => {
    if (!isCancelling) {
      setCancellingOrderId(null);
    }
  }, [isCancelling]);

  useOverlayBehavior(Boolean(cancellingOrderId), closeCancelModal);

  useEffect(() => {
    if (authReady && !user) {
      navigate('/');
    }
  }, [authReady, user, navigate]);

  if (!authReady || !user) return null;

  const handleCancelClick = (orderId) => {
    setCancellingOrderId(orderId);
    setCancelStep(1);
    setCancelReason('');
  };

  const submitCancel = async () => {
    if (!cancellingOrderId || isCancelling) return;
    try {
      setIsCancelling(true);
      await cancelOrder(cancellingOrderId, cancelReason.trim() || 'No reason provided');
      showToast(isAr ? 'تم إلغاء الطلب وإرجاع القطع للمخزون' : 'Order cancelled successfully', 'success');
      setCancellingOrderId(null);
    } catch (err) {
      console.error('Failed to cancel order:', err);
      showToast(err?.message || (isAr ? 'تعذر إلغاء الطلب. حاول مرة أخرى.' : 'Failed to cancel order. Please try again.'), 'error');
    } finally {
      setIsCancelling(false);
    }
  };

  const getStepStatus = (status, stepIndex) => {
    const effectiveStatus = status === 'Completed' ? 'Delivered' : status === 'With Delivery Guy' ? 'Shipped' : status;
    const statuses = ['Pending', 'Processing', 'Shipped', 'Delivered'];
    
    if (effectiveStatus === 'Cancelled') return 'cancelled';
    if (effectiveStatus === 'Returned') return 'returned';
    
    const checkStatus = effectiveStatus === 'Delayed' ? 'Pending' : effectiveStatus;
    const currentStatusIndex = statuses.indexOf(checkStatus);
    
    if (currentStatusIndex >= stepIndex) return 'completed';
    return 'pending';
  };

  const getProgressWidth = (status) => {
    const effectiveStatus = status === 'Completed' ? 'Delivered' : status === 'With Delivery Guy' ? 'Shipped' : status;
    if (effectiveStatus === 'Pending' || effectiveStatus === 'Delayed') return '0%';
    if (effectiveStatus === 'Processing') return '33%';
    if (effectiveStatus === 'Shipped') return '66%';
    if (effectiveStatus === 'Delivered') return '100%';
    return '0%';
  };

  const totalOrdersCount = (orders?.length || 0) + (projectOrders?.length || 0);

  const getOrderStatusLabel = (status) => {
    const normalized = status === 'Completed' ? 'Delivered' : status === 'With Delivery Guy' ? 'Shipped' : (status || 'Pending');
    if (!isAr) return normalized;
    const arMap = {
      Pending: 'قيد الانتظار',
      Delayed: 'متأخر قليلاً',
      Processing: 'قيد التجهيز',
      Shipped: 'تم الشحن',
      Delivered: 'تم التسليم',
      Cancelled: 'ملغي',
      Returned: 'مرتجع',
    };
    return arMap[normalized] || normalized;
  };

  const renderStoreOrderCard = (order) => {
    const normalizedStatus = order.status === 'Completed' ? 'Delivered' : order.status === 'With Delivery Guy' ? 'Shipped' : (order.status || 'Pending');
    const canCancel = ['Pending', 'Delayed', 'Processing'].includes(normalizedStatus);

    return (
    <div className="user-order-card" key={order.id} style={{ marginBottom: '20px' }}>
      <div className="user-order-header">
        <div className="order-id-date">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <span className="order-id">Order #{order.orderNumber || order.id.slice(-6).toUpperCase()}</span>
            <span className={`user-status-pill ${normalizedStatus.toLowerCase()}`}>
              {getOrderStatusLabel(order.status)}
            </span>
          </div>
          <span className="order-date">{new Date(order.orderDate).toLocaleString()}</span>
          <span style={{
            fontSize: '0.72rem',
            padding: '2px 8px',
            borderRadius: '6px',
            background: 'rgba(255, 255, 255, 0.08)',
            color: 'var(--text-secondary)',
            marginTop: '4px',
            display: 'inline-block',
            width: 'fit-content'
          }}>
            {t.user_payment_label} {order.paymentMethod === 'vodafone_cash' ? `📱 ${t.cart_vodafone_cash}` : order.paymentMethod === 'instapay' ? `💳 ${t.cart_instapay}` : `💵 ${t.cart_cash}`}
          </span>
        </div>
        <div className="order-total-price">
          {t.egp} {Number(order.total || 0).toFixed(2)}
        </div>
      </div>

      {order.status !== 'Cancelled' && order.status !== 'Returned' ? (
        <div className="order-stepper">
          {order.status === 'Delayed' && (
            <div style={{ marginBottom: '20px', color: '#f59e0b', display: 'flex', alignItems: 'center', gap: '8px', padding: '12px', backgroundColor: 'rgba(245, 158, 11, 0.1)', borderRadius: '8px', width: '100%' }}>
              <Clock size={20} />
              <div>
                <strong>{t.user_delay_title}</strong>
                <p style={{ margin: '4px 0 0 0', fontSize: '0.9rem' }}>{t.user_delay_desc}</p>
              </div>
            </div>
          )}
          <div className="stepper-progress">
            <div className="stepper-progress-bar" style={{ width: getProgressWidth(order.status) }}></div>
          </div>
          <div className="stepper-steps">
            <div className={`stepper-step ${getStepStatus(order.status, 0)}`}>
              <div className="step-circle"><Clock size={16} /></div>
              <span className="step-label">{t.user_step_placed}</span>
            </div>
            <div className={`stepper-step ${getStepStatus(order.status, 1)}`}>
              <div className="step-circle"><Package size={16} /></div>
              <span className="step-label">{t.user_step_processing}</span>
            </div>
            <div className={`stepper-step ${getStepStatus(order.status, 2)}`}>
              <div className="step-circle"><Truck size={16} /></div>
              <span className="step-label">{t.user_step_shipped}</span>
            </div>
            <div className={`stepper-step ${getStepStatus(order.status, 3)}`}>
              <div className="step-circle"><CheckCircle size={16} /></div>
              <span className="step-label">{t.user_step_delivered}</span>
            </div>
          </div>
        </div>
      ) : (
        <div className={`order-status-banner ${order.status.toLowerCase()}`}>
          <XCircle size={18} />
          <span>
            {order.status === 'Cancelled' ? t.user_order_cancelled : t.user_order_returned}
            {order.cancelReason && ` — "${order.cancelReason}"`}
          </span>
        </div>
      )}

      <div className="order-items-preview">
        {order.items.map((item, idx) => (
          <div className="preview-item" key={idx}>
            <span className="preview-name">{item.name}</span>
            <span className="preview-qty">x{item.quantity}</span>
            <span className="preview-price">{t.egp} {(item.price * item.quantity).toFixed(2)}</span>
          </div>
        ))}
        {Number(order.discountPercent) > 0 && (
          <div className="preview-item shipping-item" style={{ borderTop: '1px solid var(--border-color)', marginTop: '4px', paddingTop: '4px', color: '#fb923c', fontWeight: 700 }}>
            <span className="preview-name">{isAr ? `خصم (${order.discountPercent}%):` : `Discount (${order.discountPercent}% Off)`}</span>
            <span className="preview-qty"></span>
            <span className="preview-price">-{t.egp} {(Number(order.discountAmount) || 0).toFixed(2)}</span>
          </div>
        )}
        {order.deliveryFee !== undefined && order.deliveryFee > 0 && (
          <div className="preview-item shipping-item" style={{ borderTop: '1px solid var(--border-color)', marginTop: '4px', paddingTop: '4px' }}>
            <span className="preview-name">{t.cart_shipping_fee} {order.deliveryZone ? `(${order.deliveryZone})` : ''}</span>
            <span className="preview-qty"></span>
            <span className="preview-price">{t.egp} {order.deliveryFee.toFixed(2)}</span>
          </div>
        )}
        {order.paymentFee !== undefined && order.paymentFee > 0 && (
          <div className="preview-item shipping-item" style={{ borderTop: '1px solid var(--border-color)', marginTop: '4px', paddingTop: '4px', color: '#ff4d4d' }}>
            <span className="preview-name">{t.cart_fee_label}</span>
            <span className="preview-qty"></span>
            <span className="preview-price">+{t.egp} {order.paymentFee.toFixed(2)}</span>
          </div>
        )}
      </div>

      <div className="user-order-footer">
        <button
          className="btn btn-secondary"
          onClick={() => generateInvoicePDF(order)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '8px 14px',
            fontSize: '0.85rem',
            cursor: 'pointer'
          }}
        >
          <Download size={15} />
          {t.user_download_receipt || 'Download Receipt'}
        </button>
        <button 
          className="btn-cancel"
          onClick={() => handleCancelClick(order.id)}
          disabled={!canCancel}
          title={!canCancel ? (t.user_cannot_cancel || 'Cannot cancel shipped or delivered orders') : ''}
        >
          {t.user_cancel_order || 'Cancel Order'}
        </button>
      </div>
    </div>
    );
  };

  const renderProjectCard = (project) => {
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
        className="user-project-card"
        style={{
          background: 'rgba(22, 27, 34, 0.85)',
          border: '1px solid rgba(168, 85, 247, 0.35)',
          borderRadius: '16px',
          padding: '24px',
          boxShadow: '0 8px 30px rgba(0, 0, 0, 0.35)',
          marginBottom: '20px'
        }}
      >
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px', borderBottom: '1px solid rgba(255, 255, 255, 0.08)', paddingBottom: '14px', marginBottom: '16px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
              <span style={{ background: '#a855f7', color: '#fff', fontSize: '0.72rem', fontWeight: 800, padding: '2px 8px', borderRadius: '4px', letterSpacing: '0.5px' }}>
                {isAr ? 'مشروع مخصص' : 'CUSTOM PROJECT'}
              </span>
              <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#c084fc' }}>
                {project.projectNumber || `#${project.id.slice(-6).toUpperCase()}`}
              </span>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                • {new Date(project.createdAt || project.submittedAt).toLocaleDateString()}
              </span>
            </div>
            <h3 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800, color: '#ffffff' }}>
              {project.projectName}
            </h3>
            <div style={{ marginTop: '4px' }}>
              <span style={{ background: 'rgba(255, 255, 255, 0.08)', color: '#cbd5e1', padding: '2px 8px', borderRadius: '4px', fontSize: '0.8rem' }}>
                {project.categoryName || project.category || (isAr ? 'مشروع إلكتروني مخصص' : 'Custom Electronics')}
              </span>
            </div>
          </div>

          {/* Status Badge */}
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '6px 14px',
            borderRadius: '8px',
            fontWeight: 700,
            fontSize: '0.85rem',
            background: `${statusColor}22`,
            color: statusColor,
            border: `1px solid ${statusColor}55`
          }}>
            <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: statusColor }}></span>
            {isAr 
              ? (project.status === 'Under Review' ? 'قيد المراجعة والتسعير' : project.status === 'Priced' ? 'تم التسعير' : project.status === 'In Progress' ? 'جاري التنفيذ' : project.status === 'Completed' ? 'تم الانتهاء' : project.status === 'Cancelled' ? 'ملغي' : project.status || 'قيد المراجعة')
              : (project.status || 'Under Review')}
          </div>
        </div>

        {/* Details & Description */}
        <div style={{ marginBottom: '16px' }}>
          <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '6px', textTransform: 'uppercase' }}>
            {isAr ? 'تفاصيل ومتطلبات المشروع:' : 'Project Scope & Requirements:'}
          </div>
          <div style={{
            background: 'rgba(13, 17, 23, 0.7)',
            padding: '12px 16px',
            borderRadius: '10px',
            border: '1px solid rgba(255, 255, 255, 0.05)',
            color: '#cbd5e1',
            fontSize: '0.92rem',
            lineHeight: '1.5',
            whiteSpace: 'pre-wrap'
          }}>
            {project.description}
          </div>
        </div>

        {/* Price & Action Section */}
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '14px',
          padding: '14px 18px',
          borderRadius: '12px',
          background: isPriced ? 'rgba(0, 255, 136, 0.08)' : 'rgba(234, 179, 8, 0.08)',
          border: `1px solid ${isPriced ? 'rgba(0, 255, 136, 0.25)' : 'rgba(234, 179, 8, 0.25)'}`
        }}>
          <div>
            <div style={{ fontSize: '0.78rem', color: isPriced ? 'var(--volt-green)' : '#fde047', fontWeight: 700, textTransform: 'uppercase' }}>
              {isAr ? 'سعر وتكلفة المشروع:' : 'Project Price:'}
            </div>
            {isPriced ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#ffffff' }}>
                  {t.egp} {Number(project.price).toFixed(2)}
                </div>
                {Number(project.discountPercent) > 0 && (
                  <span style={{
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    padding: '2px 8px',
                    borderRadius: '6px',
                    background: 'rgba(251, 146, 60, 0.2)',
                    color: '#fb923c',
                    border: '1px solid rgba(251, 146, 60, 0.35)'
                  }}>
                    {project.discountPercent}% Off {project.basePrice ? `(${t.egp} ${Number(project.basePrice).toFixed(2)})` : ''}
                  </span>
                )}
              </div>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#fef08a', fontSize: '0.92rem', fontWeight: 600, marginTop: '2px' }}>
                <Clock size={16} />
                <span>{isAr ? 'هنحدد سعر المشروع ونتواصل معاك برسالة قريباً' : 'We will price the project soon and text you soon.'}</span>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            {isPriced ? (
              <button
                className="btn btn-primary"
                onClick={() => generateProjectInvoicePDF(project)}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 16px', fontSize: '0.85rem' }}
              >
                <Download size={15} />
                <span>{t.cart_download_receipt || 'Download Invoice (PDF)'}</span>
              </button>
            ) : (
              <button
                className="btn btn-secondary"
                onClick={() => generateProjectInvoicePDF(project)}
                title="Download Project Request Details"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 14px', fontSize: '0.85rem', opacity: 0.8 }}
              >
                <Download size={15} />
                <span>{isAr ? 'تحميل بيانات الطلب (PDF)' : 'Download Scope (PDF)'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  // Combined and sorted for 'all'
  const combinedItems = [
    ...(orders || []).map(o => ({ ...o, itemType: 'store' })),
    ...(projectOrders || []).map(p => ({ ...p, itemType: 'project' }))
  ].sort((a, b) => {
    const dateA = new Date(a.orderDate || a.createdAt || a.submittedAt || 0);
    const dateB = new Date(b.orderDate || b.createdAt || b.submittedAt || 0);
    return dateB - dateA;
  });

  return (
    <div className="container user-dashboard animate-fade-in-up">
      <div className="dashboard-header">
        <h1>{activeTab === 'projects' ? (t.projects_my_projects || 'My Projects') : t.user_my_orders}</h1>
        <p>{activeTab === 'projects' ? (isAr ? 'تابع حالة تسعير وتنفيذ مشاريعك الخاصة' : 'Track the review, quotation, and build status of your custom hardware projects.') : t.user_orders_desc}</p>

        <div className="dashboard-tabs" style={{ display: 'flex', gap: '10px', marginTop: '16px', flexWrap: 'wrap' }}>
          <button 
            className={`tab-btn ${activeTab === 'all' ? 'active' : ''}`}
            onClick={() => setActiveTab('all')}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '10px 18px', borderRadius: '10px', fontWeight: 700, cursor: 'pointer', background: activeTab === 'all' ? 'var(--volt-green)' : 'rgba(255, 255, 255, 0.06)', color: activeTab === 'all' ? '#0d1117' : '#cbd5e1', border: '1px solid rgba(255, 255, 255, 0.1)' }}
          >
            <span>{isAr ? 'جميع الطلبات والمشاريع' : 'All Orders & Projects'}</span>
            {totalOrdersCount > 0 && (
              <span style={{ background: activeTab === 'all' ? '#0d1117' : 'rgba(255, 255, 255, 0.15)', color: activeTab === 'all' ? '#fff' : '#fff', borderRadius: '999px', padding: '2px 8px', fontSize: '0.75rem', fontWeight: 800 }}>
                {totalOrdersCount}
              </span>
            )}
          </button>

          <button 
            className={`tab-btn ${activeTab === 'orders' ? 'active' : ''}`}
            onClick={() => setActiveTab('orders')}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '10px 18px', borderRadius: '10px', fontWeight: 700, cursor: 'pointer', background: activeTab === 'orders' ? 'var(--volt-green)' : 'rgba(255, 255, 255, 0.06)', color: activeTab === 'orders' ? '#0d1117' : '#cbd5e1', border: '1px solid rgba(255, 255, 255, 0.1)' }}
          >
            <ShoppingBag size={18} />
            <span>{t.projects_tab_store || 'Store Orders'}</span>
            {orders && orders.length > 0 && (
              <span style={{ background: activeTab === 'orders' ? '#0d1117' : 'rgba(255, 255, 255, 0.15)', color: activeTab === 'orders' ? '#fff' : '#fff', borderRadius: '999px', padding: '2px 8px', fontSize: '0.75rem', fontWeight: 800 }}>
                {orders.length}
              </span>
            )}
          </button>

          <button 
            className={`tab-btn ${activeTab === 'projects' ? 'active' : ''}`}
            onClick={() => setActiveTab('projects')}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '10px 18px', borderRadius: '10px', fontWeight: 700, cursor: 'pointer', background: activeTab === 'projects' ? '#a855f7' : 'rgba(255, 255, 255, 0.06)', color: activeTab === 'projects' ? '#ffffff' : '#cbd5e1', border: '1px solid rgba(255, 255, 255, 0.1)' }}
          >
            <FolderKanban size={18} />
            <span>{t.projects_tab_custom || 'Custom Projects'}</span>
            {projectOrders && projectOrders.length > 0 && (
              <span style={{ background: activeTab === 'projects' ? '#ffffff' : '#a855f7', color: activeTab === 'projects' ? '#a855f7' : '#ffffff', borderRadius: '999px', padding: '2px 8px', fontSize: '0.75rem', fontWeight: 800 }}>
                {projectOrders.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {activeTab === 'all' ? (
        combinedItems.length === 0 ? (
          <div className="empty-orders">
            <ShoppingBag size={48} color="var(--text-muted)" />
            <h2>{t.user_no_orders}</h2>
            <p>{t.user_no_orders_desc}</p>
            <Link to="/" className="btn btn-primary">{t.user_start_shopping}</Link>
          </div>
        ) : (
          <div className="orders-grid">
            {combinedItems.map(item => item.itemType === 'store' ? renderStoreOrderCard(item) : renderProjectCard(item))}
          </div>
        )
      ) : activeTab === 'orders' ? (
        (!orders || orders.length === 0) ? (
          <div className="empty-orders">
            <ShoppingBag size={48} color="var(--text-muted)" />
            <h2>{t.user_no_orders}</h2>
            <p>{t.user_no_orders_desc}</p>
            <Link to="/" className="btn btn-primary">{t.user_start_shopping}</Link>
          </div>
        ) : (
          <div className="orders-grid">
            {orders.map(order => renderStoreOrderCard(order))}
          </div>
        )
      ) : (
        (!projectOrders || projectOrders.length === 0) ? (
          <div className="empty-orders">
            <FolderKanban size={48} color="#a855f7" />
            <h2>{t.projects_no_projects || 'No project requests submitted yet'}</h2>
            <p>{t.projects_no_projects_desc || 'Have an idea for a graduation project or custom electronics? Submit your project details and our team will build and price it.'}</p>
            <Link to="/projects" className="btn btn-primary" style={{ background: 'linear-gradient(135deg, #a855f7 0%, #6366f1 100%)', border: 'none' }}>
              <Sparkles size={16} />
              {t.projects_submit_new || 'Submit a New Project'}
            </Link>
          </div>
        ) : (
          <div className="projects-user-grid">
            {projectOrders.map(project => renderProjectCard(project))}
          </div>
        )
      )}

      {cancellingOrderId && (
        <div className="modal-overlay" onClick={closeCancelModal}>
          <div className="modal-content cancel-modal" onClick={(e) => e.stopPropagation()}>
            {cancelStep === 1 ? (
              <>
                <h3>Cancel Order</h3>
                <p>Are you sure you want to cancel this order?</p>
                <div className="modal-actions">
                  <button className="btn btn-secondary" onClick={closeCancelModal}>No, Keep it</button>
                  <button className="btn btn-danger" onClick={() => setCancelStep(2)} style={{ background: '#ff3b30', color: 'white', border: 'none' }}>Yes, Cancel</button>
                </div>
              </>
            ) : (
              <>
                <h3>Why are you cancelling?</h3>
                <p>Please tell us the reason for your cancellation:</p>
                <textarea 
                  rows="3" 
                  value={cancelReason} 
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Enter reason here..."
                  autoFocus
                />
                <div className="modal-actions">
                  <button className="btn btn-secondary" disabled={isCancelling} onClick={closeCancelModal}>Nevermind</button>
                  <button className="btn btn-danger" disabled={isCancelling} onClick={submitCancel} style={{ background: '#ff3b30', color: 'white', border: 'none' }}>
                    {isCancelling ? 'Cancelling...' : 'Submit & Cancel'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
