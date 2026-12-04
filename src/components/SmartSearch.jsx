import { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useProducts } from '../context/ProductContext';
import { Search, X } from 'lucide-react';
import { smartSearch } from '../utils/search';
import { AnimatePresence, motion } from 'framer-motion';
import { useLanguage } from '../context/LanguageContext';
import './SmartSearch.css';

export default function SmartSearch() {
  const { t } = useLanguage();
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [results, setResults] = useState([]);
  const { products } = useProducts();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const wrapperRef = useRef(null);

  // Close dropdown on click outside or Escape key
  useEffect(() => {
    function handleClickOutside(event) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Close dropdown cleanly on route changes
  useEffect(() => {
    setIsOpen(false);
  }, [pathname]);

  // Handle search logic
  useEffect(() => {
    if (!query.trim()) {
      setResults([]);
      return;
    }

    const filtered = products.filter((p) => smartSearch(p.name, query));
    setResults(filtered.slice(0, 5));
  }, [query, products]);

  const handleSelectProduct = (productId) => {
    navigate(`/product/${productId}`);
    setQuery('');
    setIsOpen(false);
  };

  return (
    <div className="smart-search-container" ref={wrapperRef}>
      <div className="smart-search-wrapper">
        <input
          type="text"
          className="smart-search-input"
          placeholder={t.search_placeholder}
          value={query}
          aria-label={t.search_placeholder}
          onChange={(e) => {
            setQuery(e.target.value);
            setIsOpen(true);
          }}
          onFocus={() => {
            if (query.trim()) setIsOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && query.trim()) {
              navigate(`/shop?search=${encodeURIComponent(query.trim())}`);
              setIsOpen(false);
              setQuery('');
            }
          }}
        />
        <Search size={18} className="smart-search-icon" />

        <AnimatePresence>
          {query && (
            <motion.button
              type="button"
              className="smart-search-clear"
              aria-label="Clear search"
              initial={{ opacity: 0, scale: 0.7 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.7 }}
              transition={{ duration: 0.14 }}
              onClick={() => {
                setQuery('');
                setIsOpen(false);
              }}
            >
              <X size={16} />
            </motion.button>
          )}
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {isOpen && query.trim() && (
          <motion.div
            className="smart-search-results"
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          >
            {results.length > 0 ? (
              results.map((product) => (
                <div
                  key={product.id}
                  className="search-result-item"
                  onClick={() => handleSelectProduct(product.id)}
                >
                  <img src={product.imageUrl} alt={product.name} className="search-result-img" />
                  <div className="search-result-info">
                    <span className="search-result-name">{product.name}</span>
                    <span className="search-result-price">
                      EGP {Number(product.currentPrice || 0).toFixed(2)}
                    </span>
                  </div>
                </div>
              ))
            ) : (
              <div className="search-no-results">
                <p className="no-res-query">{t.search_no_results}</p>
                <a
                  href={`https://wa.me/201503476600?text=${encodeURIComponent(`مرحباً فولتك! أبحث عن القطعة التالية ولم أجدها في المتجر: ${query.trim()}`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="search-whatsapp-order-link"
                >
                  {t.search_whatsapp_order}
                </a>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
