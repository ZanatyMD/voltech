import { createContext, useContext, useEffect, useState } from 'react';
import {
  createCategory,
  removeCategory,
  renameCategory,
  subscribeToCategories,
} from '../services/categoryService';

const CategoryContext = createContext();

export function CategoryProvider({ children }) {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = subscribeToCategories(
      (fetchedCategories) => {
        setCategories(fetchedCategories);
        setLoading(false);
      },
      () => {
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, []);

  const addCategory = async (name) => {
    try {
      await createCategory(name);
    } catch (error) {
      console.error('Error adding category:', error);
      throw error;
    }
  };

  const updateCategory = async (oldName, newName) => {
    try {
      await renameCategory(oldName, newName);
    } catch (error) {
      console.error('Error updating category:', error);
      throw error;
    }
  };

  const deleteCategory = async (name) => {
    try {
      await removeCategory(name);
    } catch (error) {
      console.error('Error deleting category:', error);
      throw error;
    }
  };

  return (
    <CategoryContext.Provider
      value={{ categories, addCategory, updateCategory, deleteCategory, loading }}
    >
      {children}
    </CategoryContext.Provider>
  );
}

export const useCategories = () => useContext(CategoryContext);
