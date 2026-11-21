import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Sparkles, 
  Cpu, 
  Send, 
  CheckCircle2, 
  Clock, 
  FileText, 
  Layers, 
  User, 
  Phone, 
  Calendar, 
  Link as LinkIcon, 
  HelpCircle,
  ArrowRight,
  LogIn
} from 'lucide-react';
import { useOrders } from '../context/OrderContext';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import AuthModal from '../components/AuthModal';
import './Projects.css';

const CATEGORIES = [
  { id: 'graduation', labelEn: 'Graduation Project', labelAr: 'مشروع تخرج' },
  { id: 'iot', labelEn: 'IoT & Smart Home Automation', labelAr: 'إنترنت الأشياء وأتمتة المنازل' },
  { id: 'robotics', labelEn: 'Robotics & Mechatronics', labelAr: 'الروبوتات والميكاترونكس' },
  { id: 'embedded', labelEn: 'Embedded Systems & Firmware', labelAr: 'الأنظمة المدمجة والمايكروكونترولر' },
  { id: 'pcb', labelEn: 'Custom PCB & Hardware Design', labelAr: 'تصميم دوائر مطبوعة PCB' },
  { id: 'industrial', labelEn: 'Industrial & Monitoring Systems', labelAr: 'أنظمة صناعية وقياس ومراقبة' },
  { id: 'other', labelEn: 'Other Custom Hardware', labelAr: 'فكرة أو مشروع مخصص آخر' }
];

function Projects() {
  const { addProjectOrder } = useOrders();
  const { user } = useAuth();
  const { t, isArabic, lang } = useLanguage();
  const isAr = Boolean(isArabic || lang === 'ar' || document.documentElement.dir === 'rtl');
  const navigate = useNavigate();

  const isPhoneNumber = (val) => Boolean(val && /^\d+$/.test(val.replace(/[\s+-]/g, '')));
  
  const getInitialPhone = (u) => {
    if (!u) return '';
    if (u.phone) return u.phone;
    if (u.username && isPhoneNumber(u.username)) return u.username;
    return '';
  };

  const getInitialName = (u) => {
    if (!u) return '';
    if (u.name && !isPhoneNumber(u.name)) return u.name;
    if (u.username && !isPhoneNumber(u.username)) return u.username;
    return '';
  };

  const [formData, setFormData] = useState({
    projectName: '',
    category: CATEGORIES[0].id,
    customerName: getInitialName(user),
    customerPhone: getInitialPhone(user),
    deadline: '',
    description: '',
    projectLinks: '',
    notes: ''
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedProject, setSubmittedProject] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);

  useEffect(() => {
    if (user) {
      setFormData(prev => ({
        ...prev,
        customerName: prev.customerName || getInitialName(user),
        customerPhone: prev.customerPhone || getInitialPhone(user)
      }));
    }
  }, [user]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (!user) {
      setErrorMsg(isAr ? 'يجب تسجيل الدخول أولاً لتتمكن من إرسال المشروع ومتابعته في حسابك' : 'Please log in first to submit your project and track it in your account.');
      setIsAuthModalOpen(true);
      return;
    }

    if (!formData.projectName.trim()) {
      setErrorMsg(isAr ? 'يرجى كتابة اسم المشروع' : 'Please provide a project name');
      return;
    }
    if (!formData.customerName.trim()) {
      setErrorMsg(isAr ? 'يرجى كتابة اسمك' : 'Please provide your name');
      return;
    }
    if (!formData.customerPhone.trim()) {
      setErrorMsg(isAr ? 'يرجى إدخال رقم الهاتف أو الواتساب' : 'Please provide your phone or WhatsApp number');
      return;
    }
    if (!formData.description.trim()) {
      setErrorMsg(isAr ? 'يرجى كتابة وصف وتفاصيل المشروع' : 'Please describe your project clearly');
      return;
    }

    try {
      setIsSubmitting(true);
      const categoryObj = CATEGORIES.find(c => c.id === formData.category) || CATEGORIES[0];
      const payload = {
        projectName: formData.projectName.trim(),
        category: formData.category,
        categoryName: isAr ? categoryObj.labelAr : categoryObj.labelEn,
        customerName: formData.customerName.trim(),
        customerPhone: formData.customerPhone.trim(),
        deadline: formData.deadline.trim() || null,
        description: formData.description.trim(),
        projectLinks: formData.projectLinks.trim() || null,
        notes: formData.notes.trim() || null,
        userId: user.id || null,
        userPhone: user.username || null,
        userEmail: user?.email || null,
        submittedAt: new Date().toISOString()
      };

      const result = await addProjectOrder(payload);
      setSubmittedProject(result);
    } catch (err) {
      console.error('Error creating project order:', err);
      setErrorMsg(isAr ? 'حدث خطأ أثناء إرسال المشروع. حاول مجدداً.' : 'Failed to submit project. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const resetForm = () => {
    setSubmittedProject(null);
    setFormData({
      projectName: '',
      category: CATEGORIES[0].id,
      customerName: getInitialName(user),
      customerPhone: getInitialPhone(user),
      deadline: '',
      description: '',
      projectLinks: '',
      notes: ''
    });
  };

  const whatsappSupportUrl = submittedProject ? `https://wa.me/201503476600?text=${encodeURIComponent(
    isAr 
      ? `مرحباً فريق فولتِك، قمت بتقديم طلب مشروع جديد: "${submittedProject.projectName}" (كود: ${submittedProject.projectNumber}). أود متابعة التفاصيل معكم.`
      : `Hi Voltech team! I just submitted a custom project: "${submittedProject.projectName}" (Code: ${submittedProject.projectNumber}). I would like to follow up with details.`
  )}` : 'https://wa.me/201503476600';

  return (
    <div className="projects-page">
      <div className="projects-container">
        {/* Header Hero Banner */}
        <motion.div 
          className="projects-hero"
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
        >
          <div className="projects-badge">
            <Sparkles size={16} />
            <span>{isAr ? 'خدمة تصنيع وتطوير المشاريع' : 'Custom Engineering & Prototyping Service'}</span>
          </div>
          <h1 className="projects-main-title">
            {isAr ? 'حوّل فكرتك لمشروع حقيقي' : 'Make Your Project Come True'}
          </h1>
          <p className="projects-subtitle">
            {isAr 
              ? 'سواء كان مشروع تخرج، نموذج أولي (Prototype)، أو فكرة إلكترونية مبتكرة — شاركنا التفاصيل وفريقنا الهندسي في Voltech هيتولى التصميم، التجميع، البرمجة، والتسليم بأعلى دقة.'
              : 'Have a graduation project, hardware prototype, or custom electronics idea? Tell us your specifications and our engineering team will design, assemble, program, and bring it to reality.'}
          </p>

          <div className="projects-steps-indicator">
            <div className="step-pill">
              <span className="step-num">1</span>
              <span>{isAr ? 'اكتب تفاصيل مشروعك' : 'Submit Details'}</span>
            </div>
            <div className="step-divider" />
            <div className="step-pill">
              <span className="step-num">2</span>
              <span>{isAr ? 'هنراجع ونسعره قريباً' : 'Priced Soon'}</span>
            </div>
            <div className="step-divider" />
            <div className="step-pill">
              <span className="step-num">3</span>
              <span>{isAr ? 'حمّل الفاتورة وابدأ التنفيذ' : 'Get PDF & Build'}</span>
            </div>
          </div>
        </motion.div>

        {/* Success Modal or Form */}
        <AnimatePresence mode="wait">
          {submittedProject ? (
            <motion.div 
              key="success-card"
              className="project-success-card"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.4 }}
            >
              <div className="success-icon-wrap">
                <CheckCircle2 size={54} />
              </div>
              
              <h2>{isAr ? 'تم استلام طلب مشروعك بنجاح!' : 'Project Submitted Successfully!'}</h2>
              <div className="project-order-tag">
                <span>{isAr ? 'كود المشروع:' : 'Project ID:'}</span>
                <strong>{submittedProject.projectNumber}</strong>
              </div>

              <div className="pricing-pending-notice">
                <div className="notice-icon">
                  <Clock size={28} />
                </div>
                <div className="notice-text">
                  <h3>{isAr ? 'هنحدد سعر المشروع ونتواصل معاك برسالة قريباً' : 'We will price the project soon and text you soon.'}</h3>
                  <p>
                    {isAr 
                      ? `تم استلام تفاصيل مشروع "${submittedProject.projectName}" بنجاح! فريقنا الهندسي بيراجع المتطلبات حالياً، وهنحدد سعر المشروع ونتواصل معاك برسالة قريباً على رقمك (${submittedProject.customerPhone}). تقدر تتابع حالة المشروع في حسابك.`
                      : `We have received your project details for "${submittedProject.projectName}". Our team is reviewing the requirements, and we will price the project soon and text you soon at (${submittedProject.customerPhone}). You can track its status in your account.`}
                  </p>
                </div>
              </div>

              <div className="success-summary-box">
                <div className="summary-item">
                  <span className="label">{isAr ? 'اسم المشروع:' : 'Project Name:'}</span>
                  <span className="val">{submittedProject.projectName}</span>
                </div>
                <div className="summary-item">
                  <span className="label">{isAr ? 'القسم:' : 'Category:'}</span>
                  <span className="val">{submittedProject.categoryName || submittedProject.category}</span>
                </div>
                <div className="summary-item">
                  <span className="label">{isAr ? 'العميل:' : 'Customer:'}</span>
                  <span className="val">{submittedProject.customerName} ({submittedProject.customerPhone})</span>
                </div>
                <div className="summary-item">
                  <span className="label">{isAr ? 'الحالة الحالية:' : 'Current Status:'}</span>
                  <span className="status-badge-pending">{isAr ? 'قيد المراجعة والتسعير' : 'Under Review & Pricing'}</span>
                </div>
              </div>

              <div className="success-actions">
                <button 
                  onClick={() => navigate('/my-orders')} 
                  className="btn btn-submit-project"
                  style={{ width: '100%' }}
                >
                  <FileText size={18} />
                  <span>{isAr ? 'الانتقال إلى قائمة طلباتي ومشاريعي' : 'Go to My Orders & Projects'}</span>
                </button>

                <button 
                  onClick={resetForm} 
                  className="btn btn-new-project"
                >
                  <Sparkles size={16} />
                  <span>{isAr ? 'تقديم طلب مشروع آخر' : 'Submit Another Project'}</span>
                </button>
              </div>
            </motion.div>
          ) : (
            <motion.form 
              key="project-form"
              className="projects-form-card"
              onSubmit={handleSubmit}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.5 }}
            >
              {!user && (
                <div style={{
                  background: 'rgba(168, 85, 247, 0.12)',
                  border: '1px solid rgba(168, 85, 247, 0.35)',
                  borderRadius: '14px',
                  padding: '16px 20px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '12px',
                  marginBottom: '24px'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <User size={22} color="#a855f7" />
                    <div>
                      <h4 style={{ margin: 0, fontSize: '1rem', color: '#ffffff' }}>
                        {isAr ? 'يجب تسجيل الدخول لتقديم مشروعك' : 'Login Required to Submit Project'}
                      </h4>
                      <p style={{ margin: '2px 0 0', fontSize: '0.85rem', color: '#c084fc' }}>
                        {isAr 
                          ? 'سجل دخولك أو أنشئ حساب برقم هاتفك حتى يتم حفظ المشروع في حسابك وتصلك رسالة بالتسعير.' 
                          : 'Please login or register with your phone to link this project to your account and receive price update.'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => setIsAuthModalOpen(true)}
                    style={{ background: '#a855f7', borderColor: '#a855f7', padding: '8px 18px', fontSize: '0.9rem' }}
                  >
                    <LogIn size={15} style={{ display: 'inline', marginInlineEnd: '4px' }} />
                    {isAr ? 'تسجيل الدخول / إنشاء حساب' : 'Login / Register'}
                  </button>
                </div>
              )}

              {errorMsg && (
                <div className="form-error-banner">
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Section 1: Project Overview */}
              <div className="form-step-section">
                <div className="section-title-wrap">
                  <Cpu className="section-icon" size={20} />
                  <h2>{isAr ? '1. معلومات المشروع الأساسية' : '1. Project Essentials'}</h2>
                </div>

                <div className="form-grid-2">
                  <div className="form-field">
                    <label className="field-label">
                      {isAr ? 'اسم أو عنوان المشروع *' : 'Project Title / Name *'}
                    </label>
                    <input
                      type="text"
                      name="projectName"
                      className="field-input"
                      value={formData.projectName}
                      onChange={handleChange}
                      placeholder={isAr ? 'مثال: نظام ري ذكي بإنترنت الأشياء، روبوت فرز، جهاز تخطيط قلب...' : 'e.g. IoT Smart Irrigation System, Warehouse Robot, ECG Monitor...'}
                      required
                    />
                  </div>

                  <div className="form-field">
                    <label className="field-label">
                      {isAr ? 'تصنيف المشروع' : 'Project Category'}
                    </label>
                    <select
                      name="category"
                      className="field-input"
                      value={formData.category}
                      onChange={handleChange}
                    >
                      {CATEGORIES.map(cat => (
                        <option key={cat.id} value={cat.id}>
                          {isAr ? cat.labelAr : cat.labelEn}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Section 2: Contact & Timeline */}
              <div className="form-step-section">
                <div className="section-title-wrap">
                  <User className="section-icon" size={20} />
                  <h2>{isAr ? '2. بيانات التواصل والموعد' : '2. Contact & Target Deadline'}</h2>
                </div>

                <div className="form-grid-3">
                  <div className="form-field">
                    <label className="field-label">
                      {isAr ? 'الاسم بالكامل *' : 'Your Full Name *'}
                    </label>
                    <input
                      type="text"
                      name="customerName"
                      className="field-input"
                      value={formData.customerName}
                      onChange={handleChange}
                      placeholder={isAr ? 'اسمك الكريم' : 'Your name'}
                      required
                    />
                  </div>

                  <div className="form-field">
                    <label className="field-label">
                      {isAr ? 'رقم الهاتف أو الواتساب *' : 'Phone / WhatsApp Number *'}
                    </label>
                    <input
                      type="tel"
                      name="customerPhone"
                      className="field-input"
                      value={formData.customerPhone}
                      onChange={handleChange}
                      placeholder="010xxxxxxxx"
                      required
                    />
                  </div>

                  <div className="form-field">
                    <label className="field-label">
                      {isAr ? 'الموعد النهائي للتسليم (اختياري)' : 'Target Deadline (Optional)'}
                    </label>
                    <input
                      type="date"
                      name="deadline"
                      className="field-input"
                      value={formData.deadline}
                      onChange={handleChange}
                    />
                  </div>
                </div>
              </div>

              {/* Section 3: Deep Description */}
              <div className="form-step-section">
                <div className="section-title-wrap">
                  <FileText className="section-icon" size={20} />
                  <h2>{isAr ? '3. تفاصيل ووصف المشروع بوضوح *' : '3. Detailed Project Scope & Requirements *'}</h2>
                </div>

                <div className="form-field">
                  <label className="field-label">
                    {isAr 
                      ? 'اشرح فكرة المشروع، وظائف النظام، المكونات المطلوبة أو المقترحة، وأي شروط فنية:'
                      : 'Describe the project idea, main features, required sensors/microcontrollers (Arduino, ESP32, Raspberry Pi, etc.), mobile/web app needs, and technical constraints:'}
                  </label>
                  <textarea
                    name="description"
                    rows="6"
                    className="field-input field-textarea"
                    value={formData.description}
                    onChange={handleChange}
                    placeholder={isAr 
                      ? 'مثال:\n- المشروع يهدف لقراءة رطوبة التربة ودرجة الحرارة والتحكم في مضخة مياه تلقائياً.\n- إرسال البيانات لتطبيق أندرويد عبر البلوتوث أو السيرفر.\n- استخدام ميكروكنترولر ESP32 مع حساسات DHT22 و Soil Moisture Sensor.'
                      : 'Example:\n- The system monitors soil moisture and temperature and controls a water pump automatically.\n- Data transmitted to a mobile app via ESP32 WiFi / Bluetooth.\n- Include any specific sensors, components, or enclosure needs.'}
                    required
                  />
                </div>

                <div className="form-grid-2" style={{ marginTop: '16px' }}>
                  <div className="form-field">
                    <label className="field-label">
                      <LinkIcon size={14} style={{ display: 'inline', marginInlineEnd: '4px' }} />
                      {isAr ? 'روابط ملفات / Drive / GitHub (اختياري)' : 'Links to Files / Google Drive / GitHub (Optional)'}
                    </label>
                    <input
                      type="url"
                      name="projectLinks"
                      className="field-input"
                      value={formData.projectLinks}
                      onChange={handleChange}
                      placeholder="https://drive.google.com/... or github link"
                    />
                  </div>

                  <div className="form-field">
                    <label className="field-label">
                      {isAr ? 'ملاحظات إضافية أو ميزانية تقريبية (اختياري)' : 'Additional Notes / Target Budget (Optional)'}
                    </label>
                    <input
                      type="text"
                      name="notes"
                      className="field-input"
                      value={formData.notes}
                      onChange={handleChange}
                      placeholder={isAr ? 'مثال: مطلوب طباعة بوكس 3D، أو يوجد لدي بعض القطع...' : 'e.g. 3D printed case required, or I already have some parts...'}
                    />
                  </div>
                </div>
              </div>

              {/* Submit CTA */}
              <div className="form-footer-cta">
                <div className="pricing-reminder-box">
                  <HelpCircle size={20} className="reminder-icon" />
                  <p>
                    {isAr 
                      ? 'بمجرد إرسال الطلب، سيقوم مهندسونا بمراجعته وتحديد السعر المناسب في أسرع وقت وإبلاغك به.'
                      : 'Once submitted, our engineering team will evaluate your requirements, set the final price, and notify you promptly.'}
                  </p>
                </div>

                <button 
                  type="submit" 
                  className="btn btn-submit-project"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? (
                    <span>{isAr ? 'جاري إرسال الطلب...' : 'Submitting Project...'}</span>
                  ) : (
                    <>
                      <span>{isAr ? 'إرسال المشروع للمراجعة والتسعير' : 'Submit Project for Review'}</span>
                      <Send size={18} />
                    </>
                  )}
                </button>
              </div>
            </motion.form>
          )}
        </AnimatePresence>
      </div>

      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        onLoginSuccess={() => setIsAuthModalOpen(false)}
      />
    </div>
  );
}

export default Projects;
