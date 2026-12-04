import { createContext, useContext, useEffect, useState } from 'react';
import { useAuth } from './AuthContext';
import {
  cancelOrderByUser,
  createOrder,
  createProjectOrder,
  deleteAllOrdersConfirmed,
  deleteOrderById,
  deleteProjectOrderById,
  saveDamiettaShippingFee,
  saveProjectPricing,
  subscribeToOrders,
  subscribeToProjectOrders,
  subscribeToShippingRates,
  updateOrderById,
  updateProjectOrderById,
} from '../services/orderService';

const OrderContext = createContext();

export function OrderProvider({ children }) {
  const [orders, setOrders] = useState([]);
  const [projectOrders, setProjectOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const { user } = useAuth();

  const [damiettaShippingFee, setDamiettaShippingFee] = useState(() => {
    const saved = localStorage.getItem('voltech-damietta-shipping');
    return saved !== null ? Number.parseFloat(saved) : 40;
  });

  useEffect(() => {
    const unsub = subscribeToShippingRates((rate) => {
      setDamiettaShippingFee(rate);
      localStorage.setItem('voltech-damietta-shipping', rate.toString());
    });
    return () => unsub();
  }, []);

  const updateDamiettaShippingFee = async (newFee) => {
    const val = Number.parseFloat(newFee) >= 0 ? Number.parseFloat(newFee) : 40;
    setDamiettaShippingFee(val);
    localStorage.setItem('voltech-damietta-shipping', val.toString());
    try {
      await saveDamiettaShippingFee(val);
    } catch (error) {
      console.error('Error updating shipping fee:', error);
      throw error;
    }
  };

  useEffect(() => {
    if (!user) {
      setOrders([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const unsub = subscribeToOrders(
      user,
      (fetchedOrders) => {
        setOrders(fetchedOrders);
        setLoading(false);
      },
      () => {
        setLoading(false);
      }
    );

    return () => unsub();
  }, [user]);

  useEffect(() => {
    if (!user) {
      setProjectOrders([]);
      return;
    }

    const unsub = subscribeToProjectOrders(user, (fetched) => {
      setProjectOrders(fetched);
    });

    return () => unsub();
  }, [user]);

  const addOrder = async (orderData) => createOrder(orderData);
  const cancelOrder = async (id, reason) => cancelOrderByUser(id, reason);
  const updateOrderStatus = async (id, newStatus) => updateOrderById(id, { status: newStatus });
  const updateOrder = async (id, updates) => updateOrderById(id, updates);
  const deleteOrder = async (id) => deleteOrderById(id);
  const deleteAllOrders = async () => deleteAllOrdersConfirmed();

  const addProjectOrder = async (projectData) => createProjectOrder(projectData);
  const priceProjectOrder = async (id, pricingData) => saveProjectPricing(id, pricingData);
  const updateProjectOrder = async (id, updates) => updateProjectOrderById(id, updates);
  const deleteProjectOrder = async (id) => deleteProjectOrderById(id);

  return (
    <OrderContext.Provider
      value={{
        orders,
        projectOrders,
        addOrder,
        cancelOrder,
        updateOrderStatus,
        updateOrder,
        deleteOrder,
        deleteAllOrders,
        addProjectOrder,
        priceProjectOrder,
        updateProjectOrder,
        deleteProjectOrder,
        damiettaShippingFee,
        updateDamiettaShippingFee,
        loading,
      }}
    >
      {children}
    </OrderContext.Provider>
  );
}

export const useOrders = () => useContext(OrderContext);
