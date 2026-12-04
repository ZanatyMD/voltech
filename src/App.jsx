import { useEffect } from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import Home from './pages/Home';
import Shop from './pages/Shop';
import About from './pages/About';
import ProductDetail from './pages/ProductDetail';
import AdminLogin from './pages/AdminLogin';
import AdminDashboard from './pages/AdminDashboard';
import UserDashboard from './pages/UserDashboard';
import DeliveryInfo from './pages/DeliveryInfo';
import Projects from './pages/Projects';
import ProtectedRoute from './components/ProtectedRoute';
import CartDrawer from './components/CartDrawer';
import Toast from './components/Toast';
import { useCart } from './context/CartContext';
import { resetBodyScrollLock } from './hooks/useBodyScrollLock';

const pageVariants = {
  initial: { opacity: 0, y: 8 },
  animate: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.22, ease: [0.16, 1, 0.3, 1] },
  },
  exit: {
    opacity: 0,
    y: -6,
    transition: { duration: 0.14, ease: 'easeIn' },
  },
};

function RouteScrollAndOverlayManager() {
  const { pathname } = useLocation();
  const { setIsCartOpen } = useCart();

  useEffect(() => {
    setIsCartOpen(false);
    resetBodyScrollLock();
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [pathname, setIsCartOpen]);

  return null;
}

function App() {
  const location = useLocation();

  return (
    <MotionConfig reducedMotion="user">
      <div className="app">
        <RouteScrollAndOverlayManager />
        <Navbar />
        <CartDrawer />
        <Toast />
        <main>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={location.pathname}
              variants={pageVariants}
              initial="initial"
              animate="animate"
              exit="exit"
              className="route-transition-shell"
            >
              <Routes location={location}>
                <Route path="/" element={<Home />} />
                <Route path="/shop" element={<Shop />} />
                <Route path="/about" element={<About />} />
                <Route path="/projects" element={<Projects />} />
                <Route path="/delivery-info" element={<DeliveryInfo />} />
                <Route path="/product/:id" element={<ProductDetail />} />
                <Route path="/admin/login" element={<AdminLogin />} />
                <Route path="/my-orders" element={<UserDashboard />} />
                <Route
                  path="/admin/dashboard"
                  element={
                    <ProtectedRoute>
                      <AdminDashboard />
                    </ProtectedRoute>
                  }
                />
              </Routes>
            </motion.div>
          </AnimatePresence>
        </main>
        <Footer />
      </div>
    </MotionConfig>
  );
}

export default App;
