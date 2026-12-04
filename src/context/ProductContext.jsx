import { createContext, useContext, useEffect, useState } from 'react';
import {
  createProduct,
  deductStockInTransaction,
  deleteProductById,
  restoreStockInTransaction,
  seedDemoProductsManually,
  subscribeToProducts,
  updateProductById,
} from '../services/productService';

const ProductContext = createContext();

export function ProductProvider({ children }) {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = subscribeToProducts(
      (fetchedProducts) => {
        setProducts(fetchedProducts);
        setLoading(false);
      },
      () => {
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, []);

  const addProduct = async (product) => {
    try {
      return await createProduct(product);
    } catch (error) {
      console.error('Error adding product:', error);
      throw error;
    }
  };

  const updateProduct = async (id, updates) => {
    try {
      const existing = products.find((p) => p.id === id) || null;
      await updateProductById(id, updates, existing);
    } catch (error) {
      console.error('Error updating product:', error);
      throw error;
    }
  };

  const deleteProduct = async (id) => {
    try {
      const existing = products.find((p) => p.id === id) || null;
      await deleteProductById(id, existing);
    } catch (error) {
      console.error('Error deleting product:', error);
      throw error;
    }
  };

  const deductStockForItems = async (items) => {
    try {
      await deductStockInTransaction(items);
    } catch (error) {
      console.error('Error deducting stock:', error);
      throw error;
    }
  };

  const restoreStockForItems = async (items) => {
    try {
      await restoreStockInTransaction(items);
    } catch (error) {
      console.error('Error restoring stock:', error);
      throw error;
    }
  };

  const seedDemoProducts = async () => {
    return seedDemoProductsManually();
  };

  const getProduct = (id) => products.find((p) => p.id === id);

  const stats = {
    total: products.length,
    inStock: products.filter((p) => p.stock > 0).length,
    outOfStock: products.filter((p) => p.stock === 0).length,
    categories: [...new Set(products.map((p) => p.category))],
  };

  return (
    <ProductContext.Provider
      value={{
        products,
        addProduct,
        updateProduct,
        deleteProduct,
        deductStockForItems,
        restoreStockForItems,
        seedDemoProducts,
        getProduct,
        stats,
        loading,
      }}
    >
      {children}
    </ProductContext.Provider>
  );
}

export const useProducts = () => useContext(ProductContext);
