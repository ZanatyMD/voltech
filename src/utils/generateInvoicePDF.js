import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { logoBase64 } from '../assets/logoBase64';
import { AmiriFont } from '../assets/AmiriFont';

export const generateInvoicePDF = (order) => {
  if (!order) return;

  const doc = new jsPDF();
  doc.addFileToVFS('Amiri-Regular.ttf', AmiriFont);
  doc.addFont('Amiri-Regular.ttf', 'Amiri', 'normal', 'Identity-H');
  doc.addFont('Amiri-Regular.ttf', 'Amiri', 'bold', 'Identity-H');
  
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const green = [126, 200, 67];
  const darkBg = [18, 18, 22];
  const lightGray = [245, 245, 247];
  const medGray = [200, 200, 200];
  
  // ===== TOP HEADER BAR =====
  doc.setFillColor(...darkBg);
  doc.rect(0, 0, pageWidth, 42, 'F');
  
  // Green accent line under header
  doc.setFillColor(...green);
  doc.rect(0, 42, pageWidth, 2, 'F');
  
  // Logo in header (left side)
  if (logoBase64) {
    try {
      doc.addImage(logoBase64, 'PNG', 12, 4, 34, 34);
    } catch (e) {
      console.warn('Could not add logo to PDF:', e);
    }
  }
  
  // Company name in header
  doc.setFontSize(20);
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.text('VOLTECH', 50, 20);
  doc.setFontSize(9);
  doc.setTextColor(...green);
  doc.setFont('helvetica', 'normal');
  doc.text('ELECTRONICS STORE', 50, 28);
  
  // Invoice label (right side)
  const orderNum = order.orderNumber || ('VT-' + (order.id ? order.id.slice(-6).toUpperCase() : Math.random().toString(36).substring(2, 8).toUpperCase()));
  doc.setFontSize(22);
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.text('INVOICE', pageWidth - 14, 22, { align: 'right' });
  doc.setFontSize(10);
  doc.setTextColor(...green);
  doc.setFont('helvetica', 'bold');
  doc.text(`#${orderNum}`, pageWidth - 14, 30, { align: 'right' });

  // ===== ORDER INFO SECTION =====
  const infoY = 52;
  
  // Left column - Customer info
  doc.setFillColor(...lightGray);
  doc.roundedRect(14, infoY, (pageWidth - 36) / 2, 44, 3, 3, 'F');
  
  doc.setFontSize(8);
  doc.setTextColor(130, 130, 130);
  doc.setFont('helvetica', 'bold');
  doc.text('CUSTOMER DETAILS', 20, infoY + 10);
  
  doc.setFontSize(11);
  doc.setTextColor(30, 30, 30);
  doc.setFont('Amiri', 'bold');
  const safeName = order.customerName ? doc.processArabic(order.customerName) : 'Guest Customer';
  doc.text(safeName, 20, infoY + 19);
  
  doc.setFontSize(9);
  doc.setTextColor(80, 80, 80);
  doc.setFont('helvetica', 'normal');
  doc.text(order.customerPhone || 'N/A', 20, infoY + 27);
  
  // Status pill
  const orderStatus = order.status || 'Pending';
  const statusColors = {
    'Pending': [245, 200, 66],
    'Processing': [59, 130, 246],
    'Shipped': [168, 85, 247],
    'Delivered': green,
    'Completed': green,
    'Returned': [249, 115, 22],
    'Cancelled': [239, 68, 68]
  };
  const statusColor = statusColors[orderStatus] || green;
  doc.setFillColor(...statusColor);
  const statusText = orderStatus.toUpperCase();
  const statusWidth = doc.getTextWidth(statusText) + 12;
  doc.roundedRect(20, infoY + 31, statusWidth, 8, 4, 4, 'F');
  doc.setFontSize(7);
  doc.setTextColor(orderStatus === 'Pending' ? 30 : 255, orderStatus === 'Pending' ? 30 : 255, orderStatus === 'Pending' ? 30 : 255);
  doc.setFont('helvetica', 'bold');
  doc.text(statusText, 26, infoY + 36.5);
  
  // Right column - Order info
  const rightX = 14 + (pageWidth - 36) / 2 + 8;
  doc.setFillColor(...lightGray);
  doc.roundedRect(rightX, infoY, (pageWidth - 36) / 2, 44, 3, 3, 'F');
  
  doc.setFontSize(8);
  doc.setTextColor(130, 130, 130);
  doc.setFont('helvetica', 'bold');
  doc.text('ORDER DETAILS', rightX + 6, infoY + 10);
  
  const orderDateObj = order.orderDate ? new Date(order.orderDate) : new Date();
  doc.setFontSize(9);
  doc.setTextColor(80, 80, 80);
  doc.setFont('helvetica', 'normal');
  doc.text(`Date: ${orderDateObj.toLocaleDateString()}`, rightX + 6, infoY + 18);
  doc.text(`Time: ${orderDateObj.toLocaleTimeString()}`, rightX + 6, infoY + 24);
  doc.text(`Items: ${order.items ? order.items.length : 0}`, rightX + 6, infoY + 30);
  
  const paymentMethodLabel = order.paymentMethod === 'vodafone_cash' 
    ? 'Vodafone Cash' 
    : order.paymentMethod === 'instapay' 
      ? 'InstaPay' 
      : 'Cash';
  doc.text(`Payment: ${paymentMethodLabel}`, rightX + 6, infoY + 36);

  doc.setFont('helvetica', 'bold');
  doc.text(order.isDelivery ? 'Delivery:' : 'Pickup:', rightX + 6, infoY + 42);
  doc.setFont('helvetica', 'normal');
  
  const addressText = order.isDelivery 
    ? (order.deliveryLocation ? `${order.deliveryZone ? order.deliveryZone + ' - ' : ''}${order.deliveryLocation}` : 'Home Delivery') 
    : 'Store Pickup';
  doc.setFont('Amiri', 'normal');
  const splitAddress = doc.splitTextToSize(doc.processArabic(addressText), (pageWidth - 36) / 2 - 24);
  doc.text(splitAddress, rightX + 26, infoY + 42);
  
  // ===== ITEMS TABLE =====
  const items = order.items || [];
  const tableData = items.map((item, idx) => {
    let itemLabel = item.name || '';
    if (item.customSpecification) {
      itemLabel += ` [${item.customSpecification}]`;
    }
    return [
      (idx + 1).toString(),
      doc.processArabic(itemLabel),
      (item.quantity || 1).toString(),
      `EGP ${(Number(item.price) || 0).toFixed(2)}`,
      `EGP ${((Number(item.price) || 0) * (Number(item.quantity) || 1)).toFixed(2)}`
    ];
  });

  autoTable(doc, {
    startY: infoY + 52,
    head: [['#', 'Product', 'Qty', 'Unit Price', 'Total']],
    body: tableData,
    theme: 'plain',
    headStyles: { 
      fillColor: [...darkBg], 
      textColor: [...green],
      fontSize: 9,
      fontStyle: 'bold',
      cellPadding: 6,
      halign: 'left'
    },
    bodyStyles: {
      fontSize: 9,
      cellPadding: 6,
      textColor: [40, 40, 40],
      font: 'Amiri'
    },
    alternateRowStyles: {
      fillColor: [250, 250, 252]
    },
    columnStyles: {
      0: { cellWidth: 14, halign: 'center', fontStyle: 'bold', textColor: [...green] },
      1: { cellWidth: 'auto' },
      2: { cellWidth: 20, halign: 'center' },
      3: { cellWidth: 36, halign: 'right' },
      4: { cellWidth: 36, halign: 'right', fontStyle: 'bold' }
    },
    styles: {
      lineWidth: 0,
      overflow: 'linebreak'
    },
    didDrawPage: () => {},
    margin: { left: 14, right: 14 }
  });
  
  // ===== TOTAL BOX =====
  const finalY = doc.lastAutoTable.finalY || 150;
  
  // Line separator
  doc.setDrawColor(...medGray);
  doc.setLineWidth(0.3);
  doc.line(14, finalY + 4, pageWidth - 14, finalY + 4);
  
  let currentY = finalY + 12;
  const itemsTotal = items.reduce((sum, item) => sum + ((Number(item.price) || 0) * (Number(item.quantity) || 1)), 0);
  const discountPct = Number(order.discountPercent) || 0;
  const discountAmt = discountPct > 0
    ? Math.round(itemsTotal * (discountPct / 100) * 100) / 100
    : (Number(order.discountAmount) || 0);
  
  doc.setFontSize(9);
  doc.setTextColor(100, 100, 100);
  doc.setFont('helvetica', 'normal');
  
  // Subtotal row
  doc.text('Subtotal:', pageWidth - 80, currentY);
  doc.text(`EGP ${itemsTotal.toFixed(2)}`, pageWidth - 14, currentY, { align: 'right' });
  currentY += 7;

  // Discount row (if any)
  if (discountPct > 0 || discountAmt > 0) {
    doc.setTextColor(220, 60, 40);
    doc.setFont('helvetica', 'bold');
    doc.text(discountPct > 0 ? `Discount (${discountPct}% Off):` : 'Discount:', pageWidth - 80, currentY);
    doc.text(`-EGP ${discountAmt.toFixed(2)}`, pageWidth - 14, currentY, { align: 'right' });
    doc.setTextColor(100, 100, 100);
    doc.setFont('helvetica', 'normal');
    currentY += 7;
  }
  
  // Delivery Fee row
  if (order.isDelivery && order.deliveryFee !== undefined) {
    doc.text('Delivery Fee:', pageWidth - 80, currentY);
    doc.text(`EGP ${(Number(order.deliveryFee) || 0).toFixed(2)}`, pageWidth - 14, currentY, { align: 'right' });
    currentY += 7;
  }

  // Vodafone / Payment fee row
  if (order.paymentFee && order.paymentFee > 0) {
    doc.text('Payment Fee:', pageWidth - 80, currentY);
    doc.text(`EGP ${(Number(order.paymentFee) || 0).toFixed(2)}`, pageWidth - 14, currentY, { align: 'right' });
    currentY += 7;
  }
  
  // Total highlight box
  doc.setFillColor(...green);
  doc.roundedRect(pageWidth - 100, currentY + 2, 86, 16, 3, 3, 'F');
  doc.setFontSize(12);
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.text('TOTAL', pageWidth - 94, currentY + 12.5);
  doc.text(`EGP ${(Number(order.total) || itemsTotal).toFixed(2)}`, pageWidth - 18, currentY + 12.5, { align: 'right' });
  
  // ===== FOOTER =====
  const footerY = pageHeight - 30;
  
  doc.setDrawColor(...medGray);
  doc.setLineWidth(0.3);
  doc.line(14, footerY, pageWidth - 14, footerY);
  
  doc.setFontSize(10);
  doc.setTextColor(...green);
  doc.setFont('helvetica', 'bold');
  doc.text('Thank you for shopping with Voltech! / شكراً لتسوقكم من فولتك', 14, footerY + 10);
  
  doc.setFontSize(7);
  doc.setTextColor(160, 160, 160);
  doc.setFont('helvetica', 'normal');
  doc.text('Voltech Electronics Store  •  Your trusted electronics partner', 14, footerY + 18);
  doc.text(`Generated on ${new Date().toLocaleString()}`, pageWidth - 14, footerY + 18, { align: 'right' });
  
  const orderDateStr = orderDateObj.toLocaleDateString('en-GB').replace(/\//g, '-');
  doc.save(`Voltech_Invoice_${orderNum}_${orderDateStr}.pdf`);
};

export const generateProjectInvoicePDF = (projectOrder) => {
  if (!projectOrder) return;

  const doc = new jsPDF();
  doc.addFileToVFS('Amiri-Regular.ttf', AmiriFont);
  doc.addFont('Amiri-Regular.ttf', 'Amiri', 'normal', 'Identity-H');
  doc.addFont('Amiri-Regular.ttf', 'Amiri', 'bold', 'Identity-H');
  
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const green = [126, 200, 67];
  const darkBg = [18, 18, 22];
  const lightGray = [245, 245, 247];
  const medGray = [200, 200, 200];
  
  // Header bar
  doc.setFillColor(...darkBg);
  doc.rect(0, 0, pageWidth, 42, 'F');
  
  doc.setFillColor(...green);
  doc.rect(0, 42, pageWidth, 2, 'F');
  
  if (logoBase64) {
    try {
      doc.addImage(logoBase64, 'PNG', 12, 4, 34, 34);
    } catch (e) {
      console.warn('Could not add logo to PDF:', e);
    }
  }
  
  doc.setFontSize(20);
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.text('VOLTECH', 50, 20);
  doc.setFontSize(9);
  doc.setTextColor(...green);
  doc.setFont('helvetica', 'normal');
  doc.text('PROJECTS & CUSTOM LAB', 50, 28);
  
  const prjNum = projectOrder.projectNumber || ('PRJ-' + (projectOrder.id ? projectOrder.id.slice(-6).toUpperCase() : Math.random().toString(36).substring(2, 8).toUpperCase()));
  doc.setFontSize(20);
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.text('PROJECT INVOICE', pageWidth - 14, 22, { align: 'right' });
  doc.setFontSize(10);
  doc.setTextColor(...green);
  doc.setFont('helvetica', 'bold');
  doc.text(`#${prjNum}`, pageWidth - 14, 30, { align: 'right' });

  // Customer & Project Info Boxes
  const infoY = 52;
  
  // Left column - Client
  doc.setFillColor(...lightGray);
  doc.roundedRect(14, infoY, (pageWidth - 36) / 2, 42, 3, 3, 'F');
  
  doc.setFontSize(8);
  doc.setTextColor(130, 130, 130);
  doc.setFont('helvetica', 'bold');
  doc.text('CLIENT DETAILS', 20, infoY + 10);
  
  doc.setFontSize(11);
  doc.setTextColor(30, 30, 30);
  doc.setFont('Amiri', 'bold');
  const safeCustomerName = projectOrder.customerName ? doc.processArabic(projectOrder.customerName) : 'Valued Client';
  doc.text(safeCustomerName, 20, infoY + 20);
  
  doc.setFontSize(9);
  doc.setTextColor(80, 80, 80);
  doc.setFont('helvetica', 'normal');
  doc.text(projectOrder.customerPhone || 'N/A', 20, infoY + 28);
  
  // Status badge
  const prjStatus = projectOrder.status || 'Under Review';
  const statusColors = {
    'Under Review': [245, 200, 66],
    'Priced': [59, 130, 246],
    'In Progress': [168, 85, 247],
    'Completed': green,
    'Delivered': green,
    'Cancelled': [239, 68, 68]
  };
  const statusColor = statusColors[prjStatus] || green;
  doc.setFillColor(...statusColor);
  const statusText = prjStatus.toUpperCase();
  const statusWidth = doc.getTextWidth(statusText) + 12;
  doc.roundedRect(20, infoY + 32, statusWidth, 7, 3, 3, 'F');
  doc.setFontSize(7);
  doc.setTextColor(prjStatus === 'Under Review' ? 30 : 255, prjStatus === 'Under Review' ? 30 : 255, prjStatus === 'Under Review' ? 30 : 255);
  doc.setFont('helvetica', 'bold');
  doc.text(statusText, 26, infoY + 37);

  // Right column - Request details
  const rightX = 14 + (pageWidth - 36) / 2 + 8;
  doc.setFillColor(...lightGray);
  doc.roundedRect(rightX, infoY, (pageWidth - 36) / 2, 42, 3, 3, 'F');
  
  doc.setFontSize(8);
  doc.setTextColor(130, 130, 130);
  doc.setFont('helvetica', 'bold');
  doc.text('PROJECT INFO', rightX + 6, infoY + 10);
  
  const createdDate = projectOrder.createdAt ? new Date(projectOrder.createdAt) : new Date();
  doc.setFontSize(9);
  doc.setTextColor(80, 80, 80);
  doc.setFont('helvetica', 'normal');
  doc.text(`Date: ${createdDate.toLocaleDateString()}`, rightX + 6, infoY + 18);
  doc.text(`Category: ${projectOrder.category || 'Custom Electronics'}`, rightX + 6, infoY + 25);
  if (projectOrder.deadline) {
    doc.text(`Target Deadline: ${projectOrder.deadline}`, rightX + 6, infoY + 32);
  }

  // Project Specifications Block
  const specY = infoY + 50;
  
  autoTable(doc, {
    startY: specY,
    head: [['PROJECT SPECIFICATION & SCOPE']],
    body: [
      [doc.processArabic(`Project Name: ${projectOrder.projectName || 'Untitled Project'}`)],
      [doc.processArabic(`Description & Requirements:\n${projectOrder.description || 'No description provided'}`)]
    ],
    theme: 'plain',
    headStyles: { 
      fillColor: [...darkBg], 
      textColor: [...green],
      fontSize: 10,
      fontStyle: 'bold',
      cellPadding: 8
    },
    bodyStyles: {
      fontSize: 9.5,
      cellPadding: 8,
      textColor: [40, 40, 40],
      font: 'Amiri',
      lineHeight: 1.4
    },
    alternateRowStyles: {
      fillColor: [250, 250, 252]
    },
    margin: { left: 14, right: 14 }
  });

  const finalY = doc.lastAutoTable.finalY || 160;
  
  // Total / Price Box
  let currentY = finalY + 14;
  const isPriced = projectOrder.price && Number(projectOrder.price) > 0;
  const prjDiscountPct = Number(projectOrder.discountPercent) || 0;
  const prjFinalPrice = Number(projectOrder.price) || 0;
  const prjBasePrice =
    projectOrder.basePrice !== undefined && projectOrder.basePrice !== null && projectOrder.basePrice !== ''
      ? Number(projectOrder.basePrice)
      : (prjDiscountPct > 0 && prjDiscountPct < 100
          ? Math.round((prjFinalPrice / (1 - prjDiscountPct / 100)) * 100) / 100
          : prjFinalPrice);
  const prjDiscountAmt =
    projectOrder.discountAmount !== undefined && projectOrder.discountAmount !== null
      ? Number(projectOrder.discountAmount)
      : Math.max(0, Math.round((prjBasePrice - prjFinalPrice) * 100) / 100);

  if (isPriced && (prjDiscountPct > 0 || prjDiscountAmt > 0)) {
    doc.setFontSize(9);
    doc.setTextColor(100, 100, 100);
    doc.setFont('helvetica', 'normal');
    doc.text('Original Price:', pageWidth - 110, currentY);
    doc.text(`EGP ${prjBasePrice.toFixed(2)}`, pageWidth - 14, currentY, { align: 'right' });
    currentY += 7;

    doc.setTextColor(220, 60, 40);
    doc.setFont('helvetica', 'bold');
    doc.text(prjDiscountPct > 0 ? `Discount (${prjDiscountPct}% Off):` : 'Discount:', pageWidth - 110, currentY);
    doc.text(`-EGP ${prjDiscountAmt.toFixed(2)}`, pageWidth - 14, currentY, { align: 'right' });
    currentY += 9;
  }
  
  doc.setFillColor(...green);
  doc.roundedRect(pageWidth - 110, currentY, 96, 18, 3, 3, 'F');
  doc.setFontSize(11);
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.text('PROJECT PRICE', pageWidth - 104, currentY + 7);
  
  doc.setFontSize(13);
  if (isPriced) {
    doc.text(`EGP ${prjFinalPrice.toFixed(2)}`, pageWidth - 104, currentY + 14);
  } else {
    doc.setFontSize(9);
    doc.text('PRICE PENDING (Will inform soon)', pageWidth - 104, currentY + 14);
  }

  // Footer
  const footerY = pageHeight - 30;
  doc.setDrawColor(...medGray);
  doc.setLineWidth(0.3);
  doc.line(14, footerY, pageWidth - 14, footerY);
  
  doc.setFontSize(10);
  doc.setTextColor(...green);
  doc.setFont('helvetica', 'bold');
  doc.text('Voltech Custom Projects Lab  •  Your ideas engineered to reality', 14, footerY + 10);
  
  doc.setFontSize(7);
  doc.setTextColor(160, 160, 160);
  doc.setFont('helvetica', 'normal');
  doc.text('Voltech Electronics Store  •  Damietta, Egypt', 14, footerY + 18);
  doc.text(`Generated on ${new Date().toLocaleString()}`, pageWidth - 14, footerY + 18, { align: 'right' });
  
  const orderDateStr = createdDate.toLocaleDateString('en-GB').replace(/\//g, '-');
  doc.save(`Voltech_Project_${prjNum}_${orderDateStr}.pdf`);
};
