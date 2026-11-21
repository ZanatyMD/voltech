import { createContext, useContext, useState, useEffect } from 'react';
import { collection, onSnapshot, addDoc, updateDoc, deleteDoc, doc, setDoc, getDoc } from 'firebase/firestore';
import { db } from '../firebase';
import demoProducts from '../data/demoProducts';

const ProductContext = createContext();

export function ProductProvider({ children }) {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const alreadySeeded = localStorage.getItem('voltech-products-seeded');

    const unsubscribe = onSnapshot(collection(db, 'products'), (snapshot) => {
      if (snapshot.empty && !alreadySeeded) {
        // Seed the database with demo products only on very first use
        console.log("Seeding database with demo products...");
        localStorage.setItem('voltech-products-seeded', 'true');
        demoProducts.forEach(async (p) => {
          try {
            await setDoc(doc(db, 'products', String(p.id)), {
              ...p,
              createdAt: new Date().toISOString()
            });
          } catch (e) {
            console.error("Error seeding product: ", e);
          }
        });
      } else {
        const fetchedProducts = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        }));
        
        // Sort by createdAt descending (newest first)
        fetchedProducts.sort((a, b) => {
          if(!a.createdAt) return 1;
          if(!b.createdAt) return -1;
          return new Date(b.createdAt) - new Date(a.createdAt);
        });

        setProducts(fetchedProducts);
      }
      setLoading(false);
    }, (error) => {
      console.error("Error fetching products:", error);
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const addProduct = async (product) => {
    try {
      const newProductData = {
        ...product,
        sku: product.sku || Math.floor(10000000 + Math.random() * 90000000).toString(),
        createdAt: new Date().toISOString(),
      };
      const docRef = await addDoc(collection(db, 'products'), newProductData);
      return { id: docRef.id, ...newProductData };
    } catch (error) {
      console.error("Error adding product: ", error);
      throw error;
    }
  };

  const updateProduct = async (id, updates) => {
    try {
      const productRef = doc(db, 'products', id);
      await updateDoc(productRef, {
        ...updates,
        updatedAt: new Date().toISOString()
      });
    } catch (error) {
      console.error("Error updating product: ", error);
      throw error;
    }
  };

  const deleteProduct = async (id) => {
    try {
      await deleteDoc(doc(db, 'products', id));
    } catch (error) {
      console.error("Error deleting product: ", error);
      throw error;
    }
  };

  const deductStockForItems = async (items) => {
    if (!items || !Array.isArray(items)) return;
    for (const item of items) {
      if (!item.id) continue;
      const qty = parseInt(item.quantity, 10) || 1;
      try {
        const prodRef = doc(db, 'products', String(item.id));
        const prodSnap = await getDoc(prodRef);
        if (!prodSnap.exists()) continue;
        const prod = prodSnap.data();

        let updatedVariants = prod.variants;
        const targetVariant = item.selectedVariant || (
          item.name && item.name.includes('(') && item.name.includes(')')
            ? item.name.slice(item.name.indexOf('(') + 1, item.name.lastIndexOf(')')).trim()
            : null
        );

        if (Array.isArray(prod.variants) && prod.variants.length > 0 && targetVariant) {
          const targetClean = targetVariant.trim().toLowerCase();
          updatedVariants = prod.variants.map(v => {
            const vName = (v.name || '').trim().toLowerCase();
            if (vName === targetClean || (item.name && item.name.toLowerCase().includes(`(${vName})`))) {
              const currentVarStock = parseInt(v.stock !== undefined ? v.stock : prod.stock, 10) || 0;
              return {
                ...v,
                stock: Math.max(0, currentVarStock - qty)
              };
            }
            return v;
          });
        }

        const currentTotalStock = parseInt(prod.stock, 10) || 0;
        const updatedTotalStock = Math.max(0, currentTotalStock - qty);

        await updateDoc(prodRef, {
          stock: updatedTotalStock,
          ...(updatedVariants ? { variants: updatedVariants } : {}),
          updatedAt: new Date().toISOString()
        });
      } catch (e) {
        console.error(`Error deducting stock for product ${item.id}:`, e);
      }
    }
  };

  const restoreStockForItems = async (items) => {
    if (!items || !Array.isArray(items)) return;
    for (const item of items) {
      if (!item.id) continue;
      const qty = parseInt(item.quantity, 10) || 1;
      try {
        const prodRef = doc(db, 'products', String(item.id));
        const prodSnap = await getDoc(prodRef);
        if (!prodSnap.exists()) continue;
        const prod = prodSnap.data();

        let updatedVariants = prod.variants;
        const targetVariant = item.selectedVariant || (
          item.name && item.name.includes('(') && item.name.includes(')')
            ? item.name.slice(item.name.indexOf('(') + 1, item.name.lastIndexOf(')')).trim()
            : null
        );

        if (Array.isArray(prod.variants) && prod.variants.length > 0 && targetVariant) {
          const targetClean = targetVariant.trim().toLowerCase();
          updatedVariants = prod.variants.map(v => {
            const vName = (v.name || '').trim().toLowerCase();
            if (vName === targetClean || (item.name && item.name.toLowerCase().includes(`(${vName})`))) {
              const currentVarStock = parseInt(v.stock !== undefined ? v.stock : prod.stock, 10) || 0;
              return {
                ...v,
                stock: currentVarStock + qty
              };
            }
            return v;
          });
        }

        const currentTotalStock = parseInt(prod.stock, 10) || 0;
        const updatedTotalStock = currentTotalStock + qty;

        await updateDoc(prodRef, {
          stock: updatedTotalStock,
          ...(updatedVariants ? { variants: updatedVariants } : {}),
          updatedAt: new Date().toISOString()
        });
      } catch (e) {
        console.error(`Error restoring stock for product ${item.id}:`, e);
      }
    }
  };

  const getProduct = (id) => products.find(p => p.id === id);

  const stats = {
    total: products.length,
    inStock: products.filter(p => p.stock > 0).length,
    outOfStock: products.filter(p => p.stock === 0).length,
    categories: [...new Set(products.map(p => p.category))],
  };

  return (
    <ProductContext.Provider value={{ 
      products, 
      addProduct, 
      updateProduct, 
      deleteProduct, 
      deductStockForItems,
      restoreStockForItems,
      getProduct, 
      stats, 
      loading 
    }}>
      {children}
    </ProductContext.Provider>
  );
}

export const useProducts = () => useContext(ProductContext);
